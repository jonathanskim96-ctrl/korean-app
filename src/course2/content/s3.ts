// Stage 3: first sentences, lessons s3-01 to s3-27. AI-written, and no fluent speaker has checked the Korean, the
// explanations, or how any phone voice says it. Ids are permanent, and so are check questions' keys, which end in
// their text.
//
// Every sentence is polite, with 저 for "I". Parents, grandparents, and teachers are never what a sentence is about,
// because polite Korean uses special verb forms for them, which come later.
import type { Politeness } from '../../content/types';
import { decompose } from '../../hangul/jamo.ts';
import { normalize } from '../../judge.ts';
import type { Item, LessonDef, Question, SoundSet, StagePart } from '../types';
import s1a from './s1a';
import s1b from './s1b';
import s2a from './s2a';
import s2b from './s2b';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;

// ---------------------------------------------------------------- every right answer of a sentence
// A sentence is written once, in parts, and its other natural answers are built from the parts: 전 or nothing for
// 저는, a noun without its particle, 이/가 for 은/는 on someone else, and other word orders.

/** An English cue, and its answers. The first is the one taught. */
interface Said { english: string; answers: string[] }

const closed = (noun: string) => !!decompose(noun.at(-1)!)?.final;
const add = (noun: string, afterFinal: string, afterVowel: string) => noun + (closed(noun) ? afterFinal : afterVowel);
const topic = (noun: string) => add(noun, '은', '는');
const subject = (noun: string) => add(noun, '이', '가');
const object = (noun: string) => add(noun, '을', '를');

/** Other names for the same thing. The untaught ones are only accepted. */
const SAME: readonly (readonly [string, string])[] = [
  ['회사원', '직장인'], ['달걀', '계란'], ['채소', '야채'], ['카페', '커피숍'], ['식당', '음식점'], ['식당', '레스토랑'], ['한국어', '한국말'],
  ['한국 사람', '한국인'], ['미국 사람', '미국인'], ['일본 사람', '일본인'], ['매일', '날마다'],
  ['한국 친구', '한국인 친구'], ['미국 친구', '미국인 친구'], ['일본 친구', '일본인 친구'],
];
const named = (text: string): string[] =>
  SAME.reduce((all, [a, b]) => [...all, ...all.filter((t) => t.includes(a)).map((t) => t.replace(a, b))], [text]);

/** "[a|b|] c / d" is every choice in turn: "a c", "b c", "c", and "d". */
function every(template: string): string[] {
  return template.split(' / ').flatMap((t) => t.split(/[[\]]/)
    .reduce<string[]>((made, piece, i) => made.flatMap((m) => (i % 2 ? piece.split('|') : [piece]).map((p) => m + p)), ['']))
    .map((t) => t.replace(/\s+/g, ' ').trim());
}
/** The first of each, whatever its spacing. */
const unique = (answers: string[]) => {
  const seen = new Set<string>();
  return answers.filter((a) => !seen.has(normalize(a)) && !!seen.add(normalize(a)));
};

const FAMILY = ['동생', '형', '누나'];
type Who = '저' | '친구' | '동생' | '형' | '누나';
/** Who a sentence is about: every way to say it, the taught one first. */
function about(who: Who): string[] {
  if (who === '저') return ['저는', '전', '저', ''];
  const mine = who === '친구' ? ['제 친구'] : ['제', '우리', '저희'].map((my) => `${my} ${who}`);
  const all = [...mine, who].flatMap((n) => [topic(n), subject(n)]);
  const first = who === '친구' || who === '동생' ? `제 ${topic(who)}` : topic(who);
  return [first, ...all, ...mine];
}

interface Parts {
  who?: Who; // not given: nobody, as in "There is water"
  when?: string; // 오늘, 매일, 주말에
  where?: string; // with its particle: 학교에, 집에서
  what?: string; // the object, a bare noun
  thing?: string; // what is there, or what is had: a bare noun
  does: string; // the verb, with 안 or 많이 before it
}
interface Chunk { text: string; bare?: 'last' | 'time'; last?: true }

const permutations = <T>(list: readonly T[]): T[][] => (list.length < 2 ? [[...list]]
  : list.flatMap((x, i) => permutations([...list.slice(0, i), ...list.slice(i + 1)]).map((rest) => [x, ...rest])));

/** The answers of a sentence made of these parts, in the order who, when, where, what, verb. */
function tell({ who, when, where, what, thing, does }: Parts): string[] {
  const not = /^안 |^없/.test(does);
  const want = /싶어요$/.test(does);
  const going = /^(안 )?(가|갔|와|왔)/.test(does);
  const places: Chunk[][] = [];
  if (when) {
    places.push(named(when).map((text) => ({ text, bare: 'time' })));
  }
  // 에 is often left out in speech right before 가다 and 오다, but not elsewhere.
  if (where) {
    places.push(named(where).flatMap((text): Chunk[] => [
      { text }, ...(going && /에$/.test(text) ? [{ text: text.slice(0, -1), last: true as const }] : []),
      // 회사에는 안 갔어요, like 고기는 안 먹어요.
      ...(going && not ? [{ text: topic(text) }, { text: topic(text.slice(0, -1)) }] : [])]));
  }
  const noun = what ?? thing;
  if (noun) {
    places.push(named(noun).flatMap((n): Chunk[] => [
      { text: what ? object(n) : subject(n) },
      { text: n, bare: 'last' },
      ...(not ? [{ text: topic(n) }] : []), // 고기는 안 먹어요
      // 물이 마시고 싶어요, but 친구가 만나고 싶어요 would be the friend's wish.
      ...(want && what && !/친구/.test(n) ? [{ text: subject(n), last: true as const }] : []),
    ]));
  }
  const choices = places.reduce<Chunk[][]>((made, options) => made.flatMap((m) => options.map((o) => [...m, o])), [[]]);
  const orders = choices.flatMap((c) => permutations(c)).filter((order) => order.every((chunk, i) => {
    const next = order[i + 1];
    return !next || (!chunk.last && (chunk.bare !== 'last' || next.bare === 'time'));
  }));
  // Someone turning up is news, so 이/가 comes first there: 제 친구가 와요.
  const people = !who ? [''] : who !== '저' && /^(와|왔)/.test(does) ? [`제 ${subject(who)}`, ...about(who)] : about(who);
  const said = orders.flatMap((order) => {
    const rest = order.map((c) => c.text);
    const lines = people.map((p) => [p, ...rest]);
    if (when && named(when).includes(rest[0]!)) {
      lines.push(...people.map((p) => [rest[0]!, p, ...rest.slice(1)]));
      // 오늘은 and 주말에는 come first, and with no other 는 after them. 어제는 저 친구를 would be "that friend".
      if (/^(오늘|내일|어제|지금)$|에$/.test(when)) {
        lines.push(...people.filter((p) => !/[은는]$|^[전저]$/.test(p)).map((p) => [topic(rest[0]!), p, ...rest.slice(1)]));
        lines.push(...people.filter(Boolean).map((p) => [p, topic(rest[0]!), ...rest.slice(1)])); // 저는 오늘은 술을 안 마셔요
      }
    }
    return lines;
  });
  // 집이에요 is also "I'm at home". With 저는, it would be a slip for a beginner: 저는 학교예요, "I am a school."
  const here = who === '저' && where && !when && does === '있어요'
    ? named(where).map((text) => text.slice(0, -1)).map((n) => add(n, '이에요', '예요')) : [];
  return [...said.map((line) => [...line, does].filter(Boolean).join(' ')), ...here];
}

const say = (english: string, parts: Parts): Said => ({ english, answers: unique(tell(parts)) });
const me = (english: string, parts: Omit<Parts, 'who'>): Said => say(english, { who: '저', ...parts });

/** "I am a student", and "My friend was a student". */
const is = (who: Who, english: string, noun: string, past = false): Said => ({
  english,
  answers: unique(named(noun).flatMap((n) => about(who).map((p) =>
    `${p} ${past ? add(n, '이었어요', '였어요') : add(n, '이에요', '예요')}`.trim()))),
});
const day = (english: string, when: string, weekday: string): Said =>
  ({ english, answers: [`${topic(when)} ${weekday}이에요`, `${when} ${weekday}이에요`] });

const THIS = { 이거: '[이거는|이건|이거|이게|이것은|이것이]', 그거: '[그거는|그건|그거|그게|그것은|그것이]', 저거: '[저거는|저건|저거|저게|저것은|저것이]' };
const NEAR = { 이거: '', 그거: ' (It\'s near the person you\'re talking to.)', 저거: ' (It\'s far from both of you.)' };
const thing = (which: keyof typeof THIS, english: string, noun: string): Said => ({
  english: english + (/^Those/.test(english) ? NEAR[which].replace('It\'s', 'They\'re') : NEAR[which]),
  answers: unique(named(noun).flatMap((n) => every(`${THIS[which]} ${add(n, '이에요', '예요')}`))),
});

