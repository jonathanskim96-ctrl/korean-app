import { AuthError, type Adapter, type RemoteRow, type Session } from './adapter';
import type { SyncConfig } from './config';

const TIMEOUT = 20_000;

interface TokenReply {
  access_token?: string; refresh_token?: string; expires_in?: number;
  user?: { id?: string; email?: string };
}

/** Plain fetch against Supabase's own web addresses. Only the configured host is ever contacted. */
export function supabaseAdapter(config: SyncConfig, send: typeof fetch = (...args) => fetch(...args)): Adapter {
  async function call(path: string, init: RequestInit, token?: string): Promise<Response> {
    return send(`${config.url}${path}`, {
      ...init,
      // A redirect could carry the data to another host.
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: {
        apikey: config.key,
        'content-type': 'application/json',
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...(init.headers as Record<string, string> | undefined),
      },
    });
  }
  /** Reply bodies are never put in errors, because they can repeat what was sent. */
  const failed = (status: number) => new Error(`The server answered ${status}.`);

  async function token(grant: 'password' | 'refresh_token', body: object): Promise<Session> {
    const reply = await call(`/auth/v1/token?grant_type=${grant}`, { method: 'POST', body: JSON.stringify(body) });
    if ([400, 401, 403].includes(reply.status)) throw new AuthError('Sign-in was refused.');
    if (!reply.ok) throw failed(reply.status);
    const r = (await reply.json()) as TokenReply;
    if (!r.access_token || !r.refresh_token || !r.expires_in || !r.user?.id) throw new Error('Unexpected sign-in reply.');
    return {
      accessToken: r.access_token, refreshToken: r.refresh_token, expiresAt: Date.now() + r.expires_in * 1000,
      account: r.user.id, email: r.user.email ?? '',
    };
  }

  async function rest(session: Session, path: string, init: RequestInit): Promise<Response> {
    const reply = await call(`/rest/v1/${path}`, init, session.accessToken);
    if (reply.status === 401) throw new AuthError('The sign-in has expired.');
    if (!reply.ok) throw failed(reply.status);
    return reply;
  }

  return {
    signIn: (email, password) => token('password', { email, password }),
    refresh: (session) => token('refresh_token', { refresh_token: session.refreshToken }),
    async pull(session, table, after, limit) {
      const reply = await rest(session, `${table}?select=key,data,seq&seq=gt.${after}&order=seq.asc&limit=${limit}`, { method: 'GET' });
      const rows: unknown = await reply.json();
      if (!Array.isArray(rows)) throw new Error('Unexpected reply.');
      return rows as RemoteRow[];
    },
    async insert(session, table, rows) {
      const reply = await rest(session, `${table}?on_conflict=user_id,key&select=key,seq`, {
        method: 'POST',
        headers: { prefer: 'resolution=ignore-duplicates,return=representation' },
        body: JSON.stringify(rows.map(({ key, data }) => ({ key, data }))),
      });
      const added: unknown = await reply.json();
      if (!Array.isArray(added)) throw new Error('Unexpected reply.');
      return added as Pick<RemoteRow, 'key' | 'seq'>[];
    },
    async update(session, table, { key, data }, seq) {
      // The filters make this change nothing if another device has written the row since.
      const reply = await rest(session, `${table}?key=eq.${encodeURIComponent(key)}&seq=eq.${seq}&select=seq`, {
        method: 'PATCH',
        headers: { prefer: 'return=representation' },
        body: JSON.stringify({ data }),
      });
      const changed: unknown = await reply.json();
      if (!Array.isArray(changed)) throw new Error('Unexpected reply.');
      return (changed as { seq: number }[])[0]?.seq ?? null;
    },
  };
}
