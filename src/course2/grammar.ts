// The sentence patterns and verb endings the course knows, as data, and a walker that checks a sentence
// against them. It reads word shapes, not grammar.
import { compose, decompose } from '../hangul/jamo.ts';
import { normalize } from '../judge.ts';
import type { Item } from './types';

export type WordItem = Extract<Item, { kind: 'word' }>;

// ---------------------------------------------------------------- patterns

/** A particle or copula: [after a final consonant, after a vowel]. */
type Particle = readonly [string, string];
const same = (p: string): Particle => [p, p];
const TOPIC: Particle = ['은', '는'];
const SUBJECT: Particle = ['이', '가'];
/** Particles that 는 and 도 can follow: 에서는, 한테도. */
const STACKABLE = ['에', '에서', '한테', '께', '부터', '까지', '으로', '로'];

export interface Pattern {
  what: string;
  particles?: readonly Particle[];
  /** Words that stand alone: 안 and 못 go before a verb, 거예요 after a -(으)ㄹ form. */
  words?: Readonly<Record<string, 'beforeVerb' | 'afterL' | 'afterLCasual'>>;
  /** A helper verb, and the ending the word before it needs. */
  aux?: { verb: string; after: string };
  /** Whether a sentence shows this pattern, for the check of its own that Stage 3 asks for. */
  shows?: (sentence: string) => boolean;
}
const has = (re: RegExp) => (s: string) => re.test(s);
const hasPast = (s: string) => [...s].some((ch, i) => decompose(ch)?.final === 'ㅆ' && /^[어습]/.test(s[i + 1] ?? ''))
  && !/겠/.test(s);

/** Taught with 'pat:<name>' in a lesson's units. */
export const PATTERNS: Readonly<Record<string, Pattern>> = {
  be: { what: '이에요/예요', particles: [TOPIC, ['이에요', '예요']], shows: has(/(이에요|예요|이었어요|였어요)/) },
  this: { what: '이거, 그거, 저거', particles: [TOPIC], shows: has(/(이거|그거|저거|이건|그건|저건|이게|그게|저게)/) },
  have: { what: '있어요', particles: [SUBJECT], shows: has(/있/) },
  'not-have': { what: '없어요', particles: [SUBJECT], shows: has(/없/) },
  object: { what: '을/를', particles: [['을', '를']], shows: has(/[을를](\s|$)/) },
  not: { what: '안', words: { 안: 'beforeVerb' }, shows: has(/(^|\s)안\s/) },
  to: { what: '에', particles: [same('에')], shows: has(/에(는|도)?(\s|$)/) },
  at: { what: '에서', particles: [same('에서')], shows: has(/(에서|어디서|여기서|거기서|저기서)/) },
  question: { what: '뭐, 어디, 누구, 언제', shows: has(/(뭐|뭘|무슨|어디|누구|누가|언제|몇|얼마|왜|어때)/) },
  want: { what: '-고 싶어요', aux: { verb: '싶다', after: 'go' }, shows: has(/싶/) },
  past: { what: '-았/었어요', particles: [['이었어요', '였어요']], shows: hasPast },
  present: { what: 'present tense' },
  casual: { what: 'casual endings', particles: [['이야', '야']] },
  also: { what: '도', particles: [same('도')] },
  and: { what: '하고, (이)랑', particles: [same('하고'), ['이랑', '랑']] },
  only: { what: '만', particles: [same('만')] },
  toward: { what: '(으)로', particles: [['으로', '로']] },
  'from-until': { what: '부터, 까지', particles: [same('부터'), same('까지')] },
  'to-person': { what: '한테, 께, 께서', particles: [same('한테'), same('께'), same('께서')] },
  of: { what: '의', particles: [same('의')] },
  cannot: { what: '못', words: { 못: 'beforeVerb' } },
  'long-not': { what: '-지 않아요', aux: { verb: '않다', after: 'ji' } },
  'go-to': { what: '-(으)러 가다' },
  because: { what: '-아서/어서', particles: [['이라서', '라서']] },
  since: { what: '-(으)니까', particles: [['이니까', '니까']] },
  shall: { what: '-(으)ㄹ래요' },
  background: { what: '-는데', particles: [same('인데')] },
  will: { what: '-(으)ㄹ 거예요', particles: [same('일')], words: { 거예요: 'afterL', 거야: 'afterLCasual' } },
  honorific: { what: '-(으)시-, 드세요, 계세요', particles: [['이세요', '세요']] },
  request: { what: '-(으)세요, 주세요' },
  modifier: { what: 'a verb or adjective before a noun: 큰, 하얀, 먹는' },
};

