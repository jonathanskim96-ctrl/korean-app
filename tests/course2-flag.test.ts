import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { databaseName, LETTER_PRACTICE, NEW_COURSE, readFlags, syncConfig } from '../src/course2/flag';
import { DB_NAME, openAppDb } from '../src/db';
import { loadItems } from '../src/ui';
import { FIXTURE_CURRICULUM } from './course2-fixture';
import { FIXTURE_UNITS } from './unit-fixture';

/** What is shipped: the new course, and no letter practice. */
const SHIPPED = { course: true, fixture: false, practice: false, override: false };
const CONFIG = { url: 'https://example.invalid', key: 'sb_publishable_test' };
const OVERRIDES = ['?course=new', '?course=fixture', '?practice=1', '?course=fixture&practice=1'];

afterEach(() => { vi.unstubAllEnvs(); });

describe('the switches', () => {
  it('ship with the new course on and letter practice off, with no override', () => {
    expect([NEW_COURSE, LETTER_PRACTICE]).toEqual([true, false]);
    for (const search of ['', '?today=2026-01-01', '?content=fixture', '?decks=fixture']) {
      expect(readFlags(search), search).toEqual(SHIPPED);
    }
  });

  it('build the old course only when VITE_COURSE says old', async () => {
    for (const [value, on] of [['old', false], ['new', true], ['', true]] as const) {
      vi.stubEnv('VITE_COURSE', value);
      vi.resetModules();
      expect((await import('../src/course2/flag')).NEW_COURSE, value).toBe(on);
    }
  });

  it('can be overridden in dev builds', () => {
    expect(readFlags('?course=new')).toEqual({ ...SHIPPED, override: true });
    expect(readFlags('?course=fixture')).toEqual({ ...SHIPPED, fixture: true, override: true });
    expect(readFlags('?practice=1')).toEqual({ ...SHIPPED, practice: true, override: true });
  });

  it('count any course or practice setting as an override, even a mistyped one', () => {
    for (const search of ['?course=nwe', '?course=', '?practice=0', '?practice']) {
      expect(readFlags(search), search).toEqual({ ...SHIPPED, override: true });
    }
  });

  it('give every override its own database, and nothing else one', () => {
    expect(DB_NAME).toBe('korean-app');
    for (const search of [...OVERRIDES, '?course=nwe']) {
      expect(databaseName(readFlags(search)), search).toBe('korean-app-test');
      expect(databaseName(readFlags(search, false)), search).toBe(DB_NAME);
    }
    expect(databaseName(readFlags(''))).toBe(DB_NAME);
    vi.stubEnv('DEV', false);
    expect(databaseName({ ...SHIPPED, override: true })).toBe(DB_NAME);
  });

  it('cannot be overridden in a production build, whatever is passed', () => {
    for (const search of OVERRIDES) expect(readFlags(search, false), search).toEqual(SHIPPED);
    vi.stubEnv('DEV', false);
    for (const search of OVERRIDES) {
      expect(readFlags(search), search).toEqual(SHIPPED);
      expect(readFlags(search, true), search).toEqual(SHIPPED);
    }
  });

  it('turn sync off under any override, and leave it alone otherwise', () => {
    for (const search of OVERRIDES) expect(syncConfig(readFlags(search), () => CONFIG), search).toBeNull();
    expect(syncConfig(readFlags(''), () => CONFIG)).toEqual(CONFIG);
    expect(syncConfig(readFlags(''), () => null)).toBeNull();
  });
});

describe('the items', () => {
  it('are the old ones while the new course is off', async () => {
    const db = await openAppDb('course2-flag-off');
    const without = await loadItems({ db, units: FIXTURE_UNITS });
    const off = await loadItems({ db, units: FIXTURE_UNITS, course: null });
    expect(off.all).toEqual(without.all);
    expect(off.byId.has('p001')).toBe(true);
    db.close();
  });

  it('are the new course and Fix list cards while it is on', async () => {
    const db = await openAppDb('course2-flag-on');
    const old = (await loadItems({ db, units: [] })).byId.get('p001')!;
    await db.putItem({ id: 'fix-1', phrase: { ...old, id: 'fix-1', group: 0 } });
    await db.putItem({ id: 'kw-1-001', hidden: true });
    const items = await loadItems({ db, units: FIXTURE_UNITS, course: FIXTURE_CURRICULUM });
    expect(items.all.map((p) => p.id)).toEqual([...FIXTURE_CURRICULUM.items.map((i) => i.id), 'fix-1']);
    expect(items.byId.get('kw-1-001')).toMatchObject({ korean: '아이', cue: 'child', style: 'N', group: 1 });
    expect(items.hidden.has('kw-1-001')).toBe(true);
    db.close();
  });
});
