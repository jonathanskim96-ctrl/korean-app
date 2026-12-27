// Stage 1, second half: lessons s1-10 to s1-17, and the stage checks s1-18 to s1-21. AI-written, and no fluent
// speaker has checked the Korean, the mouth guidance, or how any phone voice says it. Ids are permanent.
import type { Politeness } from '../../content/types';
import type { Item, LessonDef, Question, SoundSet, StagePart } from '../types';

const meta = { level: 1, politeness: 'N', source: 'AI-written', status: 'unchecked' } as const;
const list = (text: string) => text.split(' ');

/** A letter's first syllable is the one it is taught in. A unit such as '-ㄴ' is that letter as a final. */
const letter = (id: string, unit: string, syllables: string, hint: string): Item =>
  ({ ...meta, id, kind: 'letter', unit, korean: unit.replace('-', ''), english: '', accepted: [], hint, syllables: list(syllables) });
const word = (id: string, korean: string, english: string, accepted: string[] = [], politeness: Politeness = 'N'): Item =>
  ({ ...meta, politeness, id, kind: 'word', korean, english, accepted });

const items: Item[] = [
  // s1-10
  letter('kl-30', 'ㅐ', '애 개 내 배', 'Open your mouth a little, with your lips relaxed and your tongue toward the front. Close to the "e" in "bed."'),
  letter('kl-31', 'ㅔ', '에 게 네 세', 'Most speakers today say this just like ㅐ. Your ear can\'t choose the letter, so learn it with the word\'s meaning.'),
  letter('kl-32', 'ㅒ', '얘', 'Start with a quick "y," then say ㅐ. Close to the start of "yes."'),
  letter('kl-33', 'ㅖ', '예', 'Most speakers today say this just like ㅒ. After most consonants, as in 계, the "y" usually drops out.'),
  word('kw-1-035', '개', 'dog'),
  word('kw-1-036', '노래', 'song'),
  word('kw-1-037', '가게', 'store'),
  word('kw-1-038', '시계', 'clock'),
  word('kw-1-039', '얘기', 'talk, or story', ['이야기']),
  // s1-11
  letter('kl-34', 'ㅘ', '와 과 화', 'Round your lips for ㅗ, then open quickly into ㅏ, all in one syllable. Close to the start of "want" in American English.'),
  letter('kl-35', 'ㅝ', '워 줘 궈', 'Round your lips for ㅜ, then relax them quickly into ㅓ. Close to the start of "wonder."'),
  letter('kl-36', 'ㅟ', '위 귀 쉬', 'Round your lips, then spread them quickly into ㅣ. Close to the English word "we."'),
  letter('kl-37', 'ㅢ', '의', 'Spread your lips flat for ㅡ, then slide quickly to ㅣ. Your lips never round. English has no sound like it.'),
  word('kw-1-040', '과자', 'snack'),
  word('kw-1-041', '사과', 'apple'),
  word('kw-1-042', '뭐', 'what'),
  word('kw-1-043', '귀', 'ear'),
  word('kw-1-044', '의자', 'chair'),
  // s1-12
  letter('kl-38', 'ㅙ', '왜 돼 꽤', 'Round your lips, then open them quickly into ㅐ. Close to the start of "wet."'),
  letter('kl-39', 'ㅚ', '외 회 괴', 'Most speakers today say this just like ㅙ. It looks like ㅗ and ㅣ, but don\'t read them one after the other.'),
  letter('kl-40', 'ㅞ', '웨 궤', 'Round your lips, then open them quickly into ㅔ. Most speakers today say this just like ㅙ and ㅚ.'),
  word('kw-1-045', '돼지', 'pig'),
  word('kw-1-046', '왜', 'why'),
  word('kw-1-047', '회사', 'company'),
  word('kw-1-048', '웨이터', 'waiter'),
  // s1-13
  letter('kl-41', '-ㄴ', '안 온 인', 'Press the tip of your tongue behind your upper front teeth, hum through your nose, and stay there. Like the end of "ten."'),
  letter('kl-42', '-ㅁ', '암 옴 임', 'Close your lips, hum through your nose, and keep your lips closed. Like the end of "him."'),
  letter('kl-43', '-ㅇ', '앙 옹 잉', 'At the end of a syllable, ㅇ isn\'t silent. Raise the back of your tongue and hum through your nose, like the end of "sing."'),
  word('kw-1-049', '산', 'mountain'),
  word('kw-1-050', '문', 'door'),
  word('kw-1-051', '엄마', 'mom (casual)', [], 'C'),
  word('kw-1-052', '가방', 'bag'),
  word('kw-1-053', '친구', 'friend'),
  // s1-14
  letter('kl-44', '-ㄹ', '알 발 골', 'Hold the tip of your tongue just behind your upper front teeth, and let your voice flow around the sides. Closer to the "l" that starts "leaf" than the one that ends "feel."'),
  letter('kl-45', '-ㄱ', '악 박 국', 'Block the air with the back of your tongue, and stop there, with no puff after it. Like "book" with the "k" cut short.'),
  letter('kl-46', '-ㄷ', '받 곧 굳', 'Block the air with the tip of your tongue behind your upper front teeth, and stop there. Like "hat" with the "t" cut short.'),
  letter('kl-47', '-ㅂ', '압 밥 곱', 'Close your lips to block the air, and keep them closed. Like "cup" with the "p" cut short.'),
  word('kw-1-054', '물', 'water'),
  word('kw-1-055', '책', 'book'),
  word('kw-1-056', '곧', 'soon'),
  word('kw-1-057', '밥', 'rice, or a meal'),
  word('kw-1-058', '집', 'house'),
  // s1-15
  letter('kl-48', '-ㅅ', '옷 맛 빗', 'Don\'t let any "s" out. Block the air with the tip of your tongue and stop there, just as for final ㄷ.'),
  letter('kl-49', '-ㅈ', '낮 빚', 'Don\'t let any "j" out. Block the air with the tip of your tongue and stop there, just as for final ㄷ.'),
  letter('kl-50', '-ㅊ', '꽃 빛', 'Don\'t let any "ch" out. Block the air with the tip of your tongue and stop there, just as for final ㄷ.'),
  letter('kl-51', '-ㅌ', '밑 밭 솥', 'No puff of air comes out here. Block the air with the tip of your tongue and stop there, just as for final ㄷ.'),
  letter('kl-52', '-ㅋ', '엌 녘', 'No puff of air comes out here. Block the air with the back of your tongue and stop there, just as for final ㄱ.'),
  word('kw-1-059', '옷', 'clothes'),
  word('kw-1-060', '낮', 'daytime'),
  word('kw-1-061', '꽃', 'flower'),
  word('kw-1-062', '밑', 'underneath'),
  word('kw-1-063', '부엌', 'kitchen'),
  // s1-16
  word('kw-1-064', '음악', 'music'),
  word('kw-1-065', '한국어', 'Korean language'),
  word('kw-1-066', '일요일', 'Sunday'),
];

