import type { Line, Politeness, Unit } from '../types';

const theme = 'Elders and health';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u06: Unit = {
  id: 'u06',
  number: 6,
  theme,
  mainPattern: 'Speaking to elders: -(으)시-, 드시다, 계시다',
  pattern: {
    title: 'Speaking to elders: -(으)시-, 드시다, 계시다',
    text: '-(으)시- raises the person you talk about, such as a grandparent, but never yourself. '
      + 'You mostly hear -(으)세요 now, and -(으)셨어요 for the past: 가세요, 가셨어요. '
      + '-(으)세요 is also a polite request, as in 물 드세요. '
      + "주세요 and 안녕하세요 have it too, but fit anyone you're polite to. "
      + 'Some verbs change completely: 먹다 and 마시다 become 드시다, 있다 becomes 계시다 (to be somewhere) or 있으시다 (to have), and 자다 becomes 주무시다. '
      + 'If a body part hurts, say 아프세요. If the person is ill, say 편찮으세요. '
      + '께서 is the honorific form of 이/가.',
    examples: [
      line('H', '아버지는 회사에 가셨어요.', 'My father went to work.'),
      line('H', '할아버지는 다리가 아프세요.', "Grandpa's legs hurt."),
      line('H', '할머니께서 많이 편찮으세요.', 'My grandmother is very ill.'),
      line('P', '저는 집에 있어요.', "I'm at home. (about yourself, so not 계세요)"),
    ],
  },
  basic: null,
  items: [
    {
      ...meta, id: 'u06-i01', lesson: 1, theme, kind: 'word', korean: '머리', politeness: 'N',
      cue: 'head, or hair',
      accepted: [],
      example: example('P', '머리가 아파요.', 'I have a headache.', [
        '저는 머리가 아파요.', '저는 머리 아파요.', '전 머리가 아파요.', '전 머리 아파요.', '저 머리 아파요.', '머리 아파요.', '저는 두통이 있어요.', '전 두통이 있어요.', '두통이 있어요.',
        '저 머리가 아파요.',
      ]),
    },
    {
      ...meta, id: 'u06-i02', lesson: 1, theme, kind: 'word', korean: '감기', politeness: 'N',
      cue: 'a cold (the illness)',
      accepted: [],
      example: example('C', '나 감기 걸렸어.', 'I caught a cold.', ['나 감기에 걸렸어.', '난 감기 걸렸어.', '난 감기에 걸렸어.', '나는 감기 걸렸어.', '나는 감기에 걸렸어.', '감기 걸렸어.', '감기에 걸렸어.']),
    },
    {
      ...meta, id: 'u06-i03', lesson: 1, theme, kind: 'word', korean: '드시다', politeness: 'N',
      cue: 'to eat or drink (honorific, dictionary form)',
      accepted: ['잡수시다'],
      notSameDayAs: ['u06-i06'],
      example: example('H', '할머니는 아침에 커피를 드세요.', 'Grandma drinks coffee in the morning.', [
        '할머니는 아침에 커피 드세요.', '할머니는 아침마다 커피를 드세요.', '할머니는 아침마다 커피 드세요.', '할머니가 아침에 커피를 드세요.', '할머니가 아침에 커피 드세요.', '할머니가 아침에는 커피를 드세요.',
        '할머니가 아침에는 커피 드세요.', '할머니가 아침마다 커피를 드세요.', '할머니가 아침마다 커피 드세요.', '할머니 아침에 커피를 드세요.', '할머니 아침에 커피 드세요.', '할머니 아침에는 커피를 드세요.',
        '할머니 아침에는 커피 드세요.', '할머니 아침마다 커피를 드세요.', '할머니 아침마다 커피 드세요.', '할머니께서 아침에 커피를 드세요.', '할머니께서 아침에 커피 드세요.', '할머니께서 아침에는 커피를 드세요.',
        '할머니께서 아침에는 커피 드세요.', '할머니께서 아침마다 커피를 드세요.', '할머니께서 아침마다 커피 드세요.', '할머니께서는 아침에 커피를 드세요.', '할머니께서는 아침에 커피 드세요.',
        '할머니께서는 아침마다 커피를 드세요.', '할머니께서는 아침마다 커피 드세요.', '우리 할머니는 아침에 커피를 드세요.', '우리 할머니는 아침에 커피 드세요.', '우리 할머니는 아침마다 커피를 드세요.',
        '우리 할머니는 아침마다 커피 드세요.', '저희 할머니는 아침에 커피를 드세요.', '저희 할머니는 아침에 커피 드세요.', '저희 할머니는 아침마다 커피를 드세요.', '저희 할머니는 아침마다 커피 드세요.',
      ]),
    },
    {
      ...meta, id: 'u06-i04', lesson: 1, theme, kind: 'phrase', korean: '할머니, 어디 아프세요?', politeness: 'H',
      cue: 'To Grandma: "Grandma, where does it hurt?"',
      accepted: [
        '할머니, 어디 편찮으세요?', '할머니, 어디 불편하세요?', '할머니, 어디가 아프세요?', '할머니, 어디가 편찮으세요?', '할머니, 어디가 불편하세요?', '어디 아프세요?', '어디 편찮으세요?',
        '어디 불편하세요?', '어디가 아프세요?', '어디가 편찮으세요?', '어디가 불편하세요?', '어디 아프세요, 할머니?', '어디가 아프세요, 할머니?',
      ],
      wrongStyle: ['할머니, 어디 아파요?', '할머니, 어디가 아파요?', '할머니, 어디 아파?'],
    },
    {
      ...meta, id: 'u06-i17', lesson: 1, theme, kind: 'word', korean: '자다', politeness: 'N',
      cue: 'to sleep (dictionary form)',
      accepted: [],
      notSameDayAs: ['u05-i02', 'u06-i10'],
      example: example('P', '저는 보통 열한 시에 자요.', 'I usually go to bed at eleven.', [
        '저는 보통 11시에 자요.', '전 보통 열한 시에 자요.', '전 보통 11시에 자요.', '저 보통 열한 시에 자요.', '저 보통 11시에 자요.', '보통 열한 시에 자요.', '보통 11시에 자요.',
        '보통 저는 열한 시에 자요.', '보통 저는 11시에 자요.',
      ]),
    },
    {
      ...meta, id: 'u06-i05', lesson: 2, theme, kind: 'word', korean: '배', politeness: 'N',
      cue: 'stomach, or belly',
      accepted: [],
      example: example('P', '아침부터 배가 아파요.', 'My stomach has hurt since this morning.', [
        '저는 아침부터 배가 아파요.', '저는 아침부터 배 아파요.', '저는 오늘 아침부터 배가 아파요.', '저는 오늘 아침부터 배 아파요.', '전 아침부터 배가 아파요.', '전 아침부터 배 아파요.',
        '전 오늘 아침부터 배가 아파요.', '전 오늘 아침부터 배 아파요.', '저 아침부터 배가 아파요.', '저 아침부터 배 아파요.', '저 오늘 아침부터 배가 아파요.', '저 오늘 아침부터 배 아파요.',
        '아침부터 배 아파요.', '오늘 아침부터 배가 아파요.', '오늘 아침부터 배 아파요.',
      ]),
    },
    {
      ...meta, id: 'u06-i06', lesson: 2, theme, kind: 'word', korean: '계시다', politeness: 'N',
      cue: 'to be somewhere, or to stay (honorific, dictionary form)',
      accepted: [],
      notSameDayAs: ['u06-i03', 'u06-i10'],
      example: example('H', '부모님은 한국에 계세요.', 'My parents are in Korea.', [
        '부모님이 한국에 계세요.', '부모님 한국에 계세요.', '부모님께서는 한국에 계세요.', '부모님께서 한국에 계세요.', '저희 부모님은 한국에 계세요.', '우리 부모님은 한국에 계세요.',
        '제 부모님은 한국에 계세요.', '저희 부모님이 한국에 계세요.', '저희 부모님께서는 한국에 계세요.', '우리 부모님이 한국에 계세요.', '제 부모님이 한국에 계세요.',
      ]),
    },
    {
      ...meta, id: 'u06-i07', lesson: 2, theme, kind: 'phrase', korean: '할아버지, 약 드셨어요?', politeness: 'H',
      cue: 'To Grandpa: "Grandpa, did you take your medicine?"',
      accepted: [
        '할아버지, 약 잡수셨어요?', '할아버지, 약은 드셨어요?', '할아버지, 약은 잡수셨어요?', '할아버지, 약을 드셨어요?', '할아버지, 약을 잡수셨어요?', '약 드셨어요?', '약 잡수셨어요?', '약은 드셨어요?',
        '약은 잡수셨어요?', '약을 드셨어요?', '약을 잡수셨어요?', '약 드셨어요, 할아버지?', '약은 드셨어요, 할아버지?', '할아버지, 약 드셨나요?',
      ],
      wrongStyle: ['할아버지, 약 먹었어요?', '할아버지, 약은 먹었어요?', '할아버지, 약 먹었어?'],
    },
    {
      ...meta, id: 'u06-i08', lesson: 2, theme, kind: 'phrase', korean: '안녕히 계세요.', politeness: 'H',
      cue: 'To Grandma, as you leave her home: "Goodbye." (she\'s staying)',
      accepted: ['안녕히 계십시오.', '할머니, 안녕히 계세요.', '안녕히 계세요, 할머니.'],
      wrongStyle: ['잘 있어요.', '잘 있어.'],
      notSameDayAs: ['u06-i14'],
    },
    {
      ...meta, id: 'u06-i18', lesson: 2, theme, kind: 'word', korean: '아홉', politeness: 'N',
      cue: 'nine (native, for counting)',
      accepted: [],
      example: example('P', '아침 아홉 시에 약을 먹었어요.', 'I took medicine at nine in the morning.', [
        '저는 아침 아홉 시에 약을 먹었어요.', '저는 아침 아홉 시에 약 먹었어요.', '저는 아침 9시에 약을 먹었어요.', '저는 아침 9시에 약 먹었어요.', '저는 오전 아홉 시에 약을 먹었어요.',
        '저는 오전 아홉 시에 약 먹었어요.', '저는 오전 9시에 약을 먹었어요.', '저는 오전 9시에 약 먹었어요.', '전 아침 아홉 시에 약을 먹었어요.', '전 아침 아홉 시에 약 먹었어요.',
        '전 아침 9시에 약을 먹었어요.', '전 아침 9시에 약 먹었어요.', '전 오전 아홉 시에 약을 먹었어요.', '전 오전 아홉 시에 약 먹었어요.', '전 오전 9시에 약을 먹었어요.', '전 오전 9시에 약 먹었어요.',
        '저 아침 아홉 시에 약을 먹었어요.', '저 아침 아홉 시에 약 먹었어요.', '저 아침 9시에 약을 먹었어요.', '저 아침 9시에 약 먹었어요.', '저 오전 아홉 시에 약을 먹었어요.', '저 오전 아홉 시에 약 먹었어요.',
        '저 오전 9시에 약을 먹었어요.', '저 오전 9시에 약 먹었어요.', '아침 아홉 시에 약 먹었어요.', '아침 9시에 약을 먹었어요.', '아침 9시에 약 먹었어요.', '오전 아홉 시에 약을 먹었어요.',
        '오전 아홉 시에 약 먹었어요.', '오전 9시에 약을 먹었어요.', '오전 9시에 약 먹었어요.',
      ]),
    },
    {
      ...meta, id: 'u06-i09', lesson: 3, theme, kind: 'word', korean: '허리', politeness: 'N',
      cue: 'lower back, or waist',
      accepted: [],
      example: example('H', '할아버지는 허리가 아프세요.', "Grandpa's back hurts.", [
        '할아버지는 허리가 안 좋으세요.', '할아버지는 허리 아프세요.', '할아버지는 허리 안 좋으세요.', '할아버지가 허리가 아프세요.', '할아버지가 허리가 안 좋으세요.', '할아버지가 허리 아프세요.',
        '할아버지가 허리 안 좋으세요.', '할아버지 허리가 아프세요.', '할아버지 허리가 안 좋으세요.', '할아버지 허리 아프세요.', '할아버지 허리 안 좋으세요.', '할아버지께서 허리가 아프세요.',
        '할아버지께서 허리가 안 좋으세요.', '할아버지께서 허리 아프세요.', '할아버지께서 허리 안 좋으세요.', '할아버지께서는 허리가 아프세요.', '할아버지께서는 허리가 안 좋으세요.', '할아버지께서는 허리 아프세요.',
        '할아버지께서는 허리 안 좋으세요.', '우리 할아버지는 허리가 아프세요.', '우리 할아버지는 허리가 안 좋으세요.', '우리 할아버지는 허리 아프세요.', '우리 할아버지는 허리 안 좋으세요.',
        '저희 할아버지는 허리가 아프세요.', '저희 할아버지는 허리가 안 좋으세요.', '저희 할아버지는 허리 아프세요.', '저희 할아버지는 허리 안 좋으세요.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u06-i10', lesson: 3, theme, kind: 'word', korean: '주무시다', politeness: 'N',
      cue: 'to sleep (honorific, dictionary form)',
      accepted: [],
      notSameDayAs: ['u06-i06'],
      example: example('H', '할머니는 일찍 주무세요.', 'Grandma goes to bed early.', [
        '할머니가 일찍 주무세요.', '할머니 일찍 주무세요.', '할머니께서 일찍 주무세요.', '할머니께서는 일찍 주무세요.', '우리 할머니는 일찍 주무세요.', '저희 할머니는 일찍 주무세요.',
      ]),
    },
    {
      ...meta, id: 'u06-i11', lesson: 3, theme, kind: 'phrase', korean: '할머니는 방에 계세요.', politeness: 'H',
      cue: 'To an aunt: "Grandma is in her room."',
      accepted: [
        '할머니는 방 안에 계세요.', '할머니는 지금 방에 계세요.', '할머니가 방에 계세요.', '할머니가 방 안에 계세요.', '할머니가 지금 방에 계세요.', '할머니 방에 계세요.', '할머니 방 안에 계세요.',
        '할머니 지금 방에 계세요.', '할머니께서 방에 계세요.', '할머니께서 방 안에 계세요.', '할머니께서 지금 방에 계세요.', '할머니께서는 방에 계세요.', '할머니께서는 방 안에 계세요.',
        '할머니께서는 지금 방에 계세요.', '우리 할머니는 방에 계세요.', '우리 할머니는 방 안에 계세요.', '우리 할머니는 지금 방에 계세요.', '저희 할머니는 방에 계세요.', '저희 할머니는 방 안에 계세요.',
        '저희 할머니는 지금 방에 계세요.', '할머니는 할머니 방에 계세요.', '방에 계세요.',
      ],
      wrongStyle: ['할머니는 방에 있어요.', '할머니 방에 있어요.', '할머니는 방에 있어.'],
    },
    {
      ...meta, level: 2, id: 'u06-i12', lesson: 3, theme, kind: 'phrase', korean: '성함이 어떻게 되세요?', politeness: 'H',
      cue: 'To an older man you just met: "May I ask your name?" (use the honorific word for name)',
      accepted: [
        '성함이 어떻게 되시나요?', '성함이 어떻게 되십니까?', '성함이 어떻게 되시죠?', '성함이 어떻게 되시는지요?', '실례지만 성함이 어떻게 되세요?', '실례지만 성함이 어떻게 되시나요?',
        '실례지만 성함이 어떻게 되십니까?', '실례지만 성함이 어떻게 되시죠?', '실례지만 성함이 어떻게 되시는지요?', '혹시 성함이 어떻게 되세요?', '혹시 성함이 어떻게 되시나요?', '혹시 성함이 어떻게 되십니까?',
        '혹시 성함이 어떻게 되시죠?', '혹시 성함이 어떻게 되시는지요?', '성함은 어떻게 되세요?', '성함 어떻게 되세요?', '성함 좀 여쭤봐도 될까요?', '성함을 여쭤봐도 될까요?', '성함을 알 수 있을까요?',
      ],
      wrongStyle: ['이름이 어떻게 돼요?', '이름이 뭐예요?', '이름이 뭐야?'],
    },
    {
      ...meta, id: 'u06-i19', lesson: 3, theme, kind: 'word', korean: '오늘', politeness: 'N',
      cue: 'today',
      accepted: [],
      notSameDayAs: ['u05-i03'],
      example: example('P', '오늘은 머리가 안 아파요.', 'My head doesn\'t hurt today.', [
        '저는 오늘은 머리가 안 아파요.', '저는 오늘은 머리가 아프지 않아요.', '저는 오늘은 머리 안 아파요.', '저는 오늘은 머리 아프지 않아요.', '저는 오늘 머리가 안 아파요.', '저는 오늘 머리가 아프지 않아요.',
        '저는 오늘 머리 안 아파요.', '저는 오늘 머리 아프지 않아요.', '전 오늘은 머리가 안 아파요.', '전 오늘은 머리가 아프지 않아요.', '전 오늘은 머리 안 아파요.', '전 오늘은 머리 아프지 않아요.',
        '전 오늘 머리가 안 아파요.', '전 오늘 머리가 아프지 않아요.', '전 오늘 머리 안 아파요.', '전 오늘 머리 아프지 않아요.', '저 오늘은 머리가 안 아파요.', '저 오늘은 머리가 아프지 않아요.',
        '저 오늘은 머리 안 아파요.', '저 오늘은 머리 아프지 않아요.', '저 오늘 머리가 안 아파요.', '저 오늘 머리가 아프지 않아요.', '저 오늘 머리 안 아파요.', '저 오늘 머리 아프지 않아요.',
        '오늘은 머리가 아프지 않아요.', '오늘은 머리 안 아파요.', '오늘은 머리 아프지 않아요.', '오늘 머리가 안 아파요.', '오늘 머리가 아프지 않아요.', '오늘 머리 안 아파요.', '오늘 머리 아프지 않아요.',
      ]),
    },
    {
      ...meta, id: 'u06-i13', lesson: 4, theme, kind: 'word', korean: '다리', politeness: 'N',
      cue: 'leg (body)',
      accepted: [],
      example: example('C', '나 다리 진짜 아파.', 'My legs really hurt.', [
        '나 다리 너무 아파.', '나 다리 정말 아파.', '나 다리 많이 아파.', '나 다리 엄청 아파.', '나 다리가 진짜 아파.', '나 다리가 너무 아파.', '나 다리가 정말 아파.', '나 다리가 많이 아파.',
        '나 다리가 엄청 아파.', '난 다리 진짜 아파.', '난 다리 너무 아파.', '난 다리 정말 아파.', '난 다리 많이 아파.', '난 다리 엄청 아파.', '난 다리가 진짜 아파.', '난 다리가 너무 아파.',
        '난 다리가 정말 아파.', '난 다리가 많이 아파.', '난 다리가 엄청 아파.', '나는 다리 진짜 아파.', '나는 다리 너무 아파.', '나는 다리 정말 아파.', '나는 다리 많이 아파.',
        '나는 다리 엄청 아파.', '나는 다리가 진짜 아파.', '나는 다리가 너무 아파.', '나는 다리가 정말 아파.', '나는 다리가 많이 아파.', '나는 다리가 엄청 아파.', '다리 진짜 아파.', '다리 너무 아파.',
        '다리 정말 아파.', '다리 많이 아파.', '다리 엄청 아파.', '다리가 진짜 아파.', '다리가 너무 아파.', '다리가 정말 아파.', '다리가 많이 아파.', '다리가 엄청 아파.',
      ]),
    },
    {
      ...meta, id: 'u06-i14', lesson: 4, theme, kind: 'phrase', korean: '안녕히 가세요.', politeness: 'H',
      cue: 'To Grandpa, as he leaves your home: "Goodbye." (he\'s going)',
      accepted: ['안녕히 가십시오.', '할아버지, 안녕히 가세요.', '안녕히 가세요, 할아버지.'],
      wrongStyle: ['잘 가요.', '잘 가.'],
      notSameDayAs: ['u06-i08'],
    },
    {
      ...meta, id: 'u06-i15', lesson: 4, theme, kind: 'phrase', korean: '저 어제 많이 아팠어요.', politeness: 'P',
      cue: 'To an aunt: "I was really sick yesterday."',
      accepted: [
        '저는 어제 많이 아팠어요.', '저는 어제 너무 아팠어요.', '저는 어제 정말 아팠어요.', '저는 어제 진짜 아팠어요.', '저는 어제 정말 많이 아팠어요.', '저는 어제 진짜 많이 아팠어요.',
        '전 어제 많이 아팠어요.', '전 어제 너무 아팠어요.', '전 어제 정말 아팠어요.', '전 어제 진짜 아팠어요.', '전 어제 정말 많이 아팠어요.', '전 어제 진짜 많이 아팠어요.', '저 어제 너무 아팠어요.',
        '저 어제 정말 아팠어요.', '저 어제 진짜 아팠어요.', '저 어제 정말 많이 아팠어요.', '저 어제 진짜 많이 아팠어요.', '저 어제는 많이 아팠어요.', '저 어제는 너무 아팠어요.',
        '저 어제는 정말 아팠어요.', '저 어제는 진짜 아팠어요.', '저 어제는 정말 많이 아팠어요.', '저 어제는 진짜 많이 아팠어요.', '어제 많이 아팠어요.', '어제 너무 아팠어요.', '어제 정말 아팠어요.',
        '어제 진짜 아팠어요.', '어제 정말 많이 아팠어요.', '어제 진짜 많이 아팠어요.', '어제는 많이 아팠어요.', '어제는 너무 아팠어요.', '어제는 정말 아팠어요.', '어제는 진짜 아팠어요.',
        '어제는 정말 많이 아팠어요.', '어제는 진짜 많이 아팠어요.', '제가 어제 많이 아팠어요.',
      ],
      wrongStyle: ['나 어제 많이 아팠어.', '난 어제 많이 아팠어.', '어제 많이 아팠어.'],
    },
    {
      ...meta, id: 'u06-i16', lesson: 4, theme, kind: 'phrase', korean: '할아버지는 매일 운동하세요.', politeness: 'H',
      cue: 'To an aunt: "Grandpa exercises every day."',
      accepted: [
        '할아버지는 매일 운동을 하세요.', '할아버지는 날마다 운동하세요.', '할아버지는 날마다 운동을 하세요.', '할아버지가 매일 운동하세요.', '할아버지가 매일 운동을 하세요.', '할아버지가 날마다 운동하세요.',
        '할아버지가 날마다 운동을 하세요.', '할아버지 매일 운동하세요.', '할아버지 매일 운동을 하세요.', '할아버지 날마다 운동하세요.', '할아버지 날마다 운동을 하세요.', '할아버지께서 매일 운동하세요.',
        '할아버지께서 매일 운동을 하세요.', '할아버지께서 날마다 운동하세요.', '할아버지께서 날마다 운동을 하세요.', '할아버지께서는 매일 운동하세요.', '할아버지께서는 매일 운동을 하세요.',
        '할아버지께서는 날마다 운동하세요.', '할아버지께서는 날마다 운동을 하세요.', '우리 할아버지는 매일 운동하세요.', '우리 할아버지는 매일 운동을 하세요.', '우리 할아버지는 날마다 운동하세요.',
        '우리 할아버지는 날마다 운동을 하세요.', '저희 할아버지는 매일 운동하세요.', '저희 할아버지는 매일 운동을 하세요.', '저희 할아버지는 날마다 운동하세요.', '저희 할아버지는 날마다 운동을 하세요.',
      ],
      wrongStyle: ['할아버지는 매일 운동해요.', '할아버지 매일 운동해요.', '할아버지는 매일 운동해.'],
    },
    {
      ...meta, id: 'u06-i20', lesson: 4, theme, kind: 'word', korean: '왜', politeness: 'N',
      cue: 'why',
      accepted: [],
      example: example('P', '왜 병원에 갔어요?', 'Why did you go to the clinic?', [
        '왜 병원에 가셨어요?', '왜 병원 갔어요?', '왜 병원 가셨어요?', '병원에 왜 갔어요?', '병원에 왜 가셨어요?', '병원 왜 갔어요?', '병원 왜 가셨어요?', '병원에는 왜 갔어요?', '병원에는 왜 가셨어요?',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Grandma has a cold',
      lines: [
        said('A', 'H', '할머니, 어디 아프세요?', 'Grandma, where does it hurt?'),
        said('할머니', 'C', '머리가 좀 아프네. 감기 걸렸어.', 'My head hurts a little. I caught a cold.'),
        said('A', 'H', '약은 드셨어요?', 'Did you take medicine?'),
        said('할머니', 'C', '응, 아까 먹었어. 지금은 좀 괜찮아.', "Yes, I took it a while ago. I'm a bit better now."),
        said('A', 'H', '다행이에요. 따뜻한 물도 좀 드세요.', "That's a relief. Drink some warm water too."),
        said('할머니', 'C', '그래, 고마워. 너도 감기 조심해!', "All right, thank you. Don't you catch a cold either!"),
        said('A', 'H', '네, 할머니. 오늘은 일찍 주무세요.', 'Okay, Grandma. Go to bed early tonight.'),
      ],
      questions: [
        { prompt: 'What is wrong with Grandma?', options: ['She hurt her leg', 'She has a cold', 'She has a stomachache'], answer: 1 },
        { prompt: 'What has Grandma already done?', options: ['Taken medicine', 'Gone to the clinic', 'Gone to bed'], answer: 0 },
      ],
    },
    {
      lesson: 2,
      title: 'Taking Grandpa to the clinic',
      lines: [
        said('A', 'H', '할아버지, 배는 좀 어떠세요?', "Grandpa, how's your stomach?"),
        said('할아버지', 'C', '약은 먹었어. 그런데 아직도 아파.', 'I took medicine. But it still hurts.'),
        said('A', 'H', '그럼 저하고 같이 병원에 가세요.', 'Then come to the clinic with me.'),
        said('의사', 'H', '안녕하세요. 어디가 아프세요?', 'Hello. Where does it hurt?'),
        said('할아버지', 'P', '어제부터 배가 아파요.', 'My stomach has hurt since yesterday.'),
        said('의사', 'H', '이 약을 하루에 세 번 드세요.', 'Take this medicine three times a day.'),
        said('A', 'H', '감사합니다, 선생님. 안녕히 계세요.', 'Thank you, doctor. Goodbye.'),
      ],
      questions: [
        { prompt: "When did Grandpa's stomach start hurting?", options: ['This morning', 'Yesterday', 'Last week'], answer: 1 },
        { prompt: 'How often should Grandpa take the new medicine?', options: ['Once a day', 'Twice a day', 'Three times a day'], answer: 2 },
      ],
    },
    {
      lesson: 3,
      title: 'Is Grandma asleep?',
      lines: [
        said('B', 'H', '여보세요? 할머니 계세요?', 'Hello? Is your grandmother there?'),
        said('A', 'H', '네, 방에 계세요. 실례지만 성함이 어떻게 되세요?', "Yes, she's in her room. Excuse me, but may I ask your name?"),
        said('B', 'H', '할머니 친구예요. 혹시 지금 주무세요?', "I'm a friend of hers. Is she asleep now, by any chance?"),
        said('A', 'H', '잠깐만요. 네, 지금 주무세요.', "Just a moment. Yes, she's asleep now."),
        said('B', 'H', '그래요? 허리는 좀 어떠세요?', 'I see. How is her back?'),
        said('A', 'H', '어제는 많이 아프셨어요. 오늘은 괜찮으세요.', "It hurt a lot yesterday. She's okay today."),
        said('B', 'P', '다행이에요. 이따가 다시 전화할게요.', "That's a relief. I'll call again later. (-(으)ㄹ게요 is \"I'll,\" as a promise or an offer.)"),
      ],
      questions: [
        { prompt: 'Who is calling?', options: ["Grandma's friend", "Grandma's doctor", "Grandma's younger sibling"], answer: 0 },
        { prompt: "How is Grandma's back today?", options: ['It hurts a lot', 'It hurts more than yesterday', "It's okay"], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'After a long walk',
      lines: [
        said('A', 'H', '할아버지, 많이 걸으셨어요?', 'Grandpa, did you walk a lot?'),
        said('할아버지', 'C', '응, 두 시간 걸었어. 다리가 아파.', 'Yes, I walked for two hours. My legs hurt. (걷다 becomes 걸어요 and 걸었어요.)'),
        said('A', 'H', '목도 마르시죠? 여기 물 좀 드세요.', 'You must be thirsty too. Here, have some water.'),
        said('할아버지', 'C', '고마워. 눈도 좀 아프네.', 'Thank you. My eyes hurt a little too.'),
        said('A', 'H', '눈은 만지지 마세요. 먼저 손을 씻으세요.', "Don't touch your eyes. Wash your hands first."),
        said('할아버지', 'C', '그래. 그런데 너는 이제 안 아파?', "All right. By the way, you're not sick anymore?"),
        said('A', 'P', '네, 이제 괜찮아요. 어제는 많이 아팠어요.', "Right, I'm fine now. I was really sick yesterday."),
      ],
      questions: [
        { prompt: 'How long did Grandpa walk?', options: ['One hour', 'Two hours', 'Three hours'], answer: 1 },
        { prompt: 'What does A tell Grandpa to do first?', options: ['Wash his hands', 'Go to the clinic', 'Go to bed'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'Time to go home',
      lines: [
        said('A', 'P', '할머니, 할아버지, 저 이제 가 볼게요.', "Grandma, Grandpa, I'd better get going now."),
        said('할머니', 'C', '벌써? 과일 좀 더 먹어.', 'Already? Have some more fruit.'),
        said('A', 'H', '아까 많이 먹었어요. 할머니도 좀 드세요.', 'I had a lot earlier. You have some too, Grandma.'),
        said('할아버지', 'C', '집이 멀지? 조심해서 가.', "It's a long way home, isn't it? Get home safely."),
        said('A', 'H', '네. 할아버지, 약 꼭 드세요.', 'I will. Grandpa, be sure to take your medicine.'),
        said('할머니', 'C', '그래, 잘 가. 또 와!', 'All right, bye. Come again!'),
        said('A', 'H', '네, 또 올게요. 안녕히 계세요!', 'I will. Goodbye!'),
      ],
      questions: [
        { prompt: 'What does Grandma offer A?', options: ['Medicine', 'Fruit', 'Coffee'], answer: 1 },
        { prompt: 'What does A tell Grandpa to do?', options: ['Exercise every day', 'Go to bed early', 'Take his medicine'], answer: 2 },
      ],
    },
  ],
  soundRule: null,
};

export default u06;
