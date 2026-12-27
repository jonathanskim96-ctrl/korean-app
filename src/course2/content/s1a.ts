import type { Politeness } from '../../content/types';
import type { Item, LessonDef, Question, SoundSet, StagePart } from '../types';

// Stage 1, lessons 1 to 9. Letters, words, and the syllables of lessons 1 to 5 follow a fixed table (see
// validate.ts). No fluent speaker has checked the Korean or the mouth guidance.

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
const list = (text: string) => text.split(' ');

/** The first syllable is the one the letter is shown, heard, and spelled in. */
const letter = (id: string, unit: string, syllables: string, hint: string): Item =>
  ({ ...meta, id, kind: 'letter', unit, korean: unit, english: '', accepted: [], hint, syllables: list(syllables) });
const word = (id: string, korean: string, english: string, politeness: Politeness = 'N'): Item =>
  ({ ...meta, politeness, id, kind: 'word', korean, english, accepted: [] });

interface Written { title: string; pages: string[]; items?: Item[]; syllables: string; earSets?: SoundSet[] }

/** The app builds each lesson's check from the syllables here and in the lessons before it. */
const written: Written[] = [
  {
    title: 'First vowels, and a silent letter',
    pages: [
      'Korean is written in blocks, and each block is one syllable. A block starts with a consonant, and then has a vowel.\n\n'
        + 'A tall vowel goes to the right: ㅇ and ㅏ make 아. A wide vowel goes underneath: ㅇ and ㅗ make 오.\n\n'
        + 'Read the consonant first, then the vowel. Read the blocks from left to right.',
      'A block can\'t start with a vowel, so ㅇ fills the empty place. There, it has no sound. 아 is just the sound of ㅏ.',
      '오 and 우 can sound close, because many Seoul speakers say both with the mouth nearly closed. For 오, push your lips into a tighter, rounder circle.\n\n'
        + 'If you mix them up at first, that\'s normal. Listen again, and compare the two.',
      'In most lessons, you hear a sound, read what your mouth does, say it aloud, and listen again. Then you fill in blanks and build words.\n\n'
        + 'At the end, you spell 10 sounds you hear. On the keyboard, letters you haven\'t met yet are blank.',
      'The app can\'t hear you, so it can\'t judge your pronunciation. Only a person can. '
        + 'The voice is your phone\'s own. No fluent speaker has checked it, the Korean, or these mouth tips.',
    ],
    items: [
      letter('kl-01', 'ㅇ', '아 이 오 우', 'Silent at the start of a block. Go straight into the vowel.'),
      letter('kl-02', 'ㅏ', '아', 'Open your mouth wide, with your tongue low and your lips relaxed. Close to the "a" in "father."'),
      letter('kl-03', 'ㅣ', '이', 'Lift the front of your tongue high, and spread your lips a little. Close to the "ee" in "see," but keep it short and steady.'),
      letter('kl-04', 'ㅗ', '오', 'Push your lips forward into a small circle, and hold them still. Close to the "o" in "go," without the slide at the end.'),
      letter('kl-05', 'ㅜ', '우', 'Round your lips, but a little less tightly than for ㅗ, and keep your mouth nearly closed. Close to the "oo" in "moon."'),
      word('kw-1-001', '아이', 'child'),
      word('kw-1-002', '오이', 'cucumber'),
      word('kw-1-003', '이', 'two (dates and prices)'),
      word('kw-1-004', '오', 'five (dates and prices)'),
    ],
    syllables: '아 이 오 우',
  },
  {
    title: 'Relaxed lips, and sounds through the nose',
    pages: [
      'Watch your lips today. They are round for ㅗ and ㅜ, but not for ㅓ and ㅡ.\n\n'
        + 'From 오, open your mouth more and relax your lips to get 어. From 우, spread your lips flat to get 으.',
    ],
    items: [
      letter('kl-06', 'ㅓ', '어 너 머', 'Open your mouth more than for ㅗ, and relax your lips. If they make a circle, it turns into ㅗ.'),
      letter('kl-07', 'ㅡ', '으 느', 'Start from ㅜ, then spread your lips flat and keep your tongue where it is. English has no vowel quite like it.'),
      letter('kl-08', 'ㄴ', '나 너 노 누 느 니', 'Touch your tongue just behind your upper teeth, and let the sound out through your nose. Close to the "n" in "no," but at the start of a word it can sound a little like "d."'),
      letter('kl-09', 'ㅁ', '마 머 모 무 미', 'Close your lips, and let the sound out through your nose. Close to the "m" in "me," but at the start of a word it can sound a little like "b."'),
      word('kw-1-005', '나', 'I (casual)', 'C'),
      word('kw-1-006', '나무', 'tree'),
      word('kw-1-007', '어머니', 'mother'),
      word('kw-1-008', '이모', 'mother\'s sister'),
      word('kw-1-009', '나이', 'age'),
    ],
    syllables: '어 으 나 너 노 누 느 니 마 머 모 무 미',
  },
  {
    title: 'Three letters: ㄱ, ㄷ, and ㄹ',
    pages: [
      'ㄱ and ㄷ change a little with their place. At the start of a word, they come with a little air and no buzz in the throat. '
        + 'Between vowels, they are softer, and your throat keeps buzzing.\n\n'
        + 'Compare ㄱ in 가 and in 아기. It is the same letter, so spell it the same way.',
    ],
    items: [
      letter('kl-10', 'ㄱ', '가 거 고 구 그 기', 'Press the back of your tongue to the roof of your mouth, then let go with a little air. Between "g" and "k" at the start of a word, and closer to "g" between vowels.'),
      letter('kl-11', 'ㄷ', '다 더 도 두 드 디', 'Press the tip of your tongue just behind your upper teeth, then let go with a little air. Between "d" and "t" at the start of a word, and closer to "d" between vowels.'),
      letter('kl-12', 'ㄹ', '라 러 로 루 르 리', 'Tap the tip of your tongue once behind your upper teeth, without curling it back, like the middle of "butter" in American English. At the start of a word, some speakers sound closer to "l."'),
      word('kw-1-010', '아기', 'baby'),
      word('kw-1-011', '고기', 'meat'),
      word('kw-1-012', '다리', 'leg'),
      word('kw-1-013', '머리', 'head, or hair'),
      word('kw-1-014', '나라', 'country'),
    ],
    syllables: '가 거 고 구 그 기 다 더 도 두 드 디 라 러 로 루 르 리',
  },
  {
    title: 'Four letters: ㅂ, ㅅ, ㅈ, and ㅎ',
    pages: [
      'ㅂ and ㅈ work like ㄱ and ㄷ: a little air at the start of a word, and softer between vowels. You can hear both soft sounds in 아버지.',
    ],
    items: [
      letter('kl-13', 'ㅂ', '바 버 비', 'Close your lips, then open them with a little air. Between "b" and "p" at the start of a word, and closer to "b" between vowels.'),
      letter('kl-14', 'ㅅ', '사 서 수 시', 'Bring your tongue close behind your upper teeth without touching, and let out a light hiss. Close to a soft "s," but before ㅣ it is closer to "sh."'),
      letter('kl-15', 'ㅈ', '자 저 지', 'Press the front of your tongue behind the ridge above your teeth, then let go with a short hiss and a little air. Between "j" and "ch," but don\'t push your lips forward.'),
      letter('kl-16', 'ㅎ', '하 허 호', 'Breathe out through an open throat, straight into the vowel. Close to the "h" in "he," and weaker between vowels.'),
      word('kw-1-015', '바지', 'trousers'),
      word('kw-1-016', '모자', 'hat'),
      word('kw-1-017', '가수', 'singer'),
      word('kw-1-018', '아버지', 'father'),
      word('kw-1-019', '하나', 'one (counting things)'),
    ],
    syllables: '바 버 비 사 서 수 시 자 저 지 하 허 호',
  },
  {
    title: 'Vowels with a quick "y" in front',
    pages: [
      'One more short line adds a quick "y" in front of a vowel: ㅏ becomes ㅑ, ㅓ becomes ㅕ, ㅗ becomes ㅛ, and ㅜ becomes ㅠ.\n\n'
        + 'Your lips end up just as they do for the plain vowel: relaxed for ㅑ and ㅕ, and round for ㅛ and ㅠ.',
      'After today, you\'ll have met 20 letters: 10 consonants and 10 vowels. The check at the end can ask for any of them.',
    ],
    items: [
      letter('kl-17', 'ㅑ', '야', 'Start with your tongue high, as for ㅣ, and slide quickly into ㅏ. Make it one beat, not two.'),
      letter('kl-18', 'ㅕ', '여 겨 려 며', 'Start as for ㅣ, and slide quickly into ㅓ. Keep your lips relaxed, or it turns into ㅛ.'),
      letter('kl-19', 'ㅛ', '요 교 료', 'Start as for ㅣ, and slide quickly into ㅗ. Finish with your lips in a small circle.'),
      letter('kl-20', 'ㅠ', '유 뉴', 'Start as for ㅣ, and slide quickly into ㅜ. Close to the English word "you," but shorter.'),
      word('kw-1-020', '우유', 'milk'),
      word('kw-1-021', '여우', 'fox'),
      word('kw-1-022', '여자', 'woman'),
      word('kw-1-023', '야구', 'baseball'),
      word('kw-1-024', '요리', 'cooking'),
    ],
    syllables: '야 여 요 유 겨 교 려 료 며 뉴',
  },
  {
    title: 'Strong puffs of air',
    pages: [
      'Each new letter is a breathy partner of one you know: ㄱ and ㅋ, ㄷ and ㅌ, ㅂ and ㅍ, and ㅈ and ㅊ. '
        + 'Your mouth does the same thing, but much more air comes out.\n\n'
        + 'Hold your hand in front of your mouth. You should feel a clear puff for 카, and less for 가.',
      'Listen to the pitch too. In Seoul speech, a word that starts with ㅋ, ㅌ, ㅍ, or ㅊ usually starts higher than one that starts with ㄱ, ㄷ, ㅂ, or ㅈ. '
        + 'That can be easier to hear than the air.',
    ],
    items: [
      letter('kl-21', 'ㅋ', '카 커 코 키', 'Same place as ㄱ, at the back of your mouth, but let go with a strong puff of air. Close to the "k" in "key."'),
      letter('kl-22', 'ㅌ', '타 토 투 티', 'Same place as ㄷ, behind your upper teeth, but let go with a strong puff of air. Close to the "t" in "tea."'),
      letter('kl-23', 'ㅍ', '파 포 푸 피', 'Close your lips as for ㅂ, but open them with a strong puff of air. Close to the "p" in "pie," and never an "f."'),
      letter('kl-24', 'ㅊ', '차 초 추 치', 'Same place as ㅈ, but let go with a strong puff of air. Close to the "ch" in "cheap," but don\'t push your lips forward.'),
      word('kw-1-025', '코', 'nose'),
      word('kw-1-026', '커피', 'coffee'),
      word('kw-1-027', '토마토', 'tomato'),
      word('kw-1-028', '포도', 'grapes'),
      word('kw-1-029', '기차', 'train'),
    ],
    syllables: '카 타 파 차 코 토 포 초 키 티 피 치 커 투 푸 추',
  },
  {
    title: 'Ear training: a little air, or a lot',
    pages: [
      'Today has no new letters. You train your ear on sounds that are easy to mix up.\n\n'
        + 'For pairs such as 가 and 카, listen for the puff of air and the higher pitch of 카.\n\n'
        + 'For 어 and 오, and for 으 and 우, copy the sound and notice your lips. They are round only for 오 and 우.',
      'These pairs are hard for most learners. If you mix them up in today\'s check, the app corrects you, but it won\'t hold you back.',
    ],
    syllables: '가 카 다 타 어 오 으 우 자 차 바 파 고 코 도 토 비 피 지 치 너 노 느 누',
    earSets: ['g', 'd', 'b', 'j', 'eo-o', 'eu-u'],
  },
  {
    title: 'Tight sounds: ㄲ, ㄸ, ㅃ, ㅆ, and ㅉ',
    pages: [
      'A doubled letter is one tight sound, not two sounds. Squeeze your throat as if you were about to lift something heavy, then let go with no puff of air.',
      'Now there are three kinds to tell apart at the start of a word:\n\n'
        + '가 has a little air, a relaxed throat, and a lower pitch.\n'
        + '카 has a strong puff of air, and a higher pitch.\n'
        + '까 has no puff, a tight throat, and usually a higher pitch too.\n\n'
        + 'ㅅ and ㅆ are only two kinds. 사 has a light, airy hiss, and 싸 has a tight, sharp one. Pitch won\'t help much there.',
    ],
    items: [
      letter('kl-25', 'ㄲ', '까 꼬 끼 꾸', 'Same place as ㄱ, but tighten your throat and let go with no puff of air. A little like the "k" in "sky," but tighter.'),
      letter('kl-26', 'ㄸ', '따 또 뚜', 'Same place as ㄷ, but tighten your throat and let go with no puff of air. A little like the "t" in "stay," but tighter.'),
      letter('kl-27', 'ㅃ', '빠 뽀 삐', 'Press your lips together, tighten your throat, and open with no puff of air. A little like the "p" in "spy," but tighter.'),
      letter('kl-28', 'ㅆ', '싸 쏘 씨', 'Same place as ㅅ, but with a stronger, sharper hiss and a tight throat. Go straight into the vowel, with no breath between.'),
      letter('kl-29', 'ㅉ', '짜 쪼 찌', 'Same place as ㅈ, but tighten your throat and let go with no puff of air. Keep your lips relaxed.'),
      word('kw-1-030', '토끼', 'rabbit'),
      word('kw-1-031', '또', 'again'),
      word('kw-1-032', '아빠', 'dad (casual)', 'C'),
      word('kw-1-033', '비싸요', 'it\'s expensive (polite)', 'P'),
      word('kw-1-034', '가짜', 'a fake'),
    ],
    syllables: '까 따 빠 싸 짜 꼬 또 뽀 쏘 쪼 끼 삐 씨 찌 꾸 뚜',
  },
  {
    title: 'Ear training: all seven sound sets',
    pages: [
      'For consonants, listen for three things: the pitch, the air, and the throat.\n\n'
        + '가 starts lower, with a relaxed throat and some air.\n'
        + '카 starts higher, with a clear puff of air.\n'
        + '까 usually starts higher too, but with a tight throat and no puff.\n\n'
        + 'The same goes for 다, 타, and 따, for 바, 파, and 빠, and for 자, 차, and 짜. For 사 and 싸, listen for a light, airy hiss or a tight, sharp one.\n\n'
        + 'For vowels, ask whether the lips are round, as in 오 and 우, or not, as in 어 and 으.',
      'Mix-ups still won\'t hold you back today. These sounds come back in the Stage 1 checks, so this is practice for those.',
    ],
    syllables: '가 카 까 사 싸 바 파 빠 어 오 다 타 따 자 차 짜 으 우 고 코 꼬 도 토 또 지 치 찌 시 씨 너 노 느 누',
    earSets: ['g', 'd', 'b', 'j', 's', 'eo-o', 'eu-u'],
  },
];

