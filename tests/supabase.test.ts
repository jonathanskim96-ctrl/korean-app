import { describe, expect, it } from 'vitest';
import { AuthError, type Session } from '../src/sync/adapter';
import { supabaseAdapter } from '../src/sync/supabase';

const config = { url: 'https://example.invalid', key: 'sb_publishable_test' };
const session: Session = { accessToken: 'access', refreshToken: 'refresh', expiresAt: 0, account: 'id', email: 'e' };

/** A stand-in for fetch that records every request and answers from a list. */
function fake(...replies: [number, unknown?][]) {
  const calls: { url: URL; init: RequestInit; headers: Record<string, string>; body: any }[] = [];
  const send = (async (url: string, init: RequestInit) => {
    calls.push({ url: new URL(url), init, headers: init.headers as Record<string, string>, body: init.body ? JSON.parse(init.body as string) : undefined });
    const [status, body] = replies.shift() ?? [200, []];
    return new Response(body === undefined ? null : JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { calls, adapter: supabaseAdapter(config, send) };
}
const token = { access_token: 'a2', refresh_token: 'r2', expires_in: 3600, user: { id: 'u1', email: 'learner@example.invalid' } };

describe('the Supabase adapter', () => {
  it('sends every request to the configured host, with the public key, and never deletes', async () => {
    const { calls, adapter } = fake([200, token], [200, token], [200, []], [201, []], [200, []]);
    await adapter.signIn('learner@example.invalid', 'secret');
    await adapter.refresh(session);
    await adapter.pull(session, 'cards', 5, 1000);
    await adapter.insert(session, 'cards', [{ key: 'p001', data: { a: 1 } }]);
    await adapter.update(session, 'cards', { key: 'p001', data: { a: 2 } }, 4);
    expect(calls.map((c) => c.url.origin)).toEqual(Array(5).fill(config.url));
    expect(calls.map((c) => c.init.method)).toEqual(['POST', 'POST', 'GET', 'POST', 'PATCH']);
    expect(calls.every((c) => c.headers.apikey === config.key && c.init.redirect === 'error')).toBe(true);
  });

  it('signs in and refreshes', async () => {
    const { calls, adapter } = fake([200, token], [200, token]);
    const made = await adapter.signIn('learner@example.invalid', 'pw');
    expect(made).toMatchObject({ accessToken: 'a2', refreshToken: 'r2', account: 'u1', email: 'learner@example.invalid' });
    expect(made.expiresAt).toBeGreaterThan(Date.now() + 3_000_000);
    await adapter.refresh(made);
    expect(calls[0]!.url.pathname + calls[0]!.url.search).toBe('/auth/v1/token?grant_type=password');
    expect(calls[0]!.body).toEqual({ email: 'learner@example.invalid', password: 'pw' });
    expect(calls[0]!.headers.authorization).toBeUndefined();
    expect(calls[1]!.url.search).toBe('?grant_type=refresh_token');
    expect(calls[1]!.body).toEqual({ refresh_token: 'r2' });
  });

  it('pulls after a number, lowest first', async () => {
    const row = { key: 'p001', data: {}, seq: 8 };
    const { calls, adapter } = fake([200, [row]]);
    expect(await adapter.pull(session, 'cards', 7, 1000)).toEqual([row]);
    expect(calls[0]!.url.pathname).toBe('/rest/v1/cards');
    expect(Object.fromEntries(calls[0]!.url.searchParams)).toEqual({ select: 'key,data,seq', 'seq': 'gt.7', order: 'seq.asc', limit: '1000' });
    expect(calls[0]!.headers.authorization).toBe('Bearer access');
  });

  it('inserts without replacing anything, and says which rows went in', async () => {
    const { calls, adapter } = fake([201, [{ key: 'k', seq: 9 }]]);
    expect(await adapter.insert(session, 'cards', [{ key: 'k', data: { a: 1 } }, { key: 'l', data: {} }])).toEqual([{ key: 'k', seq: 9 }]);
    expect(Object.fromEntries(calls[0]!.url.searchParams)).toEqual({ on_conflict: 'user_id,key', select: 'key,seq' });
    expect(calls[0]!.headers.prefer).toBe('resolution=ignore-duplicates,return=representation');
    expect(calls[0]!.body).toEqual([{ key: 'k', data: { a: 1 } }, { key: 'l', data: {} }]);
  });

  it('updates a row only if it still has the number last seen', async () => {
    const { calls, adapter } = fake([200, [{ seq: 12 }]], [200, []]);
    const row = { key: 'v1:r:2027-01-01T00:00:00.000Z:a&b=c', data: { a: 1 } };
    expect(await adapter.update(session, 'cards', row, 7)).toBe(12);
    expect(await adapter.update(session, 'cards', row, 7)).toBeNull();
    expect(calls[0]!.init.method).toBe('PATCH');
    expect(Object.fromEntries(calls[0]!.url.searchParams)).toEqual({ key: `eq.${row.key}`, seq: 'eq.7', select: 'seq' });
    expect(calls[0]!.headers.prefer).toBe('return=representation');
    expect(calls[0]!.body).toEqual({ data: { a: 1 } });
  });

  it('tells a refused sign-in apart from a passing failure', async () => {
    const { adapter } = fake([400, {}], [401, {}], [500, {}], [429, {}], [403, {}], [200, {}]);
    await expect(adapter.refresh(session)).rejects.toBeInstanceOf(AuthError);
    await expect(adapter.pull(session, 'cards', 0, 10)).rejects.toBeInstanceOf(AuthError);
    for (const failing of [adapter.refresh(session), adapter.signIn('e', 'p'), adapter.pull(session, 'cards', 0, 10), adapter.refresh(session)]) {
      const error = await failing.catch((e: unknown) => e);
      expect(error).toBeInstanceOf(Error);
      expect(error).not.toBeInstanceOf(AuthError);
    }
  });
});
