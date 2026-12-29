// Makes the Korean audio in public/audio from the course's and the flashcards' texts, and its manifest.
//
// It runs by hand, never in the build or the app. Nothing is sent anywhere: the voice and the listeners
// are models on this computer. Every clip is played to up to three speech recognizers that don't know the
// text, and it is only kept if at least two of them write down something that sounds the same,
// and, for a short one, none hears the sound it is easily mixed up with. That catches a
// wrong or unclear sound. It isn't a fluent speaker's opinion.
//
// To run it:
//   1. npm install --no-save sherpa-onnx-node      (and have ffmpeg on the PATH)
//   2. Download and unpack these into one folder, from https://github.com/k2-fsa/sherpa-onnx/releases
//        tts-models:  sherpa-onnx-supertonic-3-tts-int8-2026-05-11, sherpa-onnx-supertonic-tts-int8-2026-03-06
//        asr-models:  sherpa-onnx-whisper-turbo, sherpa-onnx-zipformer-korean-2024-06-24,
//                     sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17
//   3. node scripts/make-audio.mjs <that folder> [how many to run at once, 4 if left out]
//
// Texts that already have their clips are skipped, so it can be stopped and run again.
import { fork, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OUT = join(ROOT, 'public/audio');
const MANIFEST = join(OUT, 'manifest.json');
/** The voices, best first. The second only fills in what the first can't say clearly. */
const MODELS = [
  ['supertonic-3', 'sherpa-onnx-supertonic-3-tts-int8-2026-05-11'],
  ['supertonic-2', 'sherpa-onnx-supertonic-tts-int8-2026-03-06'],
];
const VOICES = 10; // in each of them
const SPEED = 0.9;
/** Each round of voices says a lone syllable or short word another way: some come out clearer as "카!" than "카." */
const ENDINGS = ['.', '!', '?'];
const NOTE = 'Computer voice (Supertonic). Checked by speech recognizers, not by a fluent speaker.';

/** Every text to say, and how many voices it needs. */
async function wanted() {
  const { createServer } = await import('vite');
  const server = await createServer({ root: ROOT, server: { middlewareMode: true }, logLevel: 'error' });
  try {
    const { CURRICULUM } = await server.ssrLoadModule('/src/course2/content/index.ts');
    const { texts, earTexts } = await server.ssrLoadModule('/src/course2/texts.ts');
    const { DECKS } = await server.ssrLoadModule('/src/flashcards/decks/index.ts');
    const { UNITS } = await server.ssrLoadModule('/src/content/index.ts');
    const { resolveDecks } = await server.ssrLoadModule('/src/flashcards/resolve.ts');
    const { clipKey } = await server.ssrLoadModule('/src/course2/audio/manifest.ts');
    const ear = new Set(earTexts(CURRICULUM).map(clipKey));
    const flash = resolveDecks(DECKS, UNITS).flatMap((d) => d.cards.map((c) => c.korean));
    return [...new Set([...texts(CURRICULUM), ...flash].map(clipKey))].map((text) => ({ text, voices: ear.has(text) ? 2 : 1 }));
  } finally {
    await server.close();
  }
}

// ---- comparing ----

/** 1 to 9999 as Sino-Korean, and 1 to 99 as native Korean. */
function readings(n) {
  if (n < 1 || n > 9999) return [];
  const digits = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구'];
  const sino = [[1000, '천'], [100, '백'], [10, '십']].map(([size, name]) => {
    const d = Math.floor(n / size) % 10;
    return d ? (d > 1 ? digits[d] : '') + name : '';
  }).join('') + digits[n % 10];
  const tens = ['', '열', '스물', '서른', '마흔', '쉰', '예순', '일흔', '여든', '아흔'];
  const ones = ['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟', '아홉'];
  if (n >= 100) return [sino];
  const native = tens[Math.floor(n / 10)] + ones[n % 10];
  const before = native.replace(/하나$/, '한').replace(/둘$/, '두').replace(/셋$/, '세').replace(/넷$/, '네').replace(/^스물$/, '스무');
  return [...new Set([sino, native, before])]; // the last goes before a counter: 한 시
}

/** Double finals, as the part that stays and the part that carries over. */
const DOUBLE = { ㄳ: 'ㄱㅅ', ㄵ: 'ㄴㅈ', ㄺ: 'ㄹㄱ', ㄻ: 'ㄹㅁ', ㄼ: 'ㄹㅂ', ㄽ: 'ㄹㅅ', ㄾ: 'ㄹㅌ', ㄿ: 'ㄹㅍ', ㅄ: 'ㅂㅅ' };

/**
 * As it is said, with each final carried over to a following vowel (물이 as 무리, 악어 as 아거) and 예요 as 에요,
 * because recognizers often write it so. Only for comparing.
 */
function said(text, { compose, decompose }) {
  const chars = [...text.normalize('NFC').replace(/[\s\p{P}]/gu, '').replaceAll('예요', '에요')];
  for (let i = 0; i + 1 < chars.length; i++) {
    const [a, b] = [decompose(chars[i]), decompose(chars[i + 1])];
    if (!a?.final || b?.initial !== 'ㅇ' || 'ㅇㅎㄶㅀ'.includes(a.final)) continue;
    const [stays, goes] = DOUBLE[a.final] ?? ['', a.final];
    chars[i] = compose(a.initial, a.vowel, stays || undefined);
    chars[i + 1] = compose(goes, b.vowel, b.final);
  }
  return chars.join('');
}

/**
 * Every way to read what a recognizer wrote. Some write numbers as digits (2 for 이), and some write a
 * vowel that is held as many (으으으).
 */
function heardWays(text) {
  let ways = [text];
  for (const [digits] of text.matchAll(/\d+/g)) ways = ways.flatMap((w) => readings(Number(digits)).map((k) => w.replace(digits, k)));
  const [one, ...rest] = text.replace(/[\s.,!?]/g, '');
  if (rest.length && rest.every((ch) => ch === one)) ways.push(one);
  return ways;
}

// ---- one worker ----

async function work(models) {
  const { mixupOf, pronKey } = await import('../src/hangul/sounds.ts');
  const jamo = await import('../src/hangul/jamo.ts');
  const sound = (text) => pronKey(said(text, jamo));
  const { OfflineTts, OfflineRecognizer } = createRequire(import.meta.url)('sherpa-onnx-node');
  /** The unpacked folder, however deep it is. */
  const find = (name) => {
    const hit = readdirSync(models, { recursive: true, withFileTypes: true })
      .find((e) => e.isDirectory() && e.name === name && !existsSync(join(e.parentPath, name, name)));
    if (!hit) throw new Error(`${name} is not in ${models}`);
    return join(hit.parentPath, name);
  };
  const w = find('sherpa-onnx-whisper-turbo');
  const v = find('sherpa-onnx-sense-voice-zh-en-ja-ko-yue-int8-2024-07-17');
  const z = find('sherpa-onnx-zipformer-korean-2024-06-24');
  const numThreads = 1;
  const speakers = MODELS.map(([name, folder]) => {
    const s = find(folder);
    const tts = new OfflineTts({
      model: {
        supertonic: {
          durationPredictor: join(s, 'duration_predictor.int8.onnx'), textEncoder: join(s, 'text_encoder.int8.onnx'),
          vectorEstimator: join(s, 'vector_estimator.int8.onnx'), vocoder: join(s, 'vocoder.int8.onnx'),
          ttsJson: join(s, 'tts.json'), unicodeIndexer: join(s, 'unicode_indexer.bin'), voiceStyle: join(s, 'voice.bin'),
        },
        numThreads,
      },
    });
    return { name, tts };
  });
  const listener = (modelConfig) => new OfflineRecognizer({ modelConfig: { numThreads, ...modelConfig } });
  const zip = (name) => join(z, `${name}-epoch-99-avg-1.int8.onnx`);
  const quick = [
    listener({ senseVoice: { model: join(v, 'model.int8.onnx'), language: 'ko' }, tokens: join(v, 'tokens.txt') }),
    listener({ transducer: { encoder: zip('encoder'), decoder: zip('decoder'), joiner: zip('joiner') }, tokens: join(z, 'tokens.txt') }),
  ];
  const slow = listener({
    whisper: { encoder: join(w, 'turbo-encoder.int8.onnx'), decoder: join(w, 'turbo-decoder.int8.onnx'), language: 'ko', task: 'transcribe' },
    tokens: join(w, 'turbo-tokens.txt'),
  });
  /** With silence around it, because the recognizers do badly with less than a second. */
  const hear = (recognizer, clip, sampleRate) => {
    const quiet = Math.round(sampleRate / 2);
    const samples = new Float32Array(clip.length + 2 * quiet);
    samples.set(clip, quiet);
    const stream = recognizer.createStream();
    stream.acceptWaveform({ samples, sampleRate });
    recognizer.decode(stream);
    return recognizer.getResult(stream).text.trim();
  };

  /** Without the silence at the ends, and as loud as the others. A little is kept, so no sound is cut. */
  function tidy(samples, rate) {
    const peak = samples.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    if (peak < 0.01) return null;
    const loud = (x) => Math.abs(x) > peak * 0.01;
    const from = Math.max(0, samples.findIndex(loud) - Math.round(rate * 0.08));
    const to = Math.min(samples.length, samples.findLastIndex(loud) + Math.round(rate * 0.15));
    return samples.slice(from, to).map((x) => x * (0.8 / peak));
  }

  function make(text, need) {
    const target = sound(text);
    const short = [...text].length <= 2; // the hardest to tell apart, so all three have to agree where they can
    const kept = new Map(); // voice -> its best clip
    const heardAs = [];
    for (let i = 0; i < MODELS.length * ENDINGS.length * VOICES; i++) {
      const sid = i % VOICES;
      const ending = ENDINGS[Math.floor(i / VOICES) % ENDINGS.length];
      const { name, tts } = speakers[Math.floor(i / VOICES / ENDINGS.length)];
      const voice = `${name}/${sid}`;
      // A short text settles for two votes only once every voice has been tried.
      const enough = [...kept.values()].filter((c) => c.votes === 3 || !short || i >= VOICES).length;
      if (enough >= need) break;
      if (kept.get(voice)?.votes === 3) continue;
      const made = tts.generate({
        text: /[.?!]$/.test(text) ? text : text + ending, sid, speed: SPEED, enableExternalBuffer: false,
        generationConfig: { sid, speed: SPEED, numSteps: 8, extra: { lang: 'ko' } },
      });
      const samples = tidy(made.samples, made.sampleRate);
      if (!samples) continue;
      const heard = quick.map((q) => hear(q, samples, made.sampleRate));
      // Heard by any of them as the sound it is taught against (카 as 가), it would teach the wrong thing.
      const mixedUp = () => short && heard.some((t) => heardWays(t).some((way) => mixupOf(target, sound(way)) !== null));
      if (mixedUp()) {
        heardAs.push(heard.join('/'));
        continue;
      }
      const same = (t) => t !== '' && heardWays(t).some((way) => sound(way) === target);
      const agreed = heard.filter(same).length;
      // The slow one is only asked when its vote can matter: at first, a short text needs all three.
      if (short && i < VOICES ? agreed === 2 : agreed === 1 || (short && agreed === 2)) {
        heard.push(hear(slow, samples, made.sampleRate));
      }
      const votes = heard.filter(same).length;
      heardAs.push(heard.join('/'));
      if (votes < 2 || mixedUp() || votes <= (kept.get(voice)?.votes ?? 0)) continue;
      kept.set(voice, { voice, ending, votes, samples, rate: made.sampleRate });
    }
    const best = [...kept.values()].sort((a, b) => b.votes - a.votes).slice(0, need);
    return { best, heardAs };
  }

  function save(text, { voice, ending, votes, samples, rate }) {
    const name = `${createHash('sha256').update(`${text}|${voice}|${ending}`).digest('hex').slice(0, 16)}.mp3`;
    const { status, stderr } = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(rate), '-ac', '1',
      '-i', 'pipe:0', '-ar', '24000', '-c:a', 'libmp3lame', '-b:a', '48k', '-map_metadata', '-1', join(OUT, name)],
    { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) });
    if (status !== 0) throw new Error(`ffmpeg: ${stderr}`);
    const sha256 = createHash('sha256').update(readFileSync(join(OUT, name))).digest('hex');
    return { file: name, voice, sha256, checks: { votes } };
  }

  process.on('message', ({ text, voices }) => {
    const { best, heardAs } = make(text, voices);
    process.send({ text, clips: best.map((clip) => save(text, clip)), heardAs });
  });
  process.send({ ready: true });
}