/** A sentence whose answers are written out, as every() reads them. */
const ask = (english: string, template: string): Said => ({ english, answers: unique(every(template)) });
const WHAT = '[뭐|뭘|뭐를|무엇을]';
/** Where a place is. A place can be 어디예요 or 어디에 있어요. */
const place = (english: string, noun: string): Said => ask(english, named(noun)
  .map((n) => `[${subject(n)}|${topic(n)}|${n}] [어디예요|어디에 있어요|어디 있어요]`
    // For somewhere anyone can go: 어디에 학교가 있어요? It would be odd for his own home or kitchen.
    + (/^(집|부엌)$/.test(n) ? '' : ` / 어디에 ${subject(n)} 있어요`)).join(' / '));
/** Where a thing is. 어디예요 is for places. */
const lost = (english: string, noun: string): Said => ask(english,
  `[${subject(noun)}|${topic(noun)}|${noun}] [어디 있어요|어디에 있어요]`);
/** 어디서 or 언제, an object, and a verb. */
const asking = (english: string, word: '어디서' | '언제', noun: string, verb: string): Said => {
  const w = word === '어디서' ? '[어디서|어디에서]' : '언제';
  return ask(english, named(noun).map((n) => `${w} [${object(n)}|${n}] ${verb} / [${object(n)}|${topic(n)}|${n}] ${w} ${verb}`).join(' / '));
};

// ---------------------------------------------------------------- items

const known = new Map([s1a, s1b, s2a, s2b].flatMap((p) => p.items).filter((i) => i.kind === 'word')
  .map((i) => [i.korean, i.id]));

interface More { politeness?: Politeness; accepted?: string[]; forms?: string[]; notSameDayAs?: string[] }
const word = (n: number, korean: string, english: string, more: More = {}): Item => {
  const id = `kw-3-${String(n).padStart(3, '0')}`;
  known.set(korean, id);
  return { ...meta, id, kind: 'word', korean, english, accepted: [], ...more };
};
/** `uses` are the words of the sentence, by their own spelling (먹다). A word is written above its sentences. */
const sentence = (n: number, pattern: string, uses: string, said: Said): Item => ({
  ...meta, politeness: 'P', id: `ks-3-${String(n).padStart(3, '0')}`, kind: 'sentence',
  korean: said.answers[0]! + (said.english.endsWith('?') ? '?' : '.'), english: said.english, accepted: said.answers.slice(1),
  // A word not taught by now keeps its spelling, which the validator reports.
  pattern, words: uses.split(' ').map((korean) => known.get(korean) ?? korean),
});

interface Written {
  title: string; type?: LessonDef['type']; units?: string[]; pages: string[]; items?: Item[]; earSets?: SoundSet[]; checkId?: string;
}

const CHECK = 'There are 10 new sentences to type from English, and you pass with 9 right. Any you miss come back on a later '
  + 'day, and the ones you got right still count.';

