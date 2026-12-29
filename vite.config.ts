import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { loadEnv, type Plugin } from 'vite';
import { configDefaults, defineConfig } from 'vitest/config';
import { settingsProblem } from './src/sync/key.ts';

const sha256 = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
// Put in the address of the list of clips, so a changed list has a new address. Empty if there is no list.
const list = new URL('public/audio/manifest.json', import.meta.url);
const listVersion = existsSync(list) ? sha256(readFileSync(list)).slice(0, 16) : '';

/** Writes dist/sw.js: src/sw.js plus each built file's SHA-256 and a version made from them. Audio clips aren't among them. */
function serviceWorker(): Plugin {
  let root = '';
  let outDir = '';
  return {
    name: 'korean-app-service-worker',
    apply: 'build',
    configResolved(config) {
      root = config.root;
      outDir = resolve(root, config.build.outDir);
    },
    writeBundle: {
      order: 'post',
      sequential: true,
      handler() {
        const files = readdirSync(outDir, { recursive: true, withFileTypes: true })
          .filter((entry) => entry.isFile())
          .map((entry) => relative(outDir, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
          .filter((file) => file !== 'sw.js' && !/^audio\/.*\.mp3$/.test(file))
          .sort();
        const source = readFileSync(join(root, 'src/sw.js'), 'utf8');
        const entries = files.map((file) => [file, sha256(readFileSync(join(outDir, file)))] as [string, string]);
        // The app asks for the list of clips by this address. Pages that are still open ask by the plain one.
        const built = entries.find(([file]) => file === 'audio/manifest.json');
        if (built) entries.push([`${built[0]}?v=${listVersion}`, built[1]]);
        const hashes = JSON.stringify(Object.fromEntries(entries));
        writeFileSync(join(outDir, 'sw.js'), source
          .replace('__VERSION__', sha256(source + hashes).slice(0, 16))
          .replace('__FILES__', hashes));
      },
    },
  };
}

export default defineConfig(({ mode }) => {
  // Vite copies these values into the app's files, so a wrong one must stop the build.
  const env = loadEnv(mode, '.', 'VITE_');
  const problem = settingsProblem(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  if (problem) throw new Error(problem);
  return {
  base: './', // works at the root and under /repo-name/
  define: { __AUDIO_LIST__: JSON.stringify(listVersion) },
  plugins: [serviceWorker()],
  server: { host: 'localhost', port: 5317, strictPort: true },
  preview: { host: 'localhost', port: 5317, strictPort: true },
  // *.spec.ts files are browser tests, run by Playwright.
  // The default of 5 seconds is too short for the longer tests on a slow or busy computer.
  test: { exclude: [...configDefaults.exclude, '**/*.spec.ts'], testTimeout: 60_000, hookTimeout: 60_000 },
  };
});