// ---------------------------------------------------------------- endings

/**
 * How an ending joins its verb:
 *   stem  to the bare stem: 먹고, 가지, 사는데
 *   aeo   to the 아/어 form: 먹어요, 가서, 해
 *   eu    after a vowel or ㄹ, or with 으: 가러, 먹으러
 *   l     after a syllable ending in ㄹ: 갈, 먹을래요
 *   n     after a syllable ending in ㄴ: 큰데, 좋은
 *   past  after the ㅆ of the past: 갔어요, 먹었는데
 */
export interface Ending {
  name: string;
  join: 'stem' | 'aeo' | 'eu' | 'l' | 'n' | 'past';
  suffix: string;
  /** Any one of these patterns allows it. A casual ending needs pat:casual too. */
  needs: readonly string[];
  casual?: true;
  /** Only for this verb. */
  only?: string;
}

const PRESENT = ['present', 'have', 'not-have', 'object'];
const end = (name: string, join: Ending['join'], suffix: string, needs: readonly string[], more: Partial<Ending> = {}): Ending =>
  ({ name, join, suffix, needs, ...more });

/** The first that fits wins, so the more particular ones come first. */
export const ENDINGS: readonly Ending[] = [
  end('past', 'past', '어요', ['past']),
  end('past casual', 'past', '어', ['past'], { casual: true }),
  end('past -는데', 'past', '는데', ['background']),
  end('past -으니까', 'past', '으니까', ['since']),
  end('request', 'eu', '세요', ['request', 'honorific']),
  end('honorific', 'eu', '셔요', ['honorific']),
  end('honorific casual', 'eu', '셔', ['honorific'], { casual: true }),
  end('shall', 'l', '래요', ['shall']),
  end('shall casual', 'l', '래', ['shall'], { casual: true }),
  end('since', 'eu', '니까', ['since']),
  end('go-to', 'eu', '러', ['go-to']),
  end('background', 'stem', '는데', ['background']),
  end('background', 'n', '데', ['background']),
  end('go', 'stem', '고', ['want']),
  end('ji', 'stem', '지', ['long-not']),
  end('not-but', 'stem', '라', ['be'], { only: '아니다' }),
  end('casual not', 'stem', '야', ['be', ...PRESENT], { casual: true, only: '아니다' }),
  end('because', 'aeo', '서', ['because']),
  end('present', 'aeo', '요', PRESENT),
  end('l', 'l', '', ['will']),
  end('casual', 'aeo', '', PRESENT, { casual: true }),
  end('modifier', 'stem', '는', ['modifier']),
  end('modifier', 'n', '', ['modifier']),
];

/** Verbs that are only used to or about elders. */
const HONORIFIC_VERBS = ['드시다', '계시다', '주무시다', '잡수시다'];

// ---------------------------------------------------------------- conjugation

// Which stems are irregular, by how they end. 묻다 is both (ask, bury), so it allows both.
const ends = (stem: string, list: string) => list.split(' ').some((s) => stem.endsWith(s));
const REGULAR_B = '입 잡 좁 씹 뽑 업 접 집 수줍';
const IRREGULAR_D = '듣 걷 싣 긷 깨닫 일컫';
const IRREGULAR_S = '낫 짓 붓 잇 긋 젓';
const REGULAR_H = '좋 놓 넣 낳 쌓 닿 찧';
/** 르 stems that only drop ㅡ (따라), and don't double the ㄹ (몰라). */
const PLAIN_REU = '따르 치르 들르 우러르';

const last = (s: string) => decompose(s.at(-1) ?? '');
/**
 * Stems of common beginner adjectives, which take neither 는 nor 는데: 좋은, 비싼데. An item doesn't say
 * whether it is a verb, so this is a list. 있다, 없다, and their compounds (맛있는) are left out on purpose.
 */