const written: Written[] = [
  {
    title: 'I am a student',
    units: ['pat:be'],
    pages: [
      'Welcome to Stage 3. You\'ll build whole sentences, one pattern at a time. All of them are polite, so "I" is 저, not 나, '
        + 'and each one ends in 요.\n\n'
        + 'Each lesson ends with 5 answers typed from English. Spaces between words aren\'t graded.\n\n'
        + 'A computer wrote these sentences, and no fluent speaker has checked them.',
      'To say what someone is, put 이에요 or 예요 right after the word. After a final, use 이에요: 학생이에요. After a vowel, use '
        + '예요: 의사예요. This 예요 usually sounds like 에요, but keep the spelling 예요.',
      '저는 is 저 with 는, which marks who or what you\'re talking about. In quick speech, 저는 becomes 전.\n\n'
        + 'If it\'s clear that you mean yourself, you can leave 저는 out. Both 저는 학생이에요 and 학생이에요 can mean "I am a '
        + 'student."',
    ],
    items: [
      word(1, '회사원', 'office worker', { accepted: ['직장인'] }),
      word(2, '의사', 'doctor'),
      sentence(1, 'be', '저 학생', is('저', 'I am a student.', '학생')),
      sentence(2, 'be', '저 의사', is('저', 'I am a doctor.', '의사')),
      sentence(3, 'be', '저 회사원', is('저', 'I am an office worker.', '회사원')),
      sentence(4, 'be', '저 가수', is('저', 'I am a singer.', '가수')),
    ],
  },
  {
    title: 'My friend is Korean',
    pages: [
      'For nationality, say the country, then 사람: 한국 사람 is a Korean person. The ㅅ sounds tight after ㄱ.',
      '제 means "my": 제 친구 is my friend. To talk about someone, add 은 after a final and 는 after a vowel: 제 동생은, 제 '
        + '친구는.\n\n'
        + '동생 can be a younger brother or a younger sister, so the English here may say either.',
      'You can leave out "my" with your own family. 동생은 학생이에요 means "My younger brother is a student." You\'ll also hear '
        + '우리 형 for "my older brother," though 우리 is really "our."',
    ],
    items: [
      word(3, '한국', 'Korea', { forms: ['한국인'] }),
      word(4, '미국', 'the United States', { forms: ['미국인'] }),
      word(5, '일본', 'Japan', { forms: ['일본인'] }),
      sentence(5, 'be', '저 미국 사람', is('저', 'I am American.', '미국 사람')),
      sentence(6, 'be', '저 친구 한국 사람', is('친구', 'My friend is Korean.', '한국 사람')),
      sentence(7, 'be', '저 동생 학생', is('동생', 'My younger brother is a student.', '학생')),
    ],
  },
  {
    title: 'Check: who someone is', type: 'check', checkId: 's3-be',
    pages: [`${CHECK}\n\n이에요 goes after a final, and 예요 after a vowel. "Today" can start a sentence too: 오늘은.`],
  },
  {
    title: 'This one, and that one',
    units: ['pat:this'],
    pages: [
      'Korean has one word for "this" and two for "that." 이거 is a thing near you. 그거 is a thing near the person you\'re '
        + 'talking to. 저거 is a thing far from both of you.\n\n'
        + 'English has only "that," so the question tells you where the thing is.',
      'Add 는, then finish with 이에요 or 예요: 이거는 주스예요. In quick speech, 이거는 becomes 이건, 그거는 becomes 그건, and 저거는 '
        + 'becomes 저건. In writing, you\'ll also see 이것은, 그것은, and 저것은.',
    ],
    items: [
      word(6, '이거', 'this (thing)', { accepted: ['이것'], forms: ['이건', '이게', '이걸', '이것이'] }),
      word(7, '그거', 'that (thing near the person you\'re talking to)', { accepted: ['그것'], forms: ['그건', '그게', '그걸', '그것이'] }),
      word(8, '저거', 'that (thing far from both of you)', { accepted: ['저것'], forms: ['저건', '저게', '저것이'] }),
      sentence(8, 'this', '이거 주스', thing('이거', 'This is juice.', '주스')),
      sentence(9, 'this', '그거 저 커피', thing('그거', 'That is my coffee.', '제 커피')),
      sentence(10, 'this', '저거 저 가방', thing('저거', 'That is my bag.', '제 가방')),
    ],
  },
  {
    title: 'Check: this and that', type: 'check', checkId: 's3-this',
    pages: [`${CHECK}\n\n이거 is near you, 그거 is near the other person, and 저거 is far from both of you.`],
  },
  {
    title: 'There is, and I have',
    units: ['pat:have'],
    pages: [
      'This is your first verb. Word lists show verbs with 다 at the end, such as 있다. In a polite sentence, 다 goes away and '
        + 'the ending changes: 있어요. The verb always comes last.',
      '있어요 says that something is there, or that you have it. Mark that thing with 이 after a final and 가 after a vowel: '
        + '빵이 있어요 is "There is bread." To say that you have it, start with 저는: 저는 우산이 있어요.\n\n'
        + 'In speech, people often leave out 이 and 가.',
      'To ask a question, keep the same words and let your voice rise at the end. 시간 있어요? asks "Do you have time?" Korean '
        + 'usually leaves out "you."',
    ],
    items: [
      word(9, '있다', 'to be there, or to have', { forms: ['있어요', '있었어요', '있고'] }),
      word(10, '시간', 'time'),
      word(11, '우산', 'umbrella'),
      sentence(11, 'have', '빵 있다', say('There is bread.', { thing: '빵', does: '있어요' })),
      sentence(12, 'have', '저 우산 있다', me('I have an umbrella.', { thing: '우산', does: '있어요' })),
      sentence(13, 'have', '시간 있다', ask('Do you have time?', '[시간|시간이] 있어요')),
    ],
  },
  {
    title: 'There isn\'t, and I don\'t have',
    units: ['pat:not-have', '-ㅄ'],
    pages: [
      '없어요 is the opposite of 있어요: something isn\'t there, or you don\'t have it. It uses 이 and 가 in the same way. You '
        + 'may also hear 은 or 는 with 없어요, as in 문제는 없어요. With 있어요, stay with 이 or 가: 은 or 는 there usually means "but not '
        + 'something else."',
      'ㅄ is one final written with two letters, ㅂ and then ㅅ. Before a vowel, the ㅅ moves over and sounds tight: 없어요 '
        + 'sounds like 업써요. In 없다, only the ㅂ is heard, and the ㄷ sounds tight: 업따.',
      '오늘 usually goes near the start, before or after 저는. Both 저는 오늘 약속이 없어요 and 오늘 저는 약속이 없어요 are fine.',
    ],
    items: [
      word(12, '없다', 'to not be there, or to not have', { forms: ['없어요', '없었어요'], notSameDayAs: ['kw-3-009'] }),
      word(13, '약속', 'plans to meet someone, or a promise'),
      word(14, '문제', 'problem'),
      sentence(14, 'not-have', '저 시간 없다', me('I don\'t have time.', { thing: '시간', does: '없어요' })),
      sentence(15, 'not-have', '문제 없다', say('There is no problem.', { thing: '문제', does: '없어요' })),
      sentence(16, 'not-have', '저 오늘 약속 없다', me('I don\'t have plans today.', { when: '오늘', thing: '약속', does: '없어요' })),
    ],
  },
  {
    title: 'Check: there is, and there isn\'t', type: 'check', checkId: 's3-have',
    pages: [`${CHECK}\n\nFor "I have," you can start with 저는. For "there is," nobody has it, so 저는 isn't there.`],
  },
  {
    title: 'Eating and drinking',
    units: ['pat:object'],
    pages: [
      'The thing you eat or drink takes 을 after a final and 를 after a vowel: 빵을, 커피를. Then comes the verb. In speech, '
        + 'people often leave out 을 and 를.',
      'Learn each verb with its polite form. 먹다 becomes 먹어요, and 마시다 becomes 마셔요.\n\n'
        + 'The same form covers "I eat," "I\'m eating," and often "I\'m going to eat."',
    ],
    items: [
      word(15, '먹다', 'to eat', { forms: ['먹어요', '먹었어요', '먹고'] }),
      word(16, '마시다', 'to drink', { forms: ['마셔요', '마셨어요', '마시고'] }),
      sentence(17, 'object', '저 빵 먹다', me('I eat bread.', { what: '빵', does: '먹어요' })),
      sentence(18, 'object', '저 커피 마시다', me('I drink coffee.', { what: '커피', does: '마셔요' })),
      sentence(19, 'object', '저 친구 고기 먹다', say('My friend eats meat.', { who: '친구', what: '고기', does: '먹어요' })),
      sentence(20, 'object', '저 매일 우유 마시다', me('I drink milk every day.', { when: '매일', what: '우유', does: '마셔요' })),
    ],
  },
  {
    title: 'Watching and buying',
    pages: [
      '보다 means both "to see" and "to watch." 보다 becomes 봐요, and 사다 becomes 사요.',
      'Korean usually doesn\'t mark one or many. 영화를 봐요 can mean "I watch a movie" or "I watch movies."\n\n'
        + '한국 영화 is a Korean movie. Many people add an ㄴ sound there, so it sounds like 한궁녕화.',
    ],
    items: [
      word(17, '보다', 'to see, or to watch', { forms: ['봐요', '봤어요', '보고'] }),
      word(18, '사다', 'to buy', { forms: ['사요', '샀어요', '사고'] }),
      word(19, '영화', 'movie'),
      sentence(21, 'object', '저 영화 보다', me('I watch movies.', { what: '영화', does: '봐요' })),
      sentence(22, 'object', '저 과일 사다', me('I buy fruit.', { what: '과일', does: '사요' })),
      sentence(23, 'object', '저 동생 옷 사다', say('My younger sister buys clothes.', { who: '동생', what: '옷', does: '사요' })),
    ],
  },
  {
    title: 'Reading, liking, and learning',
    units: ['-ㄺ', '-ㅎ'],
    pages: [
      'ㄺ is one final written with two letters, ㄹ and then ㄱ. Before a vowel, the ㄱ moves over: 읽어요 sounds like 일거요. In '
        + '읽다, only the ㄱ is heard, and the ㄷ sounds tight: 익따.',
      '좋 ends in ㅎ. Before a vowel, that ㅎ isn\'t heard, so 좋아해요 sounds like 조아해요. Keep the ㅎ in the spelling.',
      '좋아하다 becomes 좋아해요, 배우다 becomes 배워요, and 읽다 becomes 읽어요. What you like takes 을 or 를, just like what '
        + 'you eat.',
    ],
    items: [
      word(20, '읽다', 'to read', { forms: ['읽어요', '읽었어요', '읽고'] }),
      word(21, '좋아하다', 'to like', { forms: ['좋아해요', '좋아했어요'] }),
      word(22, '배우다', 'to learn', { forms: ['배워요', '배웠어요', '배우고'] }),
      sentence(24, 'object', '저 책 읽다', me('I\'m reading a book.', { what: '책', does: '읽어요' })),
      sentence(25, 'object', '저 한국 음악 좋아하다', me('I like Korean music.', { what: '한국 음악', does: '좋아해요' })),
      sentence(26, 'object', '저 한국어 배우다', me('I\'m learning Korean.', { what: '한국어', does: '배워요' })),
    ],
  },
  {
    title: 'Check: what you do', type: 'check', checkId: 's3-object',
    pages: [`${CHECK}\n\nThe verb comes last. 을 goes after a final, and 를 after a vowel.`],
  },
  {
    title: 'Not doing something',
    units: ['pat:not'],
    pages: [
      'To say that you don\'t do something, put 안 right before the verb: 안 먹어요. The rest of the sentence stays the same.\n\n'
        + '있어요 and 이에요 don\'t work this way. The opposite of 있어요 is 없어요.',
      'With 안, you\'ll often hear 은 or 는 in place of 을 or 를: 고기는 안 먹어요. It hints that other things are fine. Both are '
        + 'right here.',
    ],
    items: [
      word(23, '술', 'alcohol'),
      word(24, '드라마', 'TV drama'),
      sentence(27, 'not', '저 술 마시다', me('I don\'t drink alcohol.', { what: '술', does: '안 마셔요' })),
      sentence(28, 'not', '저 고기 먹다', me('I don\'t eat meat.', { what: '고기', does: '안 먹어요' })),
      sentence(29, 'not', '저 드라마 보다', me('I don\'t watch TV dramas.', { what: '드라마', does: '안 봐요' })),
      sentence(30, 'not', '저 친구 커피 좋아하다', say('My friend doesn\'t like coffee.', { who: '친구', what: '커피', does: '안 좋아해요' })),
    ],
  },
  {
    title: 'Check: not doing something', type: 'check', checkId: 's3-not',
    pages: [`${CHECK}\n\n안 goes right before the verb.`],
  },
  {
    title: 'Where you go, and where you are',
    units: ['pat:to'],
    pages: [
      '에 goes right after a place. With 가요, it\'s where you\'re going: 학교에 가요. With 있어요, it\'s where someone or something '
        + 'is: 집에 있어요.\n\n'
        + '에 is the same after a final or a vowel. In speech, people sometimes drop it before 가요, but keep it before 있어요 for now.',
      '가다 becomes 가요. 회사에 가요 is the usual way to say "I go to work."\n\n'
        + '학교 sounds like 학꾜. The spelling stays the same.',
    ],
    items: [
      word(25, '가다', 'to go', { forms: ['가요', '갔어요', '가고'] }),
      word(26, '학교', 'school'),
      word(27, '식당', 'restaurant', { accepted: ['음식점', '레스토랑'] }),
      sentence(31, 'to', '저 학교 가다', me('I go to school.', { where: '학교에', does: '가요' })),
      sentence(32, 'to', '저 집 있다', me('I\'m at home.', { where: '집에', does: '있어요' })),
      sentence(33, 'to', '저 오늘 회사 가다', me('I go to work today.', { when: '오늘', where: '회사에', does: '가요' })),
    ],
  },
  {
    title: 'Where you do things',
    units: ['pat:at'],
    pages: [
      '에서 also goes after a place, but it\'s for where you do something: 식당에서 먹어요, 카페에서 만나요.',
      'Look at the verb to choose. If someone goes there, or just is there, use 에: 회사에 가요, 집에 있어요. If someone does '
        + 'something there, such as eating, watching, or meeting, use 에서: 집에서 영화를 봐요.\n\n'
        + 'Don\'t leave out 에서.',
      'The place usually comes before the thing: 저는 식당에서 밥을 먹어요. The other order is also fine.',
    ],
    items: [
      word(28, '카페', 'café', { accepted: ['커피숍'] }),
      word(29, '만나다', 'to meet', { forms: ['만나요', '만났어요', '만나고'] }),
      sentence(34, 'at', '저 식당 밥 먹다', me('I eat a meal at a restaurant.', { where: '식당에서', what: '밥', does: '먹어요' })),
      sentence(35, 'at', '저 카페 친구 만나다', me('I meet a friend at a café.', { where: '카페에서', what: '친구', does: '만나요' })),
      sentence(36, 'at', '저 집 영화 보다', me('I watch movies at home.', { where: '집에서', what: '영화', does: '봐요' })),
      sentence(37, 'at', '저 학교 한국어 배우다', me('I learn Korean at school.', { where: '학교에서', what: '한국어', does: '배워요' })),
    ],
  },
  {
    title: 'Check: places', type: 'check', checkId: 's3-place',
    pages: [`${CHECK}\n\n에 is for going somewhere or being somewhere. 에서 is for doing something there.`],
  },
  {
    title: 'What, and where',
    units: ['pat:question'],
    pages: [
      'A question word goes where the answer would go. 빵 먹어요 is "I eat bread," so "What are you eating?" is 뭐 '
        + '먹어요? You don\'t move 뭐 to the front, and you don\'t need a word for "you."',
      '뭐 often stands alone, with no 를. You may also hear 뭘, which is 뭐를 said quickly.\n\n'
        + '어디 works the same way: 어디 가요? For where you do something, use 어디서, which is 어디에서 said quickly.',
      'To ask where something is, say 어디에 있어요, or just 어디 있어요. For a place, such as a bathroom or a school, you can '
        + 'also say 어디예요: 화장실이 어디예요?',
    ],
    items: [
      word(30, '어디', 'where', { forms: ['어디서'] }),
      word(31, '화장실', 'bathroom'),
      sentence(38, 'question', '이거 뭐', ask('What is this?', '[이거|이거는|이건|이게|이것은|이것이] [뭐예요|무엇이에요]')),
      sentence(39, 'question', '뭐 먹다', ask('What are you eating?', `${WHAT} 먹어요`)),
      sentence(40, 'question', '어디 가다', ask('Where are you going?', '[어디|어디에] 가요')),
      sentence(41, 'question', '화장실 어디 있다', ask('Where is the bathroom?',
        '[화장실이|화장실은|화장실] [어디에 있어요|어디 있어요|어디예요] / 어디에 화장실이 있어요')),
    ],
  },
  {
    title: 'Who, and when',
    pages: [
      '누구 is "who." When you ask who does something, 누구 and 가 become 누가: 누가 와요? When you ask who somebody meets or '
        + 'likes, use 누구를, or just 누구.\n\n'
        + 'For "Who is it?" say 누구예요?',
      '언제 is "when." It takes no particle: 언제 와요?\n\n'
        + '오다 is the opposite of 가다, and it becomes 와요.',
    ],
    items: [
      word(32, '누구', 'who', { forms: ['누가', '누굴'] }),
      word(33, '언제', 'when'),
      word(34, '오다', 'to come', { forms: ['와요', '왔어요', '오고'], notSameDayAs: ['kw-3-025'] }),
      sentence(42, 'question', '누구 오다', ask('Who is coming?', '누가 와요')),
      sentence(43, 'question', '언제 오다', ask('When are you coming?', '언제 와요')),
      sentence(44, 'question', '누구 만나다', ask('Who are you meeting?', '[누구를|누구|누굴] 만나요')),
    ],
  },
  {
    title: 'Check: questions', type: 'check', checkId: 's3-question',
    pages: [`${CHECK}\n\nLeave out "you," and put the question word where the answer would go.`],
  },
  {
    title: 'What you want to do',
    units: ['pat:want', '-ㅍ'],
    pages: [
      'To say what you want to do, take 다 off the verb, and add 고 싶어요. 마시다 becomes 마시고 싶어요, and 먹다 becomes 먹고 '
        + '싶어요. Nothing else changes.\n\n'
        + 'Use it for yourself, or to ask someone what they want. For what another person wants, Korean uses a different form.',
      'The final ㅍ in 싶 moves over before a vowel, so 싶어요 sounds like 시퍼요. After ㄱ, 고 sounds tight: 먹고 sounds like 먹꼬. In 읽고, the ㄹ is the one you hear: 일꼬.\n\n'
        + 'You may also hear 물이 마시고 싶어요, with 이 in place of 을. Both are right.',
      '에 has one more use. It marks a time, such as a day or the weekend: 토요일에, 주말에. Don\'t add 에 to 오늘, 내일, 어제, '
        + '지금, 매일, or 언제.',
    ],
    items: [
      word(35, '쉬다', 'to rest', { forms: ['쉬어요', '쉬었어요', '쉬고'] }),
      word(36, '자다', 'to sleep', { forms: ['자요', '잤어요', '자고'] }),
      sentence(45, 'want', '저 물 마시다', me('I want to drink water.', { what: '물', does: '마시고 싶어요' })),
      sentence(46, 'want', '저 한국 가다', me('I want to go to Korea.', { where: '한국에', does: '가고 싶어요' })),
      sentence(47, 'want', '저 집 쉬다', me('I want to rest at home.', { where: '집에서', does: '쉬고 싶어요' })),
      sentence(48, 'want', '저 주말 영화 보다', me('I want to watch a movie on the weekend.', { when: '주말에', what: '영화', does: '보고 싶어요' })),
    ],
  },
  {
    title: 'Check: what you want to do', type: 'check', checkId: 's3-want',
    pages: [`${CHECK}\n\nTake 다 off the verb, and add 고 싶어요. Questions about what someone wants end in 싶어요 too.`],
  },
  {
    title: 'What you did',
    units: ['pat:past'],
    pages: [
      'To talk about the past, start from the polite form you know. Take off 요, put ㅆ under the last syllable, and add 어요.\n\n'
        + '가요 becomes 갔어요, 마셔요 becomes 마셨어요, 봐요 becomes 봤어요, and 먹어요 becomes 먹었어요. This works for every '
        + 'verb you\'ve learned.',
      'The ㅆ moves over before 어요, so 갔어요 sounds like 가써요.\n\n'
        + '많이 goes right before the verb. It sounds like 마니, because the ㅎ isn\'t heard.',
    ],
    items: [
      word(37, '시장', 'market'),
      word(38, '많이', 'a lot'),
      sentence(49, 'past', '저 밥 먹다', me('I ate a meal.', { what: '밥', does: '먹었어요' })),
      sentence(50, 'past', '저 어제 친구 만나다', me('I met a friend yesterday.', { when: '어제', what: '친구', does: '만났어요' })),
      sentence(51, 'past', '저 어제 시장 가다', me('I went to the market yesterday.', { when: '어제', where: '시장에', does: '갔어요' })),
      sentence(52, 'past', '저 어제 술 많이 마시다', me('I drank a lot of alcohol yesterday.', { when: '어제', what: '술', does: '많이 마셨어요' })),
    ],
  },
  {
    title: 'How it was',
    pages: [
      '있어요 becomes 있었어요, and 없어요 becomes 없었어요. 맛있어요 and 재미있어요 have 있어요 inside, so they become 맛있었어요 and '
        + '재미있었어요. People often shorten 재미있었어요 to 재밌었어요.',
      '이에요 and 예요 have their own past. After a final, use 이었어요: 학생이었어요. After a vowel, use 였어요: 가수였어요.\n\n'
        + '안 stays right before the verb: 안 갔어요.',
    ],
    items: [
      word(39, '음식', 'food'),
      word(40, '재미있다', 'to be fun, or interesting', { accepted: ['재밌다'], forms: ['재미있어요', '재미있었어요', '재밌어요', '재밌었어요'] }),
      sentence(53, 'past', '음식 맛있어요', ask('The food was delicious.', '[음식이|음식은|음식] 맛있었어요')),
      sentence(54, 'past', '영화 재미있다', ask('The movie was fun.', '[영화가|영화는|영화] [재미있었어요|재밌었어요]')),
      sentence(55, 'past', '저 어제 시간 없다', me('I didn\'t have time yesterday.', { when: '어제', thing: '시간', does: '없었어요' })),
      sentence(56, 'past', '저 학생', is('저', 'I was a student.', '학생', true)),
    ],
  },
  {
    title: 'Check: the past', type: 'check', checkId: 's3-past',
    pages: [`${CHECK}\n\nTake off 요, put ㅆ under the last syllable, and add 어요.`],
  },
  {
    title: 'Mixed practice: everything so far', type: 'mixed',
    pages: [
      'No new words or patterns today. These sentences put together what you know. The usual order is who, when, where, what, and '
        + 'then the verb: 저는 어제 카페에서 커피를 마셨어요.',
      'The small endings, side by side:\n\n'
        + '은 or 는: who or what you\'re talking about.\n'
        + '이 or 가: what is there, or who does it.\n'
        + '을 or 를: what you eat, see, buy, or like.\n'
        + '에: where you go or are, and when.\n'
        + '에서: where you do something.\n\n'
        + 'The next lesson is the Stage 3 check.',
    ],
    items: [
      sentence(57, 'at', '저 친구 매일 카페 책 읽다', say('My friend reads books at a café every day.', { who: '친구', when: '매일', where: '카페에서', what: '책', does: '읽어요' })),
      sentence(58, 'past', '저 어제 식당 고기 먹다', me('I ate meat at a restaurant yesterday.', { when: '어제', where: '식당에서', what: '고기', does: '먹었어요' })),
      sentence(59, 'to', '저 친구 토요일 오다', say('My friend is coming on Saturday.', { who: '친구', when: '토요일에', does: '와요' })),
      sentence(60, 'want', '주말 어디 가다', ask('Where do you want to go on the weekend?',
        '[주말에|주말에는] [어디|어디에] 가고 싶어요')),
    ],
    earSets: ['g', 'eo-o'],
  },
  {
    title: 'Stage 3 check', type: 'check', checkId: 's3-check',
    pages: [
      'There are 30 new sentences to type from English, with some from every pattern in this stage. You pass with 27 right. Any '
        + 'you miss come back on a later day, and the ones you got right still count.',
    ],
  },
];

