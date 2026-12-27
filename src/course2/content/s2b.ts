// Stage 2, second half: lessons s2-15 to s2-27, and the stage check s2-28. AI-written, and no fluent speaker has
// checked the Korean, the sound tips, or how any phone voice says it. Ids are permanent.
//
// Words follow a fixed outline. Shorter lessons also practice hearing similar sounds.
import type { Politeness } from '../../content/types';
import type { Item, LessonDef, Question, SoundSet, StagePart } from '../types';
import s2a from './s2a';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;

interface More { politeness?: Politeness; accepted?: string[]; notSameDayAs?: string[]; recognizeOnly?: boolean }
const word = (n: number, korean: string, english: string, more: More = {}): Item =>
  ({ ...meta, id: `kw-2-${n}`, kind: 'word', korean, english, accepted: [], ...more });

/** `heard` is only listened to and said aloud, never tested. */
interface Written {
  title: string; type?: LessonDef['type']; pages: string[]; items?: Item[]; heard?: string[]; earSets?: SoundSet[]; checkId?: string;
}

const written: Written[] = [
  {
    title: 'Tomorrow, and two more days',
    pages: [
      'In 금요일, the ㅁ moves over, so it sounds like 그묘일. In 화요일 and 내일, there\'s no '
        + 'final to move.',
    ],
    items: [
      word(201, '화요일', 'Tuesday'),
      word(202, '금요일', 'Friday'),
      word(203, '내일', 'tomorrow'),
    ],
    earSets: ['g'],
  },
  {
    title: 'Yesterday, and the last two days',
    pages: [
      'In 목요일, the ㄱ moves over, so it sounds like 모교일. Now you know all seven days: 월요일, 화요일, 수요일, 목요일, '
        + '금요일, 토요일, and 일요일.',
    ],
    items: [
      word(204, '목요일', 'Thursday'),
      word(205, '토요일', 'Saturday'),
      word(206, '어제', 'yesterday'),
    ],
    earSets: ['d'],
  },
  {
    title: 'More food',
    pages: [
      '생선 is fish as food. A living fish has a different name.\n\n'
        + 'You may also hear 계란 for 달걀, and 야채 for 채소. They mean the same thing.',
      'In 달걀, the ㄱ stays soft. ㄹ doesn\'t stop the sound, so it doesn\'t make the ㄱ tight here.',
    ],
    items: [
      word(207, '과일', 'fruit'),
      word(208, '달걀', 'egg', { accepted: ['계란'] }),
      word(209, '생선', 'fish (as food)'),
      word(210, '채소', 'vegetables', { accepted: ['야채'] }),
    ],
  },
  {
    title: 'Drinks',
    pages: [
      '차 is tea. The same word also means a car, and the rest of the sentence tells you which.\n\n'
        + 'In 맥주, the ㅈ sounds tight after the ㄱ, so it sounds like 맥쭈.',
    ],
    items: [
      word(211, '차', 'tea'),
      word(212, '주스', 'juice'),
      word(213, '맥주', 'beer'),
    ],
    earSets: ['j'],
  },
  {
    title: 'When you\'re the one leaving',
    pages: [
      'You already know 안녕히 가세요, for someone who is leaving. When you leave and the other person stays, say 안녕히 '
        + '계세요 instead. Say it to the staff as you leave a shop, or to the people whose home you visited.',
      'Only one syllable is different, and it\'s about the other person. 가 is for someone who goes, and 계 is for '
        + 'someone who stays. If you\'re both leaving, you both say 안녕히 가세요.\n\n'
        + '계 usually sounds like 게, but keep the spelling 계.',
      '잘 먹었습니다 is what you say after you eat, to thank the person who cooked or paid. 먹었습니다 sounds like '
        + '머걷씀니다. Before you eat, it\'s 잘 먹겠습니다.\n\n'
        + '또 만나요 is a friendly, polite goodbye to someone you expect to see again.',
    ],
    items: [
      // Never on the same day as its near-twin.
      word(214, '안녕히 계세요', 'goodbye, to someone who is staying (polite)', {
        politeness: 'H', accepted: ['안녕히 계십시오'], notSameDayAs: ['kw-2-025'],
      }),
      word(215, '잘 먹었습니다', 'thanks for the meal, after eating (polite)', {
        politeness: 'P', accepted: ['잘 먹었어요'], notSameDayAs: ['kw-2-026'],
      }),
      word(216, '또 만나요', 'see you again (polite)', { politeness: 'P', accepted: ['또 봐요', '또 봬요', '또 뵙겠습니다'] }),
    ],
  },
  {
    title: 'At the table',
    pages: [
      '주세요 politely asks someone to give you something. Say the thing first: 물 주세요 is "water, please."',
      'In 맛있어요, both finals move over, so it sounds like 마시써요. You can say it while you eat, or after.\n\n'
        + '배고파요 can be about you, or a question about someone else if your voice rises at the end.',
    ],
    items: [
      word(217, '맛있어요', 'it\'s delicious (polite)', { politeness: 'P', accepted: ['맛있습니다'] }),
      word(218, '주세요', 'please give me (polite)', { politeness: 'P', accepted: ['주십시오'] }),
      word(219, '배고파요', 'I\'m hungry (polite)', { politeness: 'P', accepted: ['배가 고파요', '배고픕니다', '배가 고픕니다'] }),
    ],
    heard: ['물 주세요', '빵 주세요', '맥주 주세요'],
    earSets: ['s'],
  },
  {
    title: 'Uncle, aunt, and grandson',
    pages: [
      '고모 is your father\'s sister, and 이모 is your mother\'s sister. Korean has no single word for both.\n\n'
        + '삼촌 is an uncle, most often your father\'s brother. Some people have more exact words for uncles, but 삼촌 is a '
        + 'good one to start with.',
    ],
    items: [
      word(220, '삼촌', 'uncle', { accepted: ['외삼촌', '작은아버지', '큰아버지'] }),
      word(221, '고모', 'father\'s sister'),
      word(222, '손자', 'grandson', { accepted: ['손주'] }),
    ],
    earSets: ['eo-o'],
  },
  {
    title: 'Two words to recognize',
    pages: [
      'These two are the words women use. A woman calls her older brother 오빠, and her older sister 언니. Women also use '
        + 'them for close friends who are a little older.',
      'As a man, you say 형 and 누나. You\'ll hear 오빠 and 언니 often, so learn to recognize them. You won\'t have to '
        + 'spell them, and they never count in a check.',
    ],
    items: [
      word(223, '오빠', 'older brother (said by a woman)', { recognizeOnly: true }),
      word(224, '언니', 'older sister (said by a woman)', { recognizeOnly: true }),
    ],
    earSets: ['b', 'eo-o', 'eu-u'],
  },
  {
    title: 'Parts of the day',
    pages: [
      '아침 means both the morning and breakfast. 저녁 means both the evening and dinner.\n\n'
        + '주말 is the weekend: 토요일 and 일요일.',
    ],
    items: [
      word(225, '지금', 'now'),
      word(226, '아침', 'morning, or breakfast'),
      word(227, '저녁', 'evening, or dinner'),
      word(228, '주말', 'weekend'),
    ],
  },
  {
    title: 'Telling the hour',
    pages: [
      '시 marks the hour, and it takes the counting numbers in their short forms: 한 시 is one o\'clock, and 세 시 is three '
        + 'o\'clock. For 11 and 12, say 열한 시 and 열두 시.\n\n'
        + '몇 시 asks "what time."',
      '매일 and 내일 differ only in how they start. For 매일, close your lips. For 내일, touch your tongue behind your upper '
        + 'teeth.',
    ],
    items: [
      word(229, '점심', 'lunch'),
      word(230, '밤', 'night'),
      word(231, '매일', 'every day', { accepted: ['날마다'] }),
      word(232, '시', 'o\'clock (after a counting number)'),
    ],
    heard: ['한 시', '세 시', '다섯 시', '열두 시', '몇 시'],
  },
  {
    title: 'Your phone\'s keyboard',
    type: 'mixed',
    pages: [
      'You can now type with your phone\'s own Korean keyboard, as you would in a message. First, add Korean in your '
        + 'phone\'s keyboard settings. If it asks for a layout, choose the one whose top row starts with ㅂ, ㅈ, ㄷ, '
        + 'ㄱ, and ㅅ, like the app\'s keyboard. Its name differs from phone to phone.\n\n'
        + 'Then open "Settings" in this app, and turn on "Use your phone\'s keyboard."',
      'Tap the letters in the order you say them, and the phone builds the blocks. For ㄲ, ㄸ, ㅃ, ㅆ, ㅉ, ㅒ, and ㅖ, tap '
        + 'the shift key first. For ㅘ, tap ㅗ, then ㅏ. For the ㄶ in 괜찮아요, tap ㄴ, then ㅎ.',
      'Your phone may suggest whole words. Try not to tap them, because spelling the word yourself is the practice. If '
        + 'your phone\'s keyboard is a bother, turn it off and keep using the app\'s.',
    ],
    earSets: ['g', 'd'],
  },
  {
    title: 'Mixed practice: sounds',
    type: 'mixed',
    pages: [
      'Nothing new today. These are the sound changes you\'ve met in Stage 2:\n\n'
        + 'A final that stops the sound hums before ㄴ or ㅁ: 감사합니다 sounds like 감사함니다.\n'
        + 'It also makes the next ㄱ, ㄷ, ㅂ, ㅅ, or ㅈ tight: 학생 sounds like 학쌩.\n'
        + 'Before a vowel, a final moves over: 월요일 sounds like 워료일.',
      'In every case, the spelling stays the same. Spell the word you know, not only the sounds you hear.',
    ],
    heard: ['합니다', '일곱 명', '국밥', '다섯 개', '맛있어요', '백 원'],
    earSets: ['b', 'j', 's'],
  },
  {
    title: 'Mixed practice: numbers and goodbyes',
    type: 'mixed',
    pages: [
      'Nothing new today. Two sets of numbers, side by side:\n\n'
        + '일, 이, and 삼 are for dates, prices, and phone numbers: 삼백 원.\n'
        + '하나, 둘, and 셋 are for counting things and people, for ages, and for the hour: 두 개, 세 명, 다섯 살, 네 시.',
      'Two goodbyes: 안녕히 가세요 is for someone who is leaving, and 안녕히 계세요 is for someone who is staying.\n\n'
        + 'The next lesson is the Stage 2 check.',
    ],
    heard: ['삼백 원', '두 개', '세 명', '다섯 살', '네 시', '몇 시'],
    earSets: ['g', 'eo-o', 'eu-u'],
  },
  {
    title: 'Stage 2 check',
    type: 'check', checkId: 's2-check',
    pages: [
      'There are 30 questions. You spell 15 words that you hear, and type 15 words from their English meaning. You pass '
        + 'with 27 right in all.\n\n'
        + 'To finish Stage 2, you also need to have spelled every word from sound once, and to have at least 9 in 10 of '
        + 'them learned now. Any that are left keep coming back in your reviews.',
    ],
  },
];

