import type { Level, Line, Politeness, Unit } from '../types';

const theme = 'Shopping';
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

const u09: Unit = {
  id: 'u09',
  number: 9,
  theme,
  mainPattern: 'Wanting and offering: -고 싶다, -(으)ㄹ래요',
  pattern: {
    title: 'Wanting and offering: -고 싶다, -(으)ㄹ래요',
    text: '-고 싶어요 is a wish: 사고 싶어요 means "I want to buy it." '
      + 'For what he or she wants, use -고 싶어 해요. '
      + '-(으)ㄹ래요 is a choice, or a friendly offer. Use -ㄹ래요 after a vowel (갈래요), and -을래요 after a consonant (입을래요). After ㄹ, just add 래요: 놀래요. '
      + 'With friends, drop 요. To offer something to an elder, use -(으)실래요. '
      + 'A price tip: 10,000 won is 만 원, not 일만 원.',
    examples: [
      line('P', '새 신발을 사고 싶어요.', 'I want to buy new shoes.'),
      line('C', '뭐 먹고 싶어?', 'What do you want to eat?'),
      line('P', '저는 이 바지 입을래요.', "I'll wear these pants.", 2),
      line('H', '할머니, 이 옷 입어 보실래요?', 'Grandma, would you like to try this on?', 2),
    ],
  },
  basic: null,
  items: [
    {
      ...meta, id: 'u09-i01', lesson: 1, theme, kind: 'word', korean: '천', politeness: 'N',
      cue: 'thousand (as in prices)',
      accepted: [],
      notSameDayAs: ['u09-i05'],
      example: example('P', '이 양말은 천 원이에요.', 'These socks are 1,000 won.',
        mix('이 양말은 천 원이에요.', ['이 양말은', '이 양말', '이 양말이'], ['천 원이에요.', '1000원이에요.', '1천 원이에요.', '천 원입니다.', '1000원입니다.', '1천 원입니다.'])),
    },
    {
      ...meta, id: 'u09-i02', lesson: 1, theme, kind: 'word', korean: '바지', politeness: 'N',
      cue: 'pants',
      accepted: [],
      example: example('P', '이 바지는 좀 커요.', 'These pants are a little big.',
        mix('이 바지는 좀 커요.', ['이 바지는', '이 바지', '이 바지가', '바지가'], ['좀 커요.', '조금 커요.', '약간 커요.', '저한테 좀 커요.'])),
    },
    {
      ...meta, id: 'u09-i03', lesson: 1, theme, kind: 'phrase', korean: '이거 얼마예요?', politeness: 'P',
      cue: 'To a shop clerk: "How much is this?"',
      accepted: [
        ...mix('이거 얼마예요?', ['이거', '이건', '이거는', '이게', ''], ['얼마예요?', '얼마죠?', '얼마인가요?']),
        '이거 얼마 해요?', '이건 얼마 해요?', '이거 가격이 얼마예요?', '이거 가격이 어떻게 돼요?',
      ],
      wrongStyle: ['이거 얼마야?', '이건 얼마야?', '얼마야?'],
    },
    {
      ...meta, id: 'u09-i04', lesson: 1, theme, kind: 'phrase', korean: '저는 이 옷을 사고 싶어요.', politeness: 'P',
      cue: 'To an aunt, at a clothing store: "I want to buy these clothes."',
      accepted: [
        ...mix('저는 이 옷을 사고 싶어요.', ['저는', '전', ''], ['이 옷을', '이 옷', '이 옷이', '이 옷들을'], ['사고 싶어요.']),
        '저 이 옷 사고 싶어요.',
      ],
      wrongStyle: ['나는 이 옷을 사고 싶어.', '나 이 옷 사고 싶어.', '이 옷 사고 싶어.'],
    },
    {
      ...meta, id: 'u09-i17', lesson: 1, theme, kind: 'word', korean: '어디', politeness: 'N',
      cue: 'where',
      accepted: [],
      example: example('P', '그 모자 어디서 샀어요?', 'Where did you buy that hat?', [
        '그 모자 어디서 산 거예요?', '그 모자 어디서 샀나요?', '그 모자 어디에서 샀어요?', '그 모자 어디에서 산 거예요?', '그 모자 어디에서 샀나요?', '그 모자는 어디서 샀어요?', '그 모자는 어디서 산 거예요?',
        '그 모자는 어디서 샀나요?', '그 모자는 어디에서 샀어요?', '그 모자는 어디에서 산 거예요?', '그 모자는 어디에서 샀나요?', '그 모자를 어디서 샀어요?', '그 모자를 어디서 산 거예요?',
        '그 모자를 어디서 샀나요?', '그 모자를 어디에서 샀어요?', '그 모자를 어디에서 산 거예요?', '그 모자를 어디에서 샀나요?', '어디서 그 모자 샀어요?', '어디서 그 모자를 샀어요?', '어디에서 그 모자 샀어요?',
        '어디에서 그 모자를 샀어요?',
      ]),
    },
    {
      ...meta, id: 'u09-i05', lesson: 2, theme, kind: 'word', korean: '만', politeness: 'N',
      cue: 'ten thousand (as in prices)',
      accepted: [],
      notSameDayAs: ['u09-i01', 'u09-i09'],
      example: example('P', '이 모자는 만 원이에요.', 'This hat is 10,000 won.',
        mix('이 모자는 만 원이에요.', ['이 모자는', '이 모자', '이 모자가'], ['만 원이에요.', '10000원이에요.', '1만 원이에요.', '만 원입니다.', '10000원입니다.', '1만 원입니다.'])),
    },
    {
      ...meta, id: 'u09-i06', lesson: 2, theme, kind: 'word', korean: '신발', politeness: 'N',
      cue: 'shoes (any kind)',
      accepted: [],
      example: example('C', '새 신발 샀어?', 'Did you buy new shoes?',
        mix('새 신발 샀어?', ['', '너'], ['새 신발', '새 신발을', '신발 새로', '신발을 새로'], ['샀어?', '산 거야?'])),
    },
    {
      ...meta, id: 'u09-i07', lesson: 2, theme, kind: 'word', korean: '검은색', politeness: 'N',
      cue: 'black (the color)',
      accepted: ['까만색', '검정색', '검정'],
      notSameDayAs: ['u09-i11'],
      example: example('P', '이거 검은색 있어요?', 'Do you have this in black?', [
        ...mix('이거 검은색 있어요?', ['이거', '이 옷'],
          ['검은색', '까만색', '검정색', '검은색도', '까만색도', '검정색도', '검은색으로', '까만색으로', '검정색으로'], ['있어요?', '있나요?']),
        '이거 검정 있어요?', '이거 블랙 있어요?',
      ]),
    },
    {
      ...meta, level: 2, id: 'u09-i08', lesson: 2, theme, kind: 'phrase', korean: '같이 쇼핑 갈래?', politeness: 'C',
      cue: 'To a friend: "Want to go shopping together?" (use -래)',
      accepted: [
        ...mix('같이 쇼핑 갈래?', ['같이', '우리 같이', '나랑', '나랑 같이', '너 나랑'], ['쇼핑 갈래?', '쇼핑하러 갈래?', '쇼핑할래?']),
        '쇼핑 같이 갈래?', '쇼핑하러 같이 갈래?', '우리 쇼핑 갈래?', '우리 쇼핑하러 갈래?', '같이 쇼핑 가지 않을래?',
      ],
      wrongStyle: ['같이 쇼핑 갈래요?', '같이 쇼핑하러 갈래요?', '같이 쇼핑 가실래요?'],
    },
    {
      ...meta, id: 'u09-i18', lesson: 2, theme, kind: 'word', korean: '몇', politeness: 'N',
      cue: 'how many (goes before a counting word)',
      accepted: [],
      example: example('P', '모자 몇 개 샀어요?', 'How many hats did you buy?', [
        '모자 몇 개 샀나요?', '모자 몇 개나 샀어요?', '모자 몇 개나 샀나요?', '모자를 몇 개 샀어요?', '모자를 몇 개 샀나요?', '모자를 몇 개나 샀어요?', '모자를 몇 개나 샀나요?', '모자는 몇 개 샀어요?',
        '모자는 몇 개 샀나요?', '모자는 몇 개나 샀어요?', '모자는 몇 개나 샀나요?',
      ]),
    },
    {
      ...meta, id: 'u09-i09', lesson: 3, theme, kind: 'word', korean: '백', politeness: 'N',
      cue: 'hundred (as in prices)',
      accepted: [],
      notSameDayAs: ['u09-i05'],
      example: example('C', '너 백 원 있어?', 'Do you have 100 won? (a coin for the shopping cart)', [
        ...mix('너 백 원 있어?', ['', '너', '혹시', '너 혹시'], ['백 원', '100원', '백 원짜리', '100원짜리'], ['있어?']),
        '백 원짜리 하나 있어?', '100원짜리 하나 있어?', '백 원짜리 동전 있어?', '100원짜리 동전 있어?',
        '백 원 동전 있어?', '100원 동전 있어?', '혹시 백 원짜리 동전 있어?', '혹시 100원짜리 동전 있어?',
      ]),
    },
    {
      ...meta, id: 'u09-i10', lesson: 3, theme, kind: 'word', korean: '비싸다', politeness: 'N',
      cue: 'to be expensive (dictionary form)',
      accepted: [],
      notSameDayAs: ['u09-i13'],
      example: example('C', '이 가방 너무 비싸.', 'This bag is too expensive.',
        mix('이 가방 너무 비싸.', ['이 가방', '이 가방은', '이 가방이'], ['너무 비싸.', '너무 비싸다.', '너무 비싸네.'])),
    },
    {
      ...meta, id: 'u09-i11', lesson: 3, theme, kind: 'word', korean: '흰색', politeness: 'N',
      cue: 'white (the color)',
      accepted: ['하얀색', '하양'],
      notSameDayAs: ['u09-i07'],
      example: example('P', '저는 흰색이 더 좋아요.', 'I like white better.', [
        ...mix('저는 흰색이 더 좋아요.', ['저는', '전', ''], ['흰색이', '하얀색이'], ['더 좋아요.', '더 마음에 들어요.']),
        ...mix('', ['저는', '전', ''], ['흰색을', '하얀색을'], ['더 좋아해요.']),
      ]),
    },
    {
      ...meta, id: 'u09-i12', lesson: 3, theme, kind: 'phrase', korean: '생일에 뭐 받고 싶어?', politeness: 'C',
      cue: 'To her: "What do you want for your birthday?"',
      accepted: mix('생일에 뭐 받고 싶어?', ['', '너', '너는', '넌', '이번', '너 이번', '너는 이번', '넌 이번'],
        ['생일에', '생일날', '생일 때', '생일 선물로', '생일 선물'], ['뭐', '뭘'], ['받고 싶어?', '갖고 싶어?']),
      wrongStyle: ['생일에 뭐 받고 싶어요?', '생일에 뭐 받고 싶으세요?', '생일 선물로 뭐 받고 싶어요?'],
    },
    {
      ...meta, id: 'u09-i19', lesson: 3, theme, kind: 'word', korean: '지금', politeness: 'N',
      cue: 'now (at this moment)',
      accepted: [],
      example: example('P', '지금 세일해요?', 'Are you having a sale now?', ['지금 세일 중이에요?', '지금 세일하고 있어요?', '지금 세일하는 중이에요?', '지금 세일하나요?']),
    },
    {
      ...meta, id: 'u09-i13', lesson: 4, theme, kind: 'word', korean: '싸다', politeness: 'N',
      cue: 'to be cheap (dictionary form)',
      accepted: ['저렴하다'],
      notSameDayAs: ['u09-i10'],
      example: example('P', '시장이 더 싸요.', 'The market is cheaper.', ['시장이 더 저렴해요.', '시장은 더 싸요.', '시장은 더 저렴해요.', '시장 쪽이 더 싸요.']),
    },
    {
      ...meta, id: 'u09-i14', lesson: 4, theme, kind: 'word', korean: '빨간색', politeness: 'N',
      cue: 'red (the color)',
      accepted: ['빨강'],
      example: example('C', '저 빨간색 치마 어때?', 'How about that red skirt over there?',
        mix('저 빨간색 치마 어때?', ['저', '저기', '저기 저'], ['빨간색', '빨간'], ['치마', '치마는'], ['어때?'])),
    },
    {
      ...meta, level: 2, id: 'u09-i15', lesson: 4, theme, kind: 'phrase', korean: '저는 이걸로 할래요.', politeness: 'P',
      cue: 'To an aunt who is letting you pick: "I\'ll go with this one." (use -래요)',
      accepted: mix('저는 이걸로 할래요.', ['저는', '전', '저', ''], ['이걸로', '이거로', '이것으로', '이거'], ['할래요.']),
      wrongStyle: ['나는 이걸로 할래.', '난 이걸로 할래.', '이걸로 할래.'],
    },
    {
      ...meta, id: 'u09-i16', lesson: 4, theme, kind: 'phrase', korean: '전부 삼만 오천 원이에요.', politeness: 'P',
      cue: 'To an aunt who asks what you spent: "It\'s 35,000 won in total."',
      accepted: mix('전부 삼만 오천 원이에요.',
        ['전부', '모두', '다 해서', '전부 해서', '전부 다 해서', '합쳐서', '다 합쳐서', '전부 합쳐서', '모두 합쳐서', '다 합해서', '모두 합해서', '총'],
        ['삼만 오천 원이에요.', '삼만 오천 원입니다.', '35000원이에요.', '35000원입니다.',
          '3만 5천 원이에요.', '3만 5천 원입니다.', '3만 5000원이에요.', '3만 5000원입니다.']),
      wrongStyle: ['전부 삼만 오천 원이야.', '다 해서 삼만 오천 원이야.', '전부 35000원이야.'],
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'Prices at the market',
      lines: [
        said('손님', 'P', '안녕하세요. 이 바지 얼마예요?', 'Hello. How much are these pants?'),
        said('주인', 'P', '구천 원이에요. 여름 바지예요.', "They're 9,000 won. They're summer pants."),
        said('손님', 'P', '양말은 얼마예요?', 'How much are the socks?'),
        said('주인', 'P', '한 켤레에 천 원, 여섯 켤레에 오천 원이에요.', "It's 1,000 won for one pair, and 5,000 won for six pairs."),
        said('손님', 'P', '그럼 양말 여섯 켤레 주세요.', 'Six pairs of socks, then, please.'),
        said('주인', 'P', '네. 바지는요?', 'Sure. And the pants?'),
        said('손님', 'P', '네, 바지도 주세요. 여름 바지 사고 싶었어요.', "Yes, the pants too, please. I've been wanting to buy summer pants."),
        said('주인', 'P', '네, 여기 있습니다. 감사합니다!', 'OK, here you are. Thank you!'),
      ],
      questions: [
        { prompt: 'How much are the pants?', options: ['1,000 won', '5,000 won', '9,000 won'], answer: 2 },
        { prompt: 'How many pairs of socks does the customer buy?', options: ['Six', 'Five', 'One'], answer: 0 },
      ],
    },
    {
      lesson: 2,
      title: 'A skirt and a hat',
      lines: [
        said('A', 'C', '나 치마 사고 싶어. 같이 쇼핑 갈래?', 'I want to buy a skirt. Want to go shopping together?', 2),
        said('B', 'C', '좋아! 나는 모자 사고 싶어.', 'Sure! I want to buy a hat.'),
        said('A', 'C', '와, 저 가게 어때? 저 검은색 치마 예쁘다.', 'Oh, how about that store? That black skirt is pretty.'),
        said('B', 'C', '응, 진짜 예뻐. 이만 원이야!', "Yeah, it's really pretty. It's 20,000 won!"),
        said('A', 'C', '좋아, 나 이거 살래. 너는 어떤 모자 살래?', "Great, I'll buy it. What hat will you buy?", 2),
        said('B', 'C', '이 모자 어때? 만 원이야.', "How about this hat? It's 10,000 won."),
        said('A', 'C', '예쁘다! 네 신발하고 잘 어울려.', 'Pretty! It goes well with your shoes.'),
        said('B', 'C', '그래? 그럼 나도 이거 살래!', "Really? Then I'll buy this too!", 2),
      ],
      questions: [
        { prompt: 'What does A buy?', options: ['A hat', 'A black skirt', 'Black shoes'], answer: 1 },
        { prompt: 'How much is the hat?', options: ['10,000 won', '12,000 won', '20,000 won'], answer: 0 },
      ],
    },
    {
      lesson: 3,
      title: 'Which color?',
      lines: [
        said('A', 'C', '생일에 뭐 받고 싶어?', 'What do you want for your birthday?'),
        said('B', 'C', '나 가방 받고 싶어. 이거 어때?', 'I want a bag. How about this one?'),
        said('A', 'C', '오, 진짜 예쁘다! 그거 얼마야?', "Oh, it's really pretty! How much is it?"),
        said('B', 'C', '구만 구천구백 원이야. 너무 비싸?', "It's 99,900 won. Is that too expensive?"),
        said('A', 'C', '아니, 괜찮아. 무슨 색 있어?', "No, it's fine. What colors are there?"),
        said('B', 'C', '파란색, 노란색, 흰색이 있어.', 'There is blue, yellow, and white.'),
        said('A', 'C', '흰색 어때? 네 옷하고 잘 어울리겠다.', 'How about white? It would go well with your clothes.'),
        said('B', 'C', '나도 흰색이 제일 좋아. 흰색으로 할래!', "I like white best too. I'll go with white!", 2),
      ],
      questions: [
        { prompt: 'How much is the bag?', options: ['9,900 won', '99,900 won', '90,900 won'], answer: 1 },
        { prompt: 'Which color does B choose?', options: ['Blue', 'Yellow', 'White'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'Trying things on',
      lines: [
        said('직원', 'H', '이 빨간색 치마 한번 입어 보세요.', 'Please try on this red skirt.'),
        said('손님', 'P', '네. 저 흰색 신발도 신어 보고 싶어요.', "OK. I'd like to try on those white shoes too."),
        said('직원', 'H', '여기 있어요. 어떠세요?', 'Here you are. How are they?'),
        said('손님', 'P', '치마는 예뻐요. 그런데 신발이 좀 작아요.', 'The skirt is pretty. But the shoes are a little small.'),
        said('직원', 'H', '그럼 이거 신어 보세요. 좀 더 커요.', "Try these on, then. They're a little bigger."),
        said('손님', 'P', '딱 맞아요! 이걸로 할게요. 전부 얼마예요?', "They fit perfectly! I'll go with these. How much is everything?", 2),
        said('직원', 'P', '전부 삼만 오천 원이에요. 오늘 세일해요.', "It's 35,000 won in total. We're having a sale today."),
        said('손님', 'P', '와, 진짜 싸요! 여기 카드요.', "Wow, that's really cheap! Here's my card."),
      ],
      questions: [
        { prompt: 'What is wrong with the first pair of shoes?', options: ['They are too small', 'They are too big', 'They are too expensive'], answer: 0 },
        { prompt: 'What is the total price?', options: ['30,500 won', '25,000 won', '35,000 won'], answer: 2 },
      ],
    },
    {
      lesson: 5,
      title: "Shopping for Grandma's birthday",
      lines: [
        said('A', 'H', '할머니, 생신에 뭐 받고 싶으세요?', 'Grandma, what would you like for your birthday?'),
        said('할머니', 'C', '모자 하나 받고 싶어. 따뜻한 신발도.', "I'd like a hat. And some warm shoes."),
        said('A', 'H', '그럼 이 빨간 모자 한번 써 보실래요?', 'Then would you like to try on this red hat?', 2),
        said('할머니', 'C', '예쁘네. 이걸로 할래. 안 비싸?', "It's pretty. I'll go with this one. It's not expensive?", 2),
        said('A', 'H', '네, 안 비싸요. 이 신발도 신어 보세요.', "No, it isn't. Try on these shoes too. (네 agrees with the question: right, it's not expensive.)"),
        said('할머니', 'C', '아주 편해. 나 이거 신을래.', "They're very comfortable. I'll wear these.", 2),
        said('A', 'P', '여기요, 모자하고 신발 전부 얼마예요?', 'Excuse me, how much are the hat and shoes in total?'),
        said('직원', 'P', '전부 칠만 원이에요. 감사합니다.', "It's 70,000 won in total. Thank you."),
      ],
      questions: [
        { prompt: 'What does Grandma say about the shoes?', options: ['They are expensive', 'They are comfortable', 'They are small'], answer: 1 },
        { prompt: 'How much are the hat and shoes together?', options: ['70,000 won', '17,000 won', '7,000 won'], answer: 0 },
      ],
    },
  ],
  soundRule: {
    ...meta,
    politeness: 'N',
    title: 'ㄱ and ㅂ before ㅁ',
    text: 'Before ㅁ, final ㄱ sounds like ㅇ, and final ㅂ sounds like ㅁ. '
      + "You'll hear this in big prices, because 만 starts with ㅁ. The spelling doesn't change.",
    examples: [
      { written: '십만', sounds: '심만', english: '100,000' },
      { written: '육만', sounds: '융만', english: '60,000' },
      { written: '백만', sounds: '뱅만', english: '1,000,000' },
    ],
  },
};

export default u09;
