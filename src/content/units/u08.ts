import type { Line, Politeness, Unit } from '../types';

const theme = 'Weather and feelings';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u08: Unit = {
  id: 'u08',
  number: 8,
  theme,
  mainPattern: 'Reasons: -아서/어서, then -(으)니까',
  pattern: {
    title: 'Reasons: -아서/어서, then -(으)니까',
    text: 'Both endings go on a reason, and mean "so" or "because." '
      + '-아서/어서 says why something happened, or why you feel a certain way. '
      + 'Take 요 off the 해요 form and add 서: 와요, 와서. '
      + "Don't put the past tense before it, or a command after it. "
      + 'Before a command, use -(으)니까. '
      + 'Take 다 off the dictionary form and add 니까 (오니까), or 으니까 after a consonant (좋으니까). '
      + 'Some change shape: 살다 becomes 사니까, 덥다 becomes 더워서 and 더우니까, and 슬프다 becomes 슬퍼서. '
      + '모르다 becomes 몰라요.',
    examples: [
      line('P', '어제 아파서 집에 있었어요.', 'I was sick yesterday, so I stayed home.'),
      line('C', '너무 추워서 택시 탔어.', 'It was so cold that I took a taxi.'),
      line('C', '추우니까 빨리 와.', "It's cold, so come quickly."),
      line('H', '길이 미끄러우니까 천천히 가세요.', 'The road is slippery, so go slowly.'),
    ],
  },
  basic: null,
  items: [
    {
      ...meta, id: 'u08-i01', lesson: 1, theme, kind: 'word', korean: '봄', politeness: 'N',
      cue: 'spring (the season)',
      accepted: [],
      notSameDayAs: ['u08-i09'],
      example: example('P', '봄에는 꽃이 많이 피어요.', 'Lots of flowers bloom in spring.', [
        '봄에는 꽃이 많이 펴요.', '봄에는 꽃들이 많이 피어요.', '봄에는 꽃들이 많이 펴요.', '봄에 꽃이 많이 피어요.', '봄에 꽃이 많이 펴요.', '봄에 꽃들이 많이 피어요.', '봄에 꽃들이 많이 펴요.',
        '봄엔 꽃이 많이 피어요.', '봄엔 꽃이 많이 펴요.', '봄엔 꽃들이 많이 피어요.', '봄엔 꽃들이 많이 펴요.', '봄에는 많은 꽃이 피어요.', '봄에는 많은 꽃이 펴요.',
      ]),
    },
    {
      ...meta, id: 'u08-i02', lesson: 1, theme, kind: 'word', korean: '덥다', politeness: 'N',
      cue: 'to be hot, as in weather (dictionary form)',
      accepted: [],
      notSameDayAs: ['u08-i10'],
      example: example('C', '오늘 진짜 더워.', "It's really hot today.", [
        '오늘 진짜 덥다.', '오늘 진짜 덥네.', '오늘 정말 더워.', '오늘 정말 덥다.', '오늘 정말 덥네.', '오늘 너무 더워.', '오늘 너무 덥다.', '오늘 너무 덥네.', '오늘 엄청 더워.',
        '오늘 엄청 덥다.', '오늘 엄청 덥네.', '오늘 되게 더워.', '오늘 되게 덥다.', '오늘 되게 덥네.', '오늘은 진짜 더워.', '오늘은 진짜 덥다.', '오늘은 진짜 덥네.', '오늘은 정말 더워.',
        '오늘은 정말 덥다.', '오늘은 정말 덥네.', '오늘은 너무 더워.', '오늘은 너무 덥다.', '오늘은 너무 덥네.', '오늘은 엄청 더워.', '오늘은 엄청 덥다.', '오늘은 엄청 덥네.', '오늘은 되게 더워.',
        '오늘은 되게 덥다.', '오늘은 되게 덥네.', '오늘 날씨 진짜 더워.', '오늘 날씨 진짜 덥다.', '오늘 날씨 진짜 덥네.', '오늘 날씨 정말 더워.', '오늘 날씨 정말 덥다.', '오늘 날씨 정말 덥네.',
        '오늘 날씨 너무 더워.', '오늘 날씨 너무 덥다.', '오늘 날씨 너무 덥네.', '오늘 날씨 엄청 더워.', '오늘 날씨 엄청 덥다.', '오늘 날씨 엄청 덥네.', '오늘 날씨 되게 더워.',
        '오늘 날씨 되게 덥다.', '오늘 날씨 되게 덥네.', '오늘 날씨가 진짜 더워.', '오늘 날씨가 진짜 덥다.', '오늘 날씨가 진짜 덥네.', '오늘 날씨가 정말 더워.', '오늘 날씨가 정말 덥다.',
        '오늘 날씨가 정말 덥네.', '오늘 날씨가 너무 더워.', '오늘 날씨가 너무 덥다.', '오늘 날씨가 너무 덥네.', '오늘 날씨가 엄청 더워.', '오늘 날씨가 엄청 덥다.', '오늘 날씨가 엄청 덥네.',
        '오늘 날씨가 되게 더워.', '오늘 날씨가 되게 덥다.', '오늘 날씨가 되게 덥네.',
      ]),
    },
    {
      ...meta, id: 'u08-i03', lesson: 1, theme, kind: 'word', korean: '기쁘다', politeness: 'N',
      cue: 'to be glad (dictionary form)',
      accepted: [],
      notSameDayAs: ['u08-i07'],
      example: example('P', '친구가 와서 정말 기뻐요.', "My friend came, so I'm really glad.", [
        '친구가 와서 너무 기뻐요.', '친구가 와서 진짜 기뻐요.', '친구가 와서 아주 기뻐요.', '제 친구가 와서 정말 기뻐요.', '제 친구가 와서 너무 기뻐요.', '제 친구가 와서 진짜 기뻐요.',
        '제 친구가 와서 아주 기뻐요.', '저는 친구가 와서 정말 기뻐요.', '저는 친구가 와서 너무 기뻐요.', '저는 친구가 와서 진짜 기뻐요.', '저는 친구가 와서 아주 기뻐요.', '전 친구가 와서 정말 기뻐요.',
        '전 친구가 와서 너무 기뻐요.', '전 친구가 와서 진짜 기뻐요.', '전 친구가 와서 아주 기뻐요.',
      ]),
    },
    {
      ...meta, id: 'u08-i04', lesson: 1, theme, kind: 'phrase', korean: '날씨가 좋아서 기분이 좋아.', politeness: 'C',
      cue: 'To a friend: "The weather\'s nice, so I\'m in a good mood." (use -아서)',
      accepted: [
        '날씨가 좋아서 기분 좋아.', '날씨 좋아서 기분이 좋아.', '날씨 좋아서 기분 좋아.', '나 날씨가 좋아서 기분이 좋아.', '나 날씨가 좋아서 기분 좋아.', '나 날씨 좋아서 기분이 좋아.',
        '나 날씨 좋아서 기분 좋아.', '난 날씨가 좋아서 기분이 좋아.', '난 날씨가 좋아서 기분 좋아.', '난 날씨 좋아서 기분이 좋아.', '난 날씨 좋아서 기분 좋아.', '나는 날씨가 좋아서 기분이 좋아.',
        '나는 날씨가 좋아서 기분 좋아.', '나는 날씨 좋아서 기분이 좋아.', '나는 날씨 좋아서 기분 좋아.', '오늘 날씨가 좋아서 기분이 좋아.', '오늘 날씨가 좋아서 기분 좋아.', '오늘 날씨 좋아서 기분이 좋아.',
        '오늘 날씨 좋아서 기분 좋아.', '날씨가 좋아서 나 기분이 좋아.', '날씨가 좋아서 나는 기분이 좋아.', '날씨가 좋아서 난 기분이 좋아.',
      ],
      wrongStyle: ['날씨가 좋아서 기분이 좋아요.', '날씨가 좋아서 저는 기분이 좋아요.'],
    },
    {
      ...meta, id: 'u08-i17', lesson: 1, theme, kind: 'word', korean: '보다', politeness: 'N',
      cue: 'to see, or to watch (dictionary form)',
      accepted: [],
      example: example('P', '아침에 뉴스를 봤어요.', 'I watched the news in the morning.', [
        '저는 아침에 뉴스를 봤어요.', '저는 아침에 뉴스 봤어요.', '저는 아침에는 뉴스를 봤어요.', '저는 아침에는 뉴스 봤어요.', '저는 오늘 아침에 뉴스를 봤어요.', '저는 오늘 아침에 뉴스 봤어요.',
        '전 아침에 뉴스를 봤어요.', '전 아침에 뉴스 봤어요.', '전 아침에는 뉴스를 봤어요.', '전 아침에는 뉴스 봤어요.', '전 오늘 아침에 뉴스를 봤어요.', '전 오늘 아침에 뉴스 봤어요.', '저 아침에 뉴스를 봤어요.',
        '저 아침에 뉴스 봤어요.', '저 아침에는 뉴스를 봤어요.', '저 아침에는 뉴스 봤어요.', '저 오늘 아침에 뉴스를 봤어요.', '저 오늘 아침에 뉴스 봤어요.', '아침에 뉴스 봤어요.', '아침에는 뉴스를 봤어요.',
        '아침에는 뉴스 봤어요.', '오늘 아침에 뉴스를 봤어요.', '오늘 아침에 뉴스 봤어요.',
      ]),
    },
    {
      ...meta, id: 'u08-i05', lesson: 2, theme, kind: 'word', korean: '여름', politeness: 'N',
      cue: 'summer',
      accepted: [],
      notSameDayAs: ['u08-i13'],
      example: example('C', '이번 여름은 진짜 더워.', 'This summer is really hot.', [
        '이번 여름은 진짜 덥다.', '이번 여름은 진짜 덥네.', '이번 여름은 정말 더워.', '이번 여름은 정말 덥다.', '이번 여름은 정말 덥네.', '이번 여름은 너무 더워.', '이번 여름은 너무 덥다.',
        '이번 여름은 너무 덥네.', '이번 여름은 엄청 더워.', '이번 여름은 엄청 덥다.', '이번 여름은 엄청 덥네.', '이번 여름은 되게 더워.', '이번 여름은 되게 덥다.', '이번 여름은 되게 덥네.',
        '이번 여름 진짜 더워.', '이번 여름 진짜 덥다.', '이번 여름 진짜 덥네.', '이번 여름 정말 더워.', '이번 여름 정말 덥다.', '이번 여름 정말 덥네.', '이번 여름 너무 더워.',
        '이번 여름 너무 덥다.', '이번 여름 너무 덥네.', '이번 여름 엄청 더워.', '이번 여름 엄청 덥다.', '이번 여름 엄청 덥네.', '이번 여름 되게 더워.', '이번 여름 되게 덥다.',
        '이번 여름 되게 덥네.', '올여름은 진짜 더워.', '올여름은 진짜 덥다.', '올여름은 진짜 덥네.', '올여름은 정말 더워.', '올여름은 정말 덥다.', '올여름은 정말 덥네.', '올여름은 너무 더워.',
        '올여름은 너무 덥다.', '올여름은 너무 덥네.', '올여름은 엄청 더워.', '올여름은 엄청 덥다.', '올여름은 엄청 덥네.', '올여름은 되게 더워.', '올여름은 되게 덥다.', '올여름은 되게 덥네.',
        '올여름 진짜 더워.', '올여름 진짜 덥다.', '올여름 진짜 덥네.', '올여름 정말 더워.', '올여름 정말 덥다.', '올여름 정말 덥네.', '올여름 너무 더워.', '올여름 너무 덥다.', '올여름 너무 덥네.',
        '올여름 엄청 더워.', '올여름 엄청 덥다.', '올여름 엄청 덥네.', '올여름 되게 더워.', '올여름 되게 덥다.', '올여름 되게 덥네.',
      ]),
    },
    {
      ...meta, id: 'u08-i06', lesson: 2, theme, kind: 'word', korean: '비', politeness: 'N',
      cue: 'rain',
      accepted: [],
      example: example('P', '어제 비가 많이 왔어요.', 'It rained a lot yesterday.', [
        '어제 비가 많이 내렸어요.', '어제 비가 엄청 왔어요.', '어제 비가 엄청 내렸어요.', '어제 비가 엄청 많이 왔어요.', '어제 비가 엄청 많이 내렸어요.', '어제 비 많이 왔어요.', '어제 비 많이 내렸어요.',
        '어제 비 엄청 왔어요.', '어제 비 엄청 내렸어요.', '어제 비 엄청 많이 왔어요.', '어제 비 엄청 많이 내렸어요.', '어제는 비가 많이 왔어요.', '어제는 비가 많이 내렸어요.', '어제는 비가 엄청 왔어요.',
        '어제는 비가 엄청 내렸어요.', '어제는 비가 엄청 많이 왔어요.', '어제는 비가 엄청 많이 내렸어요.', '어제는 비 많이 왔어요.', '어제는 비 많이 내렸어요.', '어제는 비 엄청 왔어요.',
        '어제는 비 엄청 내렸어요.', '어제는 비 엄청 많이 왔어요.', '어제는 비 엄청 많이 내렸어요.',
      ]),
    },
    {
      ...meta, id: 'u08-i07', lesson: 2, theme, kind: 'word', korean: '슬프다', politeness: 'N',
      cue: 'to be sad (dictionary form)',
      accepted: [],
      notSameDayAs: ['u08-i03'],
      example: example('C', '그 영화 진짜 슬펐어.', 'That movie was really sad.', [
        '그 영화 정말 슬펐어.', '그 영화 너무 슬펐어.', '그 영화 엄청 슬펐어.', '그 영화 되게 슬펐어.', '그 영화는 진짜 슬펐어.', '그 영화는 정말 슬펐어.', '그 영화는 너무 슬펐어.',
        '그 영화는 엄청 슬펐어.', '그 영화는 되게 슬펐어.', '그 영화가 진짜 슬펐어.', '그 영화가 정말 슬펐어.', '그 영화가 너무 슬펐어.', '그 영화가 엄청 슬펐어.', '그 영화가 되게 슬펐어.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u08-i08', lesson: 2, theme, kind: 'phrase', korean: '눈이 와서 길이 미끄러워요.', politeness: 'P',
      cue: 'To an aunt: "It snowed, so the road is slippery." (use -아서 or -어서)',
      accepted: [
        '눈이 와서 길 미끄러워요.', '눈이 와서 도로가 미끄러워요.', '눈이 내려서 길이 미끄러워요.', '눈이 내려서 길 미끄러워요.', '눈이 내려서 도로가 미끄러워요.', '눈 와서 길이 미끄러워요.',
        '눈 와서 길 미끄러워요.', '눈 와서 도로가 미끄러워요.', '눈 내려서 길이 미끄러워요.', '눈 내려서 길 미끄러워요.', '눈 내려서 도로가 미끄러워요.',
      ],
      wrongStyle: ['눈이 와서 길이 미끄러워.', '눈 와서 길이 미끄러워.', '눈이 와서 길 미끄러워.'],
    },
    {
      ...meta, id: 'u08-i18', lesson: 2, theme, kind: 'phrase', korean: '저도 알아요.', politeness: 'P',
      cue: 'To an aunt who mentions a song: "I know it, too." (use 알다)',
      accepted: ['저도 그거 알아요.', '저도 그건 알아요.', '그거 저도 알아요.', '그건 저도 알아요.', '저도 알고 있어요.', '저도 그 노래 알아요.', '저도 그거 알고 있어요.'],
      wrongStyle: ['나도 알아.', '나도 그거 알아.', '나도 알고 있어.'],
    },
    {
      ...meta, id: 'u08-i09', lesson: 3, theme, kind: 'word', korean: '가을', politeness: 'N',
      cue: 'fall, or autumn',
      accepted: [],
      notSameDayAs: ['u08-i01'],
      example: example('P', '저는 가을을 제일 좋아해요.', 'I like fall best.', [
        '저는 가을을 가장 좋아해요.', '저는 가을 제일 좋아해요.', '저는 가을 가장 좋아해요.', '전 가을을 제일 좋아해요.', '전 가을을 가장 좋아해요.', '전 가을 제일 좋아해요.', '전 가을 가장 좋아해요.',
        '가을을 제일 좋아해요.', '가을을 가장 좋아해요.', '가을 제일 좋아해요.', '가을 가장 좋아해요.', '저는 가을이 제일 좋아요.', '저는 가을이 가장 좋아요.', '전 가을이 제일 좋아요.',
        '전 가을이 가장 좋아요.', '가을이 제일 좋아요.', '가을이 가장 좋아요.', '저 가을 제일 좋아해요.',
      ]),
    },
    {
      ...meta, id: 'u08-i10', lesson: 3, theme, kind: 'word', korean: '춥다', politeness: 'N',
      cue: 'to be cold, as in weather (dictionary form)',
      accepted: [],
      notSameDayAs: ['u08-i02'],
      example: example('C', '밖에 진짜 추워.', "It's really cold outside.", [
        '밖에 진짜 춥다.', '밖에 진짜 춥네.', '밖에 정말 추워.', '밖에 정말 춥다.', '밖에 정말 춥네.', '밖에 너무 추워.', '밖에 너무 춥다.', '밖에 너무 춥네.', '밖에 엄청 추워.',
        '밖에 엄청 춥다.', '밖에 엄청 춥네.', '밖에 되게 추워.', '밖에 되게 춥다.', '밖에 되게 춥네.', '밖은 진짜 추워.', '밖은 진짜 춥다.', '밖은 진짜 춥네.', '밖은 정말 추워.',
        '밖은 정말 춥다.', '밖은 정말 춥네.', '밖은 너무 추워.', '밖은 너무 춥다.', '밖은 너무 춥네.', '밖은 엄청 추워.', '밖은 엄청 춥다.', '밖은 엄청 춥네.', '밖은 되게 추워.',
        '밖은 되게 춥다.', '밖은 되게 춥네.', '밖이 진짜 추워.', '밖이 진짜 춥다.', '밖이 진짜 춥네.', '밖이 정말 추워.', '밖이 정말 춥다.', '밖이 정말 춥네.', '밖이 너무 추워.',
        '밖이 너무 춥다.', '밖이 너무 춥네.', '밖이 엄청 추워.', '밖이 엄청 춥다.', '밖이 엄청 춥네.', '밖이 되게 추워.', '밖이 되게 춥다.', '밖이 되게 춥네.', '지금 밖에 진짜 추워.',
        '지금 밖에 진짜 춥다.', '지금 밖에 진짜 춥네.', '지금 밖에 정말 추워.', '지금 밖에 정말 춥다.', '지금 밖에 정말 춥네.', '지금 밖에 너무 추워.', '지금 밖에 너무 춥다.',
        '지금 밖에 너무 춥네.', '지금 밖에 엄청 추워.', '지금 밖에 엄청 춥다.', '지금 밖에 엄청 춥네.', '지금 밖에 되게 추워.', '지금 밖에 되게 춥다.', '지금 밖에 되게 춥네.',
      ]),
    },
    {
      ...meta, id: 'u08-i11', lesson: 3, theme, kind: 'word', korean: '화나다', politeness: 'N',
      cue: 'to get angry (the feeling, one word, dictionary form)',
      accepted: [],
      example: example('C', '친구가 안 와서 화났어.', "My friend didn't come, so I got angry.", [
        '친구가 안 와서 화가 났어.', '친구가 오지 않아서 화났어.', '친구가 오지 않아서 화가 났어.', '내 친구가 안 와서 화났어.', '내 친구가 안 와서 화가 났어.', '내 친구가 오지 않아서 화났어.',
        '내 친구가 오지 않아서 화가 났어.', '나 친구가 안 와서 화났어.', '나 친구가 안 와서 화가 났어.', '나 친구가 오지 않아서 화났어.', '나 친구가 오지 않아서 화가 났어.', '난 친구가 안 와서 화났어.',
        '난 친구가 안 와서 화가 났어.', '난 친구가 오지 않아서 화났어.', '난 친구가 오지 않아서 화가 났어.', '나는 친구가 안 와서 화났어.', '나는 친구가 안 와서 화가 났어.',
        '나는 친구가 오지 않아서 화났어.', '나는 친구가 오지 않아서 화가 났어.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u08-i12', lesson: 3, theme, kind: 'phrase', korean: '더우니까 물 많이 마셔.', politeness: 'C',
      cue: 'To a friend: "It\'s hot, so drink lots of water." (use -니까)',
      accepted: [
        '더우니까 물을 많이 마셔.', '날씨가 더우니까 물 많이 마셔.', '날씨가 더우니까 물을 많이 마셔.', '날씨 더우니까 물 많이 마셔.', '날씨 더우니까 물을 많이 마셔.', '날이 더우니까 물 많이 마셔.',
        '날이 더우니까 물을 많이 마셔.', '오늘 더우니까 물 많이 마셔.', '오늘 더우니까 물을 많이 마셔.', '오늘은 더우니까 물 많이 마셔.', '오늘은 더우니까 물을 많이 마셔.',
      ],
      wrongStyle: ['더우니까 물 많이 마셔요.', '더우니까 물 많이 드세요.', '날씨가 더우니까 물 많이 드세요.'],
    },
    {
      ...meta, id: 'u08-i19', lesson: 3, theme, kind: 'phrase', korean: '저는 잘 몰라요.', politeness: 'P',
      cue: 'To an aunt: "I don\'t really know." (use 모르다)',
      accepted: ['저는 잘 모르겠어요.', '전 잘 몰라요.', '전 잘 모르겠어요.', '저 잘 몰라요.', '저 잘 모르겠어요.', '잘 몰라요.', '잘 모르겠어요.'],
      wrongStyle: ['나는 잘 몰라.', '난 잘 몰라.', '잘 모르겠어.'],
      notSameDayAs: ['u08-i18'],
    },
    {
      ...meta, id: 'u08-i13', lesson: 4, theme, kind: 'word', korean: '겨울', politeness: 'N',
      cue: 'winter',
      accepted: [],
      notSameDayAs: ['u08-i05'],
      example: example('P', '겨울에는 눈이 많이 와요.', 'It snows a lot in winter.', [
        '겨울에는 눈이 많이 내려요.', '겨울에는 눈 많이 와요.', '겨울에는 눈 많이 내려요.', '겨울에 눈이 많이 와요.', '겨울에 눈이 많이 내려요.', '겨울에 눈 많이 와요.', '겨울에 눈 많이 내려요.',
        '겨울엔 눈이 많이 와요.', '겨울엔 눈이 많이 내려요.', '겨울엔 눈 많이 와요.', '겨울엔 눈 많이 내려요.',
      ]),
    },
    {
      ...meta, id: 'u08-i14', lesson: 4, theme, kind: 'word', korean: '바람', politeness: 'N',
      cue: 'wind',
      accepted: [],
      example: example('P', '오늘은 바람이 많이 불어요.', "It's very windy today.", [
        '오늘은 바람이 엄청 불어요.', '오늘은 바람이 세게 불어요.', '오늘은 바람이 아주 많이 불어요.', '오늘은 바람이 정말 많이 불어요.', '오늘은 바람이 진짜 많이 불어요.', '오늘은 바람이 너무 많이 불어요.',
        '오늘은 바람이 엄청 많이 불어요.', '오늘은 바람 많이 불어요.', '오늘은 바람 엄청 불어요.', '오늘은 바람 세게 불어요.', '오늘은 바람 아주 많이 불어요.', '오늘은 바람 정말 많이 불어요.',
        '오늘은 바람 진짜 많이 불어요.', '오늘은 바람 너무 많이 불어요.', '오늘은 바람 엄청 많이 불어요.', '오늘 바람이 많이 불어요.', '오늘 바람이 엄청 불어요.', '오늘 바람이 세게 불어요.',
        '오늘 바람이 아주 많이 불어요.', '오늘 바람이 정말 많이 불어요.', '오늘 바람이 진짜 많이 불어요.', '오늘 바람이 너무 많이 불어요.', '오늘 바람이 엄청 많이 불어요.', '오늘 바람 많이 불어요.',
        '오늘 바람 엄청 불어요.', '오늘 바람 세게 불어요.', '오늘 바람 아주 많이 불어요.', '오늘 바람 정말 많이 불어요.', '오늘 바람 진짜 많이 불어요.', '오늘 바람 너무 많이 불어요.',
        '오늘 바람 엄청 많이 불어요.', '오늘은 바람이 아주 세요.', '오늘은 바람이 정말 세요.', '오늘은 바람이 너무 세요.', '오늘은 바람이 진짜 세요.', '오늘은 바람이 엄청 세요.', '오늘 바람이 아주 세요.',
        '오늘 바람이 정말 세요.', '오늘 바람이 너무 세요.', '오늘 바람이 진짜 세요.', '오늘 바람이 엄청 세요.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u08-i15', lesson: 4, theme, kind: 'phrase', korean: '비가 오니까 택시 타세요.', politeness: 'H',
      cue: 'To Grandma: "It\'s raining, so take a taxi." (use -니까)',
      accepted: [
        '비가 오니까 택시를 타세요.', '비 오니까 택시 타세요.', '비 오니까 택시를 타세요.', '할머니, 비가 오니까 택시 타세요.', '할머니, 비가 오니까 택시를 타세요.', '할머니, 비 오니까 택시 타세요.',
        '할머니, 비 오니까 택시를 타세요.', '지금 비가 오니까 택시 타세요.', '지금 비가 오니까 택시를 타세요.', '지금 비 오니까 택시 타세요.', '지금 비 오니까 택시를 타세요.',
        '밖에 비가 오니까 택시 타세요.', '밖에 비가 오니까 택시를 타세요.', '밖에 비 오니까 택시 타세요.', '밖에 비 오니까 택시를 타세요.', '비가 오니까 택시 타고 가세요.', '비가 오니까 택시를 타고 가세요.',
        '비 오니까 택시 타고 가세요.', '비 오니까 택시를 타고 가세요.',
      ],
      wrongStyle: ['비가 오니까 택시 타요.', '비 오니까 택시 타요.', '비가 오니까 택시 타.'],
    },
    {
      ...meta, level: 2, id: 'u08-i16', lesson: 4, theme, kind: 'phrase', korean: '걱정돼서 전화했어.', politeness: 'C',
      cue: 'To a friend: "I was worried, so I called."',
      accepted: [
        '걱정이 돼서 전화했어.', '걱정되어서 전화했어.', '나 걱정돼서 전화했어.', '나 걱정이 돼서 전화했어.', '나 걱정되어서 전화했어.', '난 걱정돼서 전화했어.', '난 걱정이 돼서 전화했어.',
        '난 걱정되어서 전화했어.', '나는 걱정돼서 전화했어.', '나는 걱정이 돼서 전화했어.', '나는 걱정되어서 전화했어.', '네가 걱정돼서 전화했어.', '네가 걱정이 돼서 전화했어.', '네가 걱정되어서 전화했어.',
        '너무 걱정돼서 전화했어.', '너무 걱정이 돼서 전화했어.', '너무 걱정되어서 전화했어.', '너 걱정돼서 전화했어.',
      ],
      wrongStyle: ['걱정돼서 전화했어요.', '저 걱정돼서 전화했어요.', '걱정이 돼서 전화했어요.'],
    },
    {
      ...meta, id: 'u08-i20', lesson: 4, theme, kind: 'word', korean: '영', politeness: 'N',
      cue: 'zero (Sino-Korean)',
      accepted: ['공'],
      example: example('P', '지금 영 도예요.', 'It\'s zero degrees now.', [
        '지금 0도예요.', '지금 영 도입니다.', '지금 0도입니다.', '지금은 영 도예요.', '지금은 0도예요.', '지금은 영 도입니다.', '지금은 0도입니다.', '지금 밖은 영 도예요.', '지금 밖은 0도예요.',
        '지금 밖은 영 도입니다.', '지금 밖은 0도입니다.', '밖은 지금 영 도예요.', '밖은 지금 0도예요.', '밖은 지금 영 도입니다.', '밖은 지금 0도입니다.', '영 도예요.', '0도예요.', '영 도입니다.',
        '0도입니다.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'A spring walk',
      lines: [
        said('A', 'C', '오늘 날씨 진짜 좋다!', "The weather's really nice today!"),
        said('B', 'C', '맞아. 어제는 추웠어. 그런데 오늘은 봄이야!', "Yeah. It was cold yesterday. But today it's spring!"),
        said('A', 'C', '날씨가 좋아서 기분이 좋아.', "The weather's nice, so I'm in a good mood."),
        said('B', 'C', '나도. 꽃도 많이 피었어. 사진 찍을까?', 'Me too. Lots of flowers are out too. Shall we take a photo?'),
        said('A', 'C', '응! 그런데 많이 걸어서 좀 더워.', "Yes! But we've walked a lot, so I'm a bit hot."),
        said('B', 'C', '나 물 있어. 여기, 이거 마셔.', 'I have water. Here, drink this.'),
        said('A', 'C', '고마워! 너랑 같이 와서 진짜 좋아.', "Thanks! I'm really happy I came with you."),
        said('B', 'C', '그럼 다음에 또 오자!', "Then let's come again sometime!"),
      ],
      questions: [
        { prompt: 'What does B suggest?', options: ['Taking a photo', 'Buying water', 'Going home'], answer: 0 },
        { prompt: 'Why is A hot?', options: ['The sun is strong', 'A drank hot coffee', 'They walked a lot'], answer: 2 },
      ],
    },
    {
      lesson: 2,
      title: 'A rainy day',
      lines: [
        line('P', '여름이에요. 아침에 비가 많이 왔어요.', "It's summer. It rained a lot in the morning."),
        line('P', '비가 와서 친구를 못 만났어요.', "It rained, so I couldn't meet my friend. (못 before a verb means \"can't\" or \"couldn't.\")"),
        line('P', '그래서 좀 슬펐어요.', 'So I was a little sad.'),
        line('P', '집에서 혼자 영화를 봤어요.', 'I watched a movie alone at home.'),
        line('P', '그런데 오후에 친구가 우리 집에 왔어요.', 'But in the afternoon, my friend came to my place.'),
        line('P', '친구가 과일하고 빵도 사 왔어요.', 'My friend brought fruit and bread too.'),
        line('P', '지금은 기분이 아주 좋아요. 비도 좋아요!', "Now I'm in a very good mood. I even like the rain!"),
      ],
      questions: [
        { prompt: 'Why was the writer sad?', options: ["The writer couldn't meet a friend", 'The movie was sad', 'The writer was sick'], answer: 0 },
        { prompt: 'What did the friend bring?', options: ['An umbrella', 'Fruit and bread', 'Coffee'], answer: 1 },
      ],
    },
    {
      lesson: 3,
      title: 'Before going out in the heat',
      lines: [
        said('엄마', 'C', '오늘 정말 더워. 지금 나가?', "It's really hot today. Are you going out now?"),
        said('A', 'P', '네, 친구하고 운동하러 공원에 가요.', "Yes, I'm going to the park to exercise with a friend."),
        said('엄마', 'C', '더우니까 물 많이 마셔. 모자도 써.', "It's hot, so drink lots of water. Wear a hat too."),
        said('A', 'P', '모자는 답답해서 싫어요.', "I don't like hats because they feel stuffy."),
        said('엄마', 'C', '안 돼! 작년 여름에도 머리 아팠잖아.', 'No way! You got a headache last summer too, remember?'),
        said('A', 'P', '알았어요, 쓸게요. 엄마, 화났어요?', "Okay, I'll wear one. Mom, are you angry?"),
        said('엄마', 'C', '아니, 걱정돼서 그래. 일찍 와!', "No, I'm just worried. Come home early!"),
        said('A', 'P', '네! 여섯 시까지 올게요.', "Okay! I'll be back by six."),
      ],
      questions: [
        { prompt: "Why doesn't A like hats?", options: ["They're expensive", "They're stuffy", "They're too big"], answer: 1 },
        { prompt: 'How does Mom feel?', options: ['Angry', 'Sad', 'Worried'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'A call on a windy night',
      lines: [
        said('A', 'C', '너 지금 어디야? 집이야?', 'Where are you now? At home?'),
        said('B', 'C', '아니, 아직 버스 안이야. 무슨 일 있어?', "No, I'm still on the bus. Is something wrong?"),
        said('A', 'C', '아니, 걱정돼서 전화했어. 바람이 많이 불어.', "No, I was worried, so I called. It's really windy."),
        said('B', 'C', '고마워. 여기는 눈도 와.', "Thanks. It's snowing here too."),
        said('A', 'C', '눈이 오니까 길 조심해!', "It's snowing, so be careful on the road!"),
        said('B', 'C', '알았어. 나는 겨울이 제일 싫어!', 'Okay. I hate winter the most!'),
        said('A', 'C', '추우니까 우리 집에 와. 따뜻한 차 있어.', "It's cold, so come to my place. I have warm tea."),
        said('B', 'C', '정말? 그럼 지금 갈게!', "Really? Then I'll come now!"),
      ],
      questions: [
        { prompt: 'Where is B?', options: ['On the bus', 'At home', "At A's place"], answer: 0 },
        { prompt: 'What does A have at home?', options: ['Warm soup', 'A warm coat', 'Warm tea'], answer: 2 },
      ],
    },
    {
      lesson: 5,
      title: 'Your favorite season',
      lines: [
        said('A', 'P', '어느 계절을 제일 좋아해요?', 'Which season do you like best?'),
        said('B', 'P', '가을이요. 시원해서 기분이 좋아요.', "Fall. It's cool, so it puts me in a good mood."),
        said('A', 'P', '저는 겨울이요. 눈이 와서 좋아요.', 'Winter for me. I like it because it snows.'),
        said('B', 'P', '겨울은 너무 추워요. 바람도 많이 불어요.', "Winter is too cold. It's very windy too."),
        said('A', 'P', '그럼 여름은 어때요?', 'Then how about summer?'),
        said('B', 'P', '여름은 비가 많이 와서 싫어요.', "I don't like summer because it rains a lot."),
        said('A', 'P', '봄은요? 꽃이 많아서 예뻐요.', "What about spring? It's pretty because there are lots of flowers."),
        said('B', 'P', '봄도 좋아요. 그래도 가을이 제일 좋아요!', 'I like spring too. Still, I like fall best!'),
      ],
      questions: [
        { prompt: 'Why does A like winter?', options: ['It snows', "It's windy", "It doesn't rain"], answer: 0 },
        { prompt: "What is B's favorite season?", options: ['Spring', 'Fall', 'Winter'], answer: 1 },
      ],
    },
  ],
  soundRule: null,
};

export default u08;
