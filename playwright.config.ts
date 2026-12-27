import { defineConfig } from '@playwright/test';

// The old course's tests need the old course, in the dev server and in the builds they make. The new
// course's tests switch it on themselves.
process.env.VITE_COURSE = 'old';

// A separate port and a fresh browser profile, so real progress is never touched.
const exe = process.env.PW_CHROME;
// Set PW_PORT to run two checkouts at once. 5317 is the real app, so it is refused.
const port = Number(process.env.PW_PORT || 5318);
if (port === 5317) throw new Error('PW_PORT must not be 5317, the port of the real app.');
const url = `http://localhost:${port}`;

export default defineConfig({
  testDir: 'tests',
  testMatch: '*.spec.ts',
  workers: 1,
  timeout: 90_000,
  use: {
    baseURL: url,
    viewport: { width: 360, height: 740 },
    ...(exe ? { launchOptions: { executablePath: exe } } : { channel: 'chrome' }),
  },
  webServer: {
    command: `npx vite --port ${port} --strictPort`, url, reuseExistingServer: false,
    // Sync stays off in these tests, whatever .env.local says.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: '' },
  },
});
