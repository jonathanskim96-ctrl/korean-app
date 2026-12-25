import { AuthError, type Adapter, type OutgoingRow, type RemoteRow, type Session } from '../src/sync/adapter';

const LEARNER = 'learner@example.invalid';

/** A stand-in server, shared by the "devices" in a test. Nothing leaves the process. */
export function fakeServer(project = '') {
  const tables = new Map<string, Map<string, RemoteRow>>();
  let seq = 0;
  let tokens = 0;
  /** Token to account. Each account sees only its own rows, as row-level security would have it. */
  const valid = new Map<string, string>();
  const table = (name: string, email: string) => {
    const id = `${email}/${name}`;
    return tables.get(id) ?? tables.set(id, new Map()).get(id)!;
  };
  const copy = <T>(value: T) => JSON.parse(JSON.stringify(value)) as T;

  const server = {
    offline: false,
    rejectRefresh: false,
    /** Rows per page, whatever was asked for. */
    maxRows: 1000,
    /** Pushes that succeed before the next ones fail. */
    pushesLeft: Infinity,
    lifetime: 3_600_000,
    /** Runs before each write, so a test can have another device act between a pull and a push. */
    beforeWrite: undefined as undefined | (() => unknown),
    /** Use up numbers, as other writes would have. */
    skip(count: number) { seq += count; },
    /** A row whose number was taken earlier but which only now becomes visible. */
    putLate(name: string, key: string, data: unknown, at: number, email = LEARNER) {
      table(name, email).set(key, { key, data: copy(data), seq: at });
    },
    refreshes: 0,
    pushed: [] as { table: string; keys: string[]; kind: 'insert' | 'update' }[],
    pulls: 0,
    rows: (name: string, email = LEARNER) => [...table(name, email).values()],
    /** Put a row on the server as another device would. */
    put(name: string, key: string, data: unknown, email = LEARNER) {
      table(name, email).set(key, { key, data: copy(data), seq: ++seq });
    },
    /** Make every token handed out so far stop working. */
    expireTokens: () => valid.clear(),
  };

  const reach = () => { if (server.offline) throw new TypeError('Failed to fetch'); };
  const check = (s: Session) => {
    reach();
    const email = valid.get(s.accessToken);
    if (!email) throw new AuthError('expired');
    return email;
  };
  const session = (email: string): Session => {
    const n = ++tokens;
    valid.set(`access-${n}`, email);
    return { accessToken: `access-${n}`, refreshToken: `refresh-${n}`, expiresAt: Date.now() + server.lifetime, account: `id-${project}${email}`, email };
  };

  /** As the database grants them: these are never updated. */
  const addOnlyTables = ['reviews', 'rewards'];
  async function write(s: Session) {
    check(s);
    await server.beforeWrite?.();
    if (server.pushesLeft <= 0) throw new TypeError('Failed to fetch');
    server.pushesLeft--;
  }

  const adapter: Adapter = {
    async signIn(email, password) {
      reach();
      if (password !== 'right') throw new AuthError('refused');
      return session(email);
    },
    async refresh(old) {
      reach();
      if (server.rejectRefresh) throw new AuthError('refused');
      server.refreshes++;
      return session(old.email);
    },
    async pull(s, name, after, limit) {
      const email = check(s);
      server.pulls++;
      return copy(server.rows(name, email).filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, Math.min(limit, server.maxRows)));
    },
    /** Adds only the keys that aren't there, and says which those were. */
    async insert(s: Session, name: string, rows: OutgoingRow[]) {
      await write(s);
      const email = check(s);
      const made = rows.filter(({ key }) => !table(name, email).has(key));
      for (const { key, data } of made) server.put(name, key, data, email);
      server.pushed.push({ table: name, keys: rows.map((r) => r.key), kind: 'insert' });
      return made.map(({ key }) => ({ key, seq: table(name, email).get(key)!.seq }));
    },
    /** Changes the row only if it still has the number the caller saw. */
    async update(s: Session, name: string, { key, data }: OutgoingRow, at: number) {
      if (addOnlyTables.includes(name)) throw new Error('permission denied');
      await write(s);
      const email = check(s);
      server.pushed.push({ table: name, keys: [key], kind: 'update' });
      if (table(name, email).get(key)?.seq !== at) return null;
      server.put(name, key, data, email);
      return table(name, email).get(key)!.seq;
    },
  };
  return Object.assign(server, { adapter });
}