// ---------------------------------------------------------------- check questions
// None of these is taught or practiced in a lesson, and none is in two checks.

const be: Said[] = [
  is('저', 'I am a teacher.', '선생님'),
  is('저', 'I am a waiter.', '웨이터'),
  is('저', 'I am Korean.', '한국 사람'),
  is('저', 'I am Japanese.', '일본 사람'),
  is('친구', 'My friend is a student.', '학생'),
  is('친구', 'My friend is a doctor.', '의사'),
  is('친구', 'My friend is an office worker.', '회사원'),
  is('친구', 'My friend is a singer.', '가수'),
  is('친구', 'My friend is American.', '미국 사람'),
  is('친구', 'My friend is Japanese.', '일본 사람'),
  is('동생', 'My younger sister is a teacher.', '선생님'),
  is('동생', 'My younger brother is a doctor.', '의사'),
  is('동생', 'My younger brother is an office worker.', '회사원'),
  is('동생', 'My younger sister is a singer.', '가수'),
  is('형', 'My older brother is a student.', '학생'),
  is('형', 'My older brother is a teacher.', '선생님'),
  is('형', 'My older brother is a doctor.', '의사'),
  is('형', 'My older brother is an office worker.', '회사원'),
  is('형', 'My older brother is a waiter.', '웨이터'),
  is('누나', 'My older sister is a student.', '학생'),
  is('누나', 'My older sister is a teacher.', '선생님'),
  is('누나', 'My older sister is a doctor.', '의사'),
  is('누나', 'My older sister is an office worker.', '회사원'),
  is('누나', 'My older sister is a singer.', '가수'),
  day('Today is Monday.', '오늘', '월요일'),
  day('Today is Wednesday.', '오늘', '수요일'),
  day('Today is Friday.', '오늘', '금요일'),
  day('Tomorrow is Tuesday.', '내일', '화요일'),
  day('Tomorrow is Saturday.', '내일', '토요일'),
  day('Tomorrow is Sunday.', '내일', '일요일'),
];

