import type { AppDb } from './db';
import { dayKey } from './dates';

export function downloadJson(name: string, data: unknown): void {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export const exportName = (now: Date) => `korean-app-export-${dayKey(now)}.json`;

/** Download everything as a UTF-8 JSON file, and remember the day. */
export async function exportData(db: AppDb, now: Date): Promise<string> {
  const day = dayKey(now);
  const data = { exportedAt: now.toISOString(), ...(await db.exportAll()) };
  const name = exportName(now);
  downloadJson(name, data);
  // The file is already downloaded, so a failure here only leaves the old date.
  await db.putSetting('lastExport', day).catch((error: unknown) => console.error(error));
  return name;
}