const items = written.flatMap((l) => l.items ?? []);

const lessons = written.map((l, i): LessonDef => ({
  id: `s2-${i + 15}`, stage: 2, title: l.title, type: l.type ?? 'words', units: [],
  items: (l.items ?? []).map((item) => item.id), syllables: l.heard ?? [], pages: l.pages, earSets: l.earSets ?? [],
  ...(l.checkId ? { checkId: l.checkId } : {}),
}));

/** Every word of the stage that is tested: 오빠 and 언니 aren't. A question's key ends in the word's permanent id. */
const tested = [...s2a.items, ...items].filter((item) => !item.recognizeOnly);
const ask = (part: string, accepted: boolean): Question[] => tested.map((item) => ({
  key: `s2-${part}-${item.id}`, korean: item.korean, english: item.english, accepted: accepted ? [...item.accepted] : [],
}));

const part: StagePart = {
  items, lessons,
  checks: [{
    id: 's2-check',
    // With a total, the parts' own marks are ignored: 27 of the 30 together.
    parts: [
      { id: 'sound', mode: 'spell', count: 15, need: 13, pool: ask('sound', false) },
      { id: 'english', mode: 'english', count: 15, need: 13, pool: ask('english', true) },
    ],
    total: 27,
    words: { ids: tested.map((item) => item.id), everPassed: 1, learnedNow: 0.9 },
  }],
};

export default part;
