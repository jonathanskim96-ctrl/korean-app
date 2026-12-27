/*
 * GUIDE FOR CONTENT WRITERS
 *
 * Your file exports one StagePart: { items, lessons, checks, forms? }. Your test validates it behind the
 * parts before it: expect(validate([s1a, s1b, mine], 2)).toEqual([]). Every problem comes back as
 * "lesson | item | rule: detail".
 *   upTo = 's1-09'  written through that lesson, so the required lessons up to it must exist.
 *   upTo = 2        Stages 1 and 2 are finished, so their checks are required (1, 3, and 4 likewise).
 *   no upTo         the same as the last lesson present.
 * Only a number requires a stage's checks. s1b, written beside s1a, tests [stubStage1(9), s1b].
 *
 * IDS (permanent: never renumber or reuse one). ID_RANGES below is enforced, by the lesson's file:
 *   file      lessons           letters    words kw-<stage>-   sentences ks-<stage>-
 *   s1a       s1-01 to s1-09    kl-01..29  001..034
 *   s1b       s1-10 to s1-21    kl-30..99  035..199
 *   s2a       s2-01 to s2-14               001..199
 *   s2b       s2-15 to s2-99               201..399
 *   s3        s3-01 to s3-99               001..999            001..999
 *   s4 u01-02 s4-001 to s4-199             001..199            001..199
 *   s4 u03-04 s4-201 to s4-399             201..399            201..399
 *   s4 u05-06, u07-08, u09-10 start at 401, 601, and 801 the same way.
 * s1a numbers letters and words in the order of the STAGE1 table below, exactly as
 * stubStage1 does, and s1b goes on the same way: its first letter is kl-30 and its first word kw-1-035.
 * s1b's checks list s1a's words by those ids. Check ids are any unique text ('s2-check').
 *
 * EVERY LESSON AND ITEM
 *   level 1 to 6, politeness C, P, H, or N (N only for a single word, never a sentence), source
 *   'AI-written', status 'unchecked'. Each item is in exactly one lesson. At most 5 new letters (finals
 *   count) and 5 new words a lesson. notSameDayAs names items that must be in other lessons.
 *   units lists what is new: 'ㄱ', '-ㄴ' (a final), 'rule:link', 'pat:past'. All Korean, in hints, titles,
 *   and pages too, uses only units taught by then. Each new initial or vowel has a letter item.
 *   Two answers must not share an English cue unless each accepts the other: say 'I (casual)' and
 *   'I (polite)'. Words spelled alike (개 dog, 개 counter) need different cues, and the later one lists
 *   the earlier in notSameDayAs. No names of people; use roles. No romanization. Titles are in sentence
 *   case, and app button names are quoted: Tap "Done". Teach 형 and 누나 before 오빠 and 언니, which have
 *   recognizeOnly: true and are never in a check.
 *
 * EXAMPLE, A LETTERS LESSON (m is { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' })
 *   { ...m, id: 'kl-01', kind: 'letter', unit: 'ㅇ', korean: 'ㅇ', english: '', accepted: [],
 *     hint: 'Silent at the start of a syllable', syllables: ['아'] }
 *   { id: 's1-01', stage: 1, title: 'First letters', type: 'letters', units: ['ㅇ', 'ㅏ'],
 *     items: ['kl-01', 'kl-02'], syllables: ['아'], pages: [], earSets: [] }
 *
 * EXAMPLE, A WORDS LESSON
 *   { ...m, id: 'kw-2-001', kind: 'word', korean: '저', english: 'I (polite)', accepted: [], forms: ['제'] }
 *   { ...m, id: 'kw-2-002', kind: 'word', korean: '먹다', english: 'to eat', accepted: [],
 *     forms: ['먹어요', '먹었어요', '먹고'] }
 *   { id: 's2-01', stage: 2, title: 'Me and eating', type: 'words', units: [],
 *     items: ['kw-2-001', 'kw-2-002'], syllables: [], pages: [], earSets: [] }
 *
 * FORMS AND PATTERNS (there is no Korean parser here, so write down what you use)
 *   A sentence has pattern (a name in PATTERNS, grammar.ts) and words (the ids of the words it uses, all
 *   of them and no others). Teach a pattern with 'pat:<name>'. Each part of the sentence must be:
 *     - a listed word's korean or one of its forms
 *     - a noun or noun form plus a particle of a taught pattern, in the shape that fits its last letter
 *     - a word that comes with a taught pattern: 안, 못, 거예요, 싶어요 after -고, 않아요 after -지
 *   A verb or adjective is a word such as 먹다 ('to eat', 'to be busy') with forms. Its dictionary form
 *   isn't used in a sentence. Each form's ending must be one in ENDINGS (grammar.ts):
 *     먹어요 (present: pat:present, have, not-have, or object)    먹었어요 (past)    먹고 (want)
 *     먹지 (long-not)    먹어서 (because)    먹으니까 (since)    먹으러 (go-to)    먹을래요 (shall)
 *     먹을 (will, then 거예요)    먹는데, 좋은데 (background)    가세요, 주세요 (request or honorific)
 *     드세요, 계세요, 가셨어요 (honorific)    먹어, 먹었어 (casual, plus the pattern above)
 *     큰, 하얀, 먹는 before a noun (modifier)    어떠세요 (request or honorific)    아니야 (casual)
 *   Irregular stems are conjugated properly (들어요, 추워요, 몰라요), so 먹아요 or 춥어요 is an error.
 *   Adjectives take no 는 (좋은, 비싼데), and ㄹ goes before it (사는데). Which words are adjectives comes from
 *   a short list in grammar.ts, so an unlisted adjective with 는 isn't caught.
 *   Noun particles by pattern: be 은/는 이에요/예요, this 은/는, have and not-have 이/가, object 을/를, to 에,
 *   at 에서, also 도, and 하고 (이)랑, only 만, toward (으)로, from-until 부터 까지, to-person 한테 께 께서, of 의.
 *   A noun's forms are its other shapes: 저 has 제, 하나 has 한, 뭐 has 뭘, 어디 has 어디서.
 *   ADDING FORMS TO AN EARLIER FILE'S WORD: don't edit that file. Put them in your part, by item id:
 *     forms: { 'kw-1-019': ['한'], 'kw-2-002': ['먹을', '먹으러'] }
 *   They work from your file's first lesson on. s4 files can't see each other's forms or words.
 *   Limits: this is not a parser. A rare irregular verb may be conjugated as regular, a verb given only
 *   as a 요 word is checked loosely, and grammar isn't checked. Read your sentences.
 *
 * CHECKS
 *   A check lesson has type 'check', a checkId, and nothing new. A part asks count questions and passes
 *   at need. total, when set, passes on all parts together, and need is ignored. A pool holds at least
 *   twice count different questions. Sentences in checks are new ones, never a lesson's. A part with any
 *   unpracticed question takes half of each sitting from those, so it needs 2 x ceil(count / 2) of them
 *   and 2 x floor(count / 2) others. A spelling question that is a real word has english. Keys never start
 *   with build:, silent:, hidden:, or disputed:.
 *   Stage 1 (s1b): a 'spell' part count 20 need 18, an 'ear' part count 20 need 16 for each of the seven
 *     sets, no total, and every word in words.ids with everPassed 1 (learnedNow 0). A spelling pool needs
 *     unpracticed questions (none of their syllables in any lesson list or word so far). accepted spellings must sound like korean. An ear question's sound is a starting
 *     consonant or vowel of the part's set, because finals in one set sound the same.
 *   Stage 2: one check with a 'spell' part count 15, an 'english' part count 15, total: 27, and every word
 *     in words (everPassed 1, learnedNow 0.9).
 *   Stage 3: every pattern has its own later check: an 'english' part with id 'pat:<name>' (or
 *     'pat:have,not-have' for both), count 10 need 9, every sentence showing the pattern. Then a final
 *     check of 30 'english' sentences passing at 27.
 *     Teaching an extra pattern there (also, casual, and so on) needs a check part of its own too.
 *   Stage 4: each half ends in a check with 9 of 10 'english' sentences from a pool of 20 or more, and
 *     words listing the half's words with learnedNow 0.9.
 *
 * OTHER LESSON TYPES AND SOUND SETS
 *   type is 'letters', 'ear', 'words', 'sentences', 'mixed', or 'check'. The sound sets are 'g' (ㄱㅋㄲ),
 *   'd' (ㄷㅌㄸ), 'b' (ㅂㅍㅃ), 'j' (ㅈㅊㅉ), 's' (ㅅㅆ), 'eo-o' (ㅓㅗ), and 'eu-u' (ㅡㅜ).
 *   An ear lesson lists earSets, whose letters are already taught. A mixed lesson teaches nothing new.
 *   { id: 's1-07', stage: 1, title: 'Hearing pairs', type: 'ear', units: [], items: [],
 *     syllables: ['가', '카'], pages: [], earSets: ['g'] }
 *   { id: 's1-17', stage: 1, title: 'Mixed practice', type: 'mixed', units: [], items: [], syllables: [],
 *     pages: [], earSets: [] }
 *   An ear part has a set; an unpracticed question says so:
 *   { id: 'ear-g', mode: 'ear', set: 'g', count: 20, need: 16, pool: [
 *     { key: 's1-g-01', korean: '카', accepted: [], set: 'g' }, ...39 more ] }
 *   { key: 's1-spell-01', korean: '쿠', accepted: [], unpracticed: true }
 *
 * EXAMPLE, A SENTENCE PATTERN AND ITS CHECK
 *   { ...m, politeness: 'P', id: 'ks-3-001', kind: 'sentence', korean: '저는 학생이에요.',
 *     english: 'I am a student.', accepted: [], pattern: 'be', words: ['kw-2-001', 'kw-2-004'] }
 *   { id: 's3-01', stage: 3, title: 'I am', type: 'sentences', units: ['pat:be'], items: ['ks-3-001'],
 *     syllables: [], pages: [], earSets: [] }
 *   { id: 's3-02', stage: 3, title: 'Check', type: 'check', units: [], items: [], syllables: [], pages: [],
 *     earSets: [], checkId: 's3-be' }
 *   { id: 's3-be', parts: [{ id: 'pat:be', mode: 'english', count: 10, need: 9, pool: [
 *     { key: 's3-be-01', korean: '저는 선생님이에요.', english: 'I am a teacher.', accepted: [] },
 *     ...19 more ] }] }
 *
 * EXAMPLE, A STAGE 4 HALF (about five lessons and a check)
 *   items: words kw-4-001 and on, sentences ks-4-001 and on. forms: what earlier words need now.
 *   lessons: s4-001 to s4-005 as above (teach 'pat:go-to' and so on where first used), then
 *   { id: 's4-006', stage: 4, type: 'check', checkId: 's4-u01a', units: [], items: [], ... }
 *   { id: 's4-u01a', parts: [{ id: 'sentences', mode: 'english', count: 10, need: 9, pool: [...20 new] }],
 *     words: { ids: ['kw-4-001', ...], everPassed: 0, learnedNow: 0.9 } }
 */
