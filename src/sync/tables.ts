import type { Store } from '../db';

/**
 * The server table for each store. A new store in db.ts fails type check until it is listed here, and
 * it also needs a table in supabase/schema.sql. `addOnly` rows are inserted once and never updated.
 */
export const TABLES: Record<Store, { table: string; addOnly: boolean }> = {
  items: { table: 'items', addOnly: false },
  cards: { table: 'cards', addOnly: false },
  reviews: { table: 'reviews', addOnly: true },
  lessons: { table: 'lessons', addOnly: false },
  talks: { table: 'talks', addOnly: false },
  fixes: { table: 'fixes', addOnly: false },
  asks: { table: 'asks', addOnly: false },
  settings: { table: 'settings', addOnly: false },
  checkState: { table: 'check_state', addOnly: false },
  progress: { table: 'progress', addOnly: false },
  // Money rows are only ever added. A device keeps its own row even if the server's differs.
  rewards: { table: 'rewards', addOnly: true },
};
