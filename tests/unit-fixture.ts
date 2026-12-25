// Two tiny made-up units for tests. Not real lesson content.
import type { Line, Politeness, Reading, TeachingLesson, Unit, UnitItem } from '../src/content/types';

const meta = { level: 1, source: 'test fixture', status: 'unchecked' } as const;
const line = (korean: string, english: string, politeness: Politeness): Line => ({ ...meta, korean, english, politeness });

function word(
  id: string, lesson: TeachingLesson, korean: string, politeness: Politeness, example: Line,
): UnitItem {
  return {
    ...meta, id, lesson, theme: 'test', kind: 'word', korean, politeness, cue: `cue for ${id}`, accepted: [],
    example: { ...example, accepted: [] },
  };
}

function phrase(id: string, lesson: TeachingLesson, korean: string, politeness: 'C' | 'P' | 'H'): UnitItem {
  return { ...meta, id, lesson, theme: 'test', kind: 'phrase', korean, politeness, cue: `cue for ${id}`, accepted: [] };
}

const reading = (lesson: 1 | 2 | 3 | 4 | 5): Reading => ({
  lesson,
  title: `Test reading ${lesson}`,
  lines: [{ ...line('오늘 뭐 해?', 'What are you doing today?', 'C'), speaker: 'A' }, line('집에 있어.', "I'm at home.", 'C')],
  questions: [
    { prompt: 'Who is at home?', options: ['The speaker', 'Nobody'], answer: 0 },
    { prompt: 'When is it?', options: ['Yesterday', 'Today', 'Tomorrow'], answer: 1 },
  ],
});

const readings = (): Unit['readings'] => [reading(1), reading(2), reading(3), reading(4), reading(5)];

const unit1: Unit = {
  id: 'u01',
  number: 1,
  theme: 'Introductions',
  mainPattern: '은/는 and 이/가 (topic and subject)',
  pattern: { title: 'Topic and subject', text: 'Test explanation.', examples: [line('저는 학생이에요.', 'I am a student.', 'P')] },
  basic: { title: 'Word order', text: 'The verb comes last.', examples: [line('친구예요.', "It's a friend.", 'P')] },
  items: [
    word('u01-i01', 1, '안녕하세요', 'P', line('선생님, 안녕하세요.', 'Hello, teacher.', 'P')),
    word('u01-i02', 1, '물', 'N', line('물 좀 주세요.', 'Some water, please.', 'P')),
    word('u01-i03', 1, '학생', 'N', line('저는 학생이에요.', 'I am a student.', 'P')),
    phrase('u01-i04', 1, '저는 회사원이에요.', 'P'),
    { ...phrase('u01-i05', 1, '만나서 정말 반가워.', 'C'), wrongStyle: ['만나서 정말 반가워요.'] },
    { ...word('u01-i06', 2, '있다', 'N', line('시간이 있어.', 'I have time.', 'C')), notSameDayAs: ['u01-i08'] },
    phrase('u01-i07', 2, '이름이 뭐예요?', 'P'),
    { ...word('u01-i08', 3, '없다', 'N', line('돈이 없어.', 'I have no money.', 'C')), notSameDayAs: ['u01-i06'] },
    phrase('u01-i09', 3, '어느 나라 사람이에요?', 'P'),
    word('u01-i10', 4, '친구', 'N', line('제 친구예요.', "It's my friend.", 'P')),
    phrase('u01-i11', 4, '내일 또 보자.', 'C'),
    phrase('u01-i12', 2, '저는 서울에 살아요.', 'P'),
    phrase('u01-i13', 2, '지금 학교에 가요.', 'P'),
    phrase('u01-i14', 3, '한국말을 조금 해요.', 'P'),
    phrase('u01-i15', 3, '내 동생은 가수야.', 'C'),
    phrase('u01-i16', 4, '제 생일은 여름이에요.', 'P'),
    phrase('u01-i17', 4, '우리 집에 놀러 와.', 'C'),
  ],
  readings: readings(),
  soundRule: {
    ...meta, politeness: 'N', title: 'Linking', text: 'A final consonant moves to the next syllable.',
    examples: [{ written: '한국어', sounds: '한구거', english: 'Korean language' }],
  },
};

const unit2: Unit = {
  id: 'u02',
  number: 2,
  theme: 'Food',
  mainPattern: '을/를, and when people drop particles',
  pattern: { title: 'Objects', text: 'Test explanation.', examples: [line('빵을 먹어.', 'I eat bread.', 'C')] },
  basic: { title: 'Not', text: 'Put 안 before the verb.', examples: [line('안 먹어.', "I don't eat it.", 'C')] },
  items: [
    word('u02-i01', 1, '밥', 'N', line('밥 먹었어?', 'Did you eat?', 'C')),
    phrase('u02-i02', 2, '빵을 자주 먹어요.', 'P'),
    word('u02-i03', 3, '우유', 'N', line('우유를 마셔.', 'I drink milk.', 'C')),
    phrase('u02-i04', 4, '김치는 조금 매워.', 'C'),
    phrase('u02-i05', 1, '저녁에 국수를 먹었어요.', 'P'),
    phrase('u02-i06', 1, '사과를 두 개 샀어.', 'C'),
    phrase('u02-i07', 1, '아침은 벌써 먹었어요.', 'P'),
    phrase('u02-i08', 2, '매운 음식을 좋아해요.', 'P'),
    phrase('u02-i09', 2, '커피를 한 잔 마셨어.', 'C'),
    phrase('u02-i10', 2, '식당 앞에서 만나요.', 'P'),
    phrase('u02-i11', 3, '과일을 냉장고에 넣었어.', 'C'),
    phrase('u02-i12', 3, '점심에 비빔밥을 먹어요.', 'P'),
    phrase('u02-i13', 3, '설탕은 빼 주세요.', 'P'),
    phrase('u02-i14', 4, '이 수박은 정말 달아.', 'C'),
    phrase('u02-i15', 4, '계란을 세 개 삶았어요.', 'P'),
    phrase('u02-i16', 4, '배가 너무 불러.', 'C'),
  ],
  readings: readings(),
  soundRule: null,
};

export const FIXTURE_UNITS: Unit[] = [unit1, unit2];