import { endingProblem, sentences } from '../content/validate.ts';
import { decompose, compose, FINALS, INITIALS, unitsOf, VOWELS, type TaughtUnit } from '../hangul/jamo.ts';
import { SOUND_SETS, soundsSame, type SoundSet } from '../hangul/sounds.ts';
import { normalize } from '../judge.ts';
import { endingOf, formStem, isVerb, parse, PATTERNS, shapesOf, words, type Shape, type WordItem } from './grammar.ts';
import { joinParts } from './join.ts';
import type { CheckDef, Curriculum, Item, LessonDef, Question, StagePart } from './types';

export { PATTERNS };

// ---------------------------------------------------------------- id ranges

type Range = readonly [number, number];
export interface FileRange { file: string; stage: 1 | 2 | 3 | 4; lessons: Range; letters?: Range; words: Range; sentences?: Range }

const s4 = (file: string, from: number): FileRange =>
  ({ file, stage: 4, lessons: [from, from + 198], words: [from, from + 198], sentences: [from, from + 198] });

/** Which numbers each content file may use. An item belongs to the file of the lesson that introduces it. */
export const ID_RANGES: readonly FileRange[] = [
  { file: 's1a', stage: 1, lessons: [1, 9], letters: [1, 29], words: [1, 34] },
  { file: 's1b', stage: 1, lessons: [10, 21], letters: [30, 99], words: [35, 199] },
  { file: 's2a', stage: 2, lessons: [1, 14], words: [1, 199] },
  { file: 's2b', stage: 2, lessons: [15, 99], words: [201, 399] },
  { file: 's3', stage: 3, lessons: [1, 99], words: [1, 999], sentences: [1, 999] },
  s4('s4-u01-02', 1), s4('s4-u03-04', 201), s4('s4-u05-06', 401), s4('s4-u07-08', 601), s4('s4-u09-10', 801),
];

// ---------------------------------------------------------------- required content

interface Row {
  units: readonly string[]; words: readonly (readonly [string, string])[]; syllables?: readonly string[];
  earSets?: readonly SoundSet[];
}
const list = (s: string) => s.split(' ');
const gloss = (s: string) => s.split('; ').map((w) => {
  const at = w.indexOf(' ');
  return [w.slice(0, at), w.slice(at + 1)] as const;
});

