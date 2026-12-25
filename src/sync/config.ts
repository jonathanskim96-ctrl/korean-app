import { isPublicKey } from './key';

export interface SyncConfig { url: string; key: string }

/** Null means sync is off: nothing about it is shown, and nothing is sent. */
export function readConfig(
  url: string | undefined = import.meta.env.VITE_SUPABASE_URL,
  key: string | undefined = import.meta.env.VITE_SUPABASE_ANON_KEY,
): SyncConfig | null {
  const address = url?.trim();
  const publicKey = key?.trim();
  if (!address || !publicKey || !isPublicKey(publicKey)) return null;
  try {
    const parsed = new URL(address);
    return parsed.protocol === 'https:' ? { url: parsed.origin, key: publicKey } : null;
  } catch {
    return null;
  }
}
