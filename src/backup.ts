import { openDB } from 'idb';
import { stable, type Data } from './merge';

/** Safety copies live in their own database. They are only ever added. */
export interface SafetyCopy { takenAt: string; schemaVersion: number; stores: Data; build?: number }

/**
 * Each release with a new number here copies the data once when it first opens it.
 * Raise it only when a release changes how saved data is written.
 */
export const SAFETY_BUILD = 3;

export class SafetyCopyError extends Error {
  constructor(cause: unknown) {
    super("Couldn't make a safety copy.", { cause });
    this.name = 'SafetyCopyError';
  }
}

const open = (name: string) => openDB(name, 1, {
  upgrade(d) { d.createObjectStore('copies', { autoIncrement: true }); },
});

export const hasData = (stores: Data) => Object.values(stores).some((rows) => rows.length > 0);

/** Save a full snapshot and read it back. Throws SafetyCopyError if either fails. */
export async function saveSafetyCopy(name: string, copy: SafetyCopy): Promise<void> {
  try {
    const db = await open(name);
    try {
      const key = await db.add('copies', copy);
      if (stable(await db.get('copies', key)) !== stable(copy)) throw new Error('The copy does not read back.');
    } finally {
      db.close();
    }
  } catch (error) {
    throw new SafetyCopyError(error);
  }
}

/** Counts, without reading any copy. Throws SafetyCopyError if the copies can't be opened. */
export async function hasSafetyCopy(name: string): Promise<boolean> {
  try {
    const db = await open(name);
    try {
      return (await db.count('copies')) > 0;
    } finally {
      db.close();
    }
  } catch (error) {
    throw new SafetyCopyError(error);
  }
}

/** Throws SafetyCopyError if the copies can't be read. */
export async function lastSafetyCopy(name: string): Promise<SafetyCopy | undefined> {
  try {
    const db = await open(name);
    try {
      const cursor = await db.transaction('copies').store.openCursor(null, 'prev');
      return cursor?.value as SafetyCopy | undefined;
    } finally {
      db.close();
    }
  } catch (error) {
    throw new SafetyCopyError(error);
  }
}
