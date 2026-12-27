// Known limits, for writers:
// - Korean and accepted answers must be unique everywhere, so two homonyms (배 pear, 배 stomach) can't both be items.
// - Politeness is judged from how a sentence ends, not from grammar.
//   - Answers (items and word examples): the last sentence must fit the label.
//   - Reading lines, explanation examples, and earlier sentences of an answer may be fragments, so only a
//     clearly opposite ending is reported. Casual endings are recognized from a short list (isCasualWord),
//     so a casual sentence labelled P or H can slip through. Read those yourself.
// - 가요 (a song, or "do you go?") is ambiguous, so it counts as polite. So does a standalone 네 or 예,
//   even where it means "your" or "example".
// - Only the listed words ending in 요 are exempt. Compounds such as 무릎담요 aren't, so they read as polite.
// - An exclamation ending in 다 with "!" (맛있겠다!) is allowed only right before a polite sentence.
//   On its own in a P or H line, it is flagged.
// - An address at the end is only set aside after a comma: "네, 선생님."

import { judge, normalize } from '../judge';
import { buildTiles } from '../tiles';
import type { Phrase } from '../types';
import { examplePhrase, toPhrase } from './adapt';
import type { Explanation, Line, Meta, Unit } from './types';

export type SeasonTable = ReadonlyMap<number, { theme: string; pattern: string }>;

export interface ValidateOptions {
  /** The season table. Pass it for real units; theme and mainPattern must equal its cells. */
  table?: SeasonTable;
  /** Built-in phrases that unit items must not repeat. */
  phrases?: readonly Phrase[];
}

/** Reads the "First season: weekly units" table. */
export function readSeasonTable(plan: string): SeasonTable {
  const table = new Map<number, { theme: string; pattern: string }>();
  let inTable = false;
  for (const line of plan.split(/\r?\n/)) {
    if (line.startsWith('#')) inTable = line.startsWith('### First season');
    const cells = line.split('|').map((c) => c.trim());
    if (inTable && /^\d+$/.test(cells[1] ?? '')) table.set(Number(cells[1]), { theme: cells[2]!, pattern: cells[4]! });
  }
  return table;
}

const SEEDS = [0, 1, 2, 3, 4];

/** Words that end in 요 but are not polite speech. */
const YO_WORDS = new Set(['필요', '불필요', '중요', '담요', '수요', '주요']);
/** Addresses without 님 or 씨. */
const ADDRESSES = new Set(['여러분', '어머니', '아버지', '할머니', '할아버지',
  '엄마', '아빠', '이모', '고모', '삼촌', '누나', '형', '오빠', '언니']);
/** Nouns ending in 해, which is otherwise a casual verb ending. */
const HAE_NOUNS = new Set(['올해', '새해', '이해', '오해', '방해', '피해', '손해', '화해', '동해', '서해', '남해']);
const CASUAL_WORDS = new Set(['응', '안녕', '아니', '몰라', '알아', '먹어', '가자', '보자', '어때']);

/** The final consonant of a Hangul syllable, as its Unicode index; 0 if none. ㅂ is 17 and ㄹ is 8. */
const batchim = (syllable = '') => {
  const n = syllable.charCodeAt(0) - 0xac00;
  return n >= 0 && n <= 11171 ? n % 28 : 0;
};

function isPoliteWord(word: string): boolean {
  if (word === '네' || word === '예' || word === '아뇨') return true;
  if (YO_WORDS.has(word)) return false;
  return /[요죠]$|십시오$/.test(word) || (/니[다까]$/.test(word) && batchim(word.at(-3)) === 17);
}

/** Only endings that are hard to mistake for a noun. */
function isCasualWord(word: string): boolean {
  const before = batchim(word.at(-2));
  return CASUAL_WORDS.has(word)
    || (/[아어지다네니]$/.test(word) && [18, 20].includes(before)) // 있어, 갔지, 겠다
    || (/[아어]$/.test(word) && [5, 6, 15, 25, 26, 27].includes(before)) // 앉아, 괜찮아, 싫어, 같아, 싶어, 좋아
    || (/[게래까]$/.test(word) && before === 8 && !['빨래', '몰래'].includes(word)) // 할게, 갈래, 갈까
    || (word.endsWith('해') && !HAE_NOUNS.has(word))
    || (word.endsWith('이다') && !word.endsWith('사이다'))              // 학생이다, not the drink
    || /(이야|거야|뭐야|누구야|줘|봐|돼|마워|가워|려워|거워)$/.test(word);
}

