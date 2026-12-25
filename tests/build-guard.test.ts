import { afterEach, describe, expect, it, vi } from 'vitest';
import config from '../vite.config';

const jwt = (role: string) => `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ role })).replace(/=+$/, '')}.sig`;
/** Run the real build configuration with these two settings. */
function build(url: string, key: string) {
  vi.stubEnv('VITE_SUPABASE_URL', url);
  vi.stubEnv('VITE_SUPABASE_ANON_KEY', key);
  return () => (config as (env: { mode: string; command: 'build' }) => unknown)({ mode: 'production', command: 'build' });
}
const HOST = 'https://example.invalid';

afterEach(() => { vi.unstubAllEnvs(); });

describe('the build guard', () => {
  it('allows both blank, or an https address with a public key', () => {
    for (const [url, key] of [['', ''], [HOST, 'sb_publishable_x'], [`${HOST}/`, jwt('anon')], [HOST, ''], ['', 'sb_publishable_x']]) {
      expect(build(url!, key!), `${url} ${key}`).not.toThrow();
    }
  });

  it('stops on anything else in the address', () => {
    for (const url of [
      'sb_publishable_x', jwt('anon'), 'sb_secret_x', jwt('service_role'), 'http://example.invalid', 'example.invalid',
      `${HOST}/sb_publishable_x`, `${HOST}/?apikey=${jwt('anon')}`, 'https://user:pass@example.invalid', `${HOST} sb_secret_x`,
    ]) expect(build(url, 'sb_publishable_x'), url).toThrow(/VITE_SUPABASE_URL/);
  });

  it('stops on a secret in either setting, without repeating it', () => {
    for (const secret of ['sb_secret_abc123', jwt('service_role')]) {
      for (const pair of [[secret, ''], ['', secret], [HOST, `sb_publishable_x ${secret}`]]) {
        let message = '';
        try { build(pair[0]!, pair[1]!)(); } catch (error) { message = (error as Error).message; }
        expect(message).toMatch(/VITE_SUPABASE_/);
        expect(message).not.toContain(secret);
      }
    }
  });
});