const these: Said[] = [
  thing('이거', 'This is water.', '물'),
  thing('이거', 'This is milk.', '우유'),
  thing('이거', 'This is beer.', '맥주'),
  thing('이거', 'This is kimchi.', '김치'),
  thing('이거', 'This is a fake.', '가짜'),
  thing('이거', 'This is my book.', '제 책'),
  thing('이거', 'This is my clock.', '제 시계'),
  thing('이거', 'This is my hat.', '제 모자'),
  thing('이거', 'This is my coffee.', '제 커피'),
  thing('이거', 'This is my bag.', '제 가방'),
  thing('그거', 'That is water.', '물'),
  thing('그거', 'That is milk.', '우유'),
  thing('그거', 'That is beer.', '맥주'),
  thing('그거', 'That is juice.', '주스'),
  thing('그거', 'That is my book.', '제 책'),
  thing('그거', 'That is my bag.', '제 가방'),
  thing('그거', 'That is my chair.', '제 의자'),
  thing('그거', 'That is my hat.', '제 모자'),
  thing('그거', 'Those are my clothes.', '제 옷'),
  thing('그거', 'That is my water.', '제 물'),
  thing('저거', 'That is a train.', '기차'),
  thing('저거', 'That is a fox.', '여우'),
  thing('저거', 'That is a pig.', '돼지'),
  thing('저거', 'That is coffee.', '커피'),
  thing('저거', 'That is a clock.', '시계'),
  thing('저거', 'That is my book.', '제 책'),
  thing('저거', 'That is my chair.', '제 의자'),
  thing('저거', 'That is my hat.', '제 모자'),
  thing('저거', 'Those are my clothes.', '제 옷'),
  thing('저거', 'That is my coffee.', '제 커피'),
];

const having: Said[] = [
  me('I have a book.', { thing: '책', does: '있어요' }),
  me('I have a clock.', { thing: '시계', does: '있어요' }),
  me('I have a bag.', { thing: '가방', does: '있어요' }),
  me('I have coffee.', { thing: '커피', does: '있어요' }),
  me('I have an older brother.', { thing: '형', does: '있어요' }),
  me('I have an older sister.', { thing: '누나', does: '있어요' }),
  me('I have a son.', { thing: '아들', does: '있어요' }),
  me('I have a daughter.', { thing: '딸', does: '있어요' }),
  me('I have a Korean friend.', { thing: '한국 친구', does: '있어요' }),
  me('I have a Japanese friend.', { thing: '일본 친구', does: '있어요' }),
  me('I have plans today.', { when: '오늘', thing: '약속', does: '있어요' }),
  say('There is water.', { thing: '물', does: '있어요' }),
  say('There is milk.', { thing: '우유', does: '있어요' }),
  say('There is kimchi.', { thing: '김치', does: '있어요' }),
  say('There is a problem.', { thing: '문제', does: '있어요' }),
  me('I don\'t have an umbrella.', { thing: '우산', does: '없어요' }),
  me('I don\'t have an older brother.', { thing: '형', does: '없어요' }),
  me('I don\'t have an older sister.', { thing: '누나', does: '없어요' }),
  me('I don\'t have any younger brothers or sisters.', { thing: '동생', does: '없어요' }),
  me('I don\'t have a Korean friend.', { thing: '한국 친구', does: '없어요' }),
  me('I don\'t have a book.', { thing: '책', does: '없어요' }),
  me('I don\'t have time tomorrow.', { when: '내일', thing: '시간', does: '없어요' }),
  me('I don\'t have plans tomorrow.', { when: '내일', thing: '약속', does: '없어요' }),
  say('There is no water.', { thing: '물', does: '없어요' }),
  say('There is no bread.', { thing: '빵', does: '없어요' }),
  say('There is no milk.', { thing: '우유', does: '없어요' }),
  say('There is no coffee.', { thing: '커피', does: '없어요' }),
  say('There are no eggs.', { thing: '달걀', does: '없어요' }),
  say('There are no chairs.', { thing: '의자', does: '없어요' }),
  say('There is no beer.', { thing: '맥주', does: '없어요' }),
];

const doing: Said[] = [
  me('I eat kimchi.', { what: '김치', does: '먹어요' }),
  me('I eat instant noodles.', { what: '라면', does: '먹어요' }),
  me('I eat fruit.', { what: '과일', does: '먹어요' }),
  me('I eat fish.', { what: '생선', does: '먹어요' }),
  say('My friend eats vegetables.', { who: '친구', what: '채소', does: '먹어요' }),
  say('My younger sister is eating an apple.', { who: '동생', what: '사과', does: '먹어요' }),
  me('I drink water.', { what: '물', does: '마셔요' }),
  me('I drink beer.', { what: '맥주', does: '마셔요' }),
  me('I drink tea.', { what: '차', does: '마셔요' }),
  me('I drink coffee every day.', { when: '매일', what: '커피', does: '마셔요' }),
  say('My friend drinks juice.', { who: '친구', what: '주스', does: '마셔요' }),
  say('My younger brother watches movies.', { who: '동생', what: '영화', does: '봐요' }),
  me('I watch Korean movies.', { what: '한국 영화', does: '봐요' }),
  me('I watch baseball.', { what: '야구', does: '봐요' }),
  say('My older brother watches baseball.', { who: '형', what: '야구', does: '봐요' }),
  me('I buy bread.', { what: '빵', does: '사요' }),
  me('I buy flowers.', { what: '꽃', does: '사요' }),
  say('My older brother buys books.', { who: '형', what: '책', does: '사요' }),
  say('My younger sister is buying a hat.', { who: '동생', what: '모자', does: '사요' }),
  say('My friend buys clothes.', { who: '친구', what: '옷', does: '사요' }),
  say('My younger brother reads books.', { who: '동생', what: '책', does: '읽어요' }),
  say('My older sister reads books.', { who: '누나', what: '책', does: '읽어요' }),
  me('I read books every day.', { when: '매일', what: '책', does: '읽어요' }),
  me('I like coffee.', { what: '커피', does: '좋아해요' }),
  me('I like baseball.', { what: '야구', does: '좋아해요' }),
  me('I like kimchi.', { what: '김치', does: '좋아해요' }),
  say('My friend likes Korean movies.', { who: '친구', what: '한국 영화', does: '좋아해요' }),
  say('My younger brother likes meat.', { who: '동생', what: '고기', does: '좋아해요' }),
  say('My older sister likes music.', { who: '누나', what: '음악', does: '좋아해요' }),
  say('My friend is learning Korean.', { who: '친구', what: '한국어', does: '배워요' }),
  say('My older sister is learning cooking.', { who: '누나', what: '요리', does: '배워요' }),
];