// ---- the whole run ----

async function main(models, count) {
  mkdirSync(OUT, { recursive: true });
  const { clips } = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  const list = await wanted();
  const texts = new Set(list.map((t) => t.text));
  for (const text of Object.keys(clips)) if (!texts.has(text)) delete clips[text];
  const todo = list.filter(({ text, voices }) => (clips[text]?.length ?? 0) < voices
    || clips[text].some((c) => !existsSync(join(OUT, c.file))));
  /** One line for each text, so a change is easy to read. Every phone downloads this, so it is kept small. */
  const write = () => {
    const lines = list.filter(({ text }) => clips[text]).map(({ text }) => `${JSON.stringify(text)}:${JSON.stringify(
      clips[text].map(({ file, voice, sha256, checks }) => ({ file, voice, sha256, checks: { votes: checks.votes } })))}`);
    writeFileSync(MANIFEST, `{"version":1,"note":${JSON.stringify(NOTE)},"clips":{\n${lines.join(',\n')}\n}}\n`);
  };
  const failed = [];
  let done = 0;
  const total = todo.length;
  await Promise.all(Array.from({ length: Math.min(count, total) }, () => new Promise((finish, fail) => {
    const child = fork(fileURLToPath(import.meta.url), ['--worker', models]);
    const next = () => {
      const job = todo.shift();
      if (job) child.send(job);
      else child.kill();
    };
    child.on('message', (m) => {
      if (m.ready) return next();
      if (m.clips.length) clips[m.text] = m.clips;
      else failed.push(`${m.text} heard as ${[...new Set(m.heardAs)].slice(0, 6).join(', ')}`);
      if (++done % 25 === 0) {
        write();
        console.log(`${done} of ${total}, ${failed.length} without a clip`);
      }
      next();
    });
    child.on('exit', (code, signal) => (code && !signal ? fail(new Error(`A worker stopped (${code}).`)) : finish()));
  })));
  write();
  const used = new Set(Object.values(clips).flat().map((c) => c.file));
  for (const file of readdirSync(OUT)) if (file.endsWith('.mp3') && !used.has(file)) rmSync(join(OUT, file));
  const short = list.filter(({ text, voices }) => clips[text] && clips[text].length < voices);
  console.log(`${Object.keys(clips).length} of ${list.length} texts have audio, in ${used.size} clips.`);
  if (short.length) console.log(`Only one voice for: ${short.map((t) => t.text).join(' ')}`);
  if (failed.length) console.log(`No clip passed for:\n  ${failed.join('\n  ')}`);
}

const [first, second] = process.argv.slice(2);
if (first === '--worker') await work(resolve(second));
else if (!first) console.error('Usage: node scripts/make-audio.mjs <models folder> [how many at once]');
else await main(resolve(first), Number(second) || 4);
