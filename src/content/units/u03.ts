import type { Line, Politeness, Unit } from '../types';

const theme = 'Time and place';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u03: Unit = {
  id: 'u03',
  number: 3,
  theme,
  mainPattern: '에 and 에서 (place and time)',
  pattern: {
    title: '에 and 에서 (place and time)',
    text: '에 goes after a time, or after the place where something is or goes. 에서 goes after the place where an action happens. '
      + 'So it is 집에 있어요, but 집에서 먹어요. '
      + "But 오늘, 어제, 내일, 지금, and 매일 don't take 에. "
      + 'For clock time, use native numbers for hours (두 시), and Sino-Korean numbers for minutes (십 분). 반 means half past. '
      + 'Learn verb forms like 만나요 as they are for now. Unit 4 explains them.',
    examples: [
      line('P', '수요일에 친구를 만나요.', "I'm meeting a friend on Wednesday."),
      line('P', '저는 지금 학교에 가요.', "I'm going to school now."),
      line('P', '카페에서 커피를 마셔요.', 'I drink coffee at a café.'),
      line('P', '지금 두 시 이십 분이에요.', "It's 2:20 now."),
    ],
  },
  basic: {
    title: '있다 and 없다',
    text: '있어요 means something exists, is somewhere, or is yours. 없어요 is the opposite, so it needs no 안. '
      + 'Put 이 or 가 after the thing, and 에 after the place. With friends, say 있어 and 없어. '
      + 'The days, from Monday: 월요일, 화요일, 수요일, 목요일, 금요일, 토요일, and 일요일.',
    examples: [
      line('P', '부엌에 과일이 있어요.', "There's fruit in the kitchen."),
      line('P', '오늘은 수업이 없어요.', "I don't have class today."),
      line('C', '지금 시간 있어?', 'Do you have time now?'),
    ],
  },
  items: [
    {
      ...meta, id: 'u03-i01', lesson: 1, theme, kind: 'word', korean: '월요일', politeness: 'N',
      cue: 'Monday',
      accepted: [],
      notSameDayAs: ['u03-i05'],
      example: example('P', '오늘은 월요일이에요.', 'Today is Monday.', ['오늘 월요일이에요.', '오늘이 월요일이에요.']),
    },
    {
      ...meta, id: 'u03-i02', lesson: 1, theme, kind: 'word', korean: '있다', politeness: 'N',
      cue: 'to exist, or to have (dictionary form)',
      accepted: [],
      notSameDayAs: ['u03-i10'],
      example: example('C', '나 지금 시간 있어.', 'I have time right now.', [
        '난 지금 시간 있어.', '나는 지금 시간 있어.', '지금 시간 있어.', '나 지금 시간이 있어.', '난 지금 시간이 있어.', '나는 지금 시간이 있어.',
        '지금 나 시간 있어.', '나 지금 시간 돼.', '지금 시간 돼.', '나 지금 시간이 돼.', '난 지금 시간 돼.', '난 지금 시간이 돼.', '나는 지금 시간 돼.',
        '나는 지금 시간이 돼.', '지금 시간이 있어.', '지금 시간이 돼.', '지금 나 시간이 있어.', '지금 나 시간 돼.', '지금 나 시간이 돼.',
      ]),
    },
    {
      ...meta, id: 'u03-i03', lesson: 1, theme, kind: 'word', korean: '방', politeness: 'N',
      cue: 'room (in a home)',
      accepted: [],
      example: example('P', '제 방은 작아요.', 'My room is small.', ['제 방이 작아요.', '제 방 작아요.', '방이 작아요.', '제 방은 좁아요.', '제 방이 좁아요.', '제 방 좁아요.', '방이 좁아요.']),
    },
    {
      ...meta, id: 'u03-i04', lesson: 1, theme, kind: 'phrase', korean: '친구가 방에 있어요.', politeness: 'P',
      cue: 'To an aunt: "My friend is in the room." (include the particle 가)',
      accepted: [
        '제 친구가 방에 있어요.', '친구는 방에 있어요.', '제 친구는 방에 있어요.', '친구가 방 안에 있어요.', '제 친구가 방 안에 있어요.', '방에 친구가 있어요.',
        '방에 제 친구가 있어요.', '친구는 방 안에 있어요.', '제 친구는 방 안에 있어요.', '방 안에 친구가 있어요.', '방 안에 제 친구가 있어요.',
      ],
      wrongStyle: ['친구가 방에 있어.', '내 친구가 방에 있어.', '내 친구는 방에 있어.'],
      notSameDayAs: ['u03-i08'],
    },
    {
      ...meta, id: 'u03-i17', lesson: 1, theme, kind: 'word', korean: '가다', politeness: 'N',
      cue: 'to go (dictionary form)',
      accepted: [],
      example: example('P', '저는 월요일에 학교에 가요.', 'I go to school on Mondays.', [
        '저는 월요일에 학교 가요.', '저는 월요일에는 학교에 가요.', '저는 월요일에는 학교 가요.', '저는 월요일엔 학교에 가요.', '저는 월요일엔 학교 가요.', '저는 월요일마다 학교에 가요.',
        '저는 월요일마다 학교 가요.', '전 월요일에 학교에 가요.', '전 월요일에 학교 가요.', '전 월요일에는 학교에 가요.', '전 월요일에는 학교 가요.', '전 월요일엔 학교에 가요.', '전 월요일엔 학교 가요.',
        '전 월요일마다 학교에 가요.', '전 월요일마다 학교 가요.', '저 월요일에 학교에 가요.', '저 월요일에 학교 가요.', '저 월요일에는 학교에 가요.', '저 월요일에는 학교 가요.', '저 월요일엔 학교에 가요.',
        '저 월요일엔 학교 가요.', '저 월요일마다 학교에 가요.', '저 월요일마다 학교 가요.', '월요일에 학교에 가요.', '월요일에 학교 가요.', '월요일에는 학교에 가요.', '월요일에는 학교 가요.',
        '월요일엔 학교에 가요.', '월요일엔 학교 가요.', '월요일마다 학교에 가요.', '월요일마다 학교 가요.',
      ]),
    },
    {
      ...meta, id: 'u03-i05', lesson: 2, theme, kind: 'word', korean: '목요일', politeness: 'N',
      cue: 'Thursday',
      accepted: [],
      notSameDayAs: ['u03-i01', 'u03-i09'],
      example: example('P', '목요일에 수업이 있어요.', 'I have class on Thursday.', [
        '저는 목요일에 수업이 있어요.', '전 목요일에 수업이 있어요.', '목요일에 수업 있어요.', '저는 목요일에 수업 있어요.', '저 목요일에 수업 있어요.',
        '목요일에는 수업이 있어요.', '저는 목요일에는 수업이 있어요.', '저는 목요일에는 수업 있어요.', '저는 목요일엔 수업이 있어요.', '저는 목요일엔 수업 있어요.',
        '전 목요일에 수업 있어요.', '전 목요일에는 수업이 있어요.', '전 목요일에는 수업 있어요.', '전 목요일엔 수업이 있어요.', '전 목요일엔 수업 있어요.',
        '저 목요일에 수업이 있어요.', '저 목요일에는 수업이 있어요.', '저 목요일에는 수업 있어요.', '저 목요일엔 수업이 있어요.', '저 목요일엔 수업 있어요.',
        '목요일에는 수업 있어요.', '목요일엔 수업이 있어요.', '목요일엔 수업 있어요.',
      ]),
    },
    {
      ...meta, id: 'u03-i06', lesson: 2, theme, kind: 'word', korean: '부엌', politeness: 'N',
      cue: 'kitchen',
      accepted: ['주방'],
      example: example('P', '물은 부엌에 있어요.', 'The water is in the kitchen.', [
        '물은 주방에 있어요.', '물이 부엌에 있어요.', '물이 주방에 있어요.', '물 부엌에 있어요.', '부엌에 물이 있어요.', '주방에 물이 있어요.', '물 주방에 있어요.',
        '부엌에 물 있어요.', '주방에 물 있어요.',
      ]),
    },
    {
      ...meta, id: 'u03-i07', lesson: 2, theme, kind: 'phrase', korean: '지금 몇 시예요?', politeness: 'P',
      cue: 'To someone you just met: "What time is it now?"',
      accepted: [
        '몇 시예요?', '혹시 지금 몇 시예요?', '지금이 몇 시예요?', '지금 몇 시죠?', '몇 시죠?', '지금 몇 시쯤 됐어요?', '지금 몇 시나 됐어요?', '지금 몇 시인가요?',
        '몇 시인가요?',
      ],
      wrongStyle: ['지금 몇 시야?', '몇 시야?'],
    },
    {
      ...meta, id: 'u03-i08', lesson: 2, theme, kind: 'phrase', korean: '저는 부엌에서 요리해요.', politeness: 'P',
      cue: 'To an aunt on the phone, who asks what you\'re doing: "I\'m cooking in the kitchen."',
      accepted: [
        '전 부엌에서 요리해요.', '저 부엌에서 요리해요.', '부엌에서 요리해요.', '저는 주방에서 요리해요.', '전 주방에서 요리해요.', '주방에서 요리해요.',
        '저는 부엌에서 요리를 해요.', '전 부엌에서 요리를 해요.', '저는 주방에서 요리를 해요.', '부엌에서 요리를 해요.', '저는 부엌에서 요리하고 있어요.',
        '저는 부엌에서 요리를 하고 있어요.', '저는 부엌에서 요리하는 중이에요.', '저는 주방에서 요리하고 있어요.', '저는 주방에서 요리를 하고 있어요.',
        '저는 주방에서 요리하는 중이에요.', '전 부엌에서 요리하고 있어요.', '전 부엌에서 요리를 하고 있어요.', '전 부엌에서 요리하는 중이에요.', '전 주방에서 요리를 해요.',
        '전 주방에서 요리하고 있어요.', '전 주방에서 요리를 하고 있어요.', '전 주방에서 요리하는 중이에요.', '저 부엌에서 요리를 해요.', '저 부엌에서 요리하고 있어요.',
        '저 부엌에서 요리를 하고 있어요.', '저 부엌에서 요리하는 중이에요.', '저 주방에서 요리해요.', '저 주방에서 요리를 해요.', '저 주방에서 요리하고 있어요.',
        '저 주방에서 요리를 하고 있어요.', '저 주방에서 요리하는 중이에요.', '부엌에서 요리하고 있어요.', '부엌에서 요리를 하고 있어요.', '부엌에서 요리하는 중이에요.',
        '주방에서 요리를 해요.', '주방에서 요리하고 있어요.', '주방에서 요리를 하고 있어요.', '주방에서 요리하는 중이에요.', '저 지금 부엌에서 요리해요.',
        '저 지금 부엌에서 요리를 해요.', '저 지금 부엌에서 요리하고 있어요.', '저 지금 부엌에서 요리를 하고 있어요.', '저 지금 부엌에서 요리하는 중이에요.',
        '저 지금 주방에서 요리해요.', '저 지금 주방에서 요리를 해요.', '저 지금 주방에서 요리하고 있어요.', '저 지금 주방에서 요리를 하고 있어요.',
        '저 지금 주방에서 요리하는 중이에요.', '저는 지금 부엌에서 요리해요.', '저는 지금 부엌에서 요리를 해요.', '저는 지금 부엌에서 요리하고 있어요.',
        '저는 지금 부엌에서 요리를 하고 있어요.', '저는 지금 부엌에서 요리하는 중이에요.', '저는 지금 주방에서 요리해요.', '저는 지금 주방에서 요리를 해요.',
        '저는 지금 주방에서 요리하고 있어요.', '저는 지금 주방에서 요리를 하고 있어요.', '저는 지금 주방에서 요리하는 중이에요.', '전 지금 부엌에서 요리해요.',
        '전 지금 부엌에서 요리를 해요.', '전 지금 부엌에서 요리하고 있어요.', '전 지금 부엌에서 요리를 하고 있어요.', '전 지금 부엌에서 요리하는 중이에요.',
        '전 지금 주방에서 요리해요.', '전 지금 주방에서 요리를 해요.', '전 지금 주방에서 요리하고 있어요.', '전 지금 주방에서 요리를 하고 있어요.',
        '전 지금 주방에서 요리하는 중이에요.', '지금 부엌에서 요리해요.', '지금 부엌에서 요리를 해요.', '지금 부엌에서 요리하고 있어요.', '지금 부엌에서 요리를 하고 있어요.',
        '지금 부엌에서 요리하는 중이에요.', '지금 주방에서 요리해요.', '지금 주방에서 요리를 해요.', '지금 주방에서 요리하고 있어요.', '지금 주방에서 요리를 하고 있어요.',
        '지금 주방에서 요리하는 중이에요.',
      ],
      wrongStyle: ['나는 부엌에서 요리해.', '난 부엌에서 요리해.', '나 부엌에서 요리해.', '나 부엌에서 요리하고 있어.'],
      notSameDayAs: ['u03-i04'],
    },
    {
      ...meta, id: 'u03-i18', lesson: 2, theme, kind: 'word', korean: '오전', politeness: 'N',
      cue: 'a.m., the hours before noon (not 아침)',
      accepted: [],
      notSameDayAs: ['u03-i14'],
      example: example('P', '오전에 수업이 있어요.', 'I have class in the morning.', [
        '저는 오전에 수업이 있어요.', '저는 오전에 수업 있어요.', '저는 오전에는 수업이 있어요.', '저는 오전에는 수업 있어요.', '저는 오전엔 수업이 있어요.', '저는 오전엔 수업 있어요.',
        '저는 아침에 수업이 있어요.', '저는 아침에 수업 있어요.', '저는 아침에는 수업이 있어요.', '저는 아침에는 수업 있어요.', '저는 아침엔 수업이 있어요.', '저는 아침엔 수업 있어요.', '전 오전에 수업이 있어요.',
        '전 오전에 수업 있어요.', '전 오전에는 수업이 있어요.', '전 오전에는 수업 있어요.', '전 오전엔 수업이 있어요.', '전 오전엔 수업 있어요.', '전 아침에 수업이 있어요.', '전 아침에 수업 있어요.',
        '전 아침에는 수업이 있어요.', '전 아침에는 수업 있어요.', '전 아침엔 수업이 있어요.', '전 아침엔 수업 있어요.', '저 오전에 수업이 있어요.', '저 오전에 수업 있어요.', '저 오전에는 수업이 있어요.',
        '저 오전에는 수업 있어요.', '저 오전엔 수업이 있어요.', '저 오전엔 수업 있어요.', '저 아침에 수업이 있어요.', '저 아침에 수업 있어요.', '저 아침에는 수업이 있어요.', '저 아침에는 수업 있어요.',
        '저 아침엔 수업이 있어요.', '저 아침엔 수업 있어요.', '오전에 수업 있어요.', '오전에는 수업이 있어요.', '오전에는 수업 있어요.', '오전엔 수업이 있어요.', '오전엔 수업 있어요.', '아침에 수업이 있어요.',
        '아침에 수업 있어요.', '아침에는 수업이 있어요.', '아침에는 수업 있어요.', '아침엔 수업이 있어요.', '아침엔 수업 있어요.',
      ]),
    },
    {
      ...meta, id: 'u03-i09', lesson: 3, theme, kind: 'word', korean: '화요일', politeness: 'N',
      cue: 'Tuesday',
      accepted: [],
      notSameDayAs: ['u03-i05', 'u03-i13'],
      example: example('P', '화요일에 봐요.', 'See you on Tuesday.', [
        '그럼 화요일에 봐요.', '화요일에 만나요.', '우리 화요일에 봐요.', '우리 화요일에 만나요.', '화요일에 봬요.', '화요일 날 봐요.', '그럼 화요일에 만나요.',
      ]),
    },
    {
      ...meta, id: 'u03-i10', lesson: 3, theme, kind: 'word', korean: '없다', politeness: 'N',
      cue: 'to not exist, or to not have (dictionary form)',
      accepted: [],
      notSameDayAs: ['u03-i02'],
      example: example('C', '나 오늘 수업 없어.', "I don't have class today.", [
        '난 오늘 수업 없어.', '나는 오늘 수업 없어.', '오늘 수업 없어.', '나 오늘 수업이 없어.', '난 오늘 수업이 없어.', '나는 오늘 수업이 없어.', '오늘 수업이 없어.',
        '오늘은 수업 없어.', '오늘은 수업이 없어.', '나 오늘은 수업 없어.', '오늘 나 수업 없어.', '나 오늘은 수업이 없어.', '난 오늘은 수업 없어.',
        '난 오늘은 수업이 없어.', '나는 오늘은 수업 없어.', '나는 오늘은 수업이 없어.', '오늘 나 수업이 없어.',
      ]),
    },
    {
      ...meta, id: 'u03-i11', lesson: 3, theme, kind: 'word', korean: '거실', politeness: 'N',
      cue: 'living room',
      accepted: [],
      example: example('P', '친구들은 거실에 있어요.', 'My friends are in the living room.', [
        '친구들이 거실에 있어요.', '제 친구들은 거실에 있어요.', '제 친구들이 거실에 있어요.', '거실에 친구들이 있어요.', '거실에 제 친구들이 있어요.',
      ]),
    },
    {
      ...meta, id: 'u03-i12', lesson: 3, theme, kind: 'phrase', korean: '우리 세 시 반에 만나.', politeness: 'C',
      cue: 'To a friend: "We\'re meeting at 3:30." (use 반)',
      accepted: [
        '우리 3시 반에 만나.', '세 시 반에 만나.', '3시 반에 만나.', '우리 세 시 반에 봐.', '우리 3시 반에 봐.', '세 시 반에 봐.', '3시 반에 봐.',
        '우리는 세 시 반에 만나.', '우리는 3시 반에 만나.', '우린 세 시 반에 만나.', '우린 3시 반에 만나.', '우리는 세 시 반에 봐.', '우리는 3시 반에 봐.',
        '우린 세 시 반에 봐.', '우린 3시 반에 봐.',
      ],
      wrongStyle: ['우리 세 시 반에 만나요.', '세 시 반에 만나요.', '우리 3시 반에 만나요.'],
    },
    {
      ...meta, id: 'u03-i19', lesson: 3, theme, kind: 'word', korean: '여섯', politeness: 'N',
      cue: 'six (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i20', 'u02-i19'],
      example: example('P', '지금 여섯 시예요.', 'It\'s six o\'clock now.', [
        '지금 6시예요.', '지금 여섯 시입니다.', '지금 6시입니다.', '지금은 여섯 시예요.', '지금은 6시예요.', '지금은 여섯 시입니다.', '지금은 6시입니다.', '여섯 시예요.', '6시예요.', '여섯 시입니다.',
        '6시입니다.',
      ]),
    },
    {
      ...meta, id: 'u03-i13', lesson: 4, theme, kind: 'word', korean: '일요일', politeness: 'N',
      cue: 'Sunday',
      accepted: [],
      notSameDayAs: ['u03-i09'],
      example: example('P', '일요일에는 집에서 쉬어요.', 'On Sundays, I rest at home.', [
        '일요일엔 집에서 쉬어요.', '일요일에 집에서 쉬어요.', '일요일은 집에서 쉬어요.', '저는 일요일에는 집에서 쉬어요.', '저는 일요일엔 집에서 쉬어요.',
        '저는 일요일에 집에서 쉬어요.', '전 일요일에는 집에서 쉬어요.', '전 일요일에 집에서 쉬어요.', '일요일마다 집에서 쉬어요.', '저는 일요일마다 집에서 쉬어요.',
        '저는 일요일은 집에서 쉬어요.', '전 일요일엔 집에서 쉬어요.', '전 일요일은 집에서 쉬어요.', '전 일요일마다 집에서 쉬어요.', '저 일요일에는 집에서 쉬어요.',
        '저 일요일엔 집에서 쉬어요.', '저 일요일에 집에서 쉬어요.', '저 일요일은 집에서 쉬어요.', '저 일요일마다 집에서 쉬어요.',
      ]),
    },
    {
      ...meta, id: 'u03-i14', lesson: 4, theme, kind: 'word', korean: '오후', politeness: 'N',
      cue: 'afternoon, or p.m.',
      accepted: [],
      example: example('C', '오후에 시간 있어?', 'Do you have time in the afternoon?', [
        '너 오후에 시간 있어?', '오후에 시간이 있어?', '오후에는 시간 있어?', '오후에 시간 돼?', '너 오후에 시간 돼?', '오후에 시간 괜찮아?', '혹시 오후에 시간 있어?',
        '너 오후에 시간 괜찮아?', '너 오후에 시간이 있어?', '너 오후에 시간이 돼?', '너 오후에 시간이 괜찮아?', '너 오후에는 시간 있어?', '너 오후에는 시간 돼?',
        '너 오후에는 시간 괜찮아?', '너 오후에는 시간이 있어?', '너 오후에는 시간이 돼?', '너 오후에는 시간이 괜찮아?', '혹시 오후에 시간 돼?', '혹시 오후에 시간 괜찮아?',
        '혹시 오후에 시간이 있어?', '혹시 오후에 시간이 돼?', '혹시 오후에 시간이 괜찮아?', '혹시 오후에는 시간 있어?', '혹시 오후에는 시간 돼?',
        '혹시 오후에는 시간 괜찮아?', '혹시 오후에는 시간이 있어?', '혹시 오후에는 시간이 돼?', '혹시 오후에는 시간이 괜찮아?', '오후에 시간이 돼?', '오후에 시간이 괜찮아?',
        '오후에는 시간 돼?', '오후에는 시간 괜찮아?', '오후에는 시간이 있어?', '오후에는 시간이 돼?', '오후에는 시간이 괜찮아?',
      ]),
    },
    {
      ...meta, id: 'u03-i15', lesson: 4, theme, kind: 'phrase', korean: '나 집에서 영화 봐.', politeness: 'C',
      cue: 'To a friend: "I\'m watching a movie at home."',
      accepted: [
        '난 집에서 영화 봐.', '나는 집에서 영화 봐.', '집에서 영화 봐.', '나 집에서 영화를 봐.', '나는 집에서 영화를 봐.', '나 지금 집에서 영화 봐.',
        '지금 집에서 영화 봐.', '나 집에서 영화 보고 있어.', '난 집에서 영화 보고 있어.', '나는 집에서 영화 보고 있어.', '집에서 영화 보고 있어.',
        '나는 집에서 영화를 보고 있어.', '난 집에서 영화를 보고 있어.', '나 집에서 영화를 보고 있어.', '나 지금 집에서 영화 보고 있어.', '지금 집에서 영화 보고 있어.',
        '나 집에서 영화 보는 중이야.', '집에서 영화 보는 중이야.', '나 지금 집에서 영화 보는 중이야.', '나 지금 집에서 영화를 봐.', '나 지금 집에서 영화를 보고 있어.',
        '나 지금 집에서 영화를 보는 중이야.', '나 집에서 영화를 보는 중이야.', '난 지금 집에서 영화 봐.', '난 지금 집에서 영화 보고 있어.',
        '난 지금 집에서 영화 보는 중이야.', '난 지금 집에서 영화를 봐.', '난 지금 집에서 영화를 보고 있어.', '난 지금 집에서 영화를 보는 중이야.',
        '난 집에서 영화 보는 중이야.', '난 집에서 영화를 봐.', '난 집에서 영화를 보는 중이야.', '나는 지금 집에서 영화 봐.', '나는 지금 집에서 영화 보고 있어.',
        '나는 지금 집에서 영화 보는 중이야.', '나는 지금 집에서 영화를 봐.', '나는 지금 집에서 영화를 보고 있어.', '나는 지금 집에서 영화를 보는 중이야.',
        '나는 집에서 영화 보는 중이야.', '나는 집에서 영화를 보는 중이야.', '지금 집에서 영화 보는 중이야.', '지금 집에서 영화를 봐.', '지금 집에서 영화를 보고 있어.',
        '지금 집에서 영화를 보는 중이야.', '집에서 영화를 봐.', '집에서 영화를 보고 있어.', '집에서 영화를 보는 중이야.',
      ],
      wrongStyle: ['저 집에서 영화 봐요.', '집에서 영화 봐요.', '저 집에서 영화 보고 있어요.'],
    },
    {
      ...meta, id: 'u03-i16', lesson: 4, theme, kind: 'phrase', korean: '수업은 아홉 시에 시작해요.', politeness: 'P',
      cue: 'To a new classmate: "Class starts at nine."',
      accepted: [
        '수업은 9시에 시작해요.', '수업이 아홉 시에 시작해요.', '수업이 9시에 시작해요.', '수업 아홉 시에 시작해요.', '수업 9시에 시작해요.', '아홉 시에 수업이 시작해요.',
        '9시에 수업이 시작해요.', '아홉 시에 수업 시작해요.', '9시에 수업 시작해요.', '수업은 아홉 시부터 시작해요.', '수업은 9시부터 시작해요.', '수업은 아홉 시부터예요.',
        '수업은 9시부터예요.', '수업이 아홉 시부터 시작해요.', '수업이 9시부터 시작해요.', '수업 아홉 시부터 시작해요.', '수업 9시부터 시작해요.',
      ],
      wrongStyle: ['수업은 아홉 시에 시작해.', '수업이 아홉 시에 시작해.', '수업 아홉 시에 시작해.'],
    },
    {
      ...meta, id: 'u03-i20', lesson: 4, theme, kind: 'word', korean: '사', politeness: 'N',
      cue: 'four (Sino-Korean, as in dates)',
      accepted: [],
      notSameDayAs: ['u01-i08'],
      example: example('P', '교실은 사 층에 있어요.', 'The classroom is on the fourth floor.', [
        '교실은 4층에 있어요.', '교실은 사 층이에요.', '교실은 4층이에요.', '교실이 사 층에 있어요.', '교실이 4층에 있어요.', '교실이 사 층이에요.', '교실이 4층이에요.', '교실 사 층에 있어요.',
        '교실 4층에 있어요.', '교실 사 층이에요.', '교실 4층이에요.', '우리 교실은 사 층에 있어요.', '우리 교실은 4층에 있어요.', '우리 교실은 사 층이에요.', '우리 교실은 4층이에요.',
        '저희 교실은 사 층에 있어요.', '저희 교실은 4층에 있어요.', '저희 교실은 사 층이에요.', '저희 교실은 4층이에요.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Who is home?',
      lines: [
        said('A', 'P', '지금 집에 누가 있어요?', 'Who is at your place now?'),
        said('B', 'P', '제 친구가 방에 있어요.', 'My friend is in the room.'),
        said('A', 'P', '친구는 방에서 뭐 해요?', 'What is your friend doing in the room?'),
        said('B', 'P', '자요. 저는 거실에 있어요.', "Sleeping. I'm in the living room."),
        said('A', 'P', '오늘 월요일이에요. 수업 있어요?', "It's Monday today. Do you have class?"),
        said('B', 'P', '아니요, 수업은 수요일이에요.', 'No, my class is on Wednesday.'),
      ],
      questions: [
        { prompt: 'Where is B?', options: ['In the room with the friend', 'In the living room', 'In class'], answer: 1 },
        { prompt: "When is B's class?", options: ['Monday', 'Tuesday', 'Wednesday'], answer: 2 },
      ],
    },
    {
      lesson: 2,
      title: 'Cooking days',
      lines: [
        said('A', 'P', '지금 몇 시예요?', 'What time is it now?'),
        said('B', 'P', '여섯 시예요. 지금 부엌에서 요리해요.', "It's six. I'm cooking in the kitchen."),
        said('A', 'P', '수요일에도 요리해요?', 'Do you cook on Wednesdays too?'),
        said('B', 'P', '네, 월요일하고 수요일에 요리해요.', 'Yes, I cook on Mondays and Wednesdays.'),
        said('A', 'P', '그럼 목요일에는 뭐 먹어요?', 'Then what do you eat on Thursdays?'),
        said('B', 'P', '목요일에는 친구 집에서 먹어요.', "On Thursdays, I eat at a friend's place."),
      ],
      questions: [
        { prompt: 'What is B doing at six?', options: ['Cooking', 'Eating', 'Sleeping'], answer: 0 },
        { prompt: 'Where does B eat on Thursdays?', options: ['At home', 'At a restaurant', "At a friend's place"], answer: 2 },
      ],
    },
    {
      lesson: 3,
      title: 'Finding a time',
      lines: [
        said('A', 'C', '화요일에 시간 있어?', 'Do you have time on Tuesday?'),
        said('B', 'C', '화요일에는 시간 없어. 금요일은?', "I don't have time on Tuesday. How about Friday?"),
        said('A', 'C', '금요일 좋아. 세 시 반에 볼까?', 'Friday is good. Shall we meet at 3:30?'),
        said('B', 'C', '세 시 반에는 수업이 있어.', 'I have class at 3:30.'),
        said('A', 'C', '그럼 두 시 십오 분은 어때?', 'Then how about 2:15?'),
        said('B', 'C', '좋아. 두 시 십오 분에 봐!', 'Good. See you at 2:15!'),
      ],
      questions: [
        { prompt: "Why can't B meet at 3:30?", options: ['B has class', 'B is at home', 'B is meeting another friend'], answer: 0 },
        { prompt: 'When will they meet?', options: ['Tuesday at 2:15', 'Friday at 2:15', 'Friday at 3:30'], answer: 1 },
      ],
    },
    {
      lesson: 4,
      title: 'A free Saturday afternoon',
      lines: [
        said('A', 'C', '토요일 오전에 뭐 해?', 'What are you doing on Saturday morning?'),
        said('B', 'C', '열한 시에 수업이 있어.', 'I have class at eleven.'),
        said('A', 'C', '수업은 몇 시에 끝나?', 'What time does class end?'),
        said('B', 'C', '열두 시에 끝나. 오후에는 시간 있어.', 'It ends at twelve. I have time in the afternoon.'),
        said('A', 'C', '나 오후에 집에서 영화 봐. 너도 와!', "I'm watching a movie at home in the afternoon. Come over!"),
        said('B', 'C', '좋아! 두 시에 봐.', 'Great! See you at two.'),
      ],
      questions: [
        { prompt: "What time does B's class end?", options: ['Eleven', 'Two', 'Twelve'], answer: 2 },
        { prompt: 'Where will they watch the movie?', options: ["At B's place", "At A's place", 'At a movie theater'], answer: 1 },
      ],
    },
    {
      lesson: 5,
      title: 'My whole week',
      lines: [
        line('P', '월요일하고 화요일에는 학교에 가요.', 'On Mondays and Tuesdays, I go to school.'),
        line('P', '수요일에는 집에서 요리해요.', 'On Wednesdays, I cook at home.'),
        line('P', '목요일에는 수업이 없어요.', "On Thursdays, I don't have class."),
        line('P', '금요일에는 친구를 만나요.', 'On Fridays, I meet a friend.'),
        line('P', '토요일에는 영화를 봐요.', 'On Saturdays, I watch a movie.'),
        line('P', '일요일에는 집에서 쉬어요.', 'On Sundays, I rest at home.'),
      ],
      questions: [
        { prompt: 'When does the writer meet a friend?', options: ['Friday', 'Saturday', 'Sunday'], answer: 0 },
        { prompt: 'What is true about Thursdays?', options: ['The writer cooks', 'The writer goes to school', 'The writer has no class'], answer: 2 },
      ],
    },
  ],
  soundRule: {
    ...meta,
    politeness: 'N',
    title: 'Tight sounds after ㄱ, ㄷ, and ㅂ',
    text: 'When a syllable ends in a ㄱ, ㄷ, or ㅂ sound, the next ㄱ, ㄷ, ㅂ, ㅅ, or ㅈ becomes tight: ㄲ, ㄸ, ㅃ, ㅆ, or ㅉ. '
      + 'Final ㅆ and ㅊ count as a ㄷ sound.',
    examples: [
      { written: '없다', sounds: '업따', english: 'to not exist, or to not have' },
      { written: '있다', sounds: '읻따', english: 'to exist, or to have' },
      { written: '몇 시', sounds: '멷 씨', english: 'what time' },
      { written: '학교', sounds: '학꾜', english: 'school' },
    ],
  },
};

export default u03;
