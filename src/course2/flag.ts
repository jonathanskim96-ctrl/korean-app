import { DB_NAME } from '../db';
import { readConfig, type SyncConfig } from '../sync/config';

/**
 * The switches. The new course is on; VITE_COURSE=old builds the old one, which the old course's browser
 * tests need. The publishing workflow never sets it. Letter practice is a separate, approved step.
 */
export const NEW_COURSE: boolean = import.meta.env.VITE_COURSE !== 'old';
export const LETTER_PRACTICE: boolean = false;

export interface Flags {
  course: boolean;
  fixture: boolean; // the course is the made-up one from the tests
  practice: boolean;
  override: boolean; // the address names a switch, so sync is off and a separate database is used
}

const shipped = (): Flags => ({ course: NEW_COURSE, fixture: false, practice: LETTER_PRACTICE, override: false });

/**
 * ?course=new, ?course=fixture, and ?practice=1 switch things on, in dev and test builds only. Any ?course=
 * or ?practice= counts as an override, so a mistyped one can't reach the real data.
 */
export function readFlags(search: string, dev: boolean = import.meta.env.DEV): Flags {
  // The first test is fixed when the app is built, so a production build has no code that reads the address.
  if (!import.meta.env.DEV || !dev) return shipped();
  const params = new URLSearchParams(search);
  const course = params.get('course');
  const fixture = course === 'fixture';
  const newCourse = fixture || course === 'new';
  const practice = params.get('practice') === '1';
  return {
    course: NEW_COURSE || newCourse,
    fixture,
    practice: LETTER_PRACTICE || practice,
    override: params.has('course') || params.has('practice'),
  };
}

export const TEST_DB_NAME = 'korean-app-test';

/**
 * An override has its own database. The safety copies, their marker, and the sync state are all named after
 * it, so the real ones are never read or written.
 */
export const databaseName = (flags: Flags): string =>
  import.meta.env.DEV && flags.override ? TEST_DB_NAME : DB_NAME;

/** Sync is off under any override, so test data can't reach the real account. */
export const syncConfig = (flags: Flags, read: () => SyncConfig | null = readConfig): SyncConfig | null =>
  flags.override ? null : read();
