import type { AppDb } from '../../db';
import type { Voice } from '../../voice';
import { AUDIO_DIR, audioFlagId, clipKey, MANIFEST_URL, parseManifest, type Clip } from './manifest';
import type { Audio } from './types';

/** Longest waits, in milliseconds. Every one of them ends in an answer, so `play` always resolves. */
export const WAIT = {
  manifest: 3000,
  flags: 2000,
  voices: 1500, // voices can load after the page
  clipStart: 5000,
  clipStall: 3000, // no progress while playing
  clipTotal: 60_000,
  speechStart: 8000, // a phone's first utterance can be slow
  silence: 50, // a start and an end closer than this had no sound between them
  speechEnd: 4000, // plus speechPerChar, for an engine that never says it has finished
  speechPerChar: 600,
};

type Source = 'clip' | 'device';
type Outcome = Source | 'unavailable';

interface Job {
  key: string;
  heard: Source | null; // what is sounding, or has sounded without failing
  cancelled: boolean;
  stopped: Promise<void>; // resolves when cancelled
  cancel: () => void;
  result: Promise<Outcome>;
}

/** The value of `work`, or undefined if it fails, takes too long, or the wait is given up first. */
function within<T>(work: Promise<T>, ms: number, giveUp?: Promise<void>): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    const done = (value: T | undefined) => {
      clearTimeout(timer);
      resolve(value);
    };
    work.then(done, () => done(undefined));
    void giveUp?.then(() => done(undefined));
  });
}

/**
 * Plays a checked clip, or else a Korean voice on the device. It never sends text anywhere: clips are files
 * of this app, and `voice` only lists voices installed on the device.
 */