const lessons = written.map((l, i): LessonDef => ({
  id: `s1-0${i + 1}`, stage: 1, title: l.title, type: l.earSets ? 'ear' : 'letters',
  units: (l.items ?? []).flatMap((item) => (item.kind === 'letter' ? [item.unit] : [])),
  items: (l.items ?? []).map((item) => item.id),
  syllables: list(l.syllables), pages: l.pages, earSets: l.earSets ?? [],
}));

/**
 * Syllables that use only the letters of lessons 1 to 8 and are in no lesson or word here: the unpracticed
 * half of the Stage 1 spelling check (s1b). Any spelling that sounds the same is right. Left out are those
 * with ㅡ, which are easily heard as ㅜ, and y-vowels after ㅈ, ㅉ, and ㅊ, where the "y" isn't heard.
 */
export const UNPRACTICED: Question[] = list(
  '보 부 소 조 주 후 히 쿠 터 퍼 처 꺼 떠 띠 뿌 써 쑤 쭈 뻐 쩌 캬 '
  + '갸 냐 랴 먀 샤 녀 벼 셔 뼈 껴 켜 펴 뇨 묘 쇼 쿄 표 규 류 뮤 뷰 슈 큐 퓨',
).map((korean, i) => ({
  key: `s1a-new-${String(i + 1).padStart(2, '0')}`, korean, accepted: [], unpracticed: true,
}));

const part: StagePart = { items: written.flatMap((l) => l.items ?? []), lessons, checks: [] };

export default part;
