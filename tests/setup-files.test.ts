/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TABLES } from '../src/sync/tables';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
/** The statements, without comments. */
const sql = read('supabase/schema.sql').replace(/--.*$/gm, '').toLowerCase();
const names = [...sql.matchAll(/create table public\.(\w+)/g)].map((m) => m[1]!);
const addOnly = ['reviews', 'rewards'];

describe('the database script', () => {
  it('has a table for every store, and no others', () => {
    expect([...names].sort()).toEqual(Object.values(TABLES).map((t) => t.table).sort());
    for (const t of Object.values(TABLES)) expect(t.addOnly, t.table).toBe(addOnly.includes(t.table));
    expect(sql.match(/create table/g)).toHaveLength(names.length);
  });

  it('turns on row-level security, limited to the signed-in user, on every table', () => {
    for (const t of names) {
      expect(sql, t).toContain(`alter table public.${t} enable row level security;`);
      expect(sql, t).toContain(`revoke all on public.${t} from anon, authenticated;`);
      const policies = [...sql.matchAll(new RegExp(`create policy \\w+ on public\\.${t} for (\\w+) to (\\w+)\\s+([^;]+);`, 'g'))];
      expect(policies.map((p) => p[1]), t).toEqual(addOnly.includes(t) ? ['select', 'insert'] : ['select', 'insert', 'update']);
      for (const p of policies) {
        expect(p[2]).toBe('authenticated');
        expect(p[3]).toContain('user_id = (select auth.uid())');
      }
      expect(sql, t).toContain(`before insert or update on public.${t}\n`);
    }
  });

  it('lets nothing be deleted, and reviews and rewards only be added to', () => {
    const grants = [...sql.matchAll(/grant ([^;]+?) on (?:sequence )?public\.(\w+) to (\w+);/g)].map((m) => [m[2], m[1], m[3]]);
    expect(sql.match(/\bgrant\b/g)).toHaveLength(grants.length);
    expect(grants).toEqual([
      ['sync_seq', 'usage', 'authenticated'],
      ...names.map((t) => [t, addOnly.includes(t) ? 'select, insert' : 'select, insert, update', 'authenticated']),
    ]);
    expect(sql).not.toMatch(/\b(delete|truncate|drop|disable)\b/);
  });

  it('lets nobody call the trigger function directly', () => {
    expect(sql).toContain('revoke execute on function public.set_sync_seq() from public, anon, authenticated;');
  });

  it('runs all or nothing, and never adopts a table that already exists', () => {
    expect(sql.trim().startsWith('begin;')).toBe(true);
    expect(sql.trim().endsWith('commit;')).toBe(true);
    expect(sql).not.toContain('if not exists');
    expect(sql).not.toContain('or replace');
  });
});

describe('the publishing workflow', () => {
  const workflow = read('.github/workflows/pages.yml');

  it('runs on main and by hand, and builds with the two repository variables', () => {
    expect(workflow).toContain('branches: [main]');
    expect(workflow).toContain('workflow_dispatch:');
    for (const step of ['npm ci', 'npm test', 'npm run build', 'path: dist', 'actions/deploy-pages@']) expect(workflow).toContain(step);
    for (const name of ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY']) expect(workflow).toContain(`${name}: \${{ vars.${name} }}`);
    expect(workflow).toContain('contents: read');
    expect(workflow).not.toContain('contents: write');
  });

  it('publishes the new course', () => {
    expect(workflow).not.toContain('VITE_COURSE');
  });

  it('uses the current action releases', () => {
    expect([...workflow.matchAll(/uses: (\S+)/g)].map((m) => m[1])).toEqual([
      'actions/checkout@v7', 'actions/setup-node@v7', 'actions/upload-pages-artifact@v5', 'actions/deploy-pages@v5',
    ]);
  });

  it('holds no key or secret', () => {
    expect(workflow).not.toMatch(/secrets\.|sb_publishable_\w|sb_secret_|service_role:|eyJ[\w-]{10}|supabase\.co/);
  });

  it('has a blank example file', () => {
    expect(read('.env.example').split('\n').filter((l) => l && !l.startsWith('#'))).toEqual(['VITE_SUPABASE_URL=', 'VITE_SUPABASE_ANON_KEY=']);
  });
});