/** What lessons 1 to 16 teach. */
const STAGE1: readonly Row[] = [
  { units: list('ㅇ ㅏ ㅣ ㅗ ㅜ'), syllables: list('아 이 오 우'), words: gloss('아이 child; 오이 cucumber; 이 two (dates and prices); 오 five (dates and prices)') },
  { units: list('ㅓ ㅡ ㄴ ㅁ'), syllables: list('어 으 나 너 노 누 느 니 마 머 모 무 미'), words: gloss('나 I (casual); 나무 tree; 어머니 mother; 이모 mother\'s sister; 나이 age') },
  { units: list('ㄱ ㄷ ㄹ'), syllables: list('가 거 고 구 그 기 다 더 도 두 드 디 라 러 로 루 르 리'), words: gloss('아기 baby; 고기 meat; 다리 leg; 머리 head, or hair; 나라 country') },
  { units: list('ㅂ ㅅ ㅈ ㅎ'), syllables: list('바 버 비 사 서 수 시 자 저 지 하 허 호'), words: gloss('바지 trousers; 모자 hat; 가수 singer; 아버지 father; 하나 one (counting things)') },
  { units: list('ㅑ ㅕ ㅛ ㅠ'), syllables: list('야 여 요 유 겨 교 려 료 며 뉴'), words: gloss('우유 milk; 여우 fox; 여자 woman; 야구 baseball; 요리 cooking') },
  { units: list('ㅋ ㅌ ㅍ ㅊ'), words: gloss('코 nose; 커피 coffee; 토마토 tomato; 포도 grapes; 기차 train') },
  { units: [], words: [], earSets: ['g', 'd', 'b', 'j', 'eo-o', 'eu-u'] },
  { units: list('ㄲ ㄸ ㅃ ㅆ ㅉ'), words: gloss('토끼 rabbit; 또 again; 아빠 dad (casual); 비싸요 it\'s expensive (polite); 가짜 a fake') },
  { units: [], words: [], earSets: ['g', 'd', 'b', 'j', 's', 'eo-o', 'eu-u'] },
  { units: list('ㅐ ㅔ ㅒ ㅖ'), words: gloss('개 dog; 노래 song; 가게 store; 시계 clock; 얘기 talk, or story') },
  { units: list('ㅘ ㅝ ㅟ ㅢ'), words: gloss('과자 snack; 사과 apple; 뭐 what; 귀 ear; 의자 chair') },
  { units: list('ㅙ ㅚ ㅞ'), words: gloss('돼지 pig; 왜 why; 회사 company; 웨이터 waiter') },
  { units: list('-ㄴ -ㅁ -ㅇ'), words: gloss('산 mountain; 문 door; 엄마 mom (casual); 가방 bag; 친구 friend') },
  { units: list('-ㄹ -ㄱ -ㄷ -ㅂ'), words: gloss('물 water; 책 book; 곧 soon; 밥 rice, or a meal; 집 house') },
  { units: list('-ㅅ -ㅈ -ㅊ -ㅌ -ㅋ'), words: gloss('옷 clothes; 낮 daytime; 꽃 flower; 밑 underneath; 부엌 kitchen') },
  { units: ['rule:link'], words: gloss('음악 music; 한국어 Korean language; 일요일 Sunday') },
];

const lessonId = (stage: number, n: number) => `s${stage}-${String(n).padStart(2, '0')}`;
const two = (n: number) => String(n).padStart(2, '0');

/**
 * The bare content of lessons s1-01 up to s1-<last> (16 at most): what the STAGE1 table requires and
 * nothing more. For tests of parts whose earlier parts aren't merged. It isn't course content.
 */
export function stubStage1(last = 16): StagePart {
  const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
  const items: Item[] = [];
  let letters = 0;
  let words = 0;
  const lessons = STAGE1.slice(0, last).map((row, i): LessonDef => {
    const ids: string[] = [];
    for (const unit of row.units.filter((u) => INITIALS.includes(u) || VOWELS.includes(u))) {
      const syllable = INITIALS.includes(unit) ? compose(unit, 'ㅏ')! : compose('ㅇ', unit)!;
      items.push({ ...meta, id: `kl-${two(++letters)}`, kind: 'letter', unit, korean: unit, english: '', accepted: [],
        hint: 'A placeholder hint', syllables: [syllable] });
      ids.push(items.at(-1)!.id);
    }
    for (const [korean, english] of row.words) {
      // 비싸요 is the one polite sentence among the example words; 아빠 and 엄마 are casual speech.
      items.push({ ...meta, politeness: korean.endsWith('요') && korean.length > 2 ? 'P' : 'N',
        id: `kw-1-${String(++words).padStart(3, '0')}`, kind: 'word', korean, english, accepted: [] });
      ids.push(items.at(-1)!.id);
    }
    const earSets = [...(row.earSets ?? [])];
    return {
      id: lessonId(1, i + 1), stage: 1, title: 'Placeholder lesson', type: earSets.length ? 'ear' : 'letters',
      units: [...row.units], items: ids, syllables: [...(row.syllables ?? [])], pages: [], earSets,
    };
  });
  return { items, lessons, checks: [] };
}

// ---------------------------------------------------------------- names and romanization

/** Capitalized words that aren't people. */
export const PROPER_WORDS: ReadonlySet<string> = new Set([
  'I', "I'm", "I'd", "I've", "I'll", 'OK', 'TV', 'T-shirt',
  'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday', 'January', 'February', 'March',
  'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December', 'Christmas',
  'Korea', 'Korean', 'English', 'America', 'American', 'Japan', 'Japanese', 'China', 'Chinese', 'France', 'French',
  'Germany', 'German', 'Spain', 'Spanish', 'Canada', 'Canadian', 'England', 'British', 'Australia', 'Australian',
  'Vietnam', 'Vietnamese', 'Seoul', 'Busan', 'Incheon', 'Daegu', 'Jeju', 'New', 'York', 'Hangul', 'Stage',
  ...('Italy Italian India Indian Thailand Thai Russia Russian Mexico Mexican Brazil Brazilian Argentina Argentinian '
    + 'Chile Chilean Peru Peruvian Colombia Colombian Cuba Cuban Portugal Portuguese Netherlands Dutch Belgium Belgian '
    + 'Switzerland Swiss Austria Austrian Sweden Swedish Norway Norwegian Denmark Danish Finland Finnish Iceland '
    + 'Poland Polish Ireland Irish Scotland Scottish Wales Welsh Greece Greek Turkey Turkish Ukraine Ukrainian Czech '
    + 'Hungary Hungarian Romania Romanian Egypt Egyptian Morocco Moroccan Kenya Kenyan Nigeria Nigerian Ghana Ethiopia '
    + 'Ethiopian Africa African South North Saudi Arabia Arabic Arab Iran Iranian Iraq Iraqi Israel Israeli Lebanon '
    + 'Pakistan Pakistani Bangladesh Bangladeshi Nepal Nepali Sri Lanka Mongolia Mongolian Kazakhstan Uzbekistan '
    + 'Uzbek Philippines Filipino Indonesia Indonesian Malaysia Malaysian Singapore Singaporean Cambodia Cambodian '
    + 'Myanmar Laos Taiwan Taiwanese Hong Kong Zealand United States Kingdom Asia Asian Europe European').split(' '),
]);
const ENGLISH_NAMES = /\b(Minsu|Minji|Jimin|Jisoo|Jisu|Sujin|Minjun|Seojun|Kim|Lee|Park|John|Tom|Mary|Jane|Sarah|Mike|David|Anna)\b|\b(Mr|Mrs|Ms)\b\.?/;
const KOREAN_NAMES = /^(민수|민지|지민|지수|수진|영희|철수|민준|서준|서연|서윤|지현|현우|지영|은지|준호|민호|성민|지훈)(는|은|이|가|를|을|야|아|씨|의|도)?$/;

function koreanName(text: string): string | null {
  const parts = text.split(/\s+/).map(normalize).filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    if (KOREAN_NAMES.test(parts[i])) return parts[i];
    if (i && /^씨(는|가|도|를)?$/.test(parts[i])) return `${parts[i - 1]} ${parts[i]}`;
    if (i && /^[김박최]$/.test(parts[i - 1]) && /^선생/.test(parts[i])) return `${parts[i - 1]} ${parts[i]}`;
  }
  return null;
}

