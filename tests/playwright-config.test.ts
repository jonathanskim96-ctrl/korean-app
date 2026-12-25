import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => { vi.unstubAllEnvs(); });

async function load(port: string) {
  vi.stubEnv('PW_PORT', port);
  vi.resetModules();
  return (await import('../playwright.config')).default;
}

test('browser tests use port 5318 unless PW_PORT says otherwise', async () => {
  expect((await load('')).use?.baseURL).toBe('http://localhost:5318');
  const other = await load('5328');
  expect(other.use?.baseURL).toBe('http://localhost:5328');
  expect(other.webServer).toMatchObject({ command: 'npx vite --port 5328 --strictPort', url: 'http://localhost:5328' });
});

test("browser tests refuse the real app's port", async () => {
  await expect(load('5317')).rejects.toThrow('5317');
});