const ADJECTIVES = ('좋 싫 크 작 많 적 싸 비싸 바쁘 예쁘 아프 고프 배고프 기쁘 슬프 나쁘 춥 덥 뜨겁 차갑 따뜻하 시원하 '
  + '맵 달 짜 싱겁 어렵 쉽 즐겁 귀엽 아름답 새롭 가깝 멀 길 짧 높 낮 넓 좁 깊 얕 두껍 얇 무겁 가볍 빠르 느리 젊 '
  + '건강하 피곤하 행복하 조용하 깨끗하 편하 불편하 필요하 중요하 유명하 친절하 착하 똑똑하 심심하 복잡하 간단하 '
  + '이상하 위험하 안전하 한가하 미안하 죄송하 뚱뚱하 날씬하 게으르 부지런하 외롭 무섭 놀랍 부럽 부드럽 시끄럽 더럽 '
  + '반갑 고맙 힘들 수줍 괜찮 같 다르 아니 싶 그렇 이렇 저렇 어떻 하얗 까맣 빨갛 파랗 노랗 푸르 검 붉 밝 맑 흐리').split(' ');
/** `base` is the word's korean: the dictionary form, or a 요 form such as 비싸요. */
const isAdjective = (base: string) => (base.endsWith('다') ? ADJECTIVES.includes(base.slice(0, -1))
  : ADJECTIVES.some((stem) => aeoForms(stem).some((form) => `${form}요` === base)));
/** The word with its last syllable changed. */
function change(word: string, parts: { vowel?: string; final?: string | null }): string {
  const s = last(word)!;
  const final = parts.final === null ? undefined : parts.final ?? s.final;
  return word.slice(0, -1) + compose(s.initial, parts.vowel ?? s.vowel, final);
}
const bright = (vowel: string | undefined) => vowel !== undefined && 'ㅏㅗㅑ'.includes(vowel);

/** The irregular kind of a stem's final consonant: 'both' for 묻다. */
function irregular(stem: string): boolean | 'both' {
  switch (last(stem)?.final) {
    case 'ㅂ': return !ends(stem, REGULAR_B);
    case 'ㄷ': return stem.endsWith('묻') ? 'both' : ends(stem, IRREGULAR_D);
    case 'ㅅ': return ends(stem, IRREGULAR_S);
    case 'ㅎ': return !ends(stem, REGULAR_H);
    default: return false;
  }
}

/** Every right 아/어 form of a stem: 먹어, 가, 해, 추워, 몰라. Without the 요. */
export function aeoForms(stem: string): string[] {
  const s = last(stem);
  if (!s) return [];
  const before = stem.slice(0, -1);
  const aeo = (vowel: string) => (bright(vowel) ? '아' : '어');
  const odd = irregular(stem);
  if (s.final) {
    const regular = stem + aeo(s.vowel);
    if (s.final === 'ㄹ' && stem.endsWith('말')) return [regular, change(stem, { final: null })]; // 하지 마
    if (stem.endsWith('재미있')) return [regular, `${stem.slice(0, -3)}재밌어`]; // 재밌어요, 재밌었어요
    if (!odd) return stem.endsWith('놓') ? [regular, change(stem, { vowel: 'ㅘ', final: null })] : [regular];
    if (s.final === 'ㅂ') return [change(stem, { final: null }) + (ends(stem, '돕 곱') ? '와' : '워')];
    if (s.final === 'ㄷ') return [change(stem, { final: 'ㄹ' }) + aeo(s.vowel), ...(odd === 'both' ? [regular] : [])];
    if (s.final === 'ㅅ') return [change(stem, { final: null }) + aeo(s.vowel)];
    // ㅎ: 그래, 어때, 하얘, 퍼레.
    const vowels: Record<string, string[]> = { ㅏ: ['ㅐ'], ㅓ: ['ㅐ', 'ㅔ'], ㅑ: ['ㅒ'], ㅕ: ['ㅖ'] };
    return (vowels[s.vowel] ?? []).map((vowel) => change(stem, { vowel, final: null }));
  }
  if (stem.endsWith('하')) return [`${before}해`, `${stem}여`];
  if (stem === '아니') return ['아니에', '아니어'];
  if (ends(stem, '그러 이러 저러 어쩌')) return [change(stem, { vowel: 'ㅐ' })];
  if (stem === '푸') return ['퍼'];
  if (s.vowel === 'ㅡ') {
    const previous = last(before);
    const dropped = change(stem, { vowel: bright(previous?.vowel) ? 'ㅏ' : 'ㅓ' });
    if (s.initial !== 'ㄹ' || !previous || ends(stem, PLAIN_REU)) return [dropped];
    if (stem.endsWith('푸르')) return [`${stem}러`];
    return previous.final ? [dropped]
      : [change(before, { final: 'ㄹ' }) + (bright(previous.vowel) ? '라' : '러')];
  }
  const fused: Record<string, string> = { ㅗ: 'ㅘ', ㅜ: 'ㅝ', ㅣ: 'ㅕ', ㅚ: 'ㅙ' };
  switch (s.vowel) {
    case 'ㅏ': case 'ㅓ': case 'ㅕ': return [stem];
    case 'ㅐ': case 'ㅔ': return [stem, `${stem}어`];
    case 'ㅗ': return s.initial === 'ㅇ' ? [change(stem, { vowel: 'ㅘ' })] : [change(stem, { vowel: 'ㅘ' }), `${stem}아`];
    case 'ㅜ': case 'ㅣ': case 'ㅚ': return [change(stem, { vowel: fused[s.vowel] }), `${stem}어`];
    default: return [`${stem}어`];
  }
}