function englishName(text: string): string | null {
  const listed = ENGLISH_NAMES.exec(text);
  if (listed) return listed[0];
  for (const part of text.split(/[.?!:;\n"“”()[\]]+|(?<![A-Za-z])['‘’]|['‘’](?![A-Za-z])/)) {
    for (const word of (part.match(/[A-Za-z][A-Za-z'’-]*/g) ?? []).slice(1)) {
      const plain = word.replace(/’/g, "'").replace(/'s$/, '');
      if (/^[A-Z]/.test(plain) && !PROPER_WORDS.has(plain)) return word;
    }
  }
  return null;
}

const ROMANIZED = /(annyeong|an-nyeong|kamsa|gamsa|hamnida|imnida|mnida|haseyo|juseyo|ieyo|eoyo|saranghae|yeoboseyo|mianhae|joesong|gwaenchan|eomeoni|abeoji|halmeoni|harabeoji)|\b(eomma|appa|oppa|unni|eonni|hyung|hyeong|noona|nuna|ne|aniyo|eo|eu|yeo|ae)\b/i;

// ---------------------------------------------------------------- validation

const STAGE1_SETS = Object.keys(SOUND_SETS) as SoundSet[];
const isLetterUnit = (u: string) => INITIALS.includes(u) || VOWELS.includes(u);
const isUnit = (u: string) =>
  isLetterUnit(u) || (u.startsWith('-') && FINALS.includes(u.slice(1))) || /^rule:[a-z-]+$/.test(u)
  || (u.startsWith('pat:') && Object.hasOwn(PATTERNS, u.slice(4)));
const cueKey = (s: string) =>
  s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim().replace(/^(a|an|the) /, '');
const hasLatin = (s: string) => /\p{Script=Latin}/u.test(s);
const positive = (n: unknown): n is number => Number.isInteger(n) && (n as number) > 0;

/**
 * Every problem found. An empty list means the course is valid through upTo. Given the parts, their added
 * forms work from the adding part's first lesson; given a joined course, they are already on their words.
 */
export function validate(course: Curriculum | readonly StagePart[], upTo?: 1 | 2 | 3 | 4 | string): string[] {
  const parts: readonly StagePart[] = 'lessons' in course ? [course] : course;
  const { items, lessons, checks } = joinParts(parts);
  const errors: string[] = [];
  const fail = (lesson: string, item: string, rule: string, detail: string) =>
    errors.push(`${lesson} | ${item} | ${rule}: ${detail}`);

  // ---- where everything is
  const byId = new Map<string, Item>();
  for (const item of items) {
    if (byId.has(item.id)) fail('items', item.id, 'id-unique', 'this id is used by two items');
    else byId.set(item.id, item);
  }
  const lessonOf = new Map<string, number>(); // item id -> index of the lesson that introduces it
  const taught: ReadonlySet<TaughtUnit>[] = [];
  const running = new Set<TaughtUnit>();
  const seenLessons = new Set<string>();
  let previous: LessonDef | undefined;
  lessons.forEach((lesson, i) => {
    const at = lesson.id;
    const match = /^s([1-4])-(\d{2,3})$/.exec(at);
    if (!match || Number(match[1]) !== lesson.stage || (lesson.stage < 4 && match[2].length !== 2)) {
      fail(at, 'lesson', 'id-format', `a Stage ${lesson.stage} lesson id looks like ${lessonId(lesson.stage, 1)}`);
    }
    if (seenLessons.has(at)) fail(at, 'lesson', 'id-unique', 'this lesson id is used twice');
    seenLessons.add(at);
    if (previous && (lesson.stage < previous.stage || (lesson.stage === previous.stage && Number(at.slice(3)) <= Number(previous.id.slice(3))))) {
      fail(at, 'lesson', 'lesson-order', `comes after ${previous.id} in the list, so its number must be higher`);
    }
    previous = lesson;
    for (const unit of lesson.units) {
      if (!isUnit(unit)) fail(at, 'lesson', 'unit', `"${unit}" is not a letter, a final (-ㄴ), rule:name, or pat:name from PATTERNS`);
      else if (running.has(unit)) fail(at, 'lesson', 'unit', `"${unit}" was already taught`);
      running.add(unit);
    }
    taught[i] = new Set(running);
    for (const id of lesson.items) {
      if (!byId.has(id)) fail(at, id, 'missing-item', 'the lesson lists an item that does not exist');
      else if (lessonOf.has(id)) fail(at, id, 'item-once', `already introduced in ${lessons[lessonOf.get(id)!].id}`);
      else lessonOf.set(id, i);
    }
  });
  const where = (id: string) => (lessonOf.has(id) ? lessons[lessonOf.get(id)!].id : 'no lesson');
  const wordItems = [...byId.values()].filter((i): i is WordItem => i.kind === 'word');

  // ---- forms added by a later part
  const since = new Map<string, number>(); // item id and form -> first lesson that may use it
  const earlier = new Set<string>();
  let lessonsBefore = 0;
  for (const part of parts) {
    for (const [id, forms] of Object.entries(part.forms ?? {})) {
      const word = byId.get(id);
      if (word?.kind !== 'word') fail('forms', id, 'forms', `forms are added to ${id}, which is not a word item`);
      else if (parts.length > 1 && !earlier.has(id) && !part.items.some((x) => x.id === id)) {
        fail('forms', id, 'forms', `forms are added to ${id}, which belongs to a later part`);
      }
      const own = parts.flatMap((p) => p.items).find((x) => x.id === id);
      for (const form of forms) {
        if (own?.kind === 'word' && !own.forms?.includes(form) && !since.has(`${id} ${formStem(form)}`)) {
          since.set(`${id} ${formStem(form)}`, lessonsBefore);
        }
      }
    }
    part.items.forEach((x) => earlier.add(x.id));
    lessonsBefore += part.lessons.length;
  }
  const shapes = new Map(wordItems.map((w) => [w.id, shapesOf(w)]));
  /** The shapes a lesson may use: not the forms a later part adds. */
  const shapesAt = (i: number, list: readonly WordItem[]): Shape[] =>
    list.flatMap((w) => (shapes.get(w.id) ?? []).filter((s) => (since.get(`${w.id} ${s.parts.join('')}`) ?? 0) <= i));
  const allPatterns: ReadonlySet<string> = new Set(Object.keys(PATTERNS));
  const patternsAt = (i: number): ReadonlySet<string> =>
    new Set([...taught[i]].filter((u) => u.startsWith('pat:')).map((u) => u.slice(4)));
  const taughtWords = (i: number) => wordItems.filter((w) => (lessonOf.get(w.id) ?? Infinity) <= i);

  // ---- shared checks on strings
  const units = (i: number, place: string, text: string) => {
    const missing = unitsOf(text).filter((u) => !taught[i].has(u));
    if (missing.length) fail(lessons[i].id, place, 'untaught-unit', `"${text}" uses ${missing.join(' ')}, not taught yet`);
  };
  const korean = (lesson: string, place: string, text: string) => {
    if (!normalize(text)) fail(lesson, place, 'empty', 'a Korean string is empty');
    if (hasLatin(text)) fail(lesson, place, 'latin', `Latin letters in Korean text: "${text}"`);
    const name = koreanName(text);
    if (name) fail(lesson, place, 'name', `"${name}" reads as a person's name; use a role such as 학생`);
  };
  const english = (lesson: string, place: string, text: string) => {
    const name = englishName(text);
    if (name) fail(lesson, place, 'name', `"${name}" reads as a person's name; use a role, quote a button name, or write in sentence case`);
    const roman = ROMANIZED.exec(text);
    if (roman) fail(lesson, place, 'romanization', `"${roman[0]}" writes Korean in Latin letters`);
  };
  /** Korean quoted inside English text, such as a hint: taught units only, and no names. */
  const inEnglish = (i: number, place: string, text: string) => {
    units(i, place, text);
    const name = koreanName(text);
    if (name) fail(lessons[i].id, place, 'name', `"${name}" reads as a person's name`);
  };
  /** Explains why parts of a sentence aren't covered. */
  const explain = (i: number, lesson: string, place: string, text: string, listed: readonly WordItem[] | null) => {
    const own = shapesAt(i, listed ?? taughtWords(i));
    const { unknown, used } = parse(text, own, patternsAt(i));
    if (!unknown.length) return used;
    const everything = [...shapes.values()].flat();
    const withAll = parse(text, own, allPatterns).unknown;
    const withAny = parse(text, everything, allPatterns);
    for (const { at, token, why } of unknown) {
      let detail = why;
      if (!detail && !withAll.some((u) => u.at === at)) detail = 'uses an ending, particle, or word whose pattern is not taught yet';
      if (!detail && !withAny.unknown.some((u) => u.at === at)) {
        const owner = byId.get([...parse(token, everything, allPatterns).used][0] ?? '');
        if (owner) {
          detail = (lessonOf.get(owner.id) ?? Infinity) > i ? `is the word ${owner.id}, taught later (${where(owner.id)})`
            : listed && !listed.some((w) => w.id === owner.id) ? `is the word ${owner.id}, which is missing from words`
              : `is a form of ${owner.id} that a later file adds`;
        }
      }
      fail(lesson, place, 'untaught-word',
        `"${token}" in "${text}" ${detail ?? 'is not a taught word, a declared form, or a form a taught pattern allows'}`);
    }
    return used;
  };

  // ---- items
  const cues = new Map<string, { id: string; answers: string[] }[]>();
  const cue = (lesson: string, place: string, id: string, text: string, answers: string[]) => {
    const key = cueKey(text);
    if (!key) return;
    const same = cues.get(key) ?? [];
    const mine = answers.map(normalize);
    const clash = same.find((o) => !(o.answers.includes(mine[0]) && mine.includes(o.answers[0])));
    if (clash) {
      fail(lesson, place, 'duplicate-cue', `"${text}" is also the cue of ${clash.id}, so only one answer would be accepted; `
        + 'change a cue, or have each accept the other');
    }
    cues.set(key, [...same, { id, answers: mine }]);
  };
  const spelled = new Map<string, Item>();
  for (const item of byId.values()) {
    const id = item.id;
    const i = lessonOf.get(id);
    const at = where(id);
    if (i === undefined) fail(at, id, 'no-lesson', 'no lesson introduces this item');
    const stage = i === undefined ? '[1-4]' : String(lessons[i].stage);
    const format = item.kind === 'letter' ? /^kl-\d{2}$/ : new RegExp(`^k${item.kind === 'word' ? 'w' : 's'}-${stage}-\\d{3}$`);
    if (!['letter', 'word', 'sentence'].includes(item.kind)) fail(at, id, 'kind', `unknown kind "${item.kind}"`);
    else if (!format.test(id)) {
      const example = item.kind === 'letter' ? 'kl-01' : `k${item.kind === 'word' ? 'w' : 's'}-${i === undefined ? 1 : stage}-001`;
      fail(at, id, 'id-format', `a ${item.kind} id here looks like ${example}`);
    } else if (i !== undefined) {
      const n = Number(lessons[i].id.slice(3));
      const file = ID_RANGES.find((r) => r.stage === lessons[i].stage && n >= r.lessons[0] && n <= r.lessons[1]);
      const range = file?.[item.kind === 'letter' ? 'letters' : item.kind === 'word' ? 'words' : 'sentences'];
      const number = Number(/\d+$/.exec(id)![0]);
      if (!file) fail(at, id, 'id-range', 'its lesson is in no file of ID_RANGES');
      else if (!range) fail(at, id, 'id-range', `${file.file} has no ${item.kind} items`);
      else if (number < range[0] || number > range[1]) {
        fail(at, id, 'id-range', `${file.file} numbers ${item.kind} items ${range[0]} to ${range[1]}, not ${number}`);
      }
    }
    if (![1, 2, 3, 4, 5, 6].includes(item.level)) fail(at, id, 'meta', `level must be 1 to 6, not ${item.level}`);
    if (!['C', 'P', 'H', 'N'].includes(item.politeness)) fail(at, id, 'meta', `politeness must be C, P, H, or N, not ${item.politeness}`);
    if (item.source !== 'AI-written') fail(at, id, 'meta', `source must be AI-written, not "${item.source ?? ''}"`);
    if (item.status !== 'unchecked') fail(at, id, 'meta', `status must be unchecked (nobody fluent has checked it), not "${item.status}"`);
    for (const other of item.notSameDayAs ?? []) {
      if (!byId.has(other)) fail(at, id, 'not-same-day', `${other} does not exist`);
      else if (i !== undefined && lessonOf.get(other) === i) fail(at, id, 'not-same-day', `${other} is in the same lesson`);
    }

    if (item.kind === 'letter') {
      const letter = item.unit.replace(/^-/, '');
      if (!isLetterUnit(item.unit) && !(item.unit.startsWith('-') && FINALS.includes(letter))) {
        fail(at, id, 'letter', `unit "${item.unit}" is not a letter or a final`);
      }
      if (item.korean !== letter) fail(at, id, 'letter', `korean must be the letter ${letter}, not "${item.korean}"`);
      if (item.english !== '') fail(at, id, 'letter', 'a letter has english: \'\'');
      if (!item.hint?.trim()) fail(at, id, 'empty', 'hint is empty');
      english(at, id, item.hint ?? '');
      if (i !== undefined) inEnglish(i, id, item.hint ?? '');
      if (!item.syllables.length) fail(at, id, 'empty', 'a letter needs at least one syllable');
      if (i !== undefined && !lessons[i].units.includes(item.unit)) {
        fail(at, id, 'letter', `the lesson's units do not include ${item.unit}`);
      }
      for (const s of item.syllables) {
        korean(at, id, s);
        if (i !== undefined) units(i, id, s);
        if (!unitsOf(s).includes(item.unit)) fail(at, id, 'letter', `syllable "${s}" does not contain ${item.unit}`);
      }
      continue;
    }

    if (!normalize(item.english)) fail(at, id, 'empty', 'english is empty');
    english(at, id, item.english);
    const answers = [item.korean, ...item.accepted];
    for (const s of answers) {
      korean(at, id, s);
      if (i !== undefined) units(i, id, s);
      const parts = sentences(s);
      parts.forEach((p, n) => {
        const problem = endingProblem(p.text, item.politeness, n === parts.length - 1);
        if (problem) fail(at, id, 'politeness-ending', problem);
      });
      if (item.politeness === 'N' && (item.kind === 'sentence' || words(s).length > 1)) {
        fail(at, id, 'neutral-word', `N is only for single words, not "${s}"`);
      }
    }
    cue(at, id, id, item.english, answers);

    const key = normalize(item.korean);
    const twin = spelled.get(key);
    if (twin) {
      const linked = item.notSameDayAs?.includes(twin.id) || twin.notSameDayAs?.includes(id);
      if (cueKey(twin.english) === cueKey(item.english) || !linked) {
        fail(at, id, 'duplicate', `"${item.korean}" is already ${twin.id}. Teach it once; words spelled alike need `
          + 'different cues, and notSameDayAs');
      }
    } else spelled.set(key, item);

    if (item.kind === 'word') {
      for (const form of item.forms ?? []) {
        korean(at, id, form);
        if (isVerb(item)) {
          if (!endingOf(formStem(form), key)) {
            fail(at, id, 'form-ending', `"${form}" is not a form of ${item.korean} with an ending the course teaches`);
          }
        } else if (/요$/.test(normalize(form))) {
          fail(at, id, 'form-ending', `"${form}" is an ending on a noun; particles come from the pattern`);
        }
      }
      continue;
    }

    if (i === undefined) continue;
    if (lessons[i].stage < 3) fail(at, id, 'sentence-stage', 'sentences start in Stage 3');
    if (!Object.hasOwn(PATTERNS, item.pattern)) fail(at, id, 'pattern', `"${item.pattern}" is not in PATTERNS`);
    else if (!taught[i].has(`pat:${item.pattern}`)) fail(at, id, 'pattern', `pat:${item.pattern} is not taught yet`);
    const listed: WordItem[] = [];
    for (const wordId of item.words) {
      const word = byId.get(wordId);
      if (word?.kind !== 'word') fail(at, id, 'words', `${wordId} is not a word item`);
      else if ((lessonOf.get(wordId) ?? Infinity) > i) fail(at, id, 'words', `${wordId} (${word.korean}) is not taught yet`);
      else listed.push(word);
    }
    for (const s of answers) {
      const used = explain(i, at, id, s, listed);
      if (s !== item.korean) continue;
      for (const w of listed.filter((w) => !used.has(w.id))) {
        fail(at, id, 'words', `${w.id} (${w.korean}) is listed but "${s}" does not use it`);
      }
    }
  }

  // ---- lessons
  const lessonSentences = new Set(items.flatMap((i) => (i.kind === 'sentence' ? [i.korean, ...i.accepted] : [])).map(normalize));
  const checkById = new Map<string, CheckDef>();
  for (const check of checks) {
    if (checkById.has(check.id)) fail('checks', `check ${check.id}`, 'id-unique', 'this check id is used twice');
    checkById.set(check.id, check);
    if (!lessons.some((l) => l.checkId === check.id)) fail('no lesson', `check ${check.id}`, 'no-lesson', 'no lesson runs this check');
  }

  lessons.forEach((lesson, i) => {
    const at = lesson.id;
    const own = lesson.items.flatMap((id) => byId.get(id) ?? []);
    const letterItems = own.filter((x) => x.kind === 'letter').length;
    const newLetters = Math.max(letterItems, lesson.units.filter((u) => isLetterUnit(u) || u.startsWith('-')).length);
    const newWords = own.filter((x) => x.kind === 'word').length;
    if (newLetters > 5) fail(at, 'lesson', 'too-many', `${newLetters} new letters; the limit is 5`);
    if (newWords > 5) fail(at, 'lesson', 'too-many', `${newWords} new words; the limit is 5`);
    for (const unit of lesson.units.filter(isLetterUnit)) {
      if (!own.some((x) => x.kind === 'letter' && x.unit === unit)) fail(at, 'lesson', 'letter', `new letter ${unit} has no letter item here`);
    }
    if (lesson.units.includes('pat:have') && lesson.units.includes('pat:not-have')) {
      fail(at, 'lesson', 'not-same-day', 'pat:have and pat:not-have are opposites, so they go on different days');
    }
    if (!lesson.title.trim()) fail(at, 'lesson', 'empty', 'title is empty');
    english(at, 'title', lesson.title);
    inEnglish(i, 'title', lesson.title);
    lesson.pages.forEach((page, n) => {
      english(at, `page ${n + 1}`, page);
      inEnglish(i, `page ${n + 1}`, page);
    });
    for (const s of lesson.syllables) {
      korean(at, 'syllables', s);
      units(i, 'syllables', s);
    }
    for (const set of lesson.earSets) {
      const letters = (SOUND_SETS[set] ?? []).filter((l) => taught[i].has(l));
      if (letters.length < 2) fail(at, 'ear sets', 'ear', `set "${set}" needs at least two of its letters taught by now`);
    }
    if ((lesson.type === 'check') !== (lesson.checkId !== undefined)) {
      fail(at, 'lesson', 'check', 'a lesson has a checkId exactly when its type is check');
    }
    if (lesson.type === 'check' && (lesson.units.length || lesson.items.length)) {
      fail(at, 'lesson', 'check', 'a check lesson teaches nothing new');
    }
    if (lesson.checkId === undefined) return;
    const check = checkById.get(lesson.checkId);
    if (!check) return fail(at, 'lesson', 'check', `check ${lesson.checkId} does not exist`);

    // ---- the check, judged by what is taught at this lesson
    const practiced = new Set([
      ...lessons.slice(0, i + 1).flatMap((l) => l.syllables),
      ...items.filter((x) => (lessonOf.get(x.id) ?? Infinity) <= i).flatMap((x) => (x.kind === 'letter' ? x.syllables : [x.korean])),
    ].flatMap((s) => [...normalize(s)])); // syllables
    const testable = new Set([...byId.values()].filter((x) => x.recognizeOnly).map((x) => normalize(x.korean)));
    const keys = new Set<string>();
    if (!check.parts.length) fail(at, `check ${check.id}`, 'check', 'it has no parts');
    const partIds = new Set<string>();
    for (const part of check.parts) {
      const place = `check ${check.id} part ${part.id}`;
      if (partIds.has(part.id)) fail(at, place, 'id-unique', 'this part id is used twice');
      partIds.add(part.id);
      if (!['spell', 'ear', 'english'].includes(part.mode)) fail(at, place, 'check', `unknown mode "${part.mode}"`);
      if (!positive(part.count) || !positive(part.need) || part.need > part.count) {
        fail(at, place, 'check', `need (${part.need}) must be 1 to count (${part.count})`);
      }
      if (part.mode === 'ear' && !(part.set && SOUND_SETS[part.set])) fail(at, place, 'ear', 'an ear part needs a set');
      const distinct = new Set(part.pool.map((q) => normalize(q.korean))).size;
      if (distinct < part.count * 2) {
        fail(at, place, 'pool-size', `${distinct} different questions; a retake needs at least ${part.count * 2} (twice count)`);
      }
      // A sitting takes ceil(count / 2) unpracticed questions and the rest practiced (pick() in checks.ts), and a
      // retake or a swap needs as many again.
      const fresh = part.pool.filter((q) => q.unpracticed).length;
      if (fresh || (lesson.stage === 1 && part.mode === 'spell')) {
        for (const [name, have, needed] of [
          ['unpracticed', fresh, 2 * Math.ceil(part.count / 2)],
          ['practiced', part.pool.length - fresh, 2 * Math.floor(part.count / 2)],
        ] as const) {
          if (have < needed) {
            fail(at, place, 'pool-size', `${have} ${name} questions; half of each sitting is ${name}, and a retake needs ${needed}`);
          }
        }
      }
      if (lesson.stage >= 3 && check.total === undefined && part.mode === 'english' && part.need < Math.ceil(part.count * 0.9)) {
        fail(at, place, 'check', `need must be at least 9 of 10 (${Math.ceil(part.count * 0.9)} of ${part.count})`);
      }
      for (const q of part.pool) question(i, at, `${place} question ${q.key}`, part, q, keys, practiced, testable);
    }
    const asked = check.parts.reduce((n, p) => n + p.count, 0);
    if (check.total !== undefined && (!positive(check.total) || check.total > asked)) {
      fail(at, `check ${check.id}`, 'check', `total (${check.total}) must be 1 to the questions asked (${asked})`);
    }
    if (lesson.stage >= 3 && check.total !== undefined && check.total < Math.ceil(asked * 0.9)) {
      fail(at, `check ${check.id}`, 'check', `total must be at least 9 of 10 (${Math.ceil(asked * 0.9)} of ${asked})`);
    }
    if (lesson.stage === 4) {
      // Each half: 9 of 10 sentences typed from English, from at least 20 unseen ones.
      const typed = check.parts.filter((p) => p.mode === 'english');
      const unseen = new Set(typed.flatMap((p) => p.pool.map((q) => q.korean))
        .filter((s) => words(s).length > 1 && !lessonSentences.has(normalize(s))).map(normalize));
      if (typed.reduce((n, p) => n + p.count, 0) < 10) {
        fail(at, `check ${check.id}`, 'sentence-check', 'a Stage 4 half asks at least 10 sentences typed from English');
      }
      if (unseen.size < 20) {
        fail(at, `check ${check.id}`, 'sentence-check', `${unseen.size} unseen sentences; a Stage 4 half needs at least 20`);
      }
      if (!check.words || check.words.learnedNow < 0.9) {
        fail(at, `check ${check.id}`, 'sentence-check', 'a Stage 4 half needs words with learnedNow 0.9');
      }
    }
    if (check.words) {
      const place = `check ${check.id} words`;
      for (const share of ['everPassed', 'learnedNow'] as const) {
        const v = check.words[share];
        if (!(v >= 0 && v <= 1)) fail(at, place, 'check', `${share} is a share from 0 to 1, not ${v}`);
      }
      for (const id of check.words.ids) {
        const word = byId.get(id);
        if (word?.kind !== 'word') fail(at, place, 'check', `${id} is not a word item`);
        else if ((lessonOf.get(id) ?? Infinity) > i) fail(at, place, 'check', `${id} (${word.korean}) is not taught yet`);
        else if (word.recognizeOnly) fail(at, place, 'recognize-only', `${id} (${word.korean}) is never tested`);
      }
    }
  });

  function question(i: number, at: string, place: string, part: CheckDef['parts'][number], q: Question,
    keys: Set<string>, practiced: ReadonlySet<string>, untested: ReadonlySet<string>) {
    if (/^(build|silent|hidden|disputed):/.test(q.key)) {
      fail(at, place, 'key', 'a key may not start with build:, silent:, hidden:, or disputed:, which saved results use');
    }
    if (keys.has(q.key)) fail(at, place, 'id-unique', 'this question key is used twice in the check');
    keys.add(q.key);
    for (const s of [q.korean, ...q.accepted]) {
      korean(at, place, s);
      units(i, place, s);
    }
    if (part.mode === 'spell') {
      // Without english a spelling is judged by sound, which is only right for made-up syllables.
      const real = lessons[i].stage > 1
        || [...byId.values()].some((x) => x.kind !== 'letter' && normalize(x.korean) === normalize(q.korean));
      if (real && !normalize(q.english ?? '')) {
        fail(at, place, 'empty', `"${q.korean}" is a real word, so a spelling question needs english`);
      }
      for (const s of q.accepted.filter((s) => !soundsSame(s, q.korean))) {
        fail(at, place, 'accepted', `accepted "${s}" does not sound like "${q.korean}"`);
      }
    }
    if (untested.has(normalize(q.korean))) fail(at, place, 'recognize-only', `"${q.korean}" is never tested`);
    const seen = q.unpracticed ? [...normalize(q.korean)].filter((ch) => practiced.has(ch)) : [];
    if (seen.length) {
      fail(at, place, 'unpracticed', `"${q.korean}" is marked unpracticed, but a lesson list or word already has ${seen.join(' ')}`);
    }
    if (q.english !== undefined) english(at, place, q.english);
    if (part.mode === 'english') {
      if (!normalize(q.english ?? '')) fail(at, place, 'empty', 'a question typed from English needs english');
      else cue(at, place, place, q.english!, [q.korean, ...q.accepted]);
    }
    if (part.mode === 'ear') return ear(i, at, place, part.set, q);
    // Real words and sentences. Stage 1 spelling also has made-up syllables, which aren't words.
    const stage = lessons[i].stage;
    if (part.mode === 'spell' && stage === 1) return;
    const isWord = wordItems.some((w) => normalize(w.korean) === normalize(q.korean));
    if (isWord) {
      if (!taughtWords(i).some((w) => normalize(w.korean) === normalize(q.korean))) {
        fail(at, place, 'untaught-word', `"${q.korean}" is a word taught later`);
      }
      return;
    }
    if (stage >= 3 && lessonSentences.has(normalize(q.korean))) {
      fail(at, place, 'seen-sentence', `"${q.korean}" appears in a lesson; checks use new sentences`);
    }
    for (const s of [q.korean, ...q.accepted]) explain(i, at, place, s, null);
  }

  function ear(i: number, at: string, place: string, set: SoundSet | undefined, q: Question) {
    if (!set || !SOUND_SETS[set]) return;
    if (q.set !== undefined && q.set !== set) fail(at, place, 'ear', `its set "${q.set}" is not the part's set "${set}"`);
    for (const s of q.accepted.filter((s) => !soundsSame(s, q.korean))) {
      fail(at, place, 'ear', `accepted "${s}" does not sound like "${q.korean}"`);
    }
    const letters = SOUND_SETS[set];
    const chars = [...q.korean.normalize('NFC')];
    const n = chars.findIndex((ch) => {
      const s = decompose(ch);
      return !!s && (letters.includes(s.initial) || letters.includes(s.vowel));
    });
    if (n < 0) {
      return fail(at, place, 'same-sound', `"${q.korean}" has no ${letters.join('/')} as a starting consonant or vowel; `
        + 'as finals, its choices would sound the same');
    }
    const s = decompose(chars[n])!;
    const inInitial = letters.includes(s.initial);
    const choices = letters.filter((l) => taught[i].has(l)).map((l) => chars.map((ch, m) =>
      (m === n ? compose(inInitial ? l : s.initial, inInitial ? s.vowel : l, s.final)! : ch)).join(''));
    if (choices.length < 2) return fail(at, place, 'ear', `fewer than two letters of set "${set}" are taught`);
    choices.forEach((a, x) => {
      const b = choices.slice(x + 1).find((c) => soundsSame(a, c));
      if (b) fail(at, place, 'same-sound', `the choices "${a}" and "${b}" sound the same`);
    });
  }

  // ---- what must be there
  const finished = typeof upTo === 'number' ? upTo : 0;
  const limit = typeof upTo === 'string' ? upTo : lessons.at(-1)?.id;
  const lastRequired = finished || (limit && !limit.startsWith('s1-')) ? STAGE1.length : Number(limit?.slice(3) ?? 0);
  for (let n = 1; n <= Math.min(lastRequired, STAGE1.length); n++) {
    const id = lessonId(1, n);
    const lesson = lessons.find((l) => l.id === id);
    if (!lesson) {
      fail(id, 'lesson', 'required', 'this lesson is missing');
      continue;
    }
    const row = STAGE1[n - 1];
    const newUnits = lesson.units.filter((u) => !u.startsWith('pat:'));
    for (const unit of row.units.filter((u) => !newUnits.includes(u))) fail(id, 'lesson', 'required', `units must include ${unit}`);
    for (const unit of newUnits.filter((u) => !row.units.includes(u) && (isLetterUnit(u) || u.startsWith('-')))) {
      fail(id, 'lesson', 'required', `rebuild-plan.md does not teach ${unit} in this lesson`);
    }
    for (const [word] of row.words) {
      if (!lesson.items.some((x) => byId.get(x)?.kind === 'word' && byId.get(x)!.korean === word)) {
        fail(id, word, 'required', `the word ${word} must be introduced in this lesson`);
      }
    }
    for (const s of (row.syllables ?? []).filter((s) => !lesson.syllables.includes(s))) {
      fail(id, s, 'required', `the syllable ${s} must be in this lesson`);
    }
    if (row.earSets) {
      if (lesson.type !== 'ear') fail(id, 'lesson', 'required', 'this is an ear training lesson (type ear)');
      for (const set of row.earSets.filter((s) => !lesson.earSets.includes(s))) fail(id, 'ear sets', 'required', `must include "${set}"`);
    }
  }

  // Brothers and sisters: 형 and 누나 come first, and 오빠 and 언니 are only for recognizing.
  const introduced = (text: string) => wordItems.find((w) => w.korean === text && lessonOf.has(w.id));
  for (const later of ['오빠', '언니']) {
    const word = introduced(later);
    if (!word) continue;
    if (!word.recognizeOnly) fail(where(word.id), word.id, 'recognize-only', `${later} must have recognizeOnly: true`);
    for (const first of ['형', '누나']) {
      const other = introduced(first);
      if (!other || lessonOf.get(other.id)! >= lessonOf.get(word.id)!) {
        fail(where(word.id), word.id, 'order', `${first} must be taught before ${later}`);
      }
    }
  }

  // ---- a pattern's own check shows the pattern
  function covers(partId: string, pattern: string): boolean {
    return partId.startsWith('pat:') && partId.slice(4).split(',').includes(pattern);
  }
  for (const check of checks) {
    for (const part of check.parts.filter((p) => p.id.startsWith('pat:'))) {
      const at = lessons.find((l) => l.checkId === check.id)?.id ?? 'no lesson';
      const named = part.id.slice(4).split(',');
      for (const n of named.filter((n) => !Object.hasOwn(PATTERNS, n))) {
        fail(at, `check ${check.id} part ${part.id}`, 'pattern', `"${n}" is not in PATTERNS`);
      }
      for (const q of part.pool) {
        if (!named.some((n) => PATTERNS[n]?.shows?.(q.korean) ?? true)) {
          fail(at, `check ${check.id} part ${part.id} question ${q.key}`, 'pattern', `"${q.korean}" does not use ${part.id.slice(4)}`);
        }
      }
    }
  }

  // ---- finished stages have their checks
  for (let stage = 1; stage <= finished; stage++) {
    const name = `stage ${stage}`;
    const stageLessons = lessons.filter((l) => l.stage === stage);
    if (!stageLessons.length) {
      fail(name, 'lessons', 'required', 'the stage has no lessons');
      continue;
    }
    const stageChecks = stageLessons.flatMap((l) => checkById.get(l.checkId ?? '') ?? []);
    /** A part passed on its own mark: a check with a total ignores it. */
    const has = (mode: string, count: number, need: number, set?: SoundSet) => stageChecks.some((c) => c.total === undefined
      && c.parts.some((p) => p.mode === mode && p.count === count && p.need >= need && (set === undefined || p.set === set)));
    const tested = (everPassed: number, learnedNow: number) => {
      const covered = new Set(stageChecks.flatMap((c) =>
        (c.words && c.words.everPassed >= everPassed && c.words.learnedNow >= learnedNow ? c.words.ids : [])));
      for (const w of wordItems) {
        if (!w.recognizeOnly && stageLessons.some((l) => l.items.includes(w.id)) && !covered.has(w.id)) {
          fail(name, w.id, 'stage-check', `${w.korean} is in no check's words with everPassed ${everPassed} and learnedNow ${learnedNow}`);
        }
      }
    };
    if (stage === 1) {
      if (!has('spell', 20, 18)) fail(name, 'check', 'stage-check', 'needs a spell part with count 20 and need 18, and no total');
      for (const set of STAGE1_SETS) {
        if (!has('ear', 20, 16, set)) {
          fail(name, 'check', 'stage-check', `needs an ear part for set "${set}" with count 20 and need 16, and no total`);
        }
      }
      tested(1, 0);
    } else if (stage === 2) {
      const both = stageChecks.some((c) => c.total === 27
        && c.parts.some((p) => p.mode === 'spell' && p.count === 15)
        && c.parts.some((p) => p.mode === 'english' && p.count === 15));
      if (!both) fail(name, 'check', 'stage-check', 'needs one check with 15 spell and 15 english questions, and total: 27');
      tested(1, 0.9);
    } else if (stage === 3) {
      const final = stageChecks.some((c) => {
        const typed = c.parts.filter((p) => p.mode === 'english');
        return typed.reduce((n, p) => n + p.count, 0) === 30 && (c.total ?? typed.reduce((n, p) => n + p.need, 0)) >= 27;
      });
      if (!final) fail(name, 'check', 'stage-check', 'needs a final check of 30 sentences from English, passing at 27');
      // Each pattern has its own 9 of 10, in a later check.
      stageLessons.forEach((l, i) => {
        for (const unit of l.units.filter((u) => u.startsWith('pat:'))) {
          const pattern = unit.slice(4);
          const own = stageLessons.slice(i + 1).flatMap((x) => checkById.get(x.checkId ?? '') ?? [])
            .filter((c) => c.total === undefined).flatMap((c) => c.parts)
            .some((p) => p.mode === 'english' && p.count >= 10 && p.need >= Math.ceil(p.count * 0.9) && covers(p.id, pattern));
          if (!own) {
            fail(l.id, unit, 'stage-check', `no later check has its own part for it: id 'pat:${pattern}', 10 sentences, need 9, no total`);
          }
        }
      });
    } else tested(0, 0.9);
  }

  return errors;
}