const nots: Said[] = [
  me('I don\'t drink beer.', { what: '맥주', does: '안 마셔요' }),
  me('I don\'t drink coffee.', { what: '커피', does: '안 마셔요' }),
  me('I don\'t drink milk.', { what: '우유', does: '안 마셔요' }),
  me('I\'m not drinking alcohol today.', { when: '오늘', what: '술', does: '안 마셔요' }),
  say('My older brother doesn\'t drink alcohol.', { who: '형', what: '술', does: '안 마셔요' }),
  say('My older sister doesn\'t drink coffee.', { who: '누나', what: '커피', does: '안 마셔요' }),
  me('I don\'t eat fish.', { what: '생선', does: '안 먹어요' }),
  me('I don\'t eat kimchi.', { what: '김치', does: '안 먹어요' }),
  me('I don\'t eat instant noodles.', { what: '라면', does: '안 먹어요' }),
  me('I don\'t eat eggs.', { what: '달걀', does: '안 먹어요' }),
  say('My friend doesn\'t eat meat.', { who: '친구', what: '고기', does: '안 먹어요' }),
  say('My younger brother doesn\'t eat vegetables.', { who: '동생', what: '채소', does: '안 먹어요' }),
  say('My older sister doesn\'t eat bread.', { who: '누나', what: '빵', does: '안 먹어요' }),
  me('I don\'t watch movies.', { what: '영화', does: '안 봐요' }),
  me('I don\'t watch baseball.', { what: '야구', does: '안 봐요' }),
  say('My older sister doesn\'t watch TV dramas.', { who: '누나', what: '드라마', does: '안 봐요' }),
  me('I don\'t like baseball.', { what: '야구', does: '안 좋아해요' }),
  me('I don\'t like TV dramas.', { what: '드라마', does: '안 좋아해요' }),
  me('I don\'t like alcohol.', { what: '술', does: '안 좋아해요' }),
  me('I don\'t like cucumbers.', { what: '오이', does: '안 좋아해요' }),
  say('My younger sister doesn\'t like fish.', { who: '동생', what: '생선', does: '안 좋아해요' }),
  say('My older brother doesn\'t like cooking.', { who: '형', what: '요리', does: '안 좋아해요' }),
  say('My friend doesn\'t like movies.', { who: '친구', what: '영화', does: '안 좋아해요' }),
  me('I don\'t buy clothes.', { what: '옷', does: '안 사요' }),
  me('I don\'t buy flowers.', { what: '꽃', does: '안 사요' }),
  me('I\'m not buying coffee today.', { when: '오늘', what: '커피', does: '안 사요' }),
  me('I don\'t read books.', { what: '책', does: '안 읽어요' }),
  say('My younger brother doesn\'t read books.', { who: '동생', what: '책', does: '안 읽어요' }),
  say('My younger sister isn\'t learning Korean.', { who: '동생', what: '한국어', does: '안 배워요' }),
  say('My older brother isn\'t learning cooking.', { who: '형', what: '요리', does: '안 배워요' }),
];

const places: Said[] = [
  me('I go to a restaurant.', { where: '식당에', does: '가요' }),
  me('I\'m going home.', { where: '집에', does: '가요' }),
  me('I go to a café.', { where: '카페에', does: '가요' }),
  me('I go to the store.', { where: '가게에', does: '가요' }),
  me('I\'m going to Korea.', { where: '한국에', does: '가요' }),
  me('I\'m going to Japan.', { where: '일본에', does: '가요' }),
  me('I go to work tomorrow.', { when: '내일', where: '회사에', does: '가요' }),
  me('I go to school every day.', { when: '매일', where: '학교에', does: '가요' }),
  say('My younger brother goes to school.', { who: '동생', where: '학교에', does: '가요' }),
  say('My older brother goes to work.', { who: '형', where: '회사에', does: '가요' }),
  me('I\'m at school.', { where: '학교에', does: '있어요' }),
  me('I\'m at work.', { where: '회사에', does: '있어요' }),
  me('I\'m at a café.', { where: '카페에', does: '있어요' }),
  me('I\'m at a restaurant.', { where: '식당에', does: '있어요' }),
  say('My friend is in Korea.', { who: '친구', where: '한국에', does: '있어요' }),
  say('My older brother is in the United States.', { who: '형', where: '미국에', does: '있어요' }),
  say('My older sister is at home.', { who: '누나', where: '집에', does: '있어요' }),
  ask('The umbrella is in the bag.', '[우산은|우산이|우산] 가방에 있어요 / 가방에 [우산이|우산은|우산] 있어요'),
  ask('The water is in the kitchen.', '[물은|물이|물] 부엌에 있어요 / 부엌에 [물이|물은|물] 있어요'),
  me('I read books at home.', { where: '집에서', what: '책', does: '읽어요' }),
  me('I eat a meal at home.', { where: '집에서', what: '밥', does: '먹어요' }),
  me('I drink coffee at a café.', { where: '카페에서', what: '커피', does: '마셔요' }),
  me('I read books at a café.', { where: '카페에서', what: '책', does: '읽어요' }),
  me('I eat meat at a restaurant.', { where: '식당에서', what: '고기', does: '먹어요' }),
  me('I buy fruit at the store.', { where: '가게에서', what: '과일', does: '사요' }),
  me('I buy bread at the store.', { where: '가게에서', what: '빵', does: '사요' }),
  me('I meet a friend at school.', { where: '학교에서', what: '친구', does: '만나요' }),
  me('I drink water in the kitchen.', { where: '부엌에서', what: '물', does: '마셔요' }),
  say('My younger sister watches TV dramas at home.', { who: '동생', where: '집에서', what: '드라마', does: '봐요' }),
  say('My older brother drinks coffee at work.', { who: '형', where: '회사에서', what: '커피', does: '마셔요' }),
  say('My friend is learning Korean in Korea.', { who: '친구', where: '한국에서', what: '한국어', does: '배워요' }),
  say('My older sister eats bread at home.', { who: '누나', where: '집에서', what: '빵', does: '먹어요' }),
  say('My friend is learning cooking at school.', { who: '친구', where: '학교에서', what: '요리', does: '배워요' }),
];

const questions: Said[] = [
  ask(`What is that?${NEAR.그거}`, '[그거|그거는|그건|그게|그것은|그것이] [뭐예요|무엇이에요]'),
  ask(`What is that?${NEAR.저거}`, '[저거|저거는|저건|저게|저것은|저것이] [뭐예요|무엇이에요]'),
  ask('What are you drinking?', `${WHAT} 마셔요`),
  ask('What are you watching?', `${WHAT} 봐요`),
  ask('What are you buying?', `${WHAT} 사요`),
  ask('What are you reading?', `${WHAT} 읽어요`),
  ask('What are you learning?', `${WHAT} 배워요`),
  ask('What do you like?', `${WHAT} 좋아해요`),
  ask('What are you eating today?', `[오늘|오늘은] ${WHAT} 먹어요`),
  place('Where is the restaurant?', '식당'),
  place('Where is the school?', '학교'),
  place('Where is the café?', '카페'),
  place('Where is your home?', '집'),
  lost('Where is my bag?', '제 가방'),
  lost('Where is my umbrella?', '제 우산'),
  lost('Where is my book?', '제 책'),
  place('Where is the kitchen?', '부엌'),
  asking('Where do you drink coffee?', '어디서', '커피', '마셔요'),
  asking('Where do you learn Korean?', '어디서', '한국어', '배워요'),
  asking('Where do you buy clothes?', '어디서', '옷', '사요'),
  ask('Who reads books?', '누가 [책을|책] 읽어요 / [책을|책은|책] 누가 읽어요'),
  ask('Who is the teacher?', '누가 선생님이에요 / [선생님이|선생님은|선생님] 누구예요'),
  ask('Who drinks coffee?', '누가 [커피를|커피] 마셔요 / [커피를|커피는|커피] 누가 마셔요'),
  ask('Who is learning Korean?', '누가 [한국어를|한국어|한국말을|한국말] 배워요 / [한국어를|한국어는|한국어|한국말을|한국말은|한국말] 누가 배워요'),
  ask('Who do you like?', '[누구를|누구|누굴] 좋아해요'),
  ask('When are you going?', '언제 가요'),
  ask('When are you going to Korea?', '언제 [한국에|한국] 가요 / [한국에|한국에는|한국은|한국] 언제 가요'),
  asking('When are you meeting your friend?', '언제', '친구', '만나요'),
  ask('When do you have time?', '언제 [시간이|시간] 있어요 / [시간이|시간은|시간] 언제 있어요'),
  asking('When do you watch movies?', '언제', '영화', '봐요'),
];