/** The stem as an (으) ending takes it. `drops` is for endings in ㄴ or ㅅ, before which ㄹ goes: 사니까. */
function euForm(stem: string, drops: boolean): string[] {
  const s = last(stem);
  if (!s?.final) return [stem];
  if (s.final === 'ㄹ') return drops ? [change(stem, { final: null })] : [stem];
  const odd = irregular(stem);
  const regular = `${stem}으`;
  if (!odd) return [regular];
  if (s.final === 'ㅂ') return [`${change(stem, { final: null })}우`];
  if (s.final === 'ㄷ') return [`${change(stem, { final: 'ㄹ' })}으`, ...(odd === 'both' ? [regular] : [])];
  if (s.final === 'ㅅ') return [`${change(stem, { final: null })}으`];
  return [change(stem, { final: null })]; // ㅎ: 어떠세요, 하얀
}

/** The stem with ㄹ or ㄴ under it: 갈, 먹을, 큰, 하얀, 먼. */
const withFinal = (stem: string, final: 'ㄹ' | 'ㄴ') =>
  (last(stem)?.final === 'ㄹ' ? [stem] : euForm(stem, false))
    .map((s) => (last(s)?.final && !(final === 'ㄴ' && last(s)?.final === 'ㄹ') ? s : change(s, { final })));

/** Whether the ending can follow `rest`. A stem of null means the word was given only as a 요 form. */
function joins(rest: string, stem: string | null, ending: Ending, base: string): boolean {
  const tail = last(rest);
  if (!tail) return false;
  switch (ending.join) {
    case 'stem': {
      const neun = ending.suffix.startsWith('는');
      if (neun && isAdjective(base)) return false;
      // ㄹ goes before 는: 사는데, 만드는.
      return stem === null || rest === (neun && last(stem)?.final === 'ㄹ' ? change(stem, { final: null }) : stem);
    }
    case 'aeo':
      if (stem !== null) return aeoForms(stem).includes(rest);
      return !tail.final && 'ㅏㅓㅕㅐㅘㅝㅙㅒ'.includes(tail.vowel);
    case 'eu': {
      // 드시다 has its 시 already: 드세요.
      if (/^[세셔]/.test(ending.suffix) && HONORIFIC_VERBS.includes(base)) return rest === base.slice(0, -2);
      return stem === null ? !tail.final : euForm(stem, /^[니세셔]/.test(ending.suffix)).includes(rest);
    }
    case 'l': return stem === null ? tail.final === 'ㄹ' : withFinal(stem, 'ㄹ').includes(rest);
    // With no stem, 는 is left to the stem endings above, so that 비싸는데 doesn't pass as -ㄴ데.
    case 'n': return stem === null ? tail.final === 'ㄴ' && !rest.endsWith('는') : withFinal(stem, 'ㄴ').includes(rest);
    case 'past': return false; // handled by endingOf
  }
}