export async function createPlayer({ db, voice }: { db: AppDb; voice: Voice }): Promise<Audio> {
  let clips = new Map<string, Clip[]>();
  let flags = new Set<string>();
  const saving = new Set<string>(); // flags being written
  const broken = new Set<string>(); // clip files that failed the last time they were tried
  const silent = new Set<string>(); // device voices that have failed, which are tried last
  const heard = new Map<string, Source>(); // what each text last sounded from, which is what a flag is about
  let current: Job | null = null;
  let lastKey = '';
  let turn = -1; // moves on with each new text, so two voices take turns and a replay keeps its voice

  let loading: Promise<void> | null = null;
  const loadManifest = () => loading ??= (async () => {
    const abort = new AbortController(); // a stalled request is dropped, so a later one can be made
    const timer = setTimeout(() => abort.abort(), WAIT.manifest);
    try {
      const response = await fetch(MANIFEST_URL, { signal: abort.signal });
      if (!response.ok) throw new Error();
      clips = parseManifest(await response.json());
    } finally {
      clearTimeout(timer);
    }
  })().catch(() => { loading = null; }); // tried again at the next play

  const refresh = async () => {
    try {
      const rows = await db.getItems();
      flags = new Set([...rows.filter((r) => r.hidden && r.id.startsWith('audio:')).map((r) => r.id), ...saving]);
    } catch {
      // The flags already known still apply.
    }
  };

  const allowed = (source: Source, key: string) => !flags.has(audioFlagId(source, key));

  function source(key: string): Source | null {
    const list = allowed('clip', key) ? clips.get(key) : undefined;
    const device = allowed('device', key) && voice.voices().length > 0;
    if (list && !(device && list.every((clip) => broken.has(clip.file)))) return 'clip';
    return device ? 'device' : null;
  }

  /** True if the clip was played to its end. */
  function playClip(job: Job, file: string): Promise<boolean> {
    return new Promise((resolve) => {
      let audio: HTMLAudioElement;
      try {
        audio = new window.Audio();
      } catch {
        return resolve(false);
      }
      let timer: ReturnType<typeof setTimeout>;
      let position = 0;
      let started = false;
      let settled = false;
      const done = (ok: boolean) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        clearTimeout(total);
        audio.onplaying = audio.ontimeupdate = audio.onended = audio.onerror = null;
        audio.pause();
        if (!ok && !job.cancelled) job.heard = null;
        resolve(ok);
      };
      const arm = (ms: number) => {
        clearTimeout(timer);
        timer = setTimeout(() => done(false), ms);
      };
      const total = setTimeout(() => done(false), WAIT.clipTotal);
      void job.stopped.then(() => done(false));
      audio.onplaying = () => {
        started = true;
        job.heard = 'clip';
        heard.set(job.key, 'clip');
        arm(WAIT.clipStall);
      };
      audio.ontimeupdate = () => {
        if (!started || audio.currentTime <= position) return;
        position = audio.currentTime;
        arm(WAIT.clipStall);
      };
      audio.onended = () => done(started && audio.duration !== 0);
      audio.onerror = () => done(false);
      arm(WAIT.clipStart);
      try {
        audio.src = AUDIO_DIR + file;
        audio.play()?.catch(() => done(false));
      } catch {
        done(false);
      }
    });
  }

  /** 'said' if the voice said it, 'cut' if other speech got in first, and otherwise 'failed'. */
  function speak(job: Job, chosen: SpeechSynthesisVoice): Promise<'said' | 'cut' | 'failed'> {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      const before = heard.get(job.key);
      let timer: ReturnType<typeof setTimeout>;
      let started = false;
      let startedAt = 0;
      let settled = false;
      const done = (ok: boolean, cut = false) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (!ok && !job.cancelled) job.heard = null;
        resolve(ok ? 'said' : cut ? 'cut' : 'failed');
      };
      const start = () => {
        if (settled || started) return;
        started = true;
        startedAt = Date.now();
        job.heard = 'device';
        heard.set(job.key, 'device');
        clearTimeout(timer);
        // It began, so no end report after this long means the report is missing, not the sound.
        timer = setTimeout(() => {
          done(true);
          synth.cancel();
        }, WAIT.speechEnd + WAIT.speechPerChar * job.key.length);
      };
      try {
        const utterance = new SpeechSynthesisUtterance(job.key);
        utterance.voice = chosen;
        utterance.lang = chosen.lang;
        const asked = Date.now();
        utterance.onstart = utterance.onboundary = start;
        utterance.onend = () => {
          // An end at once, with no start, means nothing was said.
          if (!started && Date.now() - asked >= 100) return start(), done(true);
          if (started && Date.now() - startedAt >= WAIT.silence) return done(true);
          // Nothing sounded, so a flag must not be about this voice.
          if (before) heard.set(job.key, before);
          else heard.delete(job.key);
          done(false);
        };
        // Being cut off by other speech isn't a failure if it had begun.
        utterance.onerror = (event) => {
          const cut = ['interrupted', 'canceled'].includes(event.error);
          done(started && cut, cut);
        };
        timer = setTimeout(() => {
          done(false);
          synth.cancel(); // or it could be heard long after
        }, WAIT.speechStart);
        void job.stopped.then(() => done(started));
        synth.resume?.(); // an engine left paused would stay silent
        synth.speak(utterance);
      } catch {
        done(false);
      }
    });
  }

  async function run(job: Job): Promise<Outcome> {
    const { key } = job;
    const stopped = (): Outcome => job.heard ?? 'unavailable';
    await within(refresh(), WAIT.flags, job.stopped);
    if (!clips.size) {
      // Only waited for while there is no voice to use instead.
      const load = loadManifest();
      const ready = allowed('device', key)
        ? Promise.race([new Promise<void>((found) => voice.whenAvailable(found)), load])
        : load;
      await within(ready, WAIT.manifest, job.stopped);
    }
    if (job.cancelled) return stopped();
    if (key !== lastKey) turn += 1;
    lastKey = key;
    window.speechSynthesis?.cancel(); // nothing else talks over this

    const list = allowed('clip', key) ? clips.get(key) ?? [] : [];
    const first = list.length ? turn % list.length : 0;
    for (const clip of [...list.slice(first), ...list.slice(0, first)]) {
      const ok = await playClip(job, clip.file);
      if (job.cancelled) return stopped();
      if (ok) {
        broken.delete(clip.file);
        return 'clip';
      }
      broken.add(clip.file);
    }

    if (!allowed('device', key)) return 'unavailable';
    if (!voice.voices().length) {
      await within(new Promise<void>((found) => voice.whenAvailable(found)), WAIT.voices, job.stopped);
      if (job.cancelled) return stopped();
    }
    const voices = voice.voices();
    const start = voices.length ? turn % voices.length : 0;
    const name = (v: SpeechSynthesisVoice) => `${v.voiceURI ?? v.name}|${v.lang}`;
    const order = [...voices.slice(start), ...voices.slice(0, start)]
      .sort((a, b) => Number(silent.has(name(a))) - Number(silent.has(name(b))));
    for (const chosen of order) {
      const result = await speak(job, chosen);
      if (job.cancelled) return stopped();
      if (result === 'said') {
        silent.delete(name(chosen));
        return 'device';
      }
      if (result === 'cut') break; // the next voice would talk over whatever cut in
      silent.add(name(chosen));
    }
    return 'unavailable';
  }

  function stop(): void {
    const job = current;
    if (!job) {
      void refresh(); // every screen change stops the audio, so this picks up flags changed in Settings
      return;
    }
    current = null;
    job.cancel();
    window.speechSynthesis?.cancel();
    void refresh();
  }

  void loadManifest(); // the app's start doesn't wait for it
  await within(refresh(), WAIT.flags);

  return {
    source(text) {
      void refresh(); // a sync or Settings may have changed the flags; the next call sees it
      return source(clipKey(text));
    },
    play(text) {
      const key = clipKey(text);
      if (!key) return Promise.resolve('unavailable');
      if (current?.key === key) return current.result; // a second tap doesn't start it over
      stop();
      let release!: () => void;
      const job: Job = {
        key, heard: null, cancelled: false,
        stopped: new Promise<void>((resolve) => { release = resolve; }),
        cancel: () => {
          job.cancelled = true;
          release();
        },
        result: Promise.resolve('unavailable'),
      };
      current = job;
      job.result = run(job)
        .catch((): Outcome => 'unavailable')
        .finally(() => { if (current === job) current = null; });
      return job.result;
    },
    async flag(text) {
      const key = clipKey(text);
      const about = heard.get(key); // only what has sounded; a second tap is about the same thing
      if (!about) return;
      if (current?.key === key) stop();
      const id = audioFlagId(about, key);
      saving.add(id);
      flags.add(id);
      try {
        await db.putItem({ id, hidden: true, hiddenAt: Date.now() });
      } catch (error) {
        flags.delete(id);
        throw error;
      } finally {
        saving.delete(id);
      }
    },
    stop,
  };
}