const wants: Said[] = [
  me('I want to drink coffee.', { what: '커피', does: '마시고 싶어요' }),
  me('I want to drink beer.', { what: '맥주', does: '마시고 싶어요' }),
  me('I want to eat meat.', { what: '고기', does: '먹고 싶어요' }),
  me('I want to eat instant noodles.', { what: '라면', does: '먹고 싶어요' }),
  me('I want to eat fruit.', { what: '과일', does: '먹고 싶어요' }),
  me('I want to eat kimchi.', { what: '김치', does: '먹고 싶어요' }),
  me('I want to sleep.', { does: '자고 싶어요' }),
  me('I want to go home.', { where: '집에', does: '가고 싶어요' }),
  me('I want to go to Japan.', { where: '일본에', does: '가고 싶어요' }),
  me('I want to go to the mountains.', { where: '산에', does: '가고 싶어요' }),
  me('I want to watch a Korean movie.', { what: '한국 영화', does: '보고 싶어요' }),
  me('I want to read a book.', { what: '책', does: '읽고 싶어요' }),
  me('I want to buy clothes.', { what: '옷', does: '사고 싶어요' }),
  me('I want to buy flowers.', { what: '꽃', does: '사고 싶어요' }),
  me('I want to meet a friend.', { what: '친구', does: '만나고 싶어요' }),
  me('I want to learn Korean.', { what: '한국어', does: '배우고 싶어요' }),
  me('I want to learn cooking.', { what: '요리', does: '배우고 싶어요' }),
  me('I want to learn Korean in Korea.', { where: '한국에서', what: '한국어', does: '배우고 싶어요' }),
  me('I want to drink coffee at a café.', { where: '카페에서', what: '커피', does: '마시고 싶어요' }),
  me('I want to watch a movie at home.', { where: '집에서', what: '영화', does: '보고 싶어요' }),
  me('I want to rest tomorrow.', { when: '내일', does: '쉬고 싶어요' }),
  me('I want to sleep now.', { when: '지금', does: '자고 싶어요' }),
  me('I want to be at home today.', { when: '오늘', where: '집에', does: '있고 싶어요' }),
  me('I want to meet a friend on the weekend.', { when: '주말에', what: '친구', does: '만나고 싶어요' }),
  ask('What do you want to eat?', '[뭐|뭘|뭐를|무엇을|뭐가] 먹고 싶어요'),
  ask('What do you want to drink?', '[뭐|뭘|뭐를|무엇을|뭐가] 마시고 싶어요'),
  ask('What do you want to buy?', '[뭐|뭘|뭐를|무엇을|뭐가] 사고 싶어요'),
  ask('Where do you want to go?', '[어디|어디에] 가고 싶어요'),
  ask('When do you want to go?', '언제 가고 싶어요'),
  ask('Who do you want to meet?', '[누구를|누구|누굴] 만나고 싶어요'),
];

const pasts: Said[] = [
  me('I watched a movie yesterday.', { when: '어제', what: '영화', does: '봤어요' }),
  me('I read a book yesterday.', { when: '어제', what: '책', does: '읽었어요' }),
  me('I was at home yesterday.', { when: '어제', where: '집에', does: '있었어요' }),
  me('I drank coffee at a café.', { where: '카페에서', what: '커피', does: '마셨어요' }),
  me('I bought bread.', { what: '빵', does: '샀어요' }),
  me('I bought clothes.', { what: '옷', does: '샀어요' }),
  me('I learned Korean in Korea.', { where: '한국에서', what: '한국어', does: '배웠어요' }),
  me('I didn\'t drink alcohol yesterday.', { when: '어제', what: '술', does: '안 마셨어요' }),
  me('I didn\'t go to work yesterday.', { when: '어제', where: '회사에', does: '안 갔어요' }),
  is('저', 'I was a doctor.', '의사', true),
  is('저', 'I was a teacher.', '선생님', true),
  is('친구', 'My friend was an office worker.', '회사원', true),
  me('I rested at home.', { where: '집에서', does: '쉬었어요' }),
  me('I went to the mountains on the weekend.', { when: '주말에', where: '산에', does: '갔어요' }),
  me('I bought fruit at the market.', { where: '시장에서', what: '과일', does: '샀어요' }),
  me('I didn\'t have an umbrella.', { thing: '우산', does: '없었어요' }),
  me('I had plans yesterday.', { when: '어제', thing: '약속', does: '있었어요' }),
  me('I was in Korea.', { where: '한국에', does: '있었어요' }),
  me('I drank a lot of water.', { what: '물', does: '많이 마셨어요' }),
  me('I ate a lot of fruit.', { what: '과일', does: '많이 먹었어요' }),
  me('I didn\'t eat the fish.', { what: '생선', does: '안 먹었어요' }),
  say('My friend came.', { who: '친구', does: '왔어요' }),
  say('My older brother went to Japan.', { who: '형', where: '일본에', does: '갔어요' }),
  say('My older sister bought flowers at the market.', { who: '누나', where: '시장에서', what: '꽃', does: '샀어요' }),
  me('I slept a lot yesterday.', { when: '어제', does: '많이 잤어요' }),
  ask('What did you eat yesterday?', `[어제|어제는] ${WHAT} 먹었어요`),
  ask('What did you watch yesterday?', `[어제|어제는] ${WHAT} 봤어요`),
  ask('Where did you go?', '[어디|어디에] 갔어요'),
  ask('When did you come?', '언제 왔어요'),
  ask('Who came?', '누가 왔어요'),
  ask('Who did you meet?', '[누구를|누구|누굴] 만났어요'),
  ask('The bread was delicious.', '[빵이|빵은|빵] 맛있었어요'),
  ask('The kimchi was delicious.', '[김치가|김치는|김치] 맛있었어요'),
  ask('The Korean movie was fun.', '[한국 영화가|한국 영화는|한국 영화] [재미있었어요|재밌었어요]'),
  ask('Baseball was fun.', '[야구가|야구는|야구] [재미있었어요|재밌었어요]'),
  say('There was a problem.', { thing: '문제', does: '있었어요' }),
];