const wordsOf = (s: string) => s.split(/\s+/).map(normalize).filter(Boolean);

/** "선생님", "김 선생님", "민수 씨", or "여러분". */
function isAddress(text: string): boolean {
  const words = wordsOf(text);
  const last = words.at(-1) ?? '';
  return words.length <= 2 && (last.endsWith('님') || last === '씨' || ADDRESSES.has(last));
}

/** A whole sentence that is only an address: one word, or a name and 씨. */
const isLoneAddress = (s: string) => isAddress(s) && (wordsOf(s).length === 1 || wordsOf(s).at(-1) === '씨');

/** Why a sentence doesn't fit its label, or null. A strict P or H sentence must end politely. */
export function endingProblem(sentence: string, politeness: string, strict: boolean): string | null {
  if (politeness === 'N' || isLoneAddress(sentence)) return null;
  const comma = sentence.lastIndexOf(',');
  const body = comma >= 0 && isAddress(sentence.slice(comma + 1)) ? sentence.slice(0, comma) : sentence;
  const last = wordsOf(body).at(-1);
  if (!last) return null;
  if (politeness === 'C') {
    return isPoliteWord(last) ? `politeness C must not end politely (요, 죠, ㅂ니다): "${sentence}"` : null;
  }
  const wrong = strict ? !isPoliteWord(last) : !isPoliteWord(last) && isCasualWord(last);
  return wrong ? `politeness ${politeness} must end politely (요, 죠, ㅂ니다): "${sentence}"` : null;
}

