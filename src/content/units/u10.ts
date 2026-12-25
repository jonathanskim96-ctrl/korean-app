import type { Level, Line, Politeness, Unit } from '../types';

const theme = 'Making plans';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string, level: Level = 1): Line =>
  ({ ...meta, level, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string, level: Level = 1) =>
  ({ ...line(politeness, korean, english, level), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });
/** Every combination of the slots, in order, without the main answer. An empty string skips a slot. */
const mix = (main: string, ...slots: string[][]): string[] => slots
  .reduce((starts, slot) => starts.flatMap((s) => slot.map((w) => `${s} ${w}`.trim())), [''])
  .filter((s) => s !== main);

const u10: Unit = {
  id: 'u10',
  number: 10,
  theme,
  mainPattern: "Setting up what you'll say: -는데",
  pattern: {
    title: "Setting up what you'll say: -는데",
    text: '-는데 gives the background first. Your question, offer, or "but" comes next. '
      + 'Verbs, 있다, and 없다 take -는데: 가는데, 있는데, 맛있는데. '
      + 'Adjectives take -ㄴ데 after a vowel (예쁜데), and -은데 after a consonant (작은데). '
      + 'Some change shape, such as 매운데. '
      + 'Nouns take 인데. The past always takes -는데: 갔는데. '
      + 'For plans, 갈 거예요 becomes 갈 건데.',
    examples: [
      line('C', '나 지금 마트 가는데 뭐 필요해?', "I'm going to the store now. Do you need anything?", 2),
      line('P', '이 식당은 작은데 음식이 맛있어요.', 'This restaurant is small, but the food is good.', 2),
      line('C', '오늘 내 생일인데 같이 저녁 먹을래?', "It's my birthday today. Want to have dinner together?", 2),
      line('P', '백화점에 갔는데 문을 닫았어요.', 'I went to the department store, but it was closed.', 2),
    ],
  },
  basic: {
    title: 'Future plans',
    text: 'For plans, use -ㄹ 거예요 after a vowel (갈 거예요), and -을 거예요 after a consonant (먹을 거예요). '
      + 'If the verb already ends in ㄹ, just add 거예요: 놀 거예요. '
      + 'With friends, say 거야. For "not," put 안 before the verb. '
      + 'With an action made of a noun plus 하다, 안 goes in the middle, as in 요리 안 할 거예요. '
      + 'To promise or offer something, use -(으)ㄹ게요 instead: 제가 할게요.',
    examples: [
      line('P', '저는 내일 영화를 볼 거예요.', "I'm going to watch a movie tomorrow."),
      line('C', '나 오늘은 집에서 저녁 먹을 거야.', "I'm going to eat dinner at home today."),
      line('P', '이번 주말에는 요리 안 할 거예요.', "I'm not going to cook this weekend."),
    ],
  },
  items: [
    {
      ...meta, id: 'u10-i01', lesson: 1, theme, kind: 'word', korean: '취미', politeness: 'N',
      cue: 'hobby',
      accepted: [],
      example: example('P', '취미가 뭐예요?', "What's your hobby?",
        mix('취미가 뭐예요?', ['취미가', '취미는', '취미', '혹시 취미가'], ['뭐예요?', '뭔가요?', '어떻게 돼요?', '어떻게 되세요?'])),
    },
    {
      ...meta, id: 'u10-i02', lesson: 1, theme, kind: 'word', korean: '등산', politeness: 'N',
      cue: 'hiking (up a mountain)',
      accepted: [],
      example: example('H', '아버지는 매주 등산 가세요.', 'My father goes hiking every week.',
        mix('아버지는 매주 등산 가세요.', ['아버지는', '저희 아버지는', '우리 아버지는', '제 아버지는', '아빠는', '저희 아빠는', '우리 아빠는', '아버지께서는'], ['매주'],
          ['등산 가세요.', '등산을 가세요.', '등산하세요.', '등산을 하세요.', '등산하러 가세요.', '등산 다니세요.'])),
    },
    {
      ...meta, id: 'u10-i03', lesson: 1, theme, kind: 'phrase', korean: '주말에 뭐 할 거야?', politeness: 'C',
      cue: 'To her: "What are you going to do this weekend?" (use 거야)',
      accepted: mix('주말에 뭐 할 거야?', ['', '너', '넌', '너는'],
        ['주말에', '이번 주말에', '이번 주말', '주말에는', '이번 주말에는', '주말엔', '이번 주말엔'], ['뭐 할 거야?', '뭘 할 거야?']),
      wrongStyle: ['주말에 뭐 할 거예요?', '이번 주말에 뭐 할 거예요?', '주말에 뭐 하실 거예요?'],
      notSameDayAs: ['u10-i07'],
    },
    {
      ...meta, level: 2, id: 'u10-i04', lesson: 1, theme, kind: 'phrase', korean: '내일 시간 있는데 같이 놀래?', politeness: 'C',
      cue: 'To a friend: "I\'m free tomorrow. Want to hang out?" (use -는데 and -래)',
      accepted: mix('내일 시간 있는데 같이 놀래?', ['내일', '나 내일', '난 내일', '나는 내일', '내일 나'],
        ['시간 있는데', '시간이 있는데', '시간 되는데', '시간이 되는데'], ['같이 놀래?', '우리 같이 놀래?', '나랑 놀래?', '나랑 같이 놀래?', '놀래?']),
      wrongStyle: ['내일 시간 있는데 같이 놀래요?', '저 내일 시간 있는데 같이 놀래요?'],
    },
    {
      ...meta, id: 'u10-i17', lesson: 1, theme, kind: 'word', korean: '언제', politeness: 'N',
      cue: 'when (in a question)',
      accepted: [],
      notSameDayAs: ['u09-i17'],
      example: example('P', '여행은 언제 가요?', 'When are you going on your trip?', [
        '여행은 언제 갈 거예요?', '여행은 언제 가세요?', '여행은 언제 가나요?', '여행 언제 가요?', '여행 언제 갈 거예요?', '여행 언제 가세요?', '여행 언제 가나요?', '여행을 언제 가요?',
        '여행을 언제 갈 거예요?', '여행을 언제 가세요?', '여행을 언제 가나요?', '언제 여행 가요?', '언제 여행 갈 거예요?', '언제 여행 가세요?', '언제 여행을 가요?', '언제 여행을 갈 거예요?',
        '언제 여행을 가세요?',
      ]),
    },
    {
      ...meta, id: 'u10-i05', lesson: 2, theme, kind: 'word', korean: '약속', politeness: 'N',
      cue: 'plans with someone, or an appointment (also means a promise)',
      accepted: [],
      example: example('C', '친구랑 약속을 잡았어.', 'I made plans with a friend.',
        mix('친구랑 약속을 잡았어.', ['', '나', '난', '나는'], ['친구랑', '친구하고', '친구와'], ['약속을 잡았어.', '약속 잡았어.'])),
    },
    {
      ...meta, level: 2, id: 'u10-i06', lesson: 2, theme, kind: 'word', korean: '초대하다', politeness: 'N',
      cue: 'to invite (dictionary form)',
      accepted: [],
      notSameDayAs: ['u10-i14'],
      example: example('P', '친구를 집에 초대했어요.', 'I invited a friend to my place.',
        mix('친구를 집에 초대했어요.', ['', '저는', '전'], [
          '친구를 집에', '친구를 저희 집에', '친구를 우리 집에', '친구를 제 집에',
          '집에 친구를', '저희 집에 친구를', '우리 집에 친구를', '제 집에 친구를',
        ], ['초대했어요.'])),
    },
    {
      ...meta, id: 'u10-i07', lesson: 2, theme, kind: 'phrase', korean: '저는 내일 친구를 만날 거예요.', politeness: 'P',
      cue: 'To an aunt: "I\'m going to meet a friend tomorrow." (use 거예요)',
      accepted: mix('저는 내일 친구를 만날 거예요.', ['저는 내일', '전 내일', '저 내일', '내일', '내일은', '내일 저는'],
        ['친구를', '친구', '제 친구를', '친구랑'], ['만날 거예요.']),
      wrongStyle: ['나는 내일 친구를 만날 거야.', '나 내일 친구 만날 거야.', '내일 친구 만날 거야.'],
      notSameDayAs: ['u10-i03'],
    },
    {
      ...meta, level: 2, id: 'u10-i08', lesson: 2, theme, kind: 'phrase', korean: '예쁜데 좀 비싸.', politeness: 'C',
      cue: 'To a friend, about a bag: "It\'s pretty, but a bit expensive." (use -ㄴ데)',
      accepted: mix('예쁜데 좀 비싸.', ['', '이거', '이건', '이 가방', '이 가방은', '가방은', '가방이', '이 가방이'], ['예쁜데', '예쁘긴 한데', '이쁜데'],
        ['좀 비싸.', '조금 비싸.', '약간 비싸.', '좀 비싸다.', '좀 비싸네.']),
      wrongStyle: ['예쁜데 좀 비싸요.', '예쁜데 조금 비싸요.'],
    },
    {
      ...meta, id: 'u10-i18', lesson: 2, theme, kind: 'word', korean: '내일', politeness: 'N',
      cue: 'tomorrow',
      accepted: [],
      notSameDayAs: ['u05-i03', 'u06-i19'],
      example: example('P', '내일은 집에서 쉴 거예요.', 'I\'m going to rest at home tomorrow.', [
        '저는 내일은 집에서 쉴 거예요.', '저는 내일 집에서 쉴 거예요.', '전 내일은 집에서 쉴 거예요.', '전 내일 집에서 쉴 거예요.', '저 내일은 집에서 쉴 거예요.', '저 내일 집에서 쉴 거예요.',
        '내일 집에서 쉴 거예요.', '내일 저는 집에서 쉴 거예요.', '내일 전 집에서 쉴 거예요.',
      ]),
    },
    {
      ...meta, id: 'u10-i09', lesson: 3, theme, kind: 'word', korean: '여행', politeness: 'N',
      cue: 'trip, or travel',
      accepted: [],
      example: example('P', '가족하고 여행 가고 싶어요.', 'I want to go on a trip with my family.',
        mix('가족하고 여행 가고 싶어요.', ['', '저는', '전'],
          ['가족하고', '가족이랑', '가족과', '가족들하고', '가족들이랑', '가족들과', '가족하고 같이', '가족이랑 같이', '가족과 함께',
            '제 가족하고', '제 가족이랑', '제 가족과', '우리 가족하고', '우리 가족이랑', '우리 가족과', '저희 가족하고', '저희 가족이랑', '저희 가족과'],
          ['여행 가고 싶어요.', '여행을 가고 싶어요.', '여행하고 싶어요.', '여행을 하고 싶어요.'])),
    },
    {
      ...meta, id: 'u10-i10', lesson: 3, theme, kind: 'word', korean: '표', politeness: 'N',
      cue: 'ticket (for a movie, or a train)',
      accepted: ['티켓'],
      example: example('C', '영화 표 샀어?', 'Did you buy the movie tickets?', mix('영화 표 샀어?', ['', '너'],
        ['영화 표', '영화 표를', '영화 표는', '영화 티켓', '영화 티켓을', '영화 티켓은'], ['샀어?', '예매했어?', '끊었어?'])),
    },
    {
      ...meta, level: 2, id: 'u10-i11', lesson: 3, theme, kind: 'phrase', korean: '표가 두 장 있는데 같이 갈래요?', politeness: 'P',
      cue: 'To a coworker your age: "I have two tickets. Want to go together?" (use -는데 and -래요)',
      accepted: [...mix('표가 두 장 있는데 같이 갈래요?', [
        '표가 두 장', '표가 2장', '표 두 장', '표 2장', '표 두 장이', '표 2장이',
        '티켓이 두 장', '티켓이 2장', '티켓 두 장', '티켓 2장', '티켓 두 장이', '티켓 2장이',
        '저 표 두 장', '저 표 2장', '저 티켓 두 장', '저 티켓 2장',
        '저한테 표가 두 장', '저한테 표가 2장', '저한테 표 두 장이', '저한테 표 2장이',
        '저한테 티켓이 두 장', '저한테 티켓이 2장', '저한테 티켓 두 장이', '저한테 티켓 2장이',
      ], ['있는데'], ['같이 갈래요?', '함께 갈래요?', '저랑 갈래요?', '저랑 같이 갈래요?', '같이 가실래요?']),
      ...mix('', ['저는', '제가'], ['표가', '표', '티켓이', '티켓'], ['두 장', '2장'], ['있는데'],
        ['같이 갈래요?', '함께 갈래요?', '저랑 갈래요?', '저랑 같이 갈래요?', '같이 가실래요?'])],
      wrongStyle: ['표가 두 장 있는데 같이 갈래?', '나 표 두 장 있는데 같이 갈래?', '표 두 장 있는데 같이 갈래?'],
    },
    {
      ...meta, id: 'u10-i12', lesson: 3, theme, kind: 'phrase', korean: '이번 주말에는 집에서 쉴 거야.', politeness: 'C',
      cue: 'To her: "I\'m going to rest at home this weekend." (use 거야)',
      accepted: mix('이번 주말에는 집에서 쉴 거야.', ['', '나', '난', '나는'],
        ['이번 주말에는', '이번 주말엔', '이번 주말에', '이번 주말은', '주말에는', '주말엔', '주말에'], ['집에서', '그냥 집에서'], ['쉴 거야.']),
      wrongStyle: ['이번 주말에는 집에서 쉴 거예요.', '저는 이번 주말에 집에서 쉴 거예요.', '이번 주말에 집에서 쉴 거예요.'],
    },
    {
      ...meta, id: 'u10-i19', lesson: 3, theme, kind: 'word', korean: '만나다', politeness: 'N',
      cue: 'to meet (dictionary form)',
      accepted: [],
      example: example('P', '우리 일곱 시에 만나요.', 'Let\'s meet at seven. (The same words can also mean "We\'re meeting at seven.")', ['우리 일곱 시에 봐요.', '우리 7시에 만나요.', '우리 7시에 봐요.', '일곱 시에 만나요.', '일곱 시에 봐요.', '7시에 만나요.', '7시에 봐요.']),
    },
    {
      ...meta, level: 2, id: 'u10-i13', lesson: 4, theme, kind: 'word', korean: '준비하다', politeness: 'N',
      cue: 'to prepare (dictionary form)',
      accepted: [],
      example: example('C', '저녁은 내가 준비했어.', 'I got dinner ready.', [
        '저녁 내가 준비했어.', '저녁을 내가 준비했어.', '내가 저녁을 준비했어.', '내가 저녁 준비했어.', '나 저녁 준비했어.', '나 저녁을 준비했어.',
        '난 저녁을 준비했어.', '난 저녁 준비했어.', '나는 저녁을 준비했어.', '나는 저녁 준비했어.', '저녁을 준비했어.', '저녁 준비했어.',
        '저녁 식사는 내가 준비했어.', '내가 저녁 식사를 준비했어.', '저녁 준비 다 했어.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u10-i14', lesson: 4, theme, kind: 'word', korean: '취소하다', politeness: 'N',
      cue: 'to cancel (dictionary form)',
      accepted: [],
      notSameDayAs: ['u10-i06'],
      example: example('P', '약속을 취소했어요.', 'I canceled my plans.', [
        ...mix('약속을 취소했어요.', ['', '저는', '전', '제가'], ['약속을', '약속', '계획을', '계획'], ['취소했어요.']), '저 약속 취소했어요.', '제 약속을 취소했어요.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u10-i15', lesson: 4, theme, kind: 'phrase', korean: '죄송한데 내일은 시간이 없어요.', politeness: 'P',
      cue: 'To an aunt: "I\'m sorry, but I don\'t have time tomorrow." (use -ㄴ데)',
      accepted: mix('죄송한데 내일은 시간이 없어요.', ['죄송한데', '죄송한데요'],
        ['내일은', '내일', '저 내일은', '저 내일', '저는 내일', '전 내일', '저는 내일은', '전 내일은', '제가 내일은', '제가 내일'],
        ['시간이 없어요.', '시간 없어요.', '시간이 안 돼요.', '시간 안 돼요.', '시간이 안 될 것 같아요.', '시간이 없을 것 같아요.']),
      wrongStyle: ['미안한데 내일은 시간이 없어.', '미안한데 내일 시간 없어.', '미안한데 나 내일은 시간이 없어.'],
    },
    {
      ...meta, level: 2, id: 'u10-i16', lesson: 4, theme, kind: 'phrase', korean: '내일 등산 갈 건데 너도 갈래?', politeness: 'C',
      cue: 'To a friend: "I\'m going hiking tomorrow. Want to come too?" (use 건데 and -래)',
      accepted: mix('내일 등산 갈 건데 너도 갈래?', ['내일', '나 내일', '난 내일', '나는 내일'],
        ['등산 갈 건데', '등산을 갈 건데', '등산하러 갈 건데', '등산할 건데'],
        ['너도 갈래?', '너도 같이 갈래?', '같이 갈래?', '너도 올래?', '나랑 같이 갈래?']),
      wrongStyle: ['내일 등산 갈 건데 같이 갈래요?', '저 내일 등산 갈 건데 같이 갈래요?', '내일 등산 갈 건데 같이 가실래요?'],
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Hiking or baking?',
      lines: [
        said('A', 'C', '너는 취미가 뭐야?', "What's your hobby?"),
        said('B', 'C', '나는 등산 좋아해. 거의 매주 가.', 'I like hiking. I go almost every week.'),
        said('A', 'C', '진짜? 그럼 이번 주말에도 갈 거야?', 'Really? So are you going this weekend too?'),
        said('B', 'C', '아니, 이번 주말에는 쉴 거야. 너는 취미가 뭐야?', "No, I'm going to rest this weekend. What's your hobby?"),
        said('A', 'C', '나는 요리가 취미야. 빵도 자주 만들어.', 'My hobby is cooking. I often make bread too.'),
        said('B', 'C', '와, 나 빵 진짜 좋아하는데!', 'Wow, I really love bread!', 2),
        said('A', 'C', '그래? 나 내일 시간 있는데 우리 집에 놀러 올래?', "Yeah? I'm free tomorrow. Want to come over to my place?", 2),
        said('B', 'C', '좋아! 커피는 내가 사 갈게.', "Sure! I'll bring the coffee."),
      ],
      questions: [
        { prompt: 'What does B do almost every week?', options: ['Bake bread', 'Go hiking', 'Rest at home'], answer: 1 },
        { prompt: 'What will B bring tomorrow?', options: ['Coffee', 'Bread', 'Fruit'], answer: 0 },
      ],
    },
    {
      lesson: 2,
      title: 'When are you free?',
      lines: [
        said('A', 'C', '토요일에 시간 있어? 같이 저녁 먹을래?', 'Are you free on Saturday? Want to have dinner together?', 2),
        said('B', 'C', '토요일은 약속이 있는데, 일요일은 어때?', 'I have plans on Saturday. How about Sunday?', 2),
        said('A', 'C', '일요일 좋아. 토요일에는 뭐 할 거야?', 'Sunday is good. What are you going to do on Saturday?'),
        said('B', 'C', '친구 생일이야. 친구가 집에 초대했어.', "It's my friend's birthday. They invited me over."),
        said('A', 'C', '아, 그래? 선물은 샀어?', 'Oh, really? Did you buy a present?'),
        said('B', 'C', '아니, 아직. 예쁜 가방을 봤는데 좀 비싸.', 'No, not yet. I saw a pretty bag, but it was a bit expensive.', 2),
        said('A', 'C', '그럼 내일 같이 쇼핑 갈래? 싼 가게 알아.', 'Then want to go shopping together tomorrow? I know a cheap store.', 2),
        said('B', 'C', '진짜? 고마워! 내일 봐.', 'Really? Thanks! See you tomorrow.'),
      ],
      questions: [
        { prompt: 'What is B going to do on Saturday?', options: ['Have dinner with A', 'Go shopping', "Go to a friend's birthday"], answer: 2 },
        { prompt: "Why hasn't B bought the bag?", options: ['It was a bit expensive', "It wasn't pretty", 'The store was closed'], answer: 0 },
      ],
    },
    {
      lesson: 3,
      title: 'Two movie tickets',
      lines: [
        said('A', 'P', '이번 주말에 뭐 할 거예요?', 'What are you going to do this weekend?'),
        said('B', 'P', '집에서 쉴 거예요. 어제 여행에서 돌아왔어요.', "I'm going to rest at home. I got back from a trip yesterday."),
        said('A', 'P', '아, 그래요? 여행은 어땠어요?', 'Oh, really? How was the trip?'),
        said('B', 'P', '바다에 갔는데 정말 좋았어요.', 'I went to the ocean, and it was really nice.', 2),
        said('A', 'P', '와, 좋았겠어요! 그런데 혹시 영화 좋아해요?', 'Wow, that must have been nice! By the way, do you like movies?'),
        said('B', 'P', '네, 아주 좋아해요. 왜요?', 'Yes, I like them a lot. Why?'),
        said('A', 'P', '일요일 표가 두 장 있는데 같이 갈래요?', 'I have two tickets for Sunday. Want to go together?', 2),
        said('B', 'P', '좋아요! 그럼 토요일에는 푹 쉴게요.', "Sounds good! Then I'll get plenty of rest on Saturday."),
      ],
      questions: [
        { prompt: 'Where did B go on the trip?', options: ['To the mountains', 'To the ocean', 'To a big city'], answer: 1 },
        { prompt: 'When will they see the movie?', options: ['Friday', 'Saturday', 'Sunday'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: "An aunt's invitation",
      lines: [
        said('이모', 'C', '내일 등산 갈 건데 너도 갈래?', "I'm going hiking tomorrow. Want to come too?", 2),
        said('A', 'P', '죄송한데 내일은 시간이 없어요.', "I'm sorry, but I don't have time tomorrow.", 2),
        said('이모', 'C', '그래? 무슨 약속 있어?', 'Oh? Do you have plans?'),
        said('A', 'P', '네, 친구들을 초대해서 음식을 준비할 거예요.', "Yes, I invited some friends, so I'm going to make food.", 2),
        said('이모', 'C', '재미있겠다! 뭐 만들 거야?', 'That sounds fun! What are you going to make?'),
        said('A', 'H', '김밥이요. 그런데 이모는 누구랑 가세요?', 'Gimbap. But who are you going with?'),
        said('이모', 'C', '친구랑 약속이 있었는데 친구가 취소했어.', 'I had plans with a friend, but my friend canceled.', 2),
        said('A', 'P', '아, 그럼 다음 주에 저랑 같이 가요!', 'Oh, then go with me next week!'),
      ],
      questions: [
        { prompt: "Why can't A go hiking tomorrow?", options: ['A has to work', 'A is tired', 'A invited friends over'], answer: 2 },
        { prompt: "What did the aunt's friend do?", options: ['Canceled their plans', 'Made gimbap', 'Went hiking alone'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'A message about the weekend',
      lines: [
        line('C', '이번 주말에 뭐 할 거야? 나는 좀 바빠.', "What are you going to do this weekend? I'll be a little busy."),
        line('C', '토요일 아침에는 등산 갈 거야.', "On Saturday morning, I'm going to go hiking."),
        line('C', '산은 추우니까 따뜻한 옷을 입을 거야.', "It's cold on the mountain, so I'm going to wear warm clothes."),
        line('C', '저녁에는 친구들을 초대했는데 너도 올래?', 'I invited some friends over in the evening. Want to come too?', 2),
        line('C', '음식은 내가 다 준비할 거야.', "I'm going to prepare all the food."),
        line('C', '그리고 일요일 영화 표가 두 장 있어.', 'And I have two movie tickets for Sunday.'),
        line('C', '한국 영화인데 같이 볼래?', "It's a Korean movie. Want to watch it together?", 2),
      ],
      questions: [
        { prompt: 'What is the writer going to do on Saturday morning?', options: ['Cook', 'Go hiking', 'Watch a movie'], answer: 1 },
        { prompt: 'Who is going to prepare the food?', options: ['The friends', 'The person getting the message', 'The writer'], answer: 2 },
      ],
    },
  ],
  soundRule: null,
};

export default u10;