/** The final check takes some from each group, so every pattern is in every sitting. */
const last: Record<string, { count: number; said: Said[] }> = {
  be: { count: 3, said: [
    is('친구', 'My friend is a teacher.', '선생님'),
    is('친구', 'My friend is a waiter.', '웨이터'),
    is('동생', 'My younger brother is a waiter.', '웨이터'),
    is('형', 'My older brother is a singer.', '가수'),
    is('누나', 'My older sister is a waiter.', '웨이터'),
    day('Today is Tuesday.', '오늘', '화요일'),
    day('Today is Thursday.', '오늘', '목요일'),
    day('Today is Sunday.', '오늘', '일요일'),
    day('Tomorrow is Monday.', '내일', '월요일'),
    day('Tomorrow is Friday.', '내일', '금요일'),
  ] },
  this: { count: 3, said: [
    thing('이거', 'This is an apple.', '사과'),
    thing('이거', 'This is my umbrella.', '제 우산'),
    thing('이거', 'These are my clothes.', '제 옷'),
    thing('그거', 'That is my clock.', '제 시계'),
    thing('그거', 'That is my umbrella.', '제 우산'),
    thing('그거', 'That is a fake.', '가짜'),
    thing('저거', 'That is my umbrella.', '제 우산'),
    thing('저거', 'That is a rabbit.', '토끼'),
    thing('저거', 'That is milk.', '우유'),
    thing('저거', 'That is a school.', '학교'),
  ] },
  have: { count: 4, said: [
    me('I have an American friend.', { thing: '미국 친구', does: '있어요' }),
    me('I have a hat.', { thing: '모자', does: '있어요' }),
    me('I have plans tomorrow.', { when: '내일', thing: '약속', does: '있어요' }),
    say('There is fruit.', { thing: '과일', does: '있어요' }),
    say('There is beer.', { thing: '맥주', does: '있어요' }),
    me('I don\'t have a clock.', { thing: '시계', does: '없어요' }),
    me('I don\'t have a Japanese friend.', { thing: '일본 친구', does: '없어요' }),
    me('I don\'t have time today.', { when: '오늘', thing: '시간', does: '없어요' }),
    say('There is no fruit.', { thing: '과일', does: '없어요' }),
    say('There is no kimchi.', { thing: '김치', does: '없어요' }),
  ] },
  object: { count: 4, said: [
    me('I like milk.', { what: '우유', does: '좋아해요' }),
    say('My older brother drinks beer.', { who: '형', what: '맥주', does: '마셔요' }),
    me('I eat eggs.', { what: '달걀', does: '먹어요' }),
    me('I watch TV dramas.', { what: '드라마', does: '봐요' }),
    me('I\'m learning cooking.', { what: '요리', does: '배워요' }),
    say('My older sister likes flowers.', { who: '누나', what: '꽃', does: '좋아해요' }),
    say('My younger brother eats instant noodles.', { who: '동생', what: '라면', does: '먹어요' }),
    me('I eat fruit every day.', { when: '매일', what: '과일', does: '먹어요' }),
    say('My friend likes TV dramas.', { who: '친구', what: '드라마', does: '좋아해요' }),
    say('My older brother buys coffee.', { who: '형', what: '커피', does: '사요' }),
  ] },
  not: { count: 3, said: [
    me('I don\'t eat snacks.', { what: '과자', does: '안 먹어요' }),
    say('My friend doesn\'t drink alcohol.', { who: '친구', what: '술', does: '안 마셔요' }),
    say('My older sister doesn\'t eat meat.', { who: '누나', what: '고기', does: '안 먹어요' }),
    me('I don\'t drink tea.', { what: '차', does: '안 마셔요' }),
    say('My younger brother doesn\'t watch TV dramas.', { who: '동생', what: '드라마', does: '안 봐요' }),
    say('My older sister doesn\'t like baseball.', { who: '누나', what: '야구', does: '안 좋아해요' }),
    me('I don\'t like milk.', { what: '우유', does: '안 좋아해요' }),
    me('I don\'t buy bread.', { what: '빵', does: '안 사요' }),
    say('My friend doesn\'t read books.', { who: '친구', what: '책', does: '안 읽어요' }),
    say('My friend doesn\'t eat fish.', { who: '친구', what: '생선', does: '안 먹어요' }),
  ] },
  place: { count: 4, said: [
    me('I go to the market.', { where: '시장에', does: '가요' }),
    say('My friend goes to work.', { who: '친구', where: '회사에', does: '가요' }),
    say('My older brother is in Japan.', { who: '형', where: '일본에', does: '있어요' }),
    say('My younger sister is at a café.', { who: '동생', where: '카페에', does: '있어요' }),
    me('I\'m at home today.', { when: '오늘', where: '집에', does: '있어요' }),
    ask('The book is in the bag.', '[책은|책이] 가방에 있어요 / 가방에 [책이|책은|책] 있어요'),
    me('I buy milk at the store.', { where: '가게에서', what: '우유', does: '사요' }),
    say('My older brother watches baseball at home.', { who: '형', where: '집에서', what: '야구', does: '봐요' }),
    say('My older sister reads books at a café.', { who: '누나', where: '카페에서', what: '책', does: '읽어요' }),
    me('I eat instant noodles at a restaurant.', { where: '식당에서', what: '라면', does: '먹어요' }),
  ] },
  question: { count: 3, said: [
    place('Where is the store?', '가게'),
    place('Where is the market?', '시장'),
    lost('Where is my hat?', '제 모자'),
    asking('Where do you read books?', '어디서', '책', '읽어요'),
    asking('Where are you meeting your friend?', '어디서', '친구', '만나요'),
    ask('Who is the doctor?', '누가 의사예요 / [의사가|의사는|의사] 누구예요'),
    ask('Who eats bread?', '누가 [빵을|빵] 먹어요 / [빵을|빵은|빵] 누가 먹어요'),
    ask('When do you go to school?', '언제 [학교에|학교] 가요 / [학교에|학교에는|학교는|학교] 언제 가요'),
    ask('Where are you going tomorrow?', '[내일|내일은] [어디|어디에] 가요'),
    asking('When do you drink coffee?', '언제', '커피', '마셔요'),
  ] },
  want: { count: 3, said: [
    me('I want to eat bread.', { what: '빵', does: '먹고 싶어요' }),
    me('I want to go to a café.', { where: '카페에', does: '가고 싶어요' }),
    me('I want to go to the United States.', { where: '미국에', does: '가고 싶어요' }),
    me('I want to watch baseball.', { what: '야구', does: '보고 싶어요' }),
    me('I want to buy a bag.', { what: '가방', does: '사고 싶어요' }),
    me('I want to eat meat at a restaurant.', { where: '식당에서', what: '고기', does: '먹고 싶어요' }),
    me('I want to rest on Saturday.', { when: '토요일에', does: '쉬고 싶어요' }),
    ask('What do you want to watch?', '[뭐|뭘|뭐를|무엇을|뭐가] 보고 싶어요'),
    ask('What do you want to learn?', '[뭐|뭘|뭐를|무엇을|뭐가] 배우고 싶어요'),
    ask('What do you want to read?', '[뭐|뭘|뭐를|무엇을|뭐가] 읽고 싶어요'),
  ] },
  past: { count: 3, said: [
    me('I watched baseball yesterday.', { when: '어제', what: '야구', does: '봤어요' }),
    me('I ate instant noodles.', { what: '라면', does: '먹었어요' }),
    me('I met a friend at a café yesterday.', { when: '어제', where: '카페에서', what: '친구', does: '만났어요' }),
    is('형', 'My older brother was a teacher.', '선생님', true),
    me('I didn\'t go to the market.', { where: '시장에', does: '안 갔어요' }),
    ask('The meat was delicious.', '[고기가|고기는|고기] 맛있었어요'),
    ask('The TV drama was fun.', '[드라마가|드라마는|드라마] [재미있었어요|재밌었어요]'),
    me('I bought a lot of books.', { what: '책', does: '많이 샀어요' }),
    ask('Where did you buy it?', '[|이거 |이거를 |이거는 |이건 |이걸 |이것은 |이것을 |그거 |그거를 |그거는 |그건 |그걸 |그것은 |그것을 ][어디서|어디에서] 샀어요 '
      + '/ [어디서|어디에서] [이거|이거를|이걸|이것을|그거|그거를|그걸|그것을] 샀어요'),
    me('I rested at home yesterday.', { when: '어제', where: '집에서', does: '쉬었어요' }),
  ] },
};

const pool = (check: string, said: Said[]): Question[] => said.map(({ english, answers }) => ({
  key: `s3-${check}-${normalize(answers[0]!)}`, korean: answers[0]! + (/\?(\s|$)/.test(english) ? '?' : '.'), english,
  accepted: answers.slice(1),
}));
const check = (id: string, patterns: string, said: Said[]): StagePart['checks'][number] =>
  ({ id: `s3-${id}`, parts: [{ id: `pat:${patterns}`, mode: 'english', count: 10, need: 9, pool: pool(id, said) }] });

const checks: StagePart['checks'] = [
  check('be', 'be', be),
  check('this', 'this', these),
  check('have', 'have,not-have', having),
  check('object', 'object', doing),
  check('not', 'not', nots),
  check('place', 'to,at', places),
  check('question', 'question', questions),
  check('want', 'want', wants),
  check('past', 'past', pasts),
  {
    // With a total, the parts' own marks are ignored: 27 of the 30 together.
    id: 's3-check', total: 27,
    parts: Object.entries(last).map(([id, { count, said }]) =>
      ({ id, mode: 'english', count, need: count, pool: pool('final', said) })),
  },
];

const lessons = written.map((l, i): LessonDef => ({
  id: `s3-${String(i + 1).padStart(2, '0')}`, stage: 3, title: l.title, type: l.type ?? 'sentences', units: l.units ?? [],
  items: (l.items ?? []).map((item) => item.id), syllables: [], pages: l.pages, earSets: l.earSets ?? [],
  ...(l.checkId ? { checkId: l.checkId } : {}),
}));

/**
 * What Stage 3 needs of earlier words. Some are only ever accepted, never taught as new: 이/가 on people before the
 * lesson that explains it, 우리 and 저희 for "my" with family, and 한국말 and 무엇.
 */
const formsOf: Record<string, string[]> = {
  저: ['전', '우리', '저희'], 친구: ['친구가'], 한국어: ['한국말'], 뭐: ['뭘', '무엇'], 맛있어요: ['맛있었어요'],
  ...Object.fromEntries(FAMILY.map((who) => [who, [subject(who)]])),
};

const part: StagePart = {
  items: written.flatMap((l) => l.items ?? []), lessons, checks,
  forms: Object.fromEntries(Object.entries(formsOf).map(([korean, forms]) => [known.get(korean) ?? korean, forms])),
};

export default part;
