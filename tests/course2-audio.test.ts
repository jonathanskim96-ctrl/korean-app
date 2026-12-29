/// <reference types="node" />
import 'fake-indexeddb/auto';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { audioFlagId, clipKey, parseManifest } from '../src/course2/audio/manifest';
import { createPlayer, WAIT } from '../src/course2/audio/player';
import type { Audio } from '../src/course2/audio/types';
import { openAppDb, type AppDb } from '../src/db';
import { createVoice } from '../src/voice';

/** A made-up browser: speech, clips, and the manifest. Nothing is heard and nothing goes online. */

const KO = { name: 'a', lang: 'ko-KR', localService: true };
const KO2 = { name: 'b', lang: 'ko_KR', localService: true };
const ONLINE = { name: 'net', lang: 'ko-KR', localService: false };

class Utterance {
  voice: typeof KO | null = null;
  lang = '';
  onstart?: () => void;
  onboundary?: () => void;
  onend?: () => void;
  onerror?: (e: { error: string }) => void;
  constructor(public text: string) {}
}

/** What the engine does with an utterance, and a clip element with its file. */
let engine: (u: Utterance) => void;
let media: (a: Clip) => Promise<void> | void;
let voices: (typeof KO)[];
let changed: (() => void)[];
let spoken: Utterance[];
let played: string[];
let manifest: () => Promise<Response>;
let cancels: number;

class Clip {
  src = '';
  duration = 1;
  currentTime = 0;
  paused = false;
  onplaying: (() => void) | null = null;
  ontimeupdate: (() => void) | null = null;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  play() {
    played.push(this.src.split('audio/')[1]!);
    return Promise.resolve(media(this));
  }
  pause() { this.paused = true; }
}

const says = (u: Utterance) => { setTimeout(() => u.onstart?.(), 10); setTimeout(() => u.onend?.(), 500); };
const plays = (a: Clip) => { setTimeout(() => a.onplaying?.(), 10); setTimeout(() => a.onended?.(), 500); };
const listed = (clips: unknown) => async () => new Response(JSON.stringify({ version: 1, clips }));
const clip = (file: string) => ({ file, voice: 'v', sha256: '0' });

let db: AppDb;
let count = 0;

beforeEach(async () => {
  db = await openAppDb(`audio-${count++}`);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  [engine, media, voices, changed, spoken, played, cancels] = [says, plays, [KO], [], [], [], 0];
  manifest = listed({});
  const synth = {
    getVoices: () => voices,
    speak: (u: Utterance) => { spoken.push(u); engine(u); },
    cancel: () => { cancels += 1; },
    addEventListener: (_: string, listener: () => void) => { changed.push(listener); },
  };
  vi.stubGlobal('window', { speechSynthesis: synth, Audio: Clip });
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('fetch', () => manifest());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  db.close();
});

/** Waits in real time for the database and microtasks, moving the fake clock along, until the promise ends. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  let over = false;
  void promise.finally(() => { over = true; }).catch(() => {});
  for (let i = 0; i < 2000 && !over; i++) {
    await new Promise((r) => setImmediate(r));
    await vi.advanceTimersByTimeAsync(100);
  }
  expect(over, 'resolves').toBe(true);
  return promise;
}
const tick = async () => {
  for (let i = 0; i < 30; i++) await new Promise((r) => setImmediate(r));
};
/** A player that has had time to read the manifest. */
const player = async () => {
  const audio = await settle(createPlayer({ db, voice: createVoice() }));
  await tick();
  return audio;
};
const play = (audio: Audio, text = '가') => settle(audio.play(text));