const lesson = (id: string, title: string, more: Partial<LessonDef>): LessonDef =>
  ({ id, stage: 1, title, type: 'letters', units: [], items: [], syllables: [], pages: [], earSets: [], ...more });
/** Item ids in order, such as kl-30 to kl-33. */
const ids = (prefix: string, from: number, to: number, width: number): string[] =>
  Array.from({ length: to - from + 1 }, (_, i) => prefix + String(from + i).padStart(width, '0'));
const letters = (from: number, to: number) => ids('kl-', from, to, 2);
const words = (from: number, to: number) => ids('kw-1-', from, to, 3);

// The first ten syllables of a lesson are the ones heard and said aloud, so the most useful come first.
const lessons: LessonDef[] = [
  lesson('s1-10', 'Vowels that sound alike', {
    units: list('ㅐ ㅔ ㅒ ㅖ'), items: [...letters(30, 33), ...words(35, 39)],
    syllables: list('애 에 얘 예 개 게 배 세 계 태 내 네 대 데 래 레 매 메 베 새 재 제 해'),
    pages: [
      'ㅐ and ㅔ are two spellings, but most speakers today say them the same way. The same is true of ㅒ and ㅖ. '
        + 'If you can\'t hear a difference, nothing is wrong with your ear.',
      'So learn the spelling with the word\'s meaning: 개 is a dog, and 가게 is a store. When a meaning is shown, use '
        + 'that word\'s own spelling. When none is shown, any spelling with the same sound is right.',
      '얘기 is a shorter form of 이야기, with the same meaning. You\'ll hear it a lot in everyday talk.',
    ],
  }),
  lesson('s1-11', 'Two vowels in one', {
    units: list('ㅘ ㅝ ㅟ ㅢ'), items: [...letters(34, 37), ...words(40, 44)],
    syllables: list('와 워 위 의 과 궈 귀 화 줘 쉬 놔 둬 휘'),
    pages: [
      'Each of these is written with two vowels you know, and said as one syllable. Your mouth starts at the first and '
        + 'moves quickly to the second.',
      'ㅢ keeps its own sound at the start of a word, as in 의자. After another consonant, as in 희, it\'s usually said '
        + 'as just ㅣ. Later in a word, as in 주의, many speakers say 의 as 이 too.',
      '뭐 said by itself is casual. Polite questions come later.',
    ],
  }),
  lesson('s1-12', 'Three spellings, one sound', {
    units: list('ㅙ ㅚ ㅞ'), items: [...letters(38, 40), ...words(45, 48)],
    syllables: list('왜 외 웨 돼 되 회 괴 궤 죄 꽤 최 뇌'),
    pages: [
      'Most speakers today say ㅙ, ㅚ, and ㅞ the same way. You can\'t choose between them by ear.',
      'So learn each spelling with its word: ㅙ in 돼지 (pig) and 왜 (why), ㅚ in 회사 (company), and ㅞ in 웨이터 '
        + '(waiter). ㅞ is the least common, and often appears in words borrowed from English.',
      '왜 said by itself is casual. Polite questions come later.',
    ],
  }),
  lesson('s1-13', 'Finals that hum', {
    units: list('-ㄴ -ㅁ -ㅇ'), items: [...letters(41, 43), ...words(49, 53)],
    syllables: list('안 암 앙 온 옴 옹 단 담 당 인 임 잉 선 섬 성 신 심 싱 산 문'),
    pages: [
      'A syllable can end with a consonant, written underneath. It\'s called a final. 산 is ㅅ, then ㅏ, then ㄴ, all in '
        + 'one syllable.',
      'Finish with your mouth still in place, and don\'t add a small vowel afterward. 문 is one beat, not two.',
      'ㅇ has two jobs. At the start of a syllable it\'s silent. At the end it\'s the "ng" of "sing." 앙 has both, and '
        + '가방 ends with the second.',
    ],
  }),
  lesson('s1-14', 'Finals that stop', {
    units: list('-ㄹ -ㄱ -ㄷ -ㅂ'), items: [...letters(44, 47), ...words(54, 58)],
    syllables: list('박 받 밥 발 곡 곧 곱 골 물 책 국 굳 굽 굴 알 악 압 집 열 역'),
    pages: [
      'Final ㄱ, ㄷ, and ㅂ stop the sound without a release. You block the air and stay there, with no puff of air and '
        + 'no small vowel afterward. 책 ends the moment the air is blocked.',
      'Because nothing is released, these three can be hard to tell apart. Feel where the air stops: the back of your '
        + 'tongue in 박, the tip of your tongue in 받, and your lips in 밥.',
      'Final ㄹ doesn\'t block the air. Your voice keeps going while your tongue tip stays up, as in 물.',
    ],
  }),
  lesson('s1-15', 'Finals that sound alike', {
    units: list('-ㅅ -ㅈ -ㅊ -ㅌ -ㅋ'), items: [...letters(48, 52), ...words(59, 63)],
    syllables: list('낫 낮 낯 빗 빚 빛 옷 꽃 밑 엌 맛 못 곳 밭 솥 갓 녘'),
    pages: [
      'You already know these final sounds. At the end of a word, ㅅ, ㅈ, ㅊ, and ㅌ all sound like final ㄷ, and ㅋ '
        + 'sounds like final ㄱ. The sound stops without a release.',
      'So 낫, 낮, and 낯 sound the same, and so do 빗, 빚, and 빛. The meaning tells you which one to write: daytime '
        + 'is 낮.',
      'When no meaning is shown, any spelling with the same sound is right. In the next lesson, you\'ll see when these '
        + 'letters get their own sounds back.',
    ],
  }),
  lesson('s1-16', 'When a final moves over', {
    units: ['rule:link'], items: words(64, 66),
    // Only for hearing and saying. Never ask these as spelling with no meaning shown: typing what is heard
    // (오시 for 옷이) would be marked wrong. Lesson checks use single syllables and open pairs instead.
    syllables: list('산에 문이 물이 책이 밥이 집에 옷이 낮에 꽃이 부엌에'),
    pages: [
      'When the next syllable starts with silent ㅇ, a final moves over and starts that syllable instead. Only the sound '
        + 'moves. The spelling stays the same. 음악 sounds like 으막.',
      '한국어 sounds like 한구거, and 일요일 sounds like 이료일.',
      'This is when look-alike finals get their own sounds back. 옷 alone ends like ㄷ, but 옷이 sounds like 오시. In the '
        + 'same way, 낮에 sounds like 나제, 꽃이 like 꼬치, 밑에 like 미테, and 부엌에 like 부어케.',
      '이 and 에 here are small endings you\'ll learn later. For now, just listen for the move. Final ㅇ is the '
        + 'exception: in 가방이, the "ng" stays where it is.',
    ],
  }),
  lesson('s1-17', 'Mixed practice', {
    type: 'mixed', syllables: list('껌 꿈 빵 쌀 쪽 짐 춤 천 통 캔 펜 탈 뜻 왼 권 쉰 확 웬'),
    earSets: ['g', 'd', 'b', 'j', 's', 'eo-o', 'eu-u'],
    pages: [
      'Nothing new today. You\'ll put together letters from every lesson so far, and train your ear on similar sounds '
        + 'before the Stage 1 checks.',
      'Sound each syllable out in order: the first consonant, the vowel, then the final if there is one.',
    ],
  }),
  lesson('s1-18', 'Stage 1 check: spelling', {
    type: 'check', checkId: 's1-spelling',
    pages: ['Spell what you hear. Half of these are syllables you haven\'t practiced, made only from letters you know. '
      + 'When a meaning is shown, use that word\'s own spelling. When no meaning is shown, any spelling with the same '
      + 'sound is right.'],
  }),
  lesson('s1-19', 'Stage 1 check: ㄱ, ㄷ, and ㅂ sounds', {
    type: 'check', checkId: 's1-ear-1',
    pages: ['Choose what you hear. There are 60 questions, 20 for each set, and a set you pass isn\'t asked again. If '
      + 'you\'re not sure, pick the closest one instead of "I don\'t know." ㅋ, ㅌ, and ㅍ come with a strong puff of '
      + 'air. ㄲ, ㄸ, and ㅃ are tight, with no puff. ㄱ, ㄷ, and ㅂ are relaxed. They usually start lower in pitch at '
      + 'the start of a word, and are softer between vowels.'],
  }),
  lesson('s1-20', 'Stage 1 check: ㅈ and ㅅ sounds', {
    type: 'check', checkId: 's1-ear-2',
    pages: ['Choose what you hear. If you\'re not sure, pick the closest one instead of "I don\'t know." ㅊ comes with '
      + 'a strong puff of air, ㅉ is tight, and ㅈ is relaxed, usually with a lower pitch at the start of a word. ㅆ is '
      + 'tight and sharper, and ㅅ is lighter, with more breath.'],
  }),
  lesson('s1-21', 'Stage 1 check: vowels and words', {
    type: 'check', checkId: 's1-ear-3',
    pages: ['Choose what you hear. If you\'re not sure, pick the closest one instead of "I don\'t know." Your lips are '
      + 'relaxed for ㅓ and rounded for ㅗ. They are flat for ㅡ and rounded for ㅜ. To finish Stage 1, you also need to '
      + 'spell every word from sound once, in your reviews. Any that are left keep coming back until you do.'],
  }),
];

