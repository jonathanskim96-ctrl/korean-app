import { openDB } from 'idb';
import { dayKey } from '../dates';
import { MergeDeferred, SCHEMA_VERSION, STORES, type AppDb, type Store } from '../db';
import { parseImport } from '../importfile';
import { RULES, stable, type Data, type Row } from '../merge';
import { AuthError, type Adapter, type RemoteRow, type Session } from './adapter';
import { TABLES } from './tables';

/**
 * Pull, check, merge, then push. The queue is a comparison: for each record, the state keeps a hash of
 * it as last seen on the server, and anything here that hashes differently is sent. A row is only
 * changed if the server's copy is still the one seen; otherwise it is pulled and merged again. Nothing
 * is deleted on either side. The session and state live in their own database, never in the app's.
 */

/** `deferred`: there is something to merge, but not while this screen is showing. */
export type Outcome = 'synced' | 'deferred' | 'failed' | 'signedOut';
export interface SyncStatus {
  email: string | null; needsSignIn: boolean; lastSync: string | null; failed: boolean;
  /** The server holds rows this build can't read. */
  updateNeeded: boolean;
}

/** This device already syncs with another account. */
export class WrongAccountError extends Error {
  constructor(readonly email: string) {
    super('This device syncs with another account.');
    this.name = 'WrongAccountError';
  }
}
interface Owner { account: string; email: string }

/** A record as last seen on the server. */
interface Seen { print: string; seq: number }

interface State {
  account: string;
  cursors: Partial<Record<Store, number>>;
  seen: Partial<Record<Store, Record<string, Seen>>>;
  /** Keys of server rows that can't be read. They are never written over. */
  blocked: Partial<Record<Store, string[]>>;
  /** The last day everything was read. */
  fullDay?: string;
  /** The last day a merge from sync made a safety copy. */
  copyDay?: string;
  lastSync?: string;
}

export interface SyncOptions {
  db: AppDb;
  adapter: Adapter;
  /** Name of the separate database for the session and state. */
  stateName: string;
  /** The configured address. A session or state made for another one is not used. */
  host: string;
  now?: () => Date;
  /** Whether the screen showing now can have its data changed underneath it. */
  canApply?: () => boolean;
  /** Called after other devices' changes are saved here, or when a new sign-in is needed. */
  changed?: () => unknown;
}

const PAGE = 1000;
const BATCH = 200;
/** Rows read again, in case one was saved late with a lower number. A daily full read catches the rest. */
const OVERLAP = BATCH;
/** Batches sent between writes of the state, which is large. It is always written once sending stops. */
const SAVE_EVERY = 20;
/** Times a run goes round when the server keeps changing under it. */
const ROUNDS = 3;

