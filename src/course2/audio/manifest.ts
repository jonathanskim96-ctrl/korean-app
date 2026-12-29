/**
 * The shape of public/audio/manifest.json, written by the generation script and read by the player and the
 * offline download. Also the ids of "This sounds off" flags.
 */

export interface Clip {
  /** Relative to the audio folder, for example "s1/0a1b2c.wav". Letters, digits, "_", "-", ".", and "/". */
  file: string;
  voice: string; // the generator's voice name
  sha256: string; // of the file
  checks?: unknown; // the automatic check results. The player doesn't read them.
}

export interface Manifest {
  version: 1;
  note?: string; // for example "Not checked by a fluent speaker."
  /**
   * Keyed by clipKey(text). Only clips that passed the checks are listed. Ear-training texts have two, in
   * different voices, and other texts have one.
   */
  clips: Record<string, Clip[]>;
}

/** The folder that holds the manifest and the clips, relative to the page. */
export const AUDIO_DIR = `${import.meta.env.BASE_URL}audio/`;
// The version keeps an older service worker, which matches by exact address, from answering with its old list.
declare const __AUDIO_LIST__: string;
export const MANIFEST_URL = `${AUDIO_DIR}manifest.json?v=${__AUDIO_LIST__}`;

/** How a text is written as a key: composed Hangul (NFC), with no spaces at either end. */
export const clipKey = (text: string): string => text.normalize('NFC').trim();

const safeFile = (file: unknown): file is string =>
  typeof file === 'string' && /^[\w-][\w./-]*$/.test(file) && !file.includes('..');

/** The usable clips. Anything damaged is left out, and a damaged manifest has none. */
export function parseManifest(value: unknown): Map<string, Clip[]> {
  const out = new Map<string, Clip[]>();
  const { version, clips } = (value ?? {}) as Partial<Manifest>;
  if (version !== 1 || !clips || typeof clips !== 'object') return out;
  for (const [text, list] of Object.entries(clips)) {
    if (!Array.isArray(list)) continue;
    const good = list.filter((clip) => safeFile(clip?.file));
    if (good.length) out.set(clipKey(text), good);
  }
  return out;
}

/** FNV-1a, 64 bits. It only has to tell the course's texts apart, and to be done at once. */
function hash(text: string): string {
  let h = 0xcbf29ce484222325n;
  for (const byte of new TextEncoder().encode(text)) h = BigInt.asUintN(64, (h ^ BigInt(byte)) * 0x100000001b3n);
  return h.toString(16).padStart(16, '0');
}

/**
 * The id of the items row that hides one source of one text. A flag is an ordinary row, `{id, hidden: true,
 * hiddenAt}`, so it is saved, synced, exported, and shown again like any hidden item.
 */
export const audioFlagId = (source: 'clip' | 'device', text: string): string =>
  `audio:${source}:${hash(clipKey(text))}`;