// ---------------------------------------------------------------- check questions
// A question's key ends in its text, so the order of a pool can change. If a text is replaced, its key goes
// with it. A replaced key is never used again for something else.

const made = (text: string, unpracticed: boolean): Question[] => list(text).map((korean) =>
  ({ key: `s1-spell-${korean}`, korean, accepted: [], ...(unpracticed ? { unpracticed: true } : {}) }));
const known = (text: string): Question[] => text.split('; ').map((entry) => {
  const at = entry.indexOf(' ');
  const korean = entry.slice(0, at);
  return { key: `s1-spell-${korean}`, korean, english: entry.slice(at + 1), accepted: [] };
});

const spelling: Question[] = [
  // A question with no meaning must not be a word taught in any later stage, so 봄, 구, and 네 aren't here.
  // Every one has a vowel or a final from lessons 10 to 15, so no list in lessons 1 to 9 can hold it.
  ...made('곰 뱀 잠 본 낭 돈 손 강 궁 콩 왕 달 별 실 말 필 벽 목 떡 턱 북 컵 입 탑 좌 뒤 쥐 쇠 붓 끝 멋', true),
  ...known('어머니 mother; 고기 meat; 머리 head, or hair; 바지 trousers; 모자 hat; 우유 milk; 여자 woman; '
    + '커피 coffee; 토마토 tomato; 기차 train; 토끼 rabbit; 노래 song; 가게 store; 시계 clock; 사과 apple; '
    + '의자 chair; 돼지 pig; 회사 company; 산 mountain; 가방 bag; 친구 friend; 물 water; 책 book; 집 house; '
    + '옷 clothes; 꽃 flower; 부엌 kitchen; 음악 music; 일요일 Sunday'),
  ...made('누 서 교 여 과 위 레 단 심 굴 알', false),
];

