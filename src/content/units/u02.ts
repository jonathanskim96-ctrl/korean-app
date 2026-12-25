import type { Line, Politeness, Unit } from '../types';

const theme = 'Food';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u02: Unit = {
  id: 'u02',
  number: 2,
  theme,
  mainPattern: '을/를, and when people drop particles',
  pattern: {
    title: '을/를, and when people drop particles',
    text: '을/를 marks the thing you eat, drink, or buy. Use 을 after a consonant, and 를 after a vowel. '
      + 'In everyday talk, people often drop it, especially with friends: 나 물 마셔. '
      + 'Keep it when you want to sound careful or clear. '
      + 'For now, learn verb forms like 먹어요 and 마셔요 as they are. Unit 4 explains how they are made.',
    examples: [
      line('P', '저는 물을 마셔요.', 'I drink water.'),
      line('P', '제 친구는 커피를 마셔요.', 'My friend drinks coffee.'),
      line('C', '나 물 마셔.', "I'm drinking water."),
      line('C', '너 뭐 먹어?', 'What are you eating?'),
    ],
  },
  basic: {
    title: '"Not" with 안',
    text: 'For "not," put 안 right before the verb: 안 먹어요. '
      + 'A counting tip: before a counting word, such as 개 for things, 하나, 둘, 셋, and 넷 become 한, 두, 세, and 네. '
      + 'Native numbers, 1 to 10: 하나, 둘, 셋, 넷, 다섯, 여섯, 일곱, 여덟, 아홉, and 열.',
    examples: [
      line('P', '저는 고기를 안 먹어요.', "I don't eat meat."),
      line('C', '나 커피 안 마셔.', "I don't drink coffee."),
      line('P', '세 개 주세요.', 'Three, please.'),
      line('P', '우리는 네 명이에요.', 'There are four of us.'),
    ],
  },
  items: [
    {
      ...meta, id: 'u02-i01', lesson: 1, theme, kind: 'word', korean: '밥', politeness: 'N',
      cue: 'cooked rice (also means a meal)',
      accepted: [],
      example: example('P', '엄마, 밥 좀 주세요.', 'Mom, some rice, please.', [
        '엄마, 밥 주세요.', '밥 좀 주세요, 엄마.', '밥 주세요, 엄마.', '엄마, 저 밥 좀 주세요.', '엄마, 저 밥 주세요.',
        '엄마, 밥을 좀 주세요.', '엄마, 밥을 주세요.', '밥을 좀 주세요, 엄마.', '밥을 주세요, 엄마.',
      ]),
    },
    {
      ...meta, id: 'u02-i02', lesson: 1, theme, kind: 'word', korean: '먹다', politeness: 'N',
      cue: 'to eat (dictionary form)',
      accepted: [],
      notSameDayAs: ['u02-i06'],
      example: example('C', '나 지금 빵 먹어.', "I'm eating bread right now.", [
        '난 지금 빵 먹어.', '나는 지금 빵 먹어.', '지금 빵 먹어.', '나 지금 빵을 먹어.', '지금 나 빵 먹어.', '나 지금 빵 먹고 있어.', '난 지금 빵 먹고 있어.',
        '나는 지금 빵 먹고 있어.', '지금 빵 먹고 있어.', '나 지금 빵 먹는 중이야.', '지금 빵 먹는 중이야.', '나 지금 빵을 먹고 있어.', '나 지금 빵을 먹는 중이야.',
        '난 지금 빵 먹는 중이야.', '난 지금 빵을 먹어.', '난 지금 빵을 먹고 있어.', '난 지금 빵을 먹는 중이야.', '나는 지금 빵 먹는 중이야.', '나는 지금 빵을 먹어.',
        '나는 지금 빵을 먹고 있어.', '나는 지금 빵을 먹는 중이야.', '지금 빵을 먹어.', '지금 빵을 먹고 있어.', '지금 빵을 먹는 중이야.', '지금 나 빵 먹고 있어.',
        '지금 나 빵 먹는 중이야.', '지금 나 빵을 먹어.', '지금 나 빵을 먹고 있어.', '지금 나 빵을 먹는 중이야.',
      ]),
    },
    {
      ...meta, id: 'u02-i03', lesson: 1, theme, kind: 'phrase', korean: '저는 빵을 먹어요.', politeness: 'P',
      cue: 'To an aunt: "I eat bread." (include the particle 을)',
      accepted: ['전 빵을 먹어요.', '빵을 먹어요.'],
      wrongStyle: ['나는 빵을 먹어.', '난 빵을 먹어.', '빵을 먹어.'],
    },
    {
      ...meta, id: 'u02-i04', lesson: 1, theme, kind: 'word', korean: '하나', politeness: 'N',
      cue: 'one (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i08'],
      example: example('P', '하나 더 주세요.', 'One more, please.', ['하나만 더 주세요.', '한 개 더 주세요.', '한 개만 더 주세요.', '하나 더요.', '이거 하나 더 주세요.']),
    },
    {
      ...meta, id: 'u02-i17', lesson: 1, theme, kind: 'word', korean: '넷', politeness: 'N',
      cue: 'four (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i12'],
      example: example('P', '우리는 넷이에요.', 'There are four of us.', [
        '우리는 모두 넷이에요.', '우리는 네 명이에요.', '우리는 4명이에요.', '우리는 모두 네 명이에요.', '우리는 모두 4명이에요.', '우린 넷이에요.', '우린 모두 넷이에요.', '우린 네 명이에요.',
        '우린 4명이에요.', '우린 모두 네 명이에요.', '우린 모두 4명이에요.', '우리 넷이에요.', '우리 모두 넷이에요.', '우리 네 명이에요.', '우리 4명이에요.', '우리 모두 네 명이에요.',
        '우리 모두 4명이에요.', '저희는 넷이에요.', '저희는 모두 넷이에요.', '저희는 네 명이에요.', '저희는 4명이에요.', '저희는 모두 네 명이에요.', '저희는 모두 4명이에요.', '저흰 넷이에요.',
        '저흰 모두 넷이에요.', '저흰 네 명이에요.', '저흰 4명이에요.', '저흰 모두 네 명이에요.', '저흰 모두 4명이에요.', '저희 넷이에요.', '저희 모두 넷이에요.', '저희 네 명이에요.', '저희 4명이에요.',
        '저희 모두 네 명이에요.', '저희 모두 4명이에요.', '넷이에요.', '모두 넷이에요.', '네 명이에요.', '4명이에요.', '모두 네 명이에요.', '모두 4명이에요.',
      ]),
    },
    {
      ...meta, id: 'u02-i05', lesson: 2, theme, kind: 'word', korean: '물', politeness: 'N',
      cue: 'water',
      accepted: [],
      example: example('P', '물 좀 주세요.', 'Some water, please.', [
        '물 주세요.', '저 물 좀 주세요.', '여기 물 좀 주세요.', '물 한 잔 주세요.', '저 물 주세요.', '여기 물 주세요.',
        '여기 물을 좀 주세요.', '여기 물을 주세요.', '물을 좀 주세요.', '물을 주세요.',
      ]),
    },
    {
      ...meta, id: 'u02-i06', lesson: 2, theme, kind: 'word', korean: '마시다', politeness: 'N',
      cue: 'to drink (dictionary form)',
      accepted: [],
      notSameDayAs: ['u02-i02'],
      example: example('P', '저는 매일 커피를 마셔요.', 'I drink coffee every day.', [
        '전 매일 커피를 마셔요.', '저는 커피를 매일 마셔요.', '전 커피를 매일 마셔요.', '저는 매일 커피 마셔요.', '전 매일 커피 마셔요.', '매일 커피를 마셔요.',
        '매일 커피 마셔요.', '저 매일 커피 마셔요.', '저는 커피 매일 마셔요.', '전 커피 매일 마셔요.', '저 매일 커피를 마셔요.',
        '저 커피 매일 마셔요.', '커피를 매일 마셔요.', '커피 매일 마셔요.',
      ]),
    },
    {
      ...meta, id: 'u02-i07', lesson: 2, theme, kind: 'phrase', korean: '나 술 안 마셔.', politeness: 'C',
      cue: 'To a friend: "I don\'t drink alcohol."',
      accepted: [
        '난 술 안 마셔.', '나는 술 안 마셔.', '술 안 마셔.', '난 술을 안 마셔.', '나는 술을 안 마셔.', '나 술을 안 마셔.', '난 술은 안 마셔.',
        '나는 술은 안 마셔.', '나 술은 안 마셔.', '술은 안 마셔.', '나는 술을 마시지 않아.', '난 술을 마시지 않아.', '나 술 마시지 않아.', '나 술을 마시지 않아.',
        '나 술은 마시지 않아.', '난 술 마시지 않아.', '난 술은 마시지 않아.', '나는 술 마시지 않아.', '나는 술은 마시지 않아.', '술 마시지 않아.', '술을 안 마셔.',
        '술을 마시지 않아.', '술은 마시지 않아.',
      ],
      wrongStyle: ['저 술 안 마셔요.', '저는 술을 안 마셔요.', '술 안 마셔요.'],
    },
    {
      ...meta, id: 'u02-i08', lesson: 2, theme, kind: 'word', korean: '둘', politeness: 'N',
      cue: 'two (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i04', 'u02-i12'],
      example: example('P', '둘 다 맛있어요.', 'Both are delicious.', ['두 개 다 맛있어요.', '둘 다 맛있네요.', '둘 모두 맛있어요.', '두 개 다 맛있네요.']),
    },
    {
      ...meta, id: 'u02-i18', lesson: 2, theme, kind: 'word', korean: '뭐', politeness: 'N',
      cue: 'what (on its own, as in "What is it?")',
      accepted: ['무엇'],
      example: example('P', '지금 뭐 마셔요?', 'What are you drinking now?', ['지금 뭐 마시고 있어요?', '지금 뭐 마시는 중이에요?', '지금 뭘 마셔요?', '지금 뭘 마시고 있어요?', '지금 뭘 마시는 중이에요?', '뭐 마시고 있어요?', '뭐 마셔요?']),
    },
    {
      ...meta, id: 'u02-i09', lesson: 3, theme, kind: 'word', korean: '맛있다', politeness: 'N',
      cue: 'to be tasty (dictionary form)',
      accepted: [],
      notSameDayAs: ['u02-i13'],
      example: example('C', '이 빵 진짜 맛있어.', 'This bread is really good.', [
        '이 빵 정말 맛있어.', '이 빵 너무 맛있어.', '이 빵 엄청 맛있어.', '이 빵은 진짜 맛있어.', '이 빵은 정말 맛있어.', '이 빵이 진짜 맛있어.',
        '이 빵 진짜 맛있다.', '이 빵 정말 맛있다.', '이 빵 진짜 맛있네.', '이 빵 정말 맛있네.', '이 빵 너무 맛있다.', '이 빵 너무 맛있네.', '이 빵 엄청 맛있다.',
        '이 빵 엄청 맛있네.', '이 빵 되게 맛있어.', '이 빵 되게 맛있다.', '이 빵 되게 맛있네.', '이 빵은 진짜 맛있다.', '이 빵은 진짜 맛있네.',
        '이 빵은 정말 맛있다.', '이 빵은 정말 맛있네.', '이 빵은 너무 맛있어.', '이 빵은 너무 맛있다.', '이 빵은 너무 맛있네.', '이 빵은 엄청 맛있어.',
        '이 빵은 엄청 맛있다.', '이 빵은 엄청 맛있네.', '이 빵은 되게 맛있어.', '이 빵은 되게 맛있다.', '이 빵은 되게 맛있네.',
      ]),
    },
    {
      ...meta, id: 'u02-i10', lesson: 3, theme, kind: 'phrase', korean: '이거 안 매워.', politeness: 'C',
      cue: 'To a friend, about a dish: "This isn\'t spicy."',
      accepted: [
        '이건 안 매워.', '이거는 안 매워.', '안 매워.', '이거 맵지 않아.', '이건 맵지 않아.', '이 음식은 안 매워.', '이 음식 안 매워.', '이거는 맵지 않아.',
        '이 음식은 맵지 않아.', '이 음식 맵지 않아.', '맵지 않아.',
      ],
      wrongStyle: ['이거 안 매워요.', '이건 안 매워요.', '안 매워요.'],
    },
    {
      ...meta, id: 'u02-i11', lesson: 3, theme, kind: 'phrase', korean: '김밥 두 줄 주세요.', politeness: 'P',
      cue: 'To a restaurant worker: "Two rolls of gimbap, please."',
      accepted: [
        '김밥 2줄 주세요.', '김밥을 두 줄 주세요.', '김밥 두 줄만 주세요.', '김밥 두 줄이요.', '김밥 두 줄 부탁해요.', '김밥 두 줄 부탁드려요.',
        '여기 김밥 두 줄 주세요.', '여기요, 김밥 두 줄 주세요.', '저 김밥 두 줄 주세요.', '김밥 2줄 부탁해요.', '김밥 2줄 부탁드려요.', '김밥을 두 줄 부탁해요.',
        '김밥을 두 줄 부탁드려요.', '김밥을 2줄 주세요.', '김밥을 2줄 부탁해요.', '김밥을 2줄 부탁드려요.', '김밥 2줄만 주세요.', '김밥을 두 줄만 주세요.',
        '김밥을 2줄만 주세요.', '김밥 2줄이요.', '여기 김밥 2줄 주세요.', '여기 김밥을 두 줄 주세요.', '여기 김밥을 2줄 주세요.', '여기요, 김밥 2줄 주세요.',
        '여기요, 김밥을 두 줄 주세요.', '여기요, 김밥을 2줄 주세요.', '저 김밥 2줄 주세요.',
      ],
      wrongStyle: ['김밥 두 줄 줘.'],
    },
    {
      ...meta, id: 'u02-i12', lesson: 3, theme, kind: 'word', korean: '셋', politeness: 'N',
      cue: 'three (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i08'],
      example: example('P', '우리 셋이 같이 먹어요.', 'The three of us eat together.', [
        '우리 셋이서 같이 먹어요.', '저희 셋이 같이 먹어요.', '저희 셋이서 같이 먹어요.', '셋이 같이 먹어요.', '셋이서 같이 먹어요.', '우리는 셋이 같이 먹어요.',
        '우리는 셋이서 같이 먹어요.', '우리 셋은 같이 먹어요.', '우리 셋이 함께 먹어요.', '우리 셋이서 함께 먹어요.', '저희 셋이 함께 먹어요.', '저희 셋이서 함께 먹어요.',
        '셋이 함께 먹어요.', '셋이서 함께 먹어요.', '우리는 셋이 함께 먹어요.', '우리는 셋이서 함께 먹어요.', '우리 셋은 함께 먹어요.', '우리 세 명이 같이 먹어요.',
        '우리 세 명이 함께 먹어요.', '저희 세 명이 같이 먹어요.', '저희 세 명이 함께 먹어요.',
      ]),
    },
    {
      ...meta, id: 'u02-i19', lesson: 3, theme, kind: 'word', korean: '여덟', politeness: 'N',
      cue: 'eight (native, for counting)',
      accepted: [],
      notSameDayAs: ['u02-i16'],
      example: example('P', '만두 여덟 개 주세요.', 'Eight dumplings, please.', [
        '만두 여덟 개 부탁해요.', '만두 여덟 개 부탁드려요.', '만두 8개 주세요.', '만두 8개 부탁해요.', '만두 8개 부탁드려요.', '만두 여덟 개만 주세요.', '만두 여덟 개만 부탁해요.',
        '만두 여덟 개만 부탁드려요.', '만두 8개만 주세요.', '만두 8개만 부탁해요.', '만두 8개만 부탁드려요.', '만두를 여덟 개 주세요.', '만두를 여덟 개 부탁해요.', '만두를 여덟 개 부탁드려요.',
        '만두를 8개 주세요.', '만두를 8개 부탁해요.', '만두를 8개 부탁드려요.', '만두를 여덟 개만 주세요.', '만두를 여덟 개만 부탁해요.', '만두를 여덟 개만 부탁드려요.', '만두를 8개만 주세요.',
        '만두를 8개만 부탁해요.', '만두를 8개만 부탁드려요.', '만두 여덟 개요.', '만두 8개요.',
      ]),
    },
    {
      ...meta, id: 'u02-i13', lesson: 4, theme, kind: 'word', korean: '맛없다', politeness: 'N',
      cue: 'to taste bad (dictionary form)',
      accepted: [],
      notSameDayAs: ['u02-i09'],
      example: example('C', '이거 좀 맛없어.', 'This tastes kind of bad.', [
        '이건 좀 맛없어.', '이거 좀 맛없다.', '이건 좀 맛없다.', '이거 좀 맛이 없어.', '이건 좀 맛이 없어.', '이거 맛이 좀 없어.', '이거 맛이 별로야.',
        '이건 맛이 별로야.', '이거 좀 맛없네.', '이건 좀 맛없네.', '이건 맛이 좀 없어.',
      ]),
    },
    {
      ...meta, id: 'u02-i14', lesson: 4, theme, kind: 'word', korean: '과일', politeness: 'N',
      cue: 'fruit',
      accepted: [],
      example: example('P', '저는 과일을 좋아해요.', 'I like fruit.', [
        '전 과일을 좋아해요.', '저는 과일 좋아해요.', '전 과일 좋아해요.', '저 과일 좋아해요.', '과일을 좋아해요.', '과일 좋아해요.', '저는 과일이 좋아요.',
        '전 과일이 좋아요.', '과일이 좋아요.',
      ]),
    },
    {
      ...meta, id: 'u02-i15', lesson: 4, theme, kind: 'phrase', korean: '제 친구는 고기를 안 먹어요.', politeness: 'P',
      cue: 'To an aunt: "My friend doesn\'t eat meat." (include the particle 를)',
      accepted: [
        '제 친구가 고기를 안 먹어요.', '제 친구 고기를 안 먹어요.', '친구는 고기를 안 먹어요.', '친구가 고기를 안 먹어요.', '제 친구는 고기를 먹지 않아요.', '친구는 고기를 먹지 않아요.',
        '제 친구가 고기를 먹지 않아요.', '친구가 고기를 먹지 않아요.',
      ],
      wrongStyle: ['내 친구는 고기를 안 먹어.', '내 친구는 고기 안 먹어.', '친구는 고기를 안 먹어.'],
    },
    {
      ...meta, id: 'u02-i16', lesson: 4, theme, kind: 'word', korean: '열', politeness: 'N',
      cue: 'ten (native, for counting)',
      accepted: [],
      example: example('P', '열 개 주세요.', 'Ten, please. (ordering things)', [
        '10개 주세요.', '열 개요.', '열 개만 주세요.', '이거 열 개 주세요.', '열 개 부탁해요.', '열 개 부탁드려요.', '10개 부탁해요.', '10개 부탁드려요.',
        '이거 열 개 부탁해요.', '이거 열 개 부탁드려요.', '이거 10개 주세요.', '이거 10개 부탁해요.', '이거 10개 부탁드려요.', '10개요.', '10개만 주세요.',
      ]),
    },
    {
      ...meta, id: 'u02-i20', lesson: 4, theme, kind: 'word', korean: '다섯', politeness: 'N',
      cue: 'five (native, for counting)',
      accepted: [],
      example: example('P', '빵 다섯 개 주세요.', 'Five pieces of bread, please.', [
        '빵 다섯 개 부탁해요.', '빵 다섯 개 부탁드려요.', '빵 5개 주세요.', '빵 5개 부탁해요.', '빵 5개 부탁드려요.', '빵 다섯 개만 주세요.', '빵 다섯 개만 부탁해요.', '빵 다섯 개만 부탁드려요.',
        '빵 5개만 주세요.', '빵 5개만 부탁해요.', '빵 5개만 부탁드려요.', '빵을 다섯 개 주세요.', '빵을 다섯 개 부탁해요.', '빵을 다섯 개 부탁드려요.', '빵을 5개 주세요.', '빵을 5개 부탁해요.',
        '빵을 5개 부탁드려요.', '빵을 다섯 개만 주세요.', '빵을 다섯 개만 부탁해요.', '빵을 다섯 개만 부탁드려요.', '빵을 5개만 주세요.', '빵을 5개만 부탁해요.', '빵을 5개만 부탁드려요.', '빵 다섯 개요.',
        '빵 5개요.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Bread or rice?',
      lines: [
        said('A', 'P', '아침은 뭐 먹어요?', 'What do you eat for breakfast?'),
        said('B', 'P', '저는 매일 빵을 먹어요.', 'I eat bread every day.'),
        said('A', 'P', '빵 하나만 먹어요?', 'You eat just one piece of bread?'),
        said('B', 'P', '네, 하나만 먹어요. 커피도 마셔요.', 'Yes, just one. I drink coffee too.'),
        said('A', 'P', '저는 빵을 안 먹어요. 밥이 더 좋아요.', "I don't eat bread. I like rice better."),
      ],
      questions: [
        { prompt: 'How much bread does B eat for breakfast?', options: ['One piece', 'Two pieces', 'None'], answer: 0 },
        { prompt: 'What does A like better?', options: ['Bread', 'Coffee', 'Rice'], answer: 2 },
      ],
    },
    {
      lesson: 2,
      title: 'Ordering drinks',
      lines: [
        said('A', 'C', '나는 맥주. 너는?', 'Beer for me. You?'),
        said('B', 'C', '나 술 안 마셔. 나는 콜라!', "I don't drink alcohol. Cola for me!"),
        said('A', 'P', '여기요! 맥주 한 잔, 콜라 한 잔 주세요.', 'Excuse me! One beer and one cola, please.'),
        said('직원', 'P', '네, 맥주 하나, 콜라 하나요.', 'OK, one beer and one cola.'),
        said('A', 'P', '물도 두 잔 주세요.', 'Two glasses of water too, please.'),
        said('직원', 'P', '네, 감사합니다.', 'Sure, thank you.'),
      ],
      questions: [
        { prompt: 'Why does B order cola?', options: ["B doesn't like water", "B doesn't drink alcohol", 'The beer is gone'], answer: 1 },
        { prompt: 'How many glasses of water does A ask for?', options: ['One', 'Two', 'Three'], answer: 1 },
      ],
    },
    {
      lesson: 3,
      title: 'The last piece of chicken',
      lines: [
        said('A', 'C', '치킨은 다섯 개야. 우리는 넷이야.', 'There are five pieces of chicken. There are four of us.'),
        said('B', 'C', '이거 매워?', 'Is this spicy?'),
        said('A', 'C', '아니, 안 매워. 진짜 맛있어.', "No, it isn't. It's really good."),
        said('B', 'C', '그럼 하나씩! 남은 하나는?', 'One each, then! What about the one left over?'),
        said('A', 'C', '그건 내 거야! 나 치킨 진짜 좋아해.', 'That one is mine! I really like chicken.'),
      ],
      questions: [
        { prompt: 'How many people are there?', options: ['Four', 'Five', 'Three'], answer: 0 },
        {
          prompt: 'What does A say about the chicken?',
          options: ["It's spicy, but good", "It isn't spicy, but it's bad", "It isn't spicy, and it's good"],
          answer: 2,
        },
      ],
    },
    {
      lesson: 4,
      title: 'Counting dumplings',
      lines: [
        said('A', 'P', '만두가 몇 개예요?', 'How many dumplings are there?'),
        said('B', 'P', '여섯, 일곱, 여덟. 여덟 개예요.', 'Six, seven, eight. There are eight.'),
        said('A', 'P', '고기만두예요? 저는 고기를 안 먹어요.', "Are they meat dumplings? I don't eat meat."),
        said('B', 'H', '네, 고기만두예요. 그럼 과일 드세요.', 'Yes, they are. Have some fruit, then.'),
        said('A', 'P', '만두 여덟 개 다 먹어요?', 'Are you eating all eight dumplings?'),
        said('B', 'P', '네, 저는 열 개도 먹어요!', 'Yes, I can even eat ten!'),
      ],
      questions: [
        { prompt: "Why doesn't A eat the dumplings?", options: ['They taste bad', 'They have meat in them', 'They are too spicy'], answer: 1 },
        { prompt: 'How many dumplings are there?', options: ['Eight', 'Nine', 'Ten'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'A big gimbap order',
      lines: [
        said('A', 'P', '우리 몇 명이에요?', 'How many of us are there?'),
        said('B', 'P', '열 명이에요. 김밥 열 줄 시킬까요?', 'Ten. Should we order ten rolls of gimbap? (-(으)ㄹ까요 asks "shall we?" or "should we?")'),
        said('A', 'P', '네. 다들 고기 먹어요?', 'Yes. Does everyone eat meat?'),
        said('B', 'P', '저는 고기를 안 먹어요.', "I don't eat meat."),
        said('A', 'P', '여기요! 불고기김밥 아홉 줄 주세요.', 'Excuse me! Nine rolls of bulgogi gimbap, please.'),
        said('B', 'P', '저는 야채김밥 한 줄 주세요.', 'One roll of vegetable gimbap for me, please.'),
      ],
      questions: [
        { prompt: 'How many people are in the group?', options: ['Eight', 'Nine', 'Ten'], answer: 2 },
        {
          prompt: 'Why does B order a different kind of gimbap?',
          options: ["B doesn't eat meat", 'The bulgogi gimbap is spicy', 'There are only nine rolls'],
          answer: 0,
        },
      ],
    },
  ],
  soundRule: null,
};

export default u02;