describe('manifest', () => {
  it('keeps the good clips, and a damaged manifest has none', () => {
    const got = parseManifest({ version: 1, clips: {
      ' 가 ': [clip('s1/a.wav'), clip('../x.wav'), clip('https://x/a.wav'), clip('/a.wav'), null, {}], 나: 'no',
    } });
    expect([...got]).toEqual([['가', [clip('s1/a.wav')]]]);
    for (const bad of [null, 'x', {}, { version: 2, clips: { 가: [clip('a.wav')] } }, { version: 1, clips: null }]) {
      expect(parseManifest(bad).size).toBe(0);
    }
  });
  it('keys and flag ids ignore how Hangul is composed', () => {
    expect(clipKey(' 가'.normalize('NFD'))).toBe('가');
    expect(audioFlagId('clip', '가'.normalize('NFD'))).toBe(audioFlagId('clip', '가'));
    expect(audioFlagId('clip', '가')).toMatch(/^audio:clip:[0-9a-f]{16}$/);
    expect(audioFlagId('clip', '가')).not.toBe(audioFlagId('clip', '나'));
    expect(audioFlagId('device', '가')).not.toBe(audioFlagId('clip', '가'));
  });
  it('is asked for by an address made from the list itself', async () => {
    const asked: string[] = [];
    vi.stubGlobal('fetch', (url: string) => { asked.push(url); return manifest(); });
    await player();
    const file = readFileSync(new URL('../public/audio/manifest.json', import.meta.url));
    const version = createHash('sha256').update(file).digest('hex').slice(0, 16);
    expect(asked).toEqual([expect.stringMatching(new RegExp(`audio/manifest\\.json\\?v=${version}$`))]);
  });
  it('a missing or damaged file leaves the device voice, and is asked for again', async () => {
    for (const bad of [
      async () => new Response('', { status: 404 }), async () => new Response('<html>'),
      () => Promise.reject(new Error('offline')), () => new Promise<Response>(() => {}),
    ]) {
      manifest = bad;
      const audio = await player();
      expect(audio.source('가')).toBe('device');
      expect(await play(audio)).toBe('device');
    }
    voices = [];
    manifest = () => Promise.reject(new Error('offline'));
    const audio = await player();
    manifest = listed({ 가: [clip('a.wav')] });
    expect(await play(audio)).toBe('clip');
  });
  it('neither app start nor a tap waits for it while there is a voice', async () => {
    for (const slow of [() => new Promise<Response>(() => {}), listed({})]) {
      manifest = slow;
      spoken = [];
      // The fake clock is not moved, so anything that waited on a timer would not get here.
      const audio = await createPlayer({ db, voice: createVoice() });
      void audio.play('가');
      await tick();
      expect(spoken).toHaveLength(1);
      audio.stop();
    }
  });
  it('a stalled request is dropped, and a later tap asks again', async () => {
    let asked = 0;
    voices = [];
    vi.stubGlobal('fetch', (_url: string, { signal }: { signal: AbortSignal }) => {
      asked += 1;
      if (asked > 1) return listed({ 가: [clip('a.wav')] })();
      return new Promise<Response>((_, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
    });
    const audio = await player();
    await vi.advanceTimersByTimeAsync(WAIT.manifest);
    await tick();
    expect(await play(audio)).toBe('clip');
    expect(asked).toBe(2);
  });
});

describe('clips', () => {
  beforeEach(() => { manifest = listed({ 가: [clip('a.wav')] }); });

  it('plays the clip, with no voice needed', async () => {
    voices = [];
    const audio = await player();
    expect(audio.source('가')).toBe('clip');
    expect(await play(audio)).toBe('clip');
    expect(played).toEqual(['a.wav']);
    expect(spoken).toEqual([]);
  });

  const failures: [string, (a: Clip) => Promise<void> | void][] = [
    ['fails to load', (a) => { setTimeout(() => a.onerror?.(), 10); }],
    ['is refused', () => Promise.reject(new Error('NotAllowedError'))],
    ['never starts', () => new Promise<void>(() => {})],
    ['fails partway', (a) => { setTimeout(() => a.onplaying?.(), 10); setTimeout(() => a.onerror?.(), 200); }],
    ['stalls partway', (a) => { setTimeout(() => a.onplaying?.(), 10); }],
    ['is empty', (a) => { a.duration = 0; plays(a); }],
    ['ends without starting', (a) => { setTimeout(() => a.onended?.(), 10); }],
  ];
  it.each(failures)('falls back to the voice when the clip %s', async (_name, how) => {
    media = how;
    const audio = await player();
    expect(await play(audio)).toBe('device');
    expect(audio.source('가')).toBe('device');
  });
  it.each(failures)('with no voice, says so when the clip %s', async (_name, how) => {
    media = how;
    voices = [];
    const audio = await player();
    expect(await play(audio)).toBe('unavailable');
    expect(audio.source('가')).toBe('clip'); // it can be tried again
    media = plays;
    expect(await play(audio)).toBe('clip');
  });
  it('a long clip that keeps moving is not cut off', async () => {
    media = (a) => {
      setTimeout(() => a.onplaying?.(), 10);
      for (let i = 1; i <= 8; i++) setTimeout(() => { a.currentTime = i; a.ontimeupdate?.(); }, i * 1000);
      setTimeout(() => a.onended?.(), 8500);
    };
    expect(await play(await player())).toBe('clip');
  });
  it('two clips take turns by text, a replay keeps its voice, and the other covers a broken one', async () => {
    manifest = listed({ 가: [clip('g1.wav'), clip('g2.wav')], 나: [clip('n1.wav'), clip('n2.wav')] });
    const audio = await player();
    for (const text of ['가', '가', '나', '가']) await play(audio, text);
    expect(played).toEqual(['g1.wav', 'g1.wav', 'n2.wav', 'g1.wav']);
    played = [];
    media = (a) => { if (a.src.endsWith('n2.wav')) setTimeout(() => a.onerror?.(), 10); else plays(a); };
    expect(await play(audio, '나')).toBe('clip');
    expect(played).toEqual(['n2.wav', 'n1.wav']);
  });
});

describe('device voice', () => {
  it('uses only voices on the device, and takes turns between them', async () => {
    voices = [ONLINE];
    let audio = await player();
    expect(audio.source('가')).toBeNull();
    expect(await play(audio)).toBe('unavailable');
    expect(spoken).toEqual([]);
    voices = [ONLINE, KO, KO2];
    audio = await player();
    for (const text of ['가', '가', '나']) await play(audio, text);
    expect(spoken.map((u) => u.voice!.name)).toEqual(['a', 'a', 'b']);
  });
  it('waits for a voice that loads late', async () => {
    voices = [];
    const audio = await player();
    const result = audio.play('가');
    await tick();
    voices = [KO];
    for (const listener of changed) listener();
    expect(await settle(result)).toBe('device');
    expect(audio.source('가')).toBe('device');
  });
  it('tries the other voices when one fails, and does not try the failing one first again', async () => {
    voices = [KO, KO2];
    engine = (u) => {
      if (u.voice!.name === 'b') setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 10);
      else says(u);
    };
    const audio = await player();
    for (const text of ['가', '나', '나', '나', '나']) expect(await play(audio, text)).toBe('device');
    expect(spoken.map((u) => u.voice!.name)).toEqual(['a', 'b', 'a', 'a', 'a', 'a']);
    await play(audio, '다');
    await play(audio, '라');
    expect(spoken.slice(6).map((u) => u.voice!.name)).toEqual(['a', 'a']);
    await settle(audio.flag('나'));
    expect((await db.getItems()).map((r) => r.id)).toEqual([audioFlagId('device', '나')]);
  });
  it.each<[string, (u: Utterance) => void]>([
    ['is slow to start', (u) => { setTimeout(() => u.onstart?.(), 7000); setTimeout(() => u.onend?.(), 7500); }],
    ['ends late with no start', (u) => { setTimeout(() => u.onend?.(), 6000); }],
  ])('waits for an engine that %s', async (_name, how) => {
    engine = how;
    expect(await play(await player())).toBe('device');
  });
  it.each<[string, (u: Utterance) => void]>([
    ['starts and ends at once', (u) => { setTimeout(() => { u.onstart?.(); u.onend?.(); }, 10); }],
    ['never starts', () => {}],
    ['fails', (u) => { setTimeout(() => u.onerror?.({ error: 'synthesis-failed' }), 10); }],
    ['fails partway', (u) => { setTimeout(() => u.onstart?.(), 10); setTimeout(() => u.onerror?.({ error: 'audio-hardware' }), 50); }],
    ['ends at once', (u) => { setTimeout(() => u.onend?.(), 0); }],
    ['throws', () => { throw new Error('no'); }],
  ])('is unavailable when speech %s', async (_name, how) => {
    engine = how;
    const audio = await player();
    expect(await play(audio)).toBe('unavailable');
  });
  it('does not talk over speech that cut in before the voice began', async () => {
    voices = [KO, KO2];
    engine = (u) => { setTimeout(() => u.onerror?.({ error: 'interrupted' }), 10); };
    expect(await play(await player())).toBe('unavailable');
    expect(spoken).toHaveLength(1);
  });
  it('a flag never names a voice that did not sound', async () => {
    const audio = await player();
    await settle(audio.flag('가')); // not played yet
    engine = (u) => { setTimeout(() => { u.onstart?.(); u.onend?.(); }, 10); };
    await play(audio);
    await settle(audio.flag('가'));
    expect(await db.getItems()).toEqual([]);
  });
  it('resolves when speech starts but never reports an end', async () => {
    engine = (u) => { setTimeout(() => u.onstart?.(), 10); };
    const before = Date.now();
    expect(await play(await player())).toBe('device');
    expect(Date.now() - before).toBeLessThan(WAIT.speechEnd + WAIT.speechPerChar + 2000);
  });
});

describe('taps and stop', () => {
  it('a second tap on the same text does not start it again, and another text replaces it', async () => {
    manifest = listed({ 가: [clip('a.wav')], 나: [clip('b.wav')] });
    const audio = await player();
    const [first, again] = [audio.play('가'), audio.play('가')];
    expect(again).toBe(first);
    expect(await settle(first)).toBe('clip');
    expect(played).toEqual(['a.wav']);
    const gone = audio.play('가');
    const next = audio.play('나');
    expect(await settle(gone)).toBe('unavailable'); // nothing of it was heard
    expect(await settle(next)).toBe('clip');
  });
  it('stop while loading ends at once, and nothing sounds later', async () => {
    voices = [];
    const audio = await player();
    const waiting = audio.play('가'); // waiting for a voice
    await tick();
    audio.stop();
    await tick();
    expect(await Promise.race([waiting, 'still going'])).toBe('unavailable');
    voices = [KO];
    for (const listener of changed) listener();
    await tick();
    expect(spoken).toEqual([]);
  });
  it('stop pauses a clip and cancels speech, and reports only what had sounded', async () => {
    let element!: Clip;
    manifest = listed({ 가: [clip('a.wav')] });
    media = (a) => { element = a; };
    const audio = await player();
    const loading = audio.play('가');
    await tick();
    audio.stop();
    expect(await settle(loading)).toBe('unavailable');
    expect(element.paused).toBe(true);
    expect(spoken).toEqual([]);
    engine = (u) => u.onstart?.();
    const speaking = audio.play('나');
    await tick();
    const before = cancels;
    audio.stop();
    expect(cancels).toBeGreaterThan(before);
    expect(await settle(speaking)).toBe('device');
  });
});

describe('This sounds off', () => {
  beforeEach(() => { manifest = listed({ 가: [clip('a.wav')] }); });

  it('moves from the clip to the voice to nothing, is kept after a reload, and can be shown again', async () => {
    let audio = await player();
    await play(audio);
    await settle(audio.flag('가'));
    await settle(audio.flag('가')); // a double tap leaves the voice alone
    expect(audio.source('가')).toBe('device');
    const rows = await db.getItems();
    expect(rows).toEqual([{ id: audioFlagId('clip', '가'), hidden: true, hiddenAt: expect.any(Number), updatedAt: expect.any(Number) }]);

    audio = await player();
    expect(await play(audio)).toBe('device');
    await settle(audio.flag('가'));
    expect(audio.source('가')).toBeNull();
    expect(await play(audio)).toBe('unavailable');
    expect((await db.getItems()).map((r) => r.id).sort())
      .toEqual([audioFlagId('clip', '가'), audioFlagId('device', '가')]);

    await db.putItem({ id: audioFlagId('clip', '가'), hidden: false, hiddenAt: Date.now() });
    audio.stop(); // as every screen change does
    await tick();
    expect(audio.source('가')).toBe('clip');
  });
  it('flags what was actually heard when the clip failed', async () => {
    media = (a) => { setTimeout(() => a.onerror?.(), 10); };
    const audio = await player();
    await play(audio);
    await settle(audio.flag('가'));
    expect((await db.getItems()).map((r) => r.id)).toEqual([audioFlagId('device', '가')]);
  });
  it('a flag that cannot be saved is reported', async () => {
    const audio = await player();
    await play(audio);
    vi.spyOn(db, 'putItem').mockRejectedValueOnce(new Error('full'));
    await expect(settle(audio.flag('가'))).rejects.toThrow('full');
    expect(audio.source('가')).toBe('clip');
  });
});