/** Whether `rest` is a past stem: the 아/어 form with ㅆ, or (으)셨. */
function isPast(rest: string, stem: string): boolean {
  return aeoForms(stem).some((f) => !last(f)!.final && change(f, { final: 'ㅆ' }) === rest)
    || (rest.endsWith('셨') && euForm(stem, true).includes(rest.slice(0, -1)));
}

export interface Read {
  name: string;
  /** Each group needs one of its patterns taught. */
  needs: (readonly string[])[];
}

/** Which ending a verb form has, or null for one the course doesn't teach. `base` is the word's korean. */
export function endingOf(form: string, base: string): Read | null {
  if (form.includes('겠')) return null;
  const stem = base.endsWith('다') ? base.slice(0, -1) : null;
  if (stem === null && decompose(form[0] ?? '')?.initial !== decompose(base[0] ?? '')?.initial) return null;
  for (const e of ENDINGS) {
    if (!form.endsWith(e.suffix) || (e.only && e.only !== base)) continue;
    const rest = form.slice(0, form.length - e.suffix.length);
    const needs: (readonly string[])[] = [e.needs];
    if (e.join === 'past') {
      // A ㅆ that the word itself doesn't have there marks the past: 갔어요, but not 있어요.
      const at = rest.length - 1;
      if (last(rest)?.final !== 'ㅆ' || base[at] === rest[at]) continue;
      if (stem && !isPast(rest, stem)) continue;
      // 셨 that isn't the stem's own 시 is the honorific: 가셨어요, but not 마셨어요.
      if (rest.endsWith('셨') && stem?.[at] !== '시') needs.push(['honorific']);
      if (e.name !== 'past' && e.name !== 'past casual') needs.push(['past']);
    } else {
      if (!joins(rest, stem, e, base)) continue;
    }
    if (e.casual) needs.push(['casual']);
    if (HONORIFIC_VERBS.includes(base)) needs.push(['honorific']);
    return { name: e.name, needs };
  }
  return null;
}

/** Verbs and adjectives, whose other shapes are endings. 바다 is a noun: it has no forms and no "to". */
export const isVerb = (w: WordItem) =>
  /[다요]$/.test(w.korean) && ((w.forms?.length ?? 0) > 0 || /^to /i.test(w.english));

/** "갈 거예요" declares 갈: 거예요 comes from the pattern. */
export const formStem = (form: string) => normalize(form.replace(/\s+거(예요|야)[.?!]?$/, ''));

// ---------------------------------------------------------------- walking a sentence

/** One way a word can appear in a sentence: its parts, and what its ending needs. */
export interface Shape { id: string; parts: string[]; noun: boolean; verb: boolean; ending?: Read; action?: boolean }

export const words = (s: string) => s.split(/\s+/).map(normalize).filter(Boolean);

/** A X하다 action verb takes 안 and 못 after its noun: 공부 안 해요. */
const isAction = (w: WordItem) =>
  w.korean.endsWith('하다') && w.korean.length > 2 && !/^to be /i.test(w.english) && !/^(좋아|싫어)하다$/.test(w.korean);

export function shapesOf(w: WordItem): Shape[] {
  const verb = isVerb(w);
  const shape = (s: string, ending?: Read): Shape =>
    ({ id: w.id, parts: words(s), noun: !verb, verb: verb || w.korean.endsWith('요'), ending, action: isAction(w) });
  const own = [w.korean, ...w.accepted];
  if (!verb) return [...own, ...(w.forms ?? [])].map((s) => shape(s));
  return [
    // A verb's dictionary form isn't used inside a sentence.
    ...(w.korean.endsWith('다') ? [] : own.map((s) => shape(s))),
    ...(w.forms ?? []).flatMap((f) => {
      const stem = formStem(f);
      const ending = endingOf(stem, normalize(w.korean));
      return ending ? [shape(stem, ending)] : [];
    }),
  ];
}

interface Token { verb: boolean; action?: boolean; ending?: string; word?: 'beforeVerb' | 'l' }

/**
 * Walks a sentence with the shapes given and the patterns named. Returns the places nothing explains
 * (by position, with a reason where there is one), and the words used.
 */