const ear = (set: SoundSet, text: string) => ({
  id: `ear-${set}`, mode: 'ear' as const, set, count: 20, need: 16,
  pool: list(text).map((korean): Question => ({ key: `s1-${set}-${korean}`, korean, accepted: [], set })),
});

const checks: StagePart['checks'] = [
  { id: 's1-spelling', parts: [{ id: 'spell', mode: 'spell', count: 20, need: 18, pool: spelling }] },
  // Consonants are asked alone and after 아, because a plain one is softer between vowels.
  // 이다, 이타, and 이따 stand in for 아 with 다, 타, and 따, because the first of those is coarse slang.
  {
    id: 's1-ear-1', parts: [
      ear('g', '가 카 까 거 커 꺼 고 코 꼬 구 쿠 꾸 그 크 끄 기 키 끼 개 캐 깨 '
        + '아가 아카 아까 아거 아커 아꺼 아고 아코 아꼬 아구 아쿠 아꾸 아그 아크 아끄 아기 아키 아끼 아개 아캐 아깨'),
      ear('d', '다 타 따 더 터 떠 도 토 또 두 투 뚜 드 트 뜨 디 티 띠 대 태 때 '
        + '이다 이타 이따 아더 아터 아떠 아도 아토 아또 아두 아투 아뚜 아드 아트 아뜨 아디 아티 아띠 아대 아태 아때'),
      // No ㅡ here: after these letters it is hard to tell from ㅜ.
      ear('b', '바 파 빠 버 퍼 뻐 보 포 뽀 부 푸 뿌 비 피 삐 배 패 빼 벼 펴 뼈 '
        + '아바 아파 아빠 아버 아퍼 아뻐 아보 아포 아뽀 아부 아푸 아뿌 아비 아피 아삐 아배 아패 아빼 아벼 아펴 아뼈'),
    ],
  },
  {
    id: 's1-ear-2', parts: [
      ear('j', '자 차 짜 저 처 쩌 조 초 쪼 주 추 쭈 즈 츠 쯔 지 치 찌 재 채 째 '
        + '아자 아차 아짜 아저 아처 아쩌 아조 아초 아쪼 아주 아추 아쭈 아즈 아츠 아쯔 아지 아치 아찌 아재 아채 아째'),
      ear('s', '사 싸 서 써 소 쏘 수 쑤 스 쓰 시 씨 새 쌔 산 싼 살 쌀 상 쌍 삼 쌈 속 쏙 설 썰 '
        + '아사 아싸 아서 아써 아소 아쏘 아수 아쑤 아스 아쓰 아시 아씨 아새 아쌔'),
    ],
  },
  {
    id: 's1-ear-3', parts: [
      ear('eo-o', '어 오 거 고 너 노 더 도 러 로 머 모 버 보 서 소 저 조 허 호 커 코 터 토 '
        + '넌 논 덜 돌 벌 볼 범 봄 섬 솜 정 종 멍 몽 걸 골'),
      // None after ㅁ, ㅂ, ㅃ, or ㅍ, where the two are hard to tell apart.
      ear('eu-u', '으 우 그 구 느 누 드 두 르 루 스 수 즈 주 흐 후 크 쿠 트 투 '
        + '은 운 근 군 글 굴 끈 꾼 든 둔 들 둘 슬 술 클 쿨 늘 눌 증 중'),
    ],
    // On the last check, so there are more days for the reviews to reach every word: s1a's 34, and these 32.
    words: { ids: words(1, 66), everPassed: 1, learnedNow: 0 },
  },
];

const part: StagePart = { items, lessons, checks };

export default part;