/** A short fingerprint (cyrb53). */
function hash(text: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/**
 * A settings row kept only on the server: the newest storage version that has synced. A higher number
 * than this build's means something here is out of date. A build from before this row existed can't
 * read it either, so it also says to update.
 */
const VERSION_KEY = 'dataVersion';
const version = (value: number) => ({ key: VERSION_KEY, value });

const keyOf = (store: Store, row: Row) => (RULES[store].key as (r: Row) => string)(row);

/** A record as the server holds it: no local id, and the uid written out. */
function outgoing(store: Store, row: Row): Row {
  if (!RULES[store].logged) return row;
  const { id: _id, ...rest } = row as { id?: number };
  return { ...rest, uid: keyOf(store, row) };
}

/** Differences the merge would ignore don't count, or two devices would keep sending to each other. */
function fingerprint(store: Store, row: Row): string {
  const { logged, shape } = RULES[store];
  if (logged) {
    const { id: _id, uid: _uid, ...rest } = row as { id?: number; uid?: string };
    return hash(stable(rest));
  }
  return hash(stable(shape ? (shape as (r: Row) => unknown)(row) : row));
}

const blockedCount = (state: State) => Object.values(state.blocked).reduce((n, keys) => n + keys.length, 0);

/**
 * One row from the server, given the same checks as an imported file. Null if this build can't read it,
 * which is most likely because a newer build wrote it.
 */
function readable(store: Store, row: RemoteRow): Row | null {
  try {
    const { data } = parseImport(JSON.stringify({ schemaVersion: SCHEMA_VERSION, stores: { [store]: [row.data] } }));
    const record = data[store][0];
    return record && keyOf(store, record) === row.key ? record : null;
  } catch {
    return null;
  }
}

export function createSync({ db, adapter, stateName, host, now = () => new Date(), canApply = () => true, changed }: SyncOptions) {
  const open = () => openDB(stateName, 1, { upgrade(d) { d.createObjectStore('kv'); } });
  async function kv<T>(work: (store: Awaited<ReturnType<typeof open>>) => Promise<T>): Promise<T> {
    const d = await open();
    try { return await work(d); } finally { d.close(); }
  }
  type Saved = Session & { host: string };
  const read = <T>(key: string) => kv((d) => d.get('kv', key) as Promise<T | undefined>);
  const write = (key: string, value: unknown) => kv(async (d) => { await d.put('kv', value, key); });
  // Signing out forgets only the sign-in. It is the one thing sync ever removes.
  const forgetSession = () => kv((d) => d.delete('kv', 'session'));

  async function session(): Promise<Saved | undefined> {
    const s = await read<Saved>('session');
    return s?.host === host ? s : undefined;
  }
  /** Progress compared with one account or project says nothing about another. */
  const stateKey = (s: Session) => `${host} ${s.account}`;
  async function loadState(s: Session): Promise<State> {
    const state = await read<State>('state');
    return state?.account === stateKey(s) ? state : { account: stateKey(s), cursors: {}, seen: {}, blocked: {} };
  }
  /** The account this device first exchanged progress with. It holds even if the server address changes. */
  const owner = () => read<Owner>('owner');

  let failed = false;

  async function refresh(old: Saved): Promise<Saved | undefined> {
    try {
      const next = { ...(await adapter.refresh(old)), host };
      // Signed out, or signed in again, while waiting: leave that as it is.
      if ((await session())?.refreshToken !== old.refreshToken) return undefined;
      await write('session', next);
      return next;
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      // Another tab may have used the token first.
      const latest = await session();
      if (latest && latest.refreshToken !== old.refreshToken) return latest;
      await forgetSession();
      await write('needsSignIn', true);
      await changed?.();
      return undefined;
    }
  }

  /** Rows from the server, one per key, for each store. `all` says which stores were read from the start. */
  async function pull(s: Session, state: State, all: (store: Store) => boolean) {
    const found = {} as Record<Store, { rows: RemoteRow[]; whole: boolean }>;
    for (const store of STORES) {
      const rows = new Map<string, RemoteRow>();
      let after = all(store) ? 0 : Math.max(0, (state.cursors[store] ?? 0) - OVERLAP);
      const whole = after === 0;
      // Until an empty page, in case the server's page is smaller than asked for.
      for (;;) {
        const page = await adapter.pull(s, TABLES[store].table, after, PAGE);
        if (!page.length) break;
        for (const row of page) {
          if (typeof row?.key !== 'string' || !Number.isSafeInteger(row.seq) || row.seq <= after) {
            throw new Error('Unexpected row from the server.');
          }
          rows.set(row.key, row);
          after = row.seq;
        }
      }
      found[store] = { rows: [...rows.values()], whole };
    }
    return found;
  }

  /** Send what differs. Returns the stores where the server had moved on since it was last read. */
  async function push(s: Session, state: State): Promise<Set<Store>> {
    const local = (await db.exportAll()).stores;
    const moved = new Set<Store>();
    for (const store of STORES) {
      const { table, addOnly } = TABLES[store];
      const seen = (state.seen[store] ??= {});
      const blocked = new Set(state.blocked[store]);
      const waiting = new Map<string, { data: Row; print: string }>();
      const mine = local[store] as Row[];
      for (const row of store === 'settings' ? [...mine, version(SCHEMA_VERSION)] : mine) {
        if (RULES[store].skip && (RULES[store].skip as (r: Row) => boolean)(row)) continue;
        const key = keyOf(store, row);
        // As in a merge, the first of old records sharing a derived uid stands for them.
        if (waiting.has(key) || blocked.has(key)) continue;
        const known = Object.hasOwn(seen, key) ? seen[key] : undefined;
        // An add-only row the server has is finished with, so it isn't even fingerprinted.
        if (known && addOnly) continue;
        const print = fingerprint(store, row);
        if (known?.print === print) continue;
        waiting.set(key, { data: outgoing(store, row), print });
      }
      if (!waiting.size) continue;
      const rows = [...waiting].map(([key, { data, print }]) => ({ key, data, print, known: Object.hasOwn(seen, key) ? seen[key] : undefined }));
      const added = rows.filter((r) => !r.known);
      try {
        for (let i = 0; i < added.length; i += BATCH) {
          const batch = added.slice(i, i + BATCH);
          const made = new Map((await adapter.insert(s, table, batch.map(({ key, data }) => ({ key, data })))).map((r) => [r.key, r.seq]));
          for (const { key, print } of batch) {
            const seq = made.get(key);
            if (seq !== undefined) seen[key] = { print, seq };
            // An add-only row that is already there is finished with. Any other has to be merged first.
            else if (addOnly) seen[key] = { print, seq: 0 };
            else moved.add(store);
          }
          // A tab closed before the next write reads these rows back and finds them the same.
          if ((i / BATCH + 1) % SAVE_EVERY === 0) await write('state', state);
        }
        for (const { key, data, print, known } of rows) {
          if (!known) continue;
          const seq = await adapter.update(s, table, { key, data }, known.seq);
          if (seq === null) moved.add(store);
          else seen[key] = { print, seq };
        }
      } finally {
        await write('state', state);
      }
    }
    return moved;
  }

  /**
   * Leave out pulled rows that could change nothing, so an ordinary visit needn't read the whole history.
   * Only a row the server still holds as last seen can be left out. An add-only one is then finished with.
   * One that can change is left out only if the copy here is the same too, so merging it would write nothing.
   * A table read from the start is merged whole, which brings back anything missing here.
   */
  async function dropUnchanged(
    state: State, found: Record<Store, { whole: boolean }>, data: Data, prints: Record<Store, [string, Seen][]>,
  ): Promise<void> {
    for (const store of STORES) {
      if (found[store].whole) continue;
      const seen = state.seen[store] ?? {};
      const pulled = new Map(prints[store]);
      const same = new Map<string, Row>();
      for (const row of data[store]) {
        const key = keyOf(store, row);
        if (Object.hasOwn(seen, key) && seen[key]!.print === pulled.get(key)!.print) same.set(key, row);
      }
      if (same.size && !TABLES[store].addOnly) {
        const mine = new Map<string, Row>();
        // Reversed, so the first of old records sharing a derived uid stands for them, as in a merge.
        for (const row of (await db.getRows(store)).reverse()) mine.set(keyOf(store, row), row);
        for (const key of [...same.keys()]) {
          const local = mine.get(key);
          if (!local || fingerprint(store, local) !== pulled.get(key)!.print) same.delete(key);
        }
      }
      const drop = new Set(same.values());
      data[store] = data[store].filter((row) => !drop.has(row));
    }
  }

  /** Read, check, and merge what the server has. False if this screen can't take it now. */
  async function receive(s: Session, state: State, all: (store: Store) => boolean): Promise<boolean> {
    const found = await pull(s, state, all);
    const data = {} as Data;
    const prints = {} as Record<Store, [string, Seen][]>;
    const bad = {} as Record<Store, RemoteRow[]>;
    for (const store of STORES) {
      data[store] = [];
      prints[store] = [];
      bad[store] = [];
      for (const row of found[store].rows) {
        if (store === 'settings' && row.key === VERSION_KEY) {
          const value = (row.data as { value?: unknown } | null)?.value;
          // Only a higher number means a newer app wrote it. Anything else that differs, damaged or older,
          // is sent over with this build's number.
          if (typeof value === 'number' && value > SCHEMA_VERSION) bad[store].push(row);
          else prints[store].push([row.key, { print: fingerprint(store, version(value as number)), seq: row.seq }]);
          continue;
        }
        const record = readable(store, row);
        if (!record) bad[store].push(row);
        else {
          data[store].push(record);
          prints[store].push([row.key, { print: fingerprint(store, record), seq: row.seq }]);
        }
      }
    }
    await dropUnchanged(state, found, data, prints);
    const today = dayKey(now());
    let summary;
    try {
      // With nothing to merge, the app's data isn't read.
      if (STORES.some((st) => data[st].length)) summary = await db.mergeIn(data, {
        copyDue: state.copyDay !== today,
        copied: async () => { state.copyDay = today; await write('state', state); },
        allowed: canApply,
      });
    } catch (error) {
      // The cursor stays, so the same rows come again. Nothing is sent, as it might be out of date.
      if (error instanceof MergeDeferred) return false;
      throw error;
    }
    // From here this device holds the account's progress, so it stays with this account.
    if (!(await owner())) await write('owner', { account: s.account, email: s.email } satisfies Owner);
    const before = blockedCount(state);
    for (const store of STORES) {
      const { rows, whole } = found[store];
      // After reading a whole table, what it didn't have isn't there.
      const seen = (state.seen[store] = whole ? {} : state.seen[store] ?? {});
      const blocked = new Set(whole ? [] : state.blocked[store]);
      for (const [key, value] of prints[store]) {
        seen[key] = value;
        blocked.delete(key);
      }
      for (const { key } of bad[store]) {
        delete seen[key];
        blocked.add(key);
      }
      state.blocked[store] = [...blocked];
      // Stop short of the first unreadable row, so it is read again after an update.
      state.cursors[store] = bad[store].length
        ? Math.min(...bad[store].map((r) => r.seq)) - 1
        : Math.max(state.cursors[store] ?? 0, ...rows.map((r) => r.seq));
    }
    await write('state', state);
    const changedHere = !!summary && STORES.some((st) => summary[st].added + summary[st].updated > 0);
    if (changedHere || (blockedCount(state) > 0) !== (before > 0)) await changed?.();
    return true;
  }

  async function exchange(s: Session): Promise<Outcome> {
    const state = await loadState(s);
    const today = dayKey(now());
    let moved = new Set<Store>();
    for (let round = 1; round <= ROUNDS; round++) {
      const full = round === 1 && state.fullDay !== today;
      if (!(await receive(s, state, (store) => full || moved.has(store)))) return 'deferred';
      if (full) state.fullDay = today;
      moved = await push(s, state);
      if (!moved.size) {
        state.lastSync = now().toISOString();
        await write('state', state);
        return 'synced';
      }
    }
    // Still changing. What is left goes on a later run.
    return 'failed';
  }

  async function attempt(): Promise<Outcome> {
    let s = await session();
    if (!s) return 'signedOut';
    const first = await owner();
    if (first && first.account !== s.account) {
      await forgetSession();
      return 'signedOut';
    }
    if (s.expiresAt <= Date.now() + 60_000) s = await refresh(s);
    if (!s) return 'signedOut';
    try {
      return await exchange(s);
    } catch (error) {
      if (!(error instanceof AuthError)) throw error;
      const next = await refresh(s);
      return next ? exchange(next) : 'signedOut';
    }
  }

  let running: Promise<Outcome> | undefined;
  let again = false;

  return {
    /** Never throws. One run at a time; asking during a run makes it go round once more. */
    run(): Promise<Outcome> {
      if (running) {
        again = true;
        return running;
      }
      running = (async () => {
        let outcome: Outcome;
        do {
          again = false;
          try {
            outcome = await attempt();
            failed = outcome === 'failed';
          } catch (error) {
            console.warn('Sync will be tried again.', error);
            outcome = 'failed';
            failed = true;
          }
        } while (again);
        return outcome;
      })().finally(() => { running = undefined; });
      return running;
    },
    async signIn(email: string, password: string): Promise<void> {
      const made = await adapter.signIn(email, password);
      const first = await owner();
      // Refused before anything is stored, sent, or changed.
      if (first && first.account !== made.account) throw new WrongAccountError(first.email);
      await write('session', { ...made, host });
      await write('needsSignIn', false);
      failed = false;
    },
    /** Everything in the app stays. */
    async signOut(): Promise<void> {
      await forgetSession();
      await write('needsSignIn', false);
      failed = false;
    },
    async status(): Promise<SyncStatus> {
      const s = await session();
      const state = s && await loadState(s);
      return {
        email: s ? s.email : null,
        needsSignIn: !s && !!(await read<boolean>('needsSignIn')),
        lastSync: state?.lastSync ?? null,
        failed,
        updateNeeded: !!state && blockedCount(state) > 0,
      };
    },
  };
}
export type Sync = ReturnType<typeof createSync>;