export function parse(text: string, shapes: readonly Shape[], taught: ReadonlySet<string>) {
  const parts = words(text);
  const patterns = [...taught].flatMap((name) => (Object.hasOwn(PATTERNS, name) ? [PATTERNS[name]] : []));
  const particles = patterns.flatMap((p) => p.particles ?? []);
  const allowed = (r: Read | undefined) => !r || r.needs.every((group) => group.some((n) => taught.has(n)));
  const unknown: { at: number; token: string; why?: string }[] = [];
  const used = new Set<string>();
  const tokens: (Token | null)[] = [];

  const takes = (token: string, noun: string) => particles.some(([after, open]) => {
    const final = decompose(noun.at(-1)!)?.final;
    // (으)로 takes 로 after ㄹ too: 서울로.
    return token === noun + (final && !(final === 'ㄹ' && after === '으로') ? after : open);
  });
  /** The ending name a noun with its particle stands for, or null if it doesn't fit. */
  const nounToken = (token: string, base: string): { ending?: string } | null => {
    if (token === base) return {};
    if (!token.startsWith(base)) return null;
    if (takes(token, base)) return { ending: token === `${base}일` ? 'l' : undefined };
    // Two particles: 에서는, 한테도.
    const inner = token.slice(0, -1);
    const stacked = /[는도]$/.test(token) && STACKABLE.some((p) => inner === base + p && takes(inner, base))
      && particles.some(([a, b]) => [a, b].includes(token.at(-1)!));
    return stacked ? {} : null;
  };

  for (let i = 0; i < parts.length;) {
    const match = (s: Shape) => s.parts.every((p, j) =>
      (j < s.parts.length - 1 || !s.noun ? parts[i + j] === p : nounToken(parts[i + j] ?? '', p) !== null));
    // The longest match wins: 또 만나요 before 또.
    const hit = shapes.filter((s) => s.parts.length && allowed(s.ending) && match(s))
      .sort((a, b) => b.parts.length - a.parts.length || b.parts.at(-1)!.length - a.parts.at(-1)!.length)[0];
    const token = parts[i];
    if (hit) {
      used.add(hit.id);
      for (let j = 1; j < hit.parts.length; j++) tokens.push({ verb: hit.verb });
      const noun = hit.noun ? nounToken(parts[i + hit.parts.length - 1], hit.parts.at(-1)!) : null;
      tokens.push({ verb: hit.verb, action: hit.action, ending: hit.ending?.name ?? noun?.ending });
      i += hit.parts.length;
      continue;
    }
    const before = tokens.at(-1)?.ending;
    let found: Token | null = null;
    for (const p of patterns) {
      const word = p.words && Object.hasOwn(p.words, token) ? p.words[token] : undefined;
      if (word === 'beforeVerb') found = { verb: false, word: 'beforeVerb' };
      if ((word === 'afterL' || (word === 'afterLCasual' && taught.has('casual'))) && before === 'l') found = { verb: false, word: 'l' };
      if (p.aux && before === p.aux.after) {
        const read = endingOf(token, p.aux.verb);
        // The helper's own present tense comes with its pattern.
        if (read && read.needs.every((g) => g === PRESENT || g.some((n) => taught.has(n)))) found = { verb: true, ending: read.name };
      }
      if (found) break;
    }
    tokens.push(found);
    if (!found) unknown.push({ at: i, token });
    i += 1;
  }

  // What must come next to what.
  tokens.forEach((t, i) => {
    const next = tokens[i + 1];
    const bad = (why: string) => unknown.push({ at: i, token: parts[i], why });
    if (t?.word === 'beforeVerb') {
      if (next === null) return;
      if (!next?.verb) bad('goes right before a verb or adjective');
      else if (next.action) bad('goes between the noun and 하다, as in 공부 안 해요');
    }
    if (t?.ending === 'modifier' && next && next.verb) bad('needs a noun after it');
    if (t?.ending === 'modifier' && i === tokens.length - 1) bad('needs a noun after it');
    if (t?.ending === 'l' && next !== null && next?.word !== 'l') bad('needs 거예요 after it');
    if (t?.ending === 'ji' && next !== null && !(next?.verb && /^않/.test(parts[i + 1] ?? ''))) bad('needs 않아요 after it');
  });
  return { unknown: unknown.sort((a, b) => a.at - b.at), used };
}