/** Split after . ? ! and …, but not inside a number such as 2.5. */
export const sentences = (text: string) => {
  const parts = text.split(/([.?!…。？！]+)(?=\s|["'”’)]|$)/); // sentence, end mark, sentence, ...
  return parts.flatMap((s, i) =>
    i % 2 === 0 && normalize(s) ? [{ text: s.trim(), exclaimed: /[!！]/.test(parts[i + 1] ?? '') }] : []);
};
const spaces = (s: string) => /\s/.test(s.trim());

/** True if the tiles can build an answer that the judge accepts, for every seed tried. */
function solvable(phrase: Phrase, others: readonly Phrase[]): boolean {
  return SEEDS.every((seed) => {
    const { answer, tiles, joiner } = buildTiles(phrase, others, seed);
    const left = [...tiles];
    const present = answer.every((part) => {
      const at = left.indexOf(part);
      if (at >= 0) left.splice(at, 1);
      return at >= 0;
    });
    return present && judge(answer.join(joiner), phrase).result === 'match';
  });
}

/** Every problem found, as "unit | place | rule: detail". An empty list means the units are valid. */
export function validateUnits(units: readonly Unit[], options: ValidateOptions = {}): string[] {
  const errors: string[] = [];
  const numbers = new Set<number>();
  const ids = new Set<string>();
  const where = new Map(units.flatMap((u) => u.items.map((i) => [i.id, { unit: u.id, lesson: i.lesson }] as const)));
  // Normalized answer -> who already has it.
  const answers = new Map<string, string>();
  for (const p of options.phrases ?? []) {
    for (const s of [p.korean, ...p.accepted]) answers.set(normalize(s), `built-in phrase ${p.id}`);
  }
  const all = units.flatMap((u) => u.items.map((i) => toPhrase(u, i)));

  for (const unit of units) {
    const fail = (place: string, rule: string, detail: string) =>
      errors.push(`${unit.id} | ${place} | ${rule}: ${detail}`);

    const filled = (place: string, name: string, value: unknown) => {
      if (typeof value !== 'string' || !normalize(value)) fail(place, 'empty', `${name} is empty`);
    };
    const meta = (place: string, m: Meta) => {
      if (![1, 2, 3, 4, 5, 6].includes(m.level)) fail(place, 'meta', `level must be 1 to 6, not ${m.level}`);
      if (!['C', 'P', 'H', 'N'].includes(m.politeness)) fail(place, 'meta', `politeness must be C, P, H, or N, not ${m.politeness}`);
      if (typeof m.source !== 'string' || !m.source.trim()) fail(place, 'meta', 'source is missing');
      if (!['unchecked', 'checked'].includes(m.status)) fail(place, 'meta', `status must be unchecked or checked, not ${m.status}`);
    };
    const neutral = (place: string, politeness: string, korean: string) => {
      if (politeness === 'N' && spaces(korean)) fail(place, 'neutral-word', `N is only for single words, not "${korean}"`);
    };
    const ending = (place: string, politeness: string, text: string, answer: boolean) => {
      const parts = sentences(text);
      parts.forEach((s, i) => {
        // "맛있겠다! 잘 먹겠습니다." is polite speech: a reaction said aloud, then the polite sentence.
        const next = parts[i + 1];
        if (s.exclaimed && normalize(s.text).endsWith('다') && next && !endingProblem(next.text, politeness, true)) return;
        const problem = endingProblem(s.text, politeness, answer && i === parts.length - 1);
        if (problem) fail(place, 'politeness-ending', problem);
      });
    };
    /** A word example's ending is checked as an answer instead. */
    const line = (place: string, l: Line, checkEnding = true) => {
      filled(place, 'korean', l.korean);
      filled(place, 'english', l.english);
      meta(place, l);
      neutral(place, l.politeness, l.korean);
      if (checkEnding) ending(place, l.politeness, String(l.korean ?? ''), false);
    };
    const explanation = (place: string, e: Explanation) => {
      filled(place, 'title', e.title);
      filled(place, 'text', e.text);
      e.examples.forEach((l, i) => line(`${place} example ${i + 1}`, l));
    };
    if (numbers.has(unit.number)) fail('unit', 'unit-number', `number ${unit.number} is used twice`);
    numbers.add(unit.number);
    if (!Number.isInteger(unit.number) || unit.number < 1 || unit.number > 10) {
      fail('unit', 'unit-number', `number must be 1 to 10, not ${unit.number}`);
    }
    const unitId = `u${String(unit.number).padStart(2, '0')}`;
    if (unit.id !== unitId) fail('unit', 'id-format', `unit ${unit.number} must have id ${unitId}`);

    filled('unit', 'theme', unit.theme);
    filled('unit', 'mainPattern', unit.mainPattern);
    if (options.table) {
      const row = options.table.get(unit.number);
      if (unit.theme !== row?.theme) fail('unit', 'season-table', `theme must be "${row?.theme}", not "${unit.theme}"`);
      if (unit.mainPattern !== row?.pattern) {
        fail('unit', 'season-table', `mainPattern must be "${row?.pattern}", not "${unit.mainPattern}"`);
      }
    }

    explanation('pattern', unit.pattern);
    const noBasic = unit.number >= 5 && unit.number <= 9;
    if ((unit.basic === null) !== noBasic) {
      fail('basic', 'basic-null', noBasic ? 'units 5 to 9 must have basic: null' : 'this unit needs a basic');
    }
    if (unit.basic) explanation('basic', unit.basic);

    const odd = unit.number % 2 === 1;
    if ((unit.soundRule !== null) !== odd) {
      fail('sound rule', 'sound-rule', odd ? 'odd units need a sound rule' : 'even units must have soundRule: null');
    }
    const rule = unit.soundRule;
    if (rule) {
      filled('sound rule', 'title', rule.title);
      filled('sound rule', 'text', rule.text);
      meta('sound rule', rule);
      rule.examples.forEach((e, i) => {
        for (const name of ['written', 'sounds', 'english'] as const) filled(`sound rule example ${i + 1}`, name, e[name]);
      });
    }

    for (const lesson of [1, 2, 3, 4, 5]) {
      const count = unit.items.filter((i) => i.lesson === lesson).length;
      if (lesson === 5 ? count > 0 : count < 1 || count > 5) {
        fail(`lesson ${lesson}`, 'items-per-lesson', `${count} items; ${lesson === 5 ? 'lesson 5 has none' : 'needs 1 to 5'}`);
      }
    }

    for (const item of unit.items) {
      const id = item.id;
      if (!/^u\d{2}-i\d{2}$/.test(id) || !id.startsWith(`${unit.id}-`)) {
        fail(id, 'id-format', `item ids look like ${unit.id}-i01`);
      }
      if (ids.has(id)) fail(id, 'id-unique', 'this id is used twice');
      ids.add(id);
      if (!['phrase', 'word'].includes(item.kind)) fail(id, 'enum', `kind must be phrase or word, not ${item.kind}`);
      if (![1, 2, 3, 4, 5].includes(item.lesson)) fail(id, 'enum', `lesson must be 1 to 4, not ${item.lesson}`);
      meta(id, item);
      filled(id, 'theme', item.theme);
      filled(id, 'korean', item.korean);
      filled(id, 'cue', item.cue);
      item.accepted.forEach((s) => filled(id, 'accepted entry', s));
      item.wrongStyle?.forEach((s) => filled(id, 'wrongStyle entry', s));

      const right = [item.korean, ...item.accepted];
      for (const s of right) {
        const key = normalize(s);
        const owner = answers.get(key);
        if (owner) fail(id, 'duplicate', `"${s}" is already an answer of ${owner}`);
        else if (key) answers.set(key, id);
      }
      if (item.kind === 'word' && right.some(spaces)) fail(id, 'word-spaces', 'a word and its accepted answers have no spaces');
      if (item.kind === 'phrase') {
        if (!spaces(item.korean)) fail(id, 'phrase-words', `a phrase needs 2 or more words, not "${item.korean}"`);
        if ((item.politeness as string) === 'N') fail(id, 'neutral-word', 'N is only for words, not phrases');
      }
      if (/\p{Script=Latin}/u.test(item.korean)) fail(id, 'latin', `korean has Latin letters: "${item.korean}"`);
      right.forEach((s) => ending(id, item.politeness, s, true));
      const accepted = new Set(right.map(normalize));
      for (const s of item.wrongStyle ?? []) {
        if (accepted.has(normalize(s))) fail(id, 'wrong-style', `"${s}" is also an accepted answer`);
      }
      for (const other of item.notSameDayAs ?? []) {
        const target = where.get(other);
        if (!target) fail(id, 'not-same-day', `${other} does not exist`);
        else if (target.unit === unit.id && target.lesson === item.lesson) {
          fail(id, 'not-same-day', `${other} is in the same lesson`);
        }
      }
      if (!solvable(toPhrase(unit, item), all)) fail(id, 'tiles', `tiles cannot build "${item.korean}"`);

      if (item.kind === 'word') {
        const place = `${id} example`;
        const { example } = item;
        line(place, example, false);
        example.accepted.forEach((s) => filled(place, 'accepted entry', s));
        [example.korean, ...example.accepted].forEach((s) => ending(place, example.politeness, s, true));
        // exampleForm is for a word that changes shape in the sentence, such as 나 in 내가.
        if (item.exampleForm !== undefined) filled(id, 'exampleForm', item.exampleForm);
        const form = item.exampleForm ?? item.korean;
        const skipped = item.exampleForm === undefined && normalize(item.korean).endsWith('다');
        if (!skipped && !normalize(example.korean).includes(normalize(form))) {
          fail(place, 'example-word', `"${example.korean}" does not contain "${form}"`);
        }
        if (!solvable(examplePhrase(unit, item), all)) fail(place, 'tiles', `tiles cannot build "${example.korean}"`);
      }
    }

    const order = unit.readings.map((r) => r.lesson).join(', ');
    if (order !== '1, 2, 3, 4, 5') fail('readings', 'readings', `needs one reading each for lessons 1 to 5, in order; got ${order}`);
    unit.readings.forEach((reading) => {
      const place = `reading ${reading.lesson}`;
      filled(place, 'title', reading.title);
      if (reading.lines.length < 2) fail(place, 'reading-lines', 'needs 2 or more lines');
      reading.lines.forEach((l, i) => {
        line(`${place} line ${i + 1}`, l);
        if (l.speaker !== undefined) filled(`${place} line ${i + 1}`, 'speaker', l.speaker);
      });
      if (reading.questions.length !== 2) fail(place, 'question-count', `needs exactly 2 questions, not ${reading.questions.length}`);
      reading.questions.forEach((q, i) => {
        const at = `${place} question ${i + 1}`;
        filled(at, 'prompt', q.prompt);
        q.options.forEach((s) => filled(at, 'option', s));
        if (q.options.length < 2 || q.options.length > 4 || new Set(q.options.map((s) => s.normalize('NFC').trim().toLowerCase())).size !== q.options.length) {
          fail(at, 'options', 'needs 2 to 4 different options');
        }
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.options.length) {
          fail(at, 'answer', `answer ${q.answer} is not an option index`);
        }
      });
    });
  }
  return errors;
}
