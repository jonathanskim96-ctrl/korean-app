import type { Line, Politeness, Unit } from '../types';

const theme = 'Introductions';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u01: Unit = {
  id: 'u01',
  number: 1,
  theme,
  mainPattern: '은/는 and 이/가 (topic and subject)',
  pattern: {
    title: '은/는 and 이/가 (topic and subject)',
    text: '은/는 marks the topic: what you are talking about. Use 은 after a consonant, and 는 after a vowel. '
      + '이/가 marks the subject, and often picks one out from others. Use 이 after a consonant, and 가 after a vowel. '
      + '저 plus 가 becomes 제가. So 저는 선생님이에요 tells people about you, but 제가 선생님이에요 answers "Which one of you is the teacher?" '
      + 'Sino-Korean numbers, 1 to 10: 일, 이, 삼, 사, 오, 육, 칠, 팔, 구, and 십.',
    examples: [
      line('P', '제 친구는 선생님이에요.', 'My friend is a teacher.'),
      line('P', '이 사람은 누구예요?', 'Who is this person?'),
      line('P', '누가 선생님이에요?', 'Who is the teacher?'),
      line('P', '제가 선생님이에요.', "I'm the teacher."),
    ],
  },
  basic: {
    title: 'Word order with 이에요/예요',
    text: 'In Korean, the verb goes last. For "is," add 이에요 after a consonant, or 예요 after a vowel. '
      + 'With friends, use 이야 or 야. For "is not," put 이 or 가 after the noun, then 아니에요, or 아니야 with friends.',
    examples: [
      line('P', '저는 미국 사람이에요.', "I'm American."),
      line('P', '제 친구예요.', "This is my friend."),
      line('C', '나는 학생이야.', "I'm a student."),
      line('P', '저는 선생님이 아니에요.', "I'm not a teacher."),
    ],
  },
  items: [
    {
      ...meta, id: 'u01-i01', lesson: 1, theme, kind: 'word', korean: '안녕하세요', politeness: 'P',
      cue: 'To someone you just met: "Hello."',
      accepted: [],
      wrongStyle: ['안녕'],
      notSameDayAs: ['u01-i05'],
      example: example('P', '선생님, 안녕하세요?', 'Hello, teacher.', ['안녕하세요, 선생님.']),
    },
    {
      ...meta, id: 'u01-i02', lesson: 1, theme, kind: 'phrase', korean: '저는 학생이에요.', politeness: 'P',
      cue: 'To someone you just met: "I\'m a student."',
      accepted: ['전 학생이에요.', '저 학생이에요.', '학생이에요.', '저는 학생입니다.', '전 학생입니다.', '학생입니다.', '저 학생입니다.'],
      wrongStyle: ['나는 학생이야.', '난 학생이야.', '나 학생이야.'],
      notSameDayAs: ['u01-i14'],
    },
    {
      ...meta, id: 'u01-i03', lesson: 1, theme, kind: 'word', korean: '한국', politeness: 'N',
      cue: 'Korea (the country)',
      accepted: ['대한민국'],
      example: example('P', '제 친구는 한국 사람이에요.', 'My friend is Korean.', [
        '제 친구는 한국인이에요.', '제 친구가 한국 사람이에요.', '제 친구 한국 사람이에요.', '친구는 한국 사람이에요.', '친구는 한국인이에요.', '제 친구가 한국인이에요.',
        '제 친구 한국인이에요.', '친구가 한국 사람이에요.', '친구가 한국인이에요.',
      ]),
    },
    {
      ...meta, id: 'u01-i04', lesson: 1, theme, kind: 'word', korean: '일', politeness: 'N',
      cue: 'one (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '저는 일 번이에요.', "I'm number one. (on a number tag)", [
        '저는 1번이에요.', '전 일 번이에요.', '전 1번이에요.', '제가 일 번이에요.', '제가 1번이에요.', '일 번이에요.', '1번이에요.', '저 일 번이에요.',
        '저 1번이에요.',
      ]),
    },
    {
      ...meta, id: 'u01-i17', lesson: 1, theme, kind: 'word', korean: '오', politeness: 'N',
      cue: 'five (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '여기는 오 층이에요.', 'This is the fifth floor.', [
        '여기는 5층이에요.', '여긴 오 층이에요.', '여긴 5층이에요.', '여기 오 층이에요.', '여기 5층이에요.', '여기가 오 층이에요.', '여기가 5층이에요.', '오 층이에요.', '5층이에요.',
      ]),
    },
    {
      ...meta, id: 'u01-i05', lesson: 2, theme, kind: 'word', korean: '안녕', politeness: 'C',
      cue: 'To a friend: "Hi!" (the same word also means "bye")',
      accepted: [],
      wrongStyle: ['안녕하세요'],
      notSameDayAs: ['u01-i01'],
      example: example('C', '안녕! 오랜만이야.', "Hi! It's been a while.", ['안녕! 오랜만이네.', '안녕! 오랜만이다.', '안녕! 오랜만!']),
    },
    {
      ...meta, id: 'u01-i06', lesson: 2, theme, kind: 'phrase', korean: '얘는 내 친구야.', politeness: 'C',
      cue: 'To a close friend, introducing someone your age: "This is my friend."',
      accepted: [
        '얜 내 친구야.', '얘 내 친구야.', '얘가 내 친구야.', '여기는 내 친구야.', '여긴 내 친구야.', '이쪽은 내 친구야.',
        '이 사람은 내 친구야.', '내 친구야.',
      ],
      wrongStyle: ['이 사람은 제 친구예요.', '여기는 제 친구예요.', '제 친구예요.'],
    },
    {
      ...meta, id: 'u01-i07', lesson: 2, theme, kind: 'word', korean: '미국', politeness: 'N',
      cue: 'the USA',
      accepted: [],
      example: example('P', '제 친구는 미국 사람이 아니에요.', "My friend isn't American.", [
        '제 친구는 미국 사람 아니에요.', '제 친구는 미국인이 아니에요.', '제 친구는 미국인 아니에요.', '친구는 미국 사람이 아니에요.', '친구는 미국인이 아니에요.',
        '제 친구 미국 사람이 아니에요.', '제 친구 미국 사람 아니에요.', '제 친구 미국인이 아니에요.', '제 친구 미국인 아니에요.', '친구는 미국 사람 아니에요.',
        '친구는 미국인 아니에요.',
      ]),
    },
    {
      ...meta, id: 'u01-i08', lesson: 2, theme, kind: 'word', korean: '삼', politeness: 'N',
      cue: 'three (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '우리 집은 삼 층이에요.', 'My place is on the third floor.', [
        '우리 집은 3층이에요.', '저희 집은 삼 층이에요.', '저희 집은 3층이에요.', '우리 집은 삼 층에 있어요.', '우리 집은 3층에 있어요.', '저희 집은 삼 층에 있어요.',
        '저희 집은 3층에 있어요.', '제 집은 삼 층이에요.', '제 집은 3층이에요.', '제 집은 삼 층에 있어요.', '제 집은 3층에 있어요.',
      ]),
    },
    {
      ...meta, id: 'u01-i18', lesson: 2, theme, kind: 'word', korean: '아니요', politeness: 'P',
      cue: 'To someone you just met, answering a question: "No." (not 아니에요)',
      accepted: ['아뇨'],
      wrongStyle: ['아니', '아니야'],
      notSameDayAs: ['u01-i14'],
      example: example('P', '아니요, 저는 미국 사람이에요.', 'No, I\'m American.', [
        '아니요, 저는 미국인이에요.', '아니요, 저는 미국 사람입니다.', '아니요, 전 미국 사람이에요.', '아니요, 전 미국인이에요.', '아니요, 전 미국 사람입니다.', '아니요, 저 미국 사람이에요.',
        '아니요, 저 미국인이에요.', '아니요, 저 미국 사람입니다.', '아니요, 미국 사람이에요.', '아니요, 미국인이에요.', '아니요, 미국 사람입니다.', '아뇨, 저는 미국 사람이에요.', '아뇨, 저는 미국인이에요.',
        '아뇨, 저는 미국 사람입니다.', '아뇨, 전 미국 사람이에요.', '아뇨, 전 미국인이에요.', '아뇨, 전 미국 사람입니다.', '아뇨, 저 미국 사람이에요.', '아뇨, 저 미국인이에요.', '아뇨, 저 미국 사람입니다.',
        '아뇨, 미국 사람이에요.', '아뇨, 미국인이에요.', '아뇨, 미국 사람입니다.',
      ]),
    },
    {
      ...meta, id: 'u01-i09', lesson: 3, theme, kind: 'word', korean: '감사합니다', politeness: 'P',
      cue: 'To a shop clerk: "Thank you."',
      accepted: ['고맙습니다', '감사해요', '고마워요'],
      wrongStyle: ['고마워'],
      example: example('P', '선생님, 감사합니다.', 'Thank you, teacher.', ['감사합니다, 선생님.', '선생님, 고맙습니다.', '고맙습니다, 선생님.']),
    },
    {
      ...meta, id: 'u01-i10', lesson: 3, theme, kind: 'phrase', korean: '이름이 뭐예요?', politeness: 'P',
      cue: 'To someone about your age: "What\'s your name?"',
      accepted: ['이름 뭐예요?', '이름은 뭐예요?', '이름이 어떻게 돼요?', '이름이 어떻게 되세요?', '이름이 뭐죠?', '이름이 뭔가요?'],
      wrongStyle: ['이름이 뭐야?', '너 이름이 뭐야?', '너는 이름이 뭐야?'],
    },
    {
      ...meta, id: 'u01-i11', lesson: 3, theme, kind: 'word', korean: '사람', politeness: 'N',
      cue: 'person',
      accepted: [],
      example: example('P', '저 사람은 제 친구예요.', 'That person over there is my friend.', [
        '저 사람이 제 친구예요.', '저 사람 제 친구예요.', '저기 저 사람은 제 친구예요.', '저기 저 사람이 제 친구예요.',
      ]),
    },
    {
      ...meta, id: 'u01-i12', lesson: 3, theme, kind: 'word', korean: '육', politeness: 'N',
      cue: 'six (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '육 번은 누구예요?', 'Who is number six?', [
        '6번은 누구예요?', '육 번이 누구예요?', '6번이 누구예요?', '육 번 누구예요?', '6번 누구예요?', '누가 육 번이에요?', '누가 6번이에요?',
      ]),
    },
    {
      ...meta, id: 'u01-i19', lesson: 3, theme, kind: 'word', korean: '구', politeness: 'N',
      cue: 'nine (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '제 친구 집은 구 층이에요.', 'My friend\'s place is on the ninth floor.', [
        '제 친구 집은 9층이에요.', '제 친구 집은 구 층에 있어요.', '제 친구 집은 9층에 있어요.', '제 친구 집이 구 층이에요.', '제 친구 집이 9층이에요.', '제 친구 집이 구 층에 있어요.',
        '제 친구 집이 9층에 있어요.', '친구 집은 구 층이에요.', '친구 집은 9층이에요.', '친구 집은 구 층에 있어요.', '친구 집은 9층에 있어요.', '제 친구네 집은 구 층이에요.', '제 친구네 집은 9층이에요.',
        '제 친구네 집은 구 층에 있어요.', '제 친구네 집은 9층에 있어요.', '친구네 집은 구 층이에요.', '친구네 집은 9층이에요.', '친구네 집은 구 층에 있어요.', '친구네 집은 9층에 있어요.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u01-i13', lesson: 4, theme, kind: 'phrase', korean: '처음 뵙겠습니다.', politeness: 'H',
      cue: 'To her parents, meeting them for the first time: "How do you do?" (the set phrase with 처음)',
      accepted: ['처음 뵙습니다.', '안녕하세요, 처음 뵙겠습니다.', '안녕하십니까, 처음 뵙겠습니다.'],
      wrongStyle: ['처음 봬요.'],
    },
    {
      ...meta, id: 'u01-i14', lesson: 4, theme, kind: 'phrase', korean: '저는 회사원이 아니에요.', politeness: 'P',
      cue: 'To someone you just met: "I\'m not an office worker." (use 회사원)',
      accepted: [
        '전 회사원이 아니에요.', '저는 회사원 아니에요.', '전 회사원 아니에요.', '저 회사원 아니에요.', '회사원이 아니에요.', '회사원 아니에요.', '저는 회사원이 아닙니다.',
        '전 회사원이 아닙니다.', '저는 직장인이 아니에요.', '전 직장인이 아니에요.', '저는 직장인 아니에요.', '저는 회사원 아닙니다.', '저는 직장인이 아닙니다.',
        '저는 직장인 아닙니다.', '전 회사원 아닙니다.', '전 직장인이 아닙니다.', '전 직장인 아니에요.', '전 직장인 아닙니다.', '저 회사원이 아니에요.',
        '저 회사원이 아닙니다.', '저 회사원 아닙니다.', '저 직장인이 아니에요.', '저 직장인이 아닙니다.', '저 직장인 아니에요.', '저 직장인 아닙니다.', '회사원이 아닙니다.',
        '회사원 아닙니다.', '직장인이 아니에요.', '직장인이 아닙니다.', '직장인 아니에요.', '직장인 아닙니다.',
      ],
      wrongStyle: ['나는 회사원이 아니야.', '난 회사원이 아니야.', '나 회사원 아니야.'],
      notSameDayAs: ['u01-i02'],
    },
    {
      ...meta, id: 'u01-i15', lesson: 4, theme, kind: 'phrase', korean: '어느 나라 사람이에요?', politeness: 'P',
      cue: 'To someone about your age: "What country are you from?"',
      accepted: [
        '어느 나라 사람이세요?', '어느 나라 분이세요?', '어느 나라에서 왔어요?', '어느 나라에서 오셨어요?',
        '어디에서 왔어요?', '어디서 왔어요?', '어디에서 오셨어요?', '어디서 오셨어요?', '어디 사람이에요?',
      ],
      wrongStyle: ['어느 나라 사람이야?', '너 어느 나라 사람이야?', '어느 나라에서 왔어?'],
    },
    {
      ...meta, id: 'u01-i16', lesson: 4, theme, kind: 'word', korean: '십', politeness: 'N',
      cue: 'ten (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '우리 교실은 십 층이에요.', 'Our classroom is on the tenth floor.', [
        '우리 교실은 10층이에요.', '저희 교실은 십 층이에요.', '저희 교실은 10층이에요.', '우리 교실은 십 층에 있어요.', '우리 교실은 10층에 있어요.',
        '저희 교실은 십 층에 있어요.', '저희 교실은 10층에 있어요.',
      ]),
    },
    {
      ...meta, id: 'u01-i20', lesson: 4, theme, kind: 'word', korean: '이', politeness: 'N',
      cue: 'two (Sino-Korean, as in dates)',
      accepted: [],
      notSameDayAs: ['u01-i04'],
      example: example('P', '이 대 일이에요.', 'It\'s two to one. (a soccer score, with 대 for "to")', ['2대 1이에요.', '지금 이 대 일이에요.', '지금 2대 1이에요.', '지금은 이 대 일이에요.', '지금은 2대 1이에요.', '점수는 이 대 일이에요.', '점수는 2대 1이에요.']),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Number tags at a meetup',
      lines: [
        said('A', 'P', '안녕하세요. 저는 일 번이에요.', "Hello. I'm number one."),
        said('B', 'P', '안녕하세요. 저는 이 번이에요.', "Hello. I'm number two."),
        said('A', 'P', '삼 번은 누구예요?', 'Who is number three?'),
        said('B', 'P', '제 친구예요. 한국 사람이에요.', "That's my friend. They're Korean."),
        said('A', 'P', '사 번, 오 번은 누구예요?', 'Who are numbers four and five?'),
        said('B', 'P', '제 학생들이에요. 저는 선생님이에요.', "They're my students. I'm a teacher."),
      ],
      questions: [
        { prompt: 'Who is number three?', options: ["B's Korean friend", "A's teacher", "B's student"], answer: 0 },
        { prompt: 'What does B do?', options: ['B is a student', 'B is a teacher', 'B is an office worker'], answer: 1 },
      ],
    },
    {
      lesson: 2,
      title: 'Meet my friend',
      lines: [
        said('A', 'C', '안녕! 얘는 내 친구야.', 'Hi! This is my friend.'),
        said('B', 'C', '안녕! 나는 학생이야.', "Hi! I'm a student."),
        said('C', 'C', '안녕! 너는 미국 사람이야?', 'Hi! Are you American?'),
        said('B', 'C', '아니, 나는 한국 사람이야.', "No, I'm Korean."),
        said('C', 'C', '아, 그래? 우리 교실은 삼 층이야. 너는?', 'Oh, really? Our classroom is on the third floor. You?'),
        said('B', 'C', '진짜? 나도 삼 층이야!', "Really? I'm on the third floor too!"),
      ],
      questions: [
        { prompt: 'What nationality is B?', options: ['American', 'Canadian', 'Korean'], answer: 2 },
        {
          prompt: 'What do B and C have in common?',
          options: ['Their classrooms are on the same floor', 'They are both American', 'They are both teachers'],
          answer: 0,
        },
      ],
    },
    {
      lesson: 3,
      title: 'Handing out name tags',
      lines: [
        said('선생님', 'P', '육 번은 누구예요?', 'Who is number six?'),
        said('A', 'P', '저예요. 감사합니다.', "That's me. Thank you."),
        said('선생님', 'P', '칠 번, 팔 번은 누구예요?', 'Who are numbers seven and eight?'),
        said('B', 'P', '제가 칠 번이에요. 팔 번은 제 친구예요.', "I'm number seven. Number eight is my friend."),
        said('선생님', 'P', '구 번은 저기 저 학생이에요. 십 번은 저예요!', 'Number nine is that student over there. Number ten is me!'),
        said('B', 'P', '감사합니다, 선생님!', 'Thank you, teacher!'),
      ],
      questions: [
        { prompt: 'Who is number eight?', options: ['A', "B's friend", 'The teacher'], answer: 1 },
        { prompt: "What is the teacher's number?", options: ['Six', 'Nine', 'Ten'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'Soccer in the guesthouse lobby',
      lines: [
        said('A', 'P', '안녕하세요! 어느 나라 사람이에요?', 'Hello! What country are you from?'),
        said('B', 'P', '미국 사람이에요. 축구예요?', "I'm American. Is that soccer?"),
        said('A', 'P', '네, 삼 대 영이에요. 한국이 삼!', "Yes, it's three to zero. Korea has the three!"),
        said('B', 'P', '와이파이 비밀번호는 뭐예요?', "What's the Wi-Fi password?"),
        said('A', 'P', '오공오공, 오공오공이에요.', "It's 5050 5050."),
        said('B', 'P', '감사합니다! 저는 십 층이에요.', "Thank you! I'm on the tenth floor."),
      ],
      questions: [
        { prompt: 'What is the Wi-Fi password?', options: ['5005 5005', '5050 5050', '5500 5500'], answer: 1 },
        { prompt: 'What is the score?', options: ['Korea 3, other team 0', 'Korea 0, other team 3', 'Korea 3, other team 1'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'Introducing myself to the class',
      lines: [
        line('P', '안녕하세요. 저는 육 번이에요.', "Hello. I'm number six."),
        line('P', '저는 미국 사람이에요.', "I'm American."),
        line('P', '저는 회사원이 아니에요. 학생이에요.', "I'm not an office worker. I'm a student."),
        line('P', '제 한국 친구는 구 번이에요.', 'My Korean friend is number nine.'),
        line('P', '우리 집은 칠 층이에요.', 'My place is on the seventh floor.'),
        line('P', '감사합니다.', 'Thank you.'),
      ],
      questions: [
        { prompt: 'What does the speaker do?', options: ['Office worker', 'Student', 'Teacher'], answer: 1 },
        { prompt: 'Who is number nine?', options: ['The speaker', 'The teacher', "The speaker's Korean friend"], answer: 2 },
      ],
    },
  ],
  soundRule: {
    ...meta,
    politeness: 'N',
    title: 'Linking',
    text: 'When a syllable ends in a consonant and the next one starts with a silent ㅇ, say the consonant '
      + "at the start of the next syllable. The spelling doesn't change. Final ㅇ stays put, as in 학생이에요. Final ㅎ is different. Unit 7 covers it.",
    examples: [
      { written: '이름이', sounds: '이르미', english: 'name (with the particle 이)' },
      { written: '사람이에요', sounds: '사라미에요', english: 'is a person' },
      { written: '회사원이', sounds: '회사워니', english: 'office worker (with the particle 이)' },
    ],
  },
};

export default u01;
