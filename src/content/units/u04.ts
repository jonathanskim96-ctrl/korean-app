import type { Line, Politeness, Unit } from '../types';

const theme = 'Family and friends';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });
/** Every combination of the parts in order, without the main answer. '' means the part is left out. */
const mix = (main: string, ...parts: string[][]): string[] =>
  parts.reduce((all, part) => all.flatMap((a) => part.map((b) => `${a} ${b}`.trim())), ['']).filter((s) => s !== main);

const u04: Unit = {
  id: 'u04',
  number: 4,
  theme,
  mainPattern: 'Polite and casual endings: when to use each',
  pattern: {
    title: 'Polite and casual endings: when to use each',
    text: 'Your ending depends on who is listening. Use 해요 with people you just met, shop staff, and older family members. '
      + 'Use 해 with close friends, your partner, and younger family members. '
      + 'With 해요, call yourself 저. With 해, call yourself 나, and call your friend 너. Never call an elder 너. Use a title, such as 이모. '
      + "If you aren't sure, start with 해요. Unit 6 adds a special form for elders.",
    examples: [
      line('P', '이모, 저 지금 집에 가요.', "I'm going home now. (to your aunt)"),
      line('C', '나 지금 집에 가.', "I'm going home now. (to a friend)"),
      line('P', '동생도 학생이에요?', 'Is your younger sibling a student too? (to someone you just met)'),
      line('C', '동생도 학생이야?', 'Is your younger sibling a student too? (to a friend)'),
    ],
  },
  basic: {
    title: 'Present tense',
    text: 'Take off 다. If the last vowel is ㅏ or ㅗ, add 아요. If not, add 어요. 하다 becomes 해요. '
      + 'Vowels often join: 가요, 봐요, and 마셔요. For the casual form, drop 요, but 이에요/예요 becomes 이야/야. '
      + '살다 can take 에 or 에서: 서울에 살아요, or 서울에서 살아요. '
      + 'For ages, 스물 becomes 스무 살, but 22 is 스물두 살.',
    examples: [
      line('P', '저는 서울에 살아요.', 'I live in Seoul. (살다)'),
      line('P', '제 동생은 영어를 배워요.', 'My younger sibling is learning English. (배우다)'),
      line('C', '나 매일 요리해.', 'I cook every day. (요리하다)'),
      line('P', '제 친구는 스무 살이에요.', 'My friend is twenty years old.'),
    ],
  },
  items: [
    {
      ...meta, id: 'u04-i01', lesson: 1, theme, kind: 'word', korean: '가족', politeness: 'N',
      cue: 'family',
      accepted: ['식구'],
      example: example('P', '우리 가족은 네 명이에요.', 'There are four people in my family.', [
        ...mix('우리 가족은 네 명이에요.', ['우리 가족은', '저희 가족은', '제 가족은', '우리 식구는', '저희 식구는'], ['네 명이에요.', '4명이에요.', '모두 네 명이에요.', '넷이에요.']),
        '우리는 네 식구예요.', '저희는 네 식구예요.', '우리 가족은 네 식구예요.', '우리 가족이 네 명이에요.', '제 가족이 네 명이에요.', '가족이 네 명이에요.', '가족은 네 명이에요.',
      ]),
    },
    {
      ...meta, id: 'u04-i02', lesson: 1, theme, kind: 'word', korean: '스물', politeness: 'N',
      cue: 'twenty (native, as in ages)',
      accepted: [],
      notSameDayAs: ['u04-i10'],
      example: example('P', '제 동생은 올해 스물이에요.', 'My younger sibling is twenty this year.', [
        ...mix('제 동생은 올해 스물이에요.', ['제 동생은', '제 동생이', '제 동생', '동생은', '동생이', '우리 동생은', '제 여동생은', '제 남동생은'], ['올해'],
          ['스물이에요.', '스무 살이에요.', '20살이에요.']),
        '올해 제 동생은 스물이에요.', '올해 제 동생은 스무 살이에요.', '올해 동생은 스물이에요.', '올해 동생은 스무 살이에요.',
      ]),
    },
    {
      ...meta, id: 'u04-i03', lesson: 1, theme, kind: 'phrase', korean: '네, 맞아요.', politeness: 'P',
      cue: 'To someone you just met, who guessed your job: "Yes, that\'s right."',
      accepted: ['예, 맞아요.', '맞아요.', '네, 맞습니다.', '예, 맞습니다.', '맞습니다.', '네, 그렇습니다.'],
      wrongStyle: ['응, 맞아.', '맞아.'],
      notSameDayAs: ['u04-i07'],
    },
    {
      ...meta, id: 'u04-i04', lesson: 1, theme, kind: 'phrase', korean: '너 어디 살아?', politeness: 'C',
      cue: 'To a new friend your age: "Where do you live?"',
      accepted: [
        ...mix('너 어디 살아?', ['너', '넌', '너는', ''], ['어디', '어디에', '어디서', '어디에서'], ['살아?', '살고 있어?', '사니?']),
        '집이 어디야?', '집 어디야?', '너 집이 어디야?', '너 집 어디야?', '너는 집이 어디야?', '넌 집이 어디야?', '너희 집은 어디야?', '너희 집 어디야?',
      ],
      wrongStyle: ['어디 살아요?', '어디에 살아요?', '어디 사세요?'],
    },
    {
      ...meta, id: 'u04-i17', lesson: 1, theme, kind: 'word', korean: '팔', politeness: 'N',
      cue: 'eight (Sino-Korean, as in dates)',
      accepted: [],
      example: example('P', '저는 팔 층에 살아요.', 'I live on the eighth floor.', [
        '저는 팔 층에 살고 있어요.', '저는 8층에 살아요.', '저는 8층에 살고 있어요.', '저는 팔 층에서 살아요.', '저는 팔 층에서 살고 있어요.', '저는 8층에서 살아요.', '저는 8층에서 살고 있어요.',
        '전 팔 층에 살아요.', '전 팔 층에 살고 있어요.', '전 8층에 살아요.', '전 8층에 살고 있어요.', '전 팔 층에서 살아요.', '전 팔 층에서 살고 있어요.', '전 8층에서 살아요.',
        '전 8층에서 살고 있어요.', '저 팔 층에 살아요.', '저 팔 층에 살고 있어요.', '저 8층에 살아요.', '저 8층에 살고 있어요.', '저 팔 층에서 살아요.', '저 팔 층에서 살고 있어요.',
        '저 8층에서 살아요.', '저 8층에서 살고 있어요.', '팔 층에 살아요.', '팔 층에 살고 있어요.', '8층에 살아요.', '8층에 살고 있어요.', '팔 층에서 살아요.', '팔 층에서 살고 있어요.',
        '8층에서 살아요.', '8층에서 살고 있어요.',
      ]),
    },
    {
      ...meta, id: 'u04-i05', lesson: 2, theme, kind: 'word', korean: '동생', politeness: 'N',
      cue: 'younger sibling (brother or sister)',
      accepted: [],
      example: example('C', '나 동생 있어.', 'I have a younger sibling.',
        mix('나 동생 있어.', ['나', '난', '나는', ''], ['동생', '동생이', '동생 한 명', '동생이 한 명', '동생 하나'], ['있어.'])),
    },
    {
      ...meta, id: 'u04-i06', lesson: 2, theme, kind: 'word', korean: '의사', politeness: 'N',
      cue: 'doctor',
      accepted: [],
      example: example('P', '우리 이모는 의사예요.', 'My aunt is a doctor.', mix('우리 이모는 의사예요.',
        ['우리', '저희', '제', ''], ['이모는', '이모가', '고모는', '고모가'], ['의사예요.', '의사세요.'])),
    },
    {
      ...meta, id: 'u04-i07', lesson: 2, theme, kind: 'phrase', korean: '응, 맞아.', politeness: 'C',
      cue: 'To a friend: "Yeah, that\'s right."',
      accepted: ['어, 맞아.', '맞아.', '응, 맞아 맞아.', '맞아 맞아.', '그래, 맞아.'],
      wrongStyle: ['네, 맞아요.', '맞아요.'],
      notSameDayAs: ['u04-i03'],
    },
    {
      ...meta, id: 'u04-i08', lesson: 2, theme, kind: 'phrase', korean: '제 동생은 은행에서 일해요.', politeness: 'P',
      cue: 'To someone you just met: "My younger sibling works at a bank."',
      accepted: mix('제 동생은 은행에서 일해요.',
        ['제 동생은', '제 동생이', '제 동생', '동생은', '동생이', '우리 동생은', '제 남동생은', '제 여동생은'],
        ['은행에서 일해요.', '은행에서 일하고 있어요.', '은행에 다녀요.', '은행 다녀요.']),
      wrongStyle: ['내 동생은 은행에서 일해.', '동생은 은행에서 일해.', '내 동생은 은행에 다녀.'],
    },
    {
      ...meta, id: 'u04-i18', lesson: 2, theme, kind: 'word', korean: '하다', politeness: 'N',
      cue: 'to do (dictionary form)',
      accepted: [],
      example: example('P', '저는 매일 운동을 해요.', 'I exercise every day.', [
        '저는 매일 운동해요.', '저는 날마다 운동을 해요.', '저는 날마다 운동해요.', '전 매일 운동을 해요.', '전 매일 운동해요.', '전 날마다 운동을 해요.', '전 날마다 운동해요.', '저 매일 운동을 해요.',
        '저 매일 운동해요.', '저 날마다 운동을 해요.', '저 날마다 운동해요.', '매일 운동을 해요.', '매일 운동해요.', '날마다 운동을 해요.', '날마다 운동해요.',
      ]),
    },
    {
      ...meta, id: 'u04-i09', lesson: 3, theme, kind: 'word', korean: '부모님', politeness: 'N',
      cue: 'parents (the respectful word)',
      accepted: [],
      example: example('P', '저는 부모님하고 같이 살아요.', 'I live with my parents.', [
        ...mix('저는 부모님하고 같이 살아요.', ['저는', '전', ''], ['', '제', '우리', '저희'],
          ['부모님하고 같이', '부모님하고', '부모님이랑 같이', '부모님이랑', '부모님과 같이', '부모님과 함께', '부모님과'],
          ['살아요.', '살고 있어요.']),
        ...mix('', ['저'], ['부모님하고 같이', '부모님하고', '부모님이랑 같이', '부모님이랑'], ['살아요.', '살고 있어요.']),
      ]),
    },
    {
      ...meta, id: 'u04-i10', lesson: 3, theme, kind: 'word', korean: '서른', politeness: 'N',
      cue: 'thirty (native, as in ages)',
      accepted: [],
      notSameDayAs: ['u04-i02'],
      example: example('P', '제 친구는 서른 살이에요.', 'My friend is thirty years old.', mix('제 친구는 서른 살이에요.',
        ['제 친구는', '제 친구가', '제 친구', '친구는', '친구가'], ['서른 살이에요.', '서른이에요.', '30살이에요.'])),
    },
    {
      ...meta, id: 'u04-i11', lesson: 3, theme, kind: 'word', korean: '고마워', politeness: 'C',
      cue: 'To a friend: "Thanks."',
      accepted: ['고맙다'],
      wrongStyle: ['고마워요', '감사합니다'],
      example: example('C', '선물 진짜 고마워!', 'Thanks so much for the present!', [
        ...mix('선물 진짜 고마워!', ['선물', '생일 선물'], ['진짜', '정말', '너무', '완전', '진짜 진짜'], ['고마워!']),
        '선물 정말 고맙다!', '선물 진짜 고맙다!',
      ]),
    },
    {
      ...meta, id: 'u04-i12', lesson: 3, theme, kind: 'phrase', korean: '동생은 몇 살이에요?', politeness: 'P',
      cue: 'To someone you just met: "How old is your younger sibling?"',
      accepted: [
        ...mix('동생은 몇 살이에요?', ['동생은', '동생이', '동생', '동생분은', '여동생은', '남동생은'], ['몇 살이에요?', '몇 살이죠?', '나이가 어떻게 돼요?']),
        '동생분이 몇 살이에요?', '동생분은 몇 살이세요?', '동생분은 나이가 어떻게 되세요?', '동생은 나이가 어떻게 되세요?',
      ],
      wrongStyle: ['동생은 몇 살이야?', '동생이 몇 살이야?', '네 동생은 몇 살이야?'],
    },
    {
      ...meta, id: 'u04-i19', lesson: 3, theme, kind: 'word', korean: '일곱', politeness: 'N',
      cue: 'seven (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i19'],
      example: example('P', '제 조카는 일곱 살이에요.', 'My nephew is seven years old. (조카 is a niece or nephew.)', [
        '제 조카는 7살이에요.', '제 조카가 일곱 살이에요.', '제 조카가 7살이에요.', '제 조카 일곱 살이에요.', '제 조카 7살이에요.', '조카는 일곱 살이에요.', '조카는 7살이에요.', '우리 조카는 일곱 살이에요.',
        '우리 조카는 7살이에요.', '저희 조카는 일곱 살이에요.', '저희 조카는 7살이에요.',
      ]),
    },
    {
      ...meta, id: 'u04-i13', lesson: 4, theme, kind: 'word', korean: '회사원', politeness: 'N',
      cue: 'office worker',
      accepted: ['직장인'],
      example: example('P', '우리 삼촌은 회사원이에요.', 'My uncle is an office worker.', mix('우리 삼촌은 회사원이에요.',
        ['우리', '저희', '제', ''], ['삼촌은', '삼촌이', '외삼촌은', '외삼촌이'], ['회사원이에요.', '직장인이에요.', '회사원이세요.', '직장인이세요.'])),
    },
    {
      ...meta, id: 'u04-i14', lesson: 4, theme, kind: 'word', korean: '할머니', politeness: 'N',
      cue: 'grandmother',
      accepted: [],
      // No 저 here: 저 할머니를 means "that grandmother."
      example: example('P', '저는 할머니를 정말 좋아해요.', 'I really like my grandmother.', [
        ...mix('저는 할머니를 정말 좋아해요.',
          ['저는', '전', ''], ['할머니를', '우리 할머니를', '저희 할머니를', '제 할머니를'], ['정말', '진짜', '아주', '너무', '많이'], ['좋아해요.']),
        ...mix('', ['저는', '전', ''], ['할머니가', '우리 할머니가'], ['정말', '진짜', '너무'], ['좋아요.']),
      ]),
    },
    {
      ...meta, id: 'u04-i15', lesson: 4, theme, kind: 'phrase', korean: '나 요즘 한국어 배워.', politeness: 'C',
      cue: 'To a friend: "I\'m learning Korean these days."',
      accepted: [
        ...mix('나 요즘 한국어 배워.', ['나', '난', '나는', ''], ['요즘', '요즘에', '요새'], ['한국어', '한국어를', '한국말', '한국말을'],
          ['배워.', '배우고 있어.', '공부해.', '공부하고 있어.']),
        '요즘 나 한국어 배워.', '요즘 나는 한국어 배워.', '요즘 난 한국어 배워.', '요즘 나 한국어 배우고 있어.', '나 요즘 한국어 배우는 중이야.', '요즘 한국어 배우는 중이야.',
      ],
      wrongStyle: ['저 요즘 한국어 배워요.', '저는 요즘 한국어를 배워요.', '요즘 한국어 배워요.'],
    },
    {
      ...meta, id: 'u04-i16', lesson: 4, theme, kind: 'phrase', korean: '제 친구는 학교에서 한국어를 가르쳐요.', politeness: 'P',
      cue: 'To an aunt: "My friend teaches Korean at a school."',
      accepted: [
        ...mix('제 친구는 학교에서 한국어를 가르쳐요.', ['제 친구는', '제 친구가', '제 친구', '친구는', '친구가'], ['학교에서'],
          ['한국어를', '한국어', '한국말을', '한국말'], ['가르쳐요.', '가르치고 있어요.']),
        '제 친구는 한국어를 학교에서 가르쳐요.', '친구는 한국어를 학교에서 가르쳐요.',
      ],
      wrongStyle: ['내 친구는 학교에서 한국어를 가르쳐.', '내 친구는 학교에서 한국어 가르쳐.', '친구는 학교에서 한국어를 가르쳐.'],
    },
    {
      ...meta, id: 'u04-i20', lesson: 4, theme, kind: 'word', korean: '좋아하다', politeness: 'N',
      cue: 'to like (dictionary form)',
      accepted: [],
      example: example('P', '제 동생은 영화를 좋아해요.', 'My younger sibling likes movies.', [
        '제 동생은 영화 좋아해요.', '제 동생이 영화를 좋아해요.', '제 동생이 영화 좋아해요.', '제 동생 영화를 좋아해요.', '제 동생 영화 좋아해요.', '동생은 영화를 좋아해요.', '동생은 영화 좋아해요.',
        '우리 동생은 영화를 좋아해요.', '우리 동생은 영화 좋아해요.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'A family photo',
      lines: [
        said('A', 'P', '이거 가족사진이에요?', 'Is this a family photo?'),
        said('B', 'P', '네, 맞아요. 우리 가족은 다섯 명이에요.', "Yes, that's right. There are five people in my family."),
        said('A', 'P', '이분은 동생이에요?', 'Is this your younger sibling?'),
        said('B', 'P', '네, 동생이에요. 올해 스물이에요.', 'Yes, it is. My sibling is twenty this year.'),
        said('A', 'P', '동생도 같이 살아요?', 'Does your sibling live with you?'),
        said('B', 'P', '아니요, 동생은 부산에 살아요.', 'No, my sibling lives in Busan.'),
        said('A', 'P', '아, 그래요? 제 친구도 부산에 살아요!', 'Oh, really? A friend of mine lives in Busan too!'),
      ],
      questions: [
        { prompt: "How old is B's younger sibling this year?", options: ['Five', 'Twenty', 'Thirty'], answer: 1 },
        { prompt: "Where does B's younger sibling live?", options: ['With B', 'In Seoul', 'In Busan'], answer: 2 },
      ],
    },
    {
      lesson: 2,
      title: 'Older brothers and sisters',
      lines: [
        said('여자', 'C', '너는 형 있어?', "Do you have an older brother? (형 is a man's older brother.)"),
        said('남자', 'C', '아니, 형은 없어. 누나만 있어. 누나는 의사야.', "No, I don't. Just an older sister. She's a doctor. (누나 is a man's older sister.)"),
        said('여자', 'C', '진짜? 우리 언니도 의사야!', "Really? My older sister is a doctor too! (언니 is a woman's older sister.)"),
        said('남자', 'C', '와! 너 오빠도 있어?', "Wow! Do you have an older brother too? (오빠 is a woman's older brother.)"),
        said('여자', 'C', '응, 있어. 우리 오빠는 은행에서 일해.', 'Yeah, I do. He works at a bank.'),
        said('남자', 'C', '그럼 네가 막내야?', "So you're the youngest?"),
        said('여자', 'C', '응, 맞아. 나는 동생이 없어.', "Yeah, that's right. I don't have a younger sibling."),
      ],
      questions: [
        { prompt: 'Who works at a bank?', options: ["The woman's older brother", "The man's older sister", "The woman's older sister"], answer: 0 },
        { prompt: "Who is the youngest in the woman's family?", options: ['Her brother', 'Her sister', 'The woman herself'], answer: 2 },
      ],
    },
    {
      lesson: 3,
      title: 'A thirtieth birthday',
      lines: [
        said('A', 'P', '생일 축하해요! 올해 몇 살이에요?', 'Happy birthday! How old are you this year?'),
        said('B', 'P', '고마워요! 올해 서른이에요.', "Thanks! I'm thirty this year."),
        said('A', 'P', '그럼 동생은 몇 살이에요?', 'Then how old is your younger sibling?'),
        said('B', 'P', '스물두 살이에요. 지금 부모님 옆에 있어요.', "Twenty-two. They're next to my parents right now."),
        said('A', 'H', '아, 그래요? 저분은 누구세요?', 'Oh, really? And who is that over there?'),
        said('B', 'P', '우리 삼촌이에요. 올해 마흔이에요.', "That's my uncle. He's forty this year."),
      ],
      questions: [
        { prompt: 'Who is twenty-two?', options: ['B', "B's younger sibling", "B's uncle"], answer: 1 },
        { prompt: "How old is B's uncle?", options: ['Forty', 'Thirty', 'Fifty'], answer: 0 },
      ],
    },
    {
      lesson: 4,
      title: 'A big family',
      lines: [
        said('A', 'C', '너는 누구하고 살아?', 'Who do you live with?'),
        said('B', 'C', '할머니, 할아버지, 부모님하고 같이 살아.', 'I live with my grandmother, my grandfather, and my parents.'),
        said('A', 'C', '와, 대가족이네! 부모님은 연세가 어떻게 되셔?', 'Wow, a big family! How old are your parents? (연세 is a respectful word for age.)'),
        said('B', 'C', '아빠는 예순 살, 엄마는 쉰다섯 살이야.', 'My dad is sixty, and my mom is fifty-five.'),
        said('A', 'C', '아버지는 회사원이셔?', 'Is your father an office worker? (-셔 shows respect for the parent. Unit 6 explains it.)'),
        said('B', 'C', '아니, 아빠는 의사야. 엄마가 회사원이야.', "No, my dad is a doctor. My mom is the office worker."),
        said('B', 'C', '할머니는 요즘 나한테 영어 배우셔!', 'And my grandmother is learning English from me these days!'),
      ],
      questions: [
        { prompt: 'Who is the office worker?', options: ["B's father", "B's grandfather", "B's mother"], answer: 2 },
        { prompt: 'What is B teaching?', options: ['English', 'Korean', 'Cooking'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'Same news, two listeners',
      lines: [
        said('나', 'C', '나 요즘 한국어 배워. 진짜 재미있어!', "I'm learning Korean these days. It's really fun!"),
        said('친구', 'C', '정말? 누가 가르쳐?', 'Really? Who teaches you?'),
        said('나', 'C', '내 친구가 가르쳐. 학교 선생님이야.', 'A friend of mine does. My friend is a schoolteacher.'),
        said('나', 'P', '이모, 저 요즘 한국어 배워요. 진짜 재미있어요!', "Auntie, I'm learning Korean these days. It's really fun!"),
        said('이모', 'C', '어머, 그래? 누가 가르쳐?', 'Oh my, really? Who teaches you?'),
        said('나', 'P', '제 친구가 가르쳐요. 학교 선생님이에요.', 'A friend of mine does. My friend is a schoolteacher.'),
        said('이모', 'C', '그래, 열심히 해!', 'Good, study hard!'),
      ],
      questions: [
        { prompt: 'Who teaches the speaker Korean?', options: ['The aunt', 'A friend', 'A grandparent'], answer: 1 },
        { prompt: 'What does the aunt tell the speaker to do?', options: ['Study hard', 'Call her', 'Find a new teacher'], answer: 0 },
      ],
    },
  ],
  soundRule: null,
};

export default u04;
