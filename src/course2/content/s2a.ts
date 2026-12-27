// Stage 2, first half: lessons s2-01 to s2-14. AI-written, and no fluent speaker has checked the Korean, the sound
// tips, or how any phone voice says it. Ids are permanent.
//
// Words follow a fixed outline, except that 학생 moved from lesson 2 to lesson 3. It needs the
// tight sound rule, and lesson 2 already has the nasal one.
import type { Politeness } from '../../content/types';
import type { Item, LessonDef, StagePart } from '../types';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;

interface More { politeness?: Politeness; accepted?: string[]; forms?: string[]; notSameDayAs?: string[] }
const word = (n: number, korean: string, english: string, more: More = {}): Item =>
  ({ ...meta, id: `kw-2-${String(n).padStart(3, '0')}`, kind: 'word', korean, english, accepted: [], ...more });

/**
 * `units` are finals and sound rules used here for the first time, each with its own page. `heard` is only listened
 * to and said aloud, never tested: a rule at work, or a number with its counter.
 */
interface Written { title: string; units?: string[]; pages: string[]; items: Item[]; heard?: string[] }

const written: Written[] = [
  {
    title: 'Hello, and yes',
    pages: [
      'Welcome to Stage 2. You\'ll learn first words now, and sound changes only when a word needs one. Each lesson ends '
        + 'with 5 words from earlier lessons to spell, and 4 right opens the next lesson.\n\n'
        + 'A computer wrote this Korean, and no fluent speaker has checked it.',
      '안녕하세요 is the polite hello, at any time of day. Use it with people you don\'t know, people older than you, and '
        + 'people at work.\n\n'
        + '안녕 is casual. Use it with close friends and children. It means both "hi" and "bye."',
      '저 and 나 both mean "I." 저 is polite, and 나 is casual.\n\n'
        + '네 is the polite yes. At the start of a word, ㄴ can sound a little like "d," so don\'t be surprised if 네 does.',
    ],
    items: [
      word(1, '안녕하세요', 'hello (polite)', { politeness: 'P', accepted: ['안녕하십니까'] }),
      word(2, '안녕', 'hi, or bye (casual)', { politeness: 'C' }),
      word(3, '네', 'yes (polite)', { politeness: 'P', accepted: ['예'] }),
      // The label checker takes P only for a polite ending or 네, so the cue says that 저 is polite.
      word(4, '저', 'I (polite)', { forms: ['제'] }),
      word(5, '이름', 'name'),
    ],
  },
  {
    title: 'Thank you, and no',
    units: ['rule:nasal'],
    pages: [
      'A final that stops the sound turns into a hum before ㄴ or ㅁ. Your mouth stays in the same place.\n\n'
        + 'The ㅂ in 합니다 sounds like ㅁ: 함니다. The ㄱ in 국물 sounds like ㅇ: 궁물. The ㅅ in 옷만 sounds like ㄴ: '
        + '온만.\n\n'
        + 'Only the sound changes. The spelling stays the same.',
      '감사합니다 is a polite thank-you that is safe with anyone. It sounds like 감사함니다. 고마워 is casual, for close '
        + 'friends, children, and younger family members.',
      '아니요 is the polite no. In quick speech, it often shortens to 아뇨.\n\n'
        + '선생님 is a teacher, and it\'s also what you call your teacher.',
    ],
    items: [
      word(6, '감사합니다', 'thank you (polite)', { politeness: 'P', accepted: ['고맙습니다', '고마워요', '감사해요'] }),
      word(7, '고마워', 'thanks (casual)', { politeness: 'C', accepted: ['고맙다'] }),
      word(8, '아니요', 'no (polite)', { politeness: 'P', accepted: ['아뇨'] }),
      word(9, '선생님', 'teacher', { accepted: ['교사'] }),
    ],
    heard: ['합니다', '국물', '옷만'],
  },
  {
    title: 'Sorry, and it\'s okay',
    units: ['rule:tight', '-ㄶ'],
    pages: [
      'After a final that stops the sound, a plain ㄱ, ㄷ, ㅂ, ㅅ, or ㅈ sounds tight.\n\n'
        + '학생 sounds like 학쌩, and 국밥 sounds like 국빱. The spelling stays the same.',
      'ㄶ is one final written with two letters, ㄴ and then ㅎ. Before a vowel, the ㅎ isn\'t heard, and the ㄴ moves '
        + 'over. 괜찮아요 sounds like 괜차나요.',
      '죄송합니다 is a polite apology that is safe with anyone. 미안해 is casual, for close friends, children, and '
        + 'younger family members.\n\n'
        + '괜찮아요 can answer an apology. It can also politely turn down an offer, like "I\'m fine, thanks."',
    ],
    items: [
      word(10, '죄송합니다', 'I\'m sorry (polite)', { politeness: 'P', accepted: ['죄송해요', '미안합니다', '미안해요'] }),
      word(11, '미안해', 'I\'m sorry (casual)', { politeness: 'C', accepted: ['미안', '미안하다'] }),
      word(12, '괜찮아요', 'it\'s okay (polite)', { politeness: 'P', accepted: ['괜찮습니다'] }),
      word(13, '학생', 'student'),
    ],
    heard: ['국밥', '꽃집', '많아요'],
  },
  {
    title: 'Numbers for dates and prices',
    pages: [
      'Korean has two sets of numbers. This one is for dates, prices, and phone numbers. You already know two of them: 이 '
        + 'and 오.\n\n'
        + '하나 belongs to the other set, for counting things. The rest of that set comes later in this stage.',
      'Listen to the ends. 일 has a final ㄹ, and 이 has none. 삼 closes your lips at the end, and 사 leaves them open.',
    ],
    items: [
      word(14, '일', 'one (dates and prices)'),
      word(15, '삼', 'three (dates and prices)'),
      word(16, '사', 'four (dates and prices)'),
      word(17, '육', 'six (dates and prices)'),
      word(18, '칠', 'seven (dates and prices)'),
    ],
  },
  {
    title: 'Bigger numbers, and money',
    pages: [
      'These finish the set for dates and prices. Build bigger numbers from the largest part down: 이십 is two tens, or '
        + '20, and 삼백이십 is 320.\n\n'
        + 'For 10 and 100, say just 십 and 백, with no 일 in front.',
      '원 goes after the number: 오백 원 is 500 won. When you say 백 원 together, the ㄱ moves over, and it sounds like '
        + '배권.\n\n'
        + 'In 육십, the ㅅ sounds tight, as it does in 학생.',
    ],
    items: [
      word(19, '팔', 'eight (dates and prices)'),
      word(20, '구', 'nine (dates and prices)'),
      word(21, '십', 'ten (dates and prices)'),
      word(22, '백', 'one hundred'),
      word(23, '원', 'won (Korean money)'),
    ],
    heard: ['이십', '육십', '삼백이십', '백 원', '오백 원'],
  },
  {
    title: 'Meeting, leaving, and eating',
    units: ['-ㅆ'],
    pages: [
      'ㅆ can be a final too. It stops the sound, just as final ㅅ does. Before a vowel, it moves over and keeps its tight '
        + 'sound: 있어요 sounds like 이써요.',
      'Learn each of today\'s phrases as one piece. 만나서 반갑습니다 is for meeting someone for the first time. 반갑습니다 '
        + 'sounds like 반갑씀니다.',
      '안녕히 가세요 is a polite goodbye to someone who is leaving. Say it when you\'re staying, or when you\'re both going '
        + 'your own way.\n\n'
        + 'If you leave and the other person stays, you need a different phrase. That one comes later in this stage.',
      '잘 먹겠습니다 is what you say before you eat, to thank the person who cooked or is paying. 먹겠습니다 sounds like '
        + '먹께씀니다.',
    ],
    items: [
      word(24, '만나서 반갑습니다', 'nice to meet you (polite)', {
        politeness: 'P', accepted: ['반갑습니다', '만나서 반가워요', '반가워요', '처음 뵙겠습니다'],
      }),
      word(25, '안녕히 가세요', 'goodbye, to someone who is leaving (polite)', { politeness: 'H', accepted: ['안녕히 가십시오'] }),
      word(26, '잘 먹겠습니다', 'thanks for the meal, before eating (polite)', { politeness: 'P', accepted: ['잘 먹을게요'] }),
    ],
    heard: ['있어요', '반갑습니다', '먹겠습니다'],
  },
  {
    title: 'Family',
    pages: [
      'A man calls his older brother 형. Women use a different word, which you\'ll meet later. Men also say 형 to a close '
        + 'male friend who is a little older.',
      'The 님 in 부모님 adds respect, as it does in 선생님.',
    ],
    items: [
      word(27, '가족', 'family', { accepted: ['식구'] }),
      word(28, '부모님', 'parents', { accepted: ['부모'] }),
      word(29, '형', 'older brother (said by a man)', { accepted: ['형님'] }),
      word(30, '아들', 'son'),
    ],
  },
  {
    title: 'Sisters, brothers, and grandmother',
    pages: [
      'A man calls his older sister 누나. Women use a different word for her too. Men also say 누나 to a close female '
        + 'friend who is a little older.',
      '동생 is a younger brother or a younger sister. You call 형 and 누나 by those words, but you call a 동생 by name.',
    ],
    items: [
      word(31, '누나', 'older sister (said by a man)', { accepted: ['누님'] }),
      word(32, '동생', 'younger brother or sister'),
      word(33, '할머니', 'grandmother', { accepted: ['할머님'] }),
    ],
  },
  {
    title: 'Daughter, grandfather, and person',
    pages: [
      'In 할아버지, the ㄹ moves over, so it sounds like 하라버지. In 할머니, the ㄹ stays where it is.',
      '딸 starts with a tight ㄸ: a tight throat, and no puff of air.',
    ],
    items: [
      word(34, '딸', 'daughter'),
      word(35, '할아버지', 'grandfather', { accepted: ['할아버님'] }),
      word(36, '사람', 'person'),
    ],
  },
  {
    title: 'Food',
    pages: [
      '빵 starts with a tight ㅃ. With a plain ㅂ, 방 is a different word: a room.',
      '국 is the soup served with rice at a Korean meal. Its last ㄱ stops short, with no puff of air.\n\n'
        + '라면 usually means instant noodles.',
    ],
    items: [
      word(37, '김치', 'kimchi'),
      word(38, '빵', 'bread'),
      word(39, '국', 'soup (Korean style)', { accepted: ['탕'] }),
      word(40, '라면', 'instant noodles'),
    ],
  },
  {
    title: 'Counting things and people',
    pages: [
      'This is the other set of numbers, for counting things and people. You already know 하나. Keep 일, 이, and 삼 for '
        + 'dates and prices.',
      'When you count, a small counting word follows the number: 개 for things, and 명 for people. Say what you\'re '
        + 'counting first. 사과 두 개 is two apples, and 학생 세 명 is three students.',
      'Four numbers get shorter before a counting word: 하나 becomes 한, 둘 becomes 두, 셋 becomes 세, and 넷 becomes 네.\n\n'
        + 'This 네 means four, though it looks and sounds like 네 for yes. This 개 is spelled like 개 for dog too.',
    ],
    items: [
      word(41, '둘', 'two (counting things)', { forms: ['두'] }),
      word(42, '셋', 'three (counting things)', { forms: ['세'] }),
      word(43, '넷', 'four (counting things)', { forms: ['네'] }),
      word(44, '개', 'counting word for things', { notSameDayAs: ['kw-1-035'] }),
      word(45, '명', 'counting word for people', { accepted: ['사람', '분'] }),
    ],
    heard: ['한 개', '두 개', '세 명', '네 명'],
  },
  {
    title: 'Counting from five to nine',
    units: ['-ㄼ'],
    pages: [
      '여덟 ends in ㄼ, one final written with two letters, ㄹ and then ㅂ. When you say it alone, only the ㄹ is heard, so it sounds like 여덜. Learn '
        + 'the ㅂ as part of the spelling.',
      'These numbers don\'t change before a counting word: 다섯 개, 여덟 명.\n\n'
        + 'The sounds do change, in ways you know. 다섯 개 sounds like 다섣깨, and 일곱 명 sounds like 일곰명.',
    ],
    items: [
      word(46, '다섯', 'five (counting things)'),
      word(47, '여섯', 'six (counting things)'),
      word(48, '일곱', 'seven (counting things)'),
      word(49, '여덟', 'eight (counting things)'),
      word(50, '아홉', 'nine (counting things)'),
    ],
    heard: ['다섯 개', '여덟 명', '일곱 명'],
  },
  {
    title: 'How many, and how old',
    pages: [
      '열 is ten when you count. Add the smaller numbers after it: 열하나 is 11, and 열둘 is 12.',
      '몇 asks "how many," and a counting word follows it: 몇 개 for things, and 몇 명 for people. 몇 명 sounds like 면명.',
      '살 counts years of age, with the counting numbers: 다섯 살 is five years old. After 몇, 다섯, 여섯, 일곱, 아홉, '
        + 'and 열, 살 sounds tight, like 쌀.\n\n'
        + 'Ask 몇 살 only about a child, or a close friend your age or younger. It can sound rude to any other adult.',
    ],
    items: [
      word(51, '열', 'ten (counting things)'),
      word(52, '몇', 'how many (before a counting word)'),
      word(53, '살', 'years old (after a counting number)'),
    ],
    heard: ['몇 개', '몇 명', '몇 살', '다섯 살', '열 살'],
  },
  {
    title: 'Today, and two days of the week',
    pages: [
      'Every day of the week ends in 요일, as in 일요일, which you know.\n\n'
        + 'In 월요일, the ㄹ moves over, so it sounds like 워료일. 수요일 has no final before 요일, so nothing moves.',
    ],
    items: [
      word(54, '월요일', 'Monday'),
      word(55, '수요일', 'Wednesday'),
      word(56, '오늘', 'today'),
    ],
  },
];

const lessons = written.map((l, i): LessonDef => ({
  id: `s2-${String(i + 1).padStart(2, '0')}`, stage: 2, title: l.title, type: 'words', units: l.units ?? [],
  items: l.items.map((item) => item.id), syllables: l.heard ?? [], pages: l.pages, earSets: [],
}));

const part: StagePart = {
  items: written.flatMap((l) => l.items), lessons, checks: [],
  forms: { 'kw-1-019': ['한'] }, // 하나 before a counting word
};

export default part;
