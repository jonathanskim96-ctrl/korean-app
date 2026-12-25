import type { Line, Politeness, Unit } from '../types';

const theme = 'Around town';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });

const u07: Unit = {
  id: 'u07',
  number: 7,
  theme,
  mainPattern: 'Going to do something: -(으)러 가다',
  pattern: {
    title: 'Going to do something: -(으)러 가다',
    text: '-(으)러 says what you go or come somewhere to do. '
      + 'Add 러 to a verb stem that ends in a vowel or ㄹ (사러, 놀러), and 으러 after any other consonant (먹으러). '
      + 'The main verb must be a movement verb, such as 가다 or 오다. '
      + 'The place can go before or after the purpose. '
      + 'Learn 오른쪽으로 (to the right) as a chunk. Here, (으)로 shows direction.',
    examples: [
      line('P', '저는 점심 먹으러 가요.', "I'm going to have lunch."),
      line('C', '나 친구 집에 놀러 가.', "I'm going to a friend's place to hang out."),
      line('P', '친구가 한국어를 배우러 왔어요.', 'My friend came to learn Korean.'),
      line('H', '왼쪽으로 가세요.', 'Go left, please.'),
    ],
  },
  basic: null,
  items: [
    {
      ...meta, id: 'u07-i01', lesson: 1, theme, kind: 'word', korean: '지하철', politeness: 'N',
      cue: 'subway',
      accepted: ['전철'],
      notSameDayAs: ['u07-i05'],
      example: example('P', '저는 매일 지하철을 타요.', 'I take the subway every day.', [
        '저는 매일 지하철 타요.', '저는 매일 전철을 타요.', '저는 매일 전철 타요.', '전 매일 지하철을 타요.', '전 매일 지하철 타요.', '전 매일 전철을 타요.', '전 매일 전철 타요.',
        '저 매일 지하철을 타요.', '저 매일 지하철 타요.', '저 매일 전철을 타요.', '저 매일 전철 타요.', '매일 지하철을 타요.', '매일 지하철 타요.', '매일 전철을 타요.', '매일 전철 타요.',
        '저는 지하철을 매일 타요.', '저는 전철을 매일 타요.', '전 지하철을 매일 타요.', '전 전철을 매일 타요.', '지하철을 매일 타요.', '전철을 매일 타요.',
      ]),
    },
    {
      ...meta, id: 'u07-i02', lesson: 1, theme, kind: 'word', korean: '왼쪽', politeness: 'N',
      cue: 'left (the side or direction)',
      accepted: [],
      notSameDayAs: ['u07-i09'],
      example: example('P', '화장실은 왼쪽에 있어요.', 'The restroom is on the left.', ['화장실은 왼쪽이에요.', '화장실이 왼쪽에 있어요.', '화장실이 왼쪽이에요.', '화장실 왼쪽에 있어요.', '화장실 왼쪽이에요.', '왼쪽에 화장실이 있어요.', '왼쪽에 있어요.']),
    },
    {
      ...meta, id: 'u07-i03', lesson: 1, theme, kind: 'word', korean: '백화점', politeness: 'N',
      cue: 'department store',
      accepted: [],
      example: example('P', '선물 사러 백화점에 갔어요.', 'I went to the department store to buy a gift.', [
        '저는 선물 사러 백화점에 갔어요.', '저는 선물을 사러 백화점에 갔어요.', '전 선물 사러 백화점에 갔어요.', '전 선물을 사러 백화점에 갔어요.', '저 선물 사러 백화점에 갔어요.',
        '선물을 사러 백화점에 갔어요.', '저는 백화점에 선물 사러 갔어요.', '저는 백화점에 선물을 사러 갔어요.', '전 백화점에 선물 사러 갔어요.', '전 백화점에 선물을 사러 갔어요.',
        '저 백화점에 선물 사러 갔어요.', '저 백화점에 선물을 사러 갔어요.', '백화점에 선물 사러 갔어요.', '백화점에 선물을 사러 갔어요.',
      ]),
    },
    {
      ...meta, id: 'u07-i04', lesson: 1, theme, kind: 'phrase', korean: '저는 옷 사러 가요.', politeness: 'P',
      cue: 'To an aunt who asks where you\'re headed: "I\'m going to buy clothes."',
      accepted: [
        '저는 옷 사러 가고 있어요.', '저는 옷 사러 가는 중이에요.', '저는 옷 사러 가는 길이에요.', '저는 옷을 사러 가요.', '저는 옷을 사러 가고 있어요.', '저는 옷을 사러 가는 중이에요.',
        '저는 옷을 사러 가는 길이에요.', '전 옷 사러 가요.', '전 옷 사러 가고 있어요.', '전 옷 사러 가는 중이에요.', '전 옷 사러 가는 길이에요.', '전 옷을 사러 가요.', '전 옷을 사러 가고 있어요.',
        '전 옷을 사러 가는 중이에요.', '전 옷을 사러 가는 길이에요.', '저 옷 사러 가요.', '저 옷 사러 가고 있어요.', '저 옷 사러 가는 중이에요.', '저 옷 사러 가는 길이에요.', '옷 사러 가요.',
        '옷 사러 가고 있어요.', '옷 사러 가는 중이에요.', '옷 사러 가는 길이에요.', '옷을 사러 가요.', '옷을 사러 가고 있어요.', '옷을 사러 가는 중이에요.', '옷을 사러 가는 길이에요.',
        '저 지금 옷 사러 가요.', '저 지금 옷 사러 가고 있어요.', '저 지금 옷 사러 가는 중이에요.', '저 지금 옷 사러 가는 길이에요.', '저 지금 옷을 사러 가요.', '저 지금 옷을 사러 가고 있어요.',
        '저 지금 옷을 사러 가는 중이에요.', '저 지금 옷을 사러 가는 길이에요.', '지금 옷 사러 가요.', '지금 옷 사러 가고 있어요.', '지금 옷 사러 가는 중이에요.', '지금 옷 사러 가는 길이에요.',
        '지금 옷을 사러 가요.', '지금 옷을 사러 가고 있어요.', '지금 옷을 사러 가는 중이에요.', '지금 옷을 사러 가는 길이에요.', '저는 지금 옷 사러 가요.', '전 지금 옷 사러 가요.',
      ],
      wrongStyle: ['나는 옷 사러 가.', '난 옷 사러 가.', '나 옷 사러 가.'],
    },
    {
      ...meta, id: 'u07-i17', lesson: 1, theme, kind: 'word', korean: '어떻게', politeness: 'N',
      cue: 'how (in what way)',
      accepted: [],
      example: example('P', '지하철역에 어떻게 가요?', 'How do I get to the subway station?', [
        '지하철역에 어떻게 가면 돼요?', '지하철역에 어떻게 가야 돼요?', '지하철역에 어떻게 가야 해요?', '지하철역에 어떻게 가나요?', '지하철역까지 어떻게 가요?', '지하철역까지 어떻게 가면 돼요?',
        '지하철역까지 어떻게 가야 돼요?', '지하철역까지 어떻게 가야 해요?', '지하철역까지 어떻게 가나요?', '지하철역은 어떻게 가요?', '지하철역은 어떻게 가면 돼요?', '지하철역은 어떻게 가야 돼요?',
        '지하철역은 어떻게 가야 해요?', '지하철역은 어떻게 가나요?', '지하철역 어떻게 가요?', '지하철역 어떻게 가면 돼요?', '지하철역 어떻게 가야 돼요?', '지하철역 어떻게 가야 해요?', '지하철역 어떻게 가나요?',
        '전철역에 어떻게 가요?', '전철역에 어떻게 가면 돼요?', '전철역에 어떻게 가야 돼요?', '전철역에 어떻게 가야 해요?', '전철역에 어떻게 가나요?', '전철역까지 어떻게 가요?', '전철역까지 어떻게 가면 돼요?',
        '전철역까지 어떻게 가야 돼요?', '전철역까지 어떻게 가야 해요?', '전철역까지 어떻게 가나요?', '전철역은 어떻게 가요?', '전철역은 어떻게 가면 돼요?', '전철역은 어떻게 가야 돼요?', '전철역은 어떻게 가야 해요?',
        '전철역은 어떻게 가나요?', '전철역 어떻게 가요?', '전철역 어떻게 가면 돼요?', '전철역 어떻게 가야 돼요?', '전철역 어떻게 가야 해요?', '전철역 어떻게 가나요?',
      ]),
    },
    {
      ...meta, id: 'u07-i05', lesson: 2, theme, kind: 'word', korean: '버스', politeness: 'N',
      cue: 'bus',
      accepted: [],
      notSameDayAs: ['u07-i01'],
      example: example('C', '버스가 아직 안 왔어.', "The bus hasn't come yet.", [
        '버스가 아직 안 와.', '버스가 아직 오지 않았어.', '버스 아직 안 왔어.', '버스 아직 안 와.', '버스 아직 오지 않았어.', '버스는 아직 안 왔어.', '버스는 아직 안 와.',
        '버스는 아직 오지 않았어.', '아직 버스가 안 왔어.', '아직 버스 안 왔어.', '아직 버스가 안 와.', '아직 버스 안 와.',
      ]),
    },
    {
      ...meta, id: 'u07-i06', lesson: 2, theme, kind: 'word', korean: '편의점', politeness: 'N',
      cue: 'convenience store',
      accepted: [],
      example: example('C', '나 물 사러 편의점에 가.', "I'm going to the convenience store to buy water.", [
        '나 물 사러 편의점에 가고 있어.', '나 물 사러 편의점에 가는 중이야.', '나 물을 사러 편의점에 가.', '나 물을 사러 편의점에 가고 있어.', '나 물을 사러 편의점에 가는 중이야.',
        '난 물 사러 편의점에 가.', '난 물 사러 편의점에 가고 있어.', '난 물 사러 편의점에 가는 중이야.', '난 물을 사러 편의점에 가.', '난 물을 사러 편의점에 가고 있어.',
        '난 물을 사러 편의점에 가는 중이야.', '나는 물 사러 편의점에 가.', '나는 물 사러 편의점에 가고 있어.', '나는 물 사러 편의점에 가는 중이야.', '나는 물을 사러 편의점에 가.',
        '나는 물을 사러 편의점에 가고 있어.', '나는 물을 사러 편의점에 가는 중이야.', '물 사러 편의점에 가.', '물 사러 편의점에 가고 있어.', '물 사러 편의점에 가는 중이야.', '물을 사러 편의점에 가.',
        '물을 사러 편의점에 가고 있어.', '물을 사러 편의점에 가는 중이야.', '나 편의점에 물 사러 가.', '나 편의점에 물 사러 가고 있어.', '나 편의점에 물 사러 가는 중이야.', '나 편의점에 물을 사러 가.',
        '나 편의점에 물을 사러 가고 있어.', '나 편의점에 물을 사러 가는 중이야.', '난 편의점에 물 사러 가.', '난 편의점에 물 사러 가고 있어.', '난 편의점에 물 사러 가는 중이야.',
        '난 편의점에 물을 사러 가.', '난 편의점에 물을 사러 가고 있어.', '난 편의점에 물을 사러 가는 중이야.', '나는 편의점에 물 사러 가.', '나는 편의점에 물 사러 가고 있어.',
        '나는 편의점에 물 사러 가는 중이야.', '나는 편의점에 물을 사러 가.', '나는 편의점에 물을 사러 가고 있어.', '나는 편의점에 물을 사러 가는 중이야.', '편의점에 물 사러 가.',
        '편의점에 물 사러 가고 있어.', '편의점에 물 사러 가는 중이야.', '편의점에 물을 사러 가.', '편의점에 물을 사러 가고 있어.', '편의점에 물을 사러 가는 중이야.', '나 물 사러 편의점 가.',
        '난 물 사러 편의점 가.', '나는 물 사러 편의점 가.', '물 사러 편의점 가.',
      ]),
    },
    {
      ...meta, id: 'u07-i07', lesson: 2, theme, kind: 'phrase', korean: '나 머리 자르러 가.', politeness: 'C',
      cue: 'To a friend who asks where you\'re headed: "I\'m going to get a haircut."',
      accepted: [
        '나 머리 자르러 가고 있어.', '나 머리 자르러 가는 중이야.', '나 머리 자르러 가는 길이야.', '나 머리를 자르러 가.', '나 머리를 자르러 가고 있어.', '나 머리를 자르러 가는 중이야.',
        '나 머리를 자르러 가는 길이야.', '난 머리 자르러 가.', '난 머리 자르러 가고 있어.', '난 머리 자르러 가는 중이야.', '난 머리 자르러 가는 길이야.', '난 머리를 자르러 가.',
        '난 머리를 자르러 가고 있어.', '난 머리를 자르러 가는 중이야.', '난 머리를 자르러 가는 길이야.', '나는 머리 자르러 가.', '나는 머리 자르러 가고 있어.', '나는 머리 자르러 가는 중이야.',
        '나는 머리 자르러 가는 길이야.', '나는 머리를 자르러 가.', '나는 머리를 자르러 가고 있어.', '나는 머리를 자르러 가는 중이야.', '나는 머리를 자르러 가는 길이야.', '머리 자르러 가.',
        '머리 자르러 가고 있어.', '머리 자르러 가는 중이야.', '머리 자르러 가는 길이야.', '머리를 자르러 가.', '머리를 자르러 가고 있어.', '머리를 자르러 가는 중이야.', '머리를 자르러 가는 길이야.',
        '나 지금 머리 자르러 가.', '나 지금 머리 자르러 가고 있어.', '나 지금 머리 자르러 가는 중이야.', '나 지금 머리 자르러 가는 길이야.', '나 지금 머리를 자르러 가.',
        '나 지금 머리를 자르러 가고 있어.', '나 지금 머리를 자르러 가는 중이야.', '나 지금 머리를 자르러 가는 길이야.', '지금 머리 자르러 가.', '지금 머리 자르러 가고 있어.',
        '지금 머리 자르러 가는 중이야.', '지금 머리 자르러 가는 길이야.', '지금 머리를 자르러 가.', '지금 머리를 자르러 가고 있어.', '지금 머리를 자르러 가는 중이야.', '지금 머리를 자르러 가는 길이야.',
        '나 머리 깎으러 가.', '난 머리 깎으러 가.', '나는 머리 깎으러 가.', '머리 깎으러 가.', '나 이발하러 가.',
      ],
      wrongStyle: ['저 머리 자르러 가요.', '저는 머리 자르러 가요.', '머리 자르러 가요.'],
    },
    {
      ...meta, id: 'u07-i08', lesson: 2, theme, kind: 'phrase', korean: '지하철역이 어디예요?', politeness: 'P',
      cue: 'To someone on the street: "Where is the subway station?"',
      accepted: [
        '지하철역이 어디에 있어요?', '지하철역이 어디 있어요?', '지하철역이 어디죠?', '지하철역이 어디인가요?', '지하철역은 어디예요?', '지하철역은 어디에 있어요?', '지하철역은 어디 있어요?',
        '지하철역은 어디죠?', '지하철역은 어디인가요?', '지하철역 어디예요?', '지하철역 어디에 있어요?', '지하철역 어디 있어요?', '지하철역 어디죠?', '지하철역 어디인가요?', '전철역이 어디예요?',
        '전철역이 어디에 있어요?', '전철역이 어디 있어요?', '전철역이 어디죠?', '전철역이 어디인가요?', '전철역은 어디예요?', '전철역은 어디에 있어요?', '전철역은 어디 있어요?', '전철역은 어디죠?',
        '전철역은 어디인가요?', '전철역 어디예요?', '전철역 어디에 있어요?', '전철역 어디 있어요?', '전철역 어디죠?', '전철역 어디인가요?', '저기요, 지하철역이 어디예요?',
        '저기요, 지하철역이 어디에 있어요?', '실례지만 지하철역이 어디예요?', '실례지만 지하철역이 어디에 있어요?', '혹시 지하철역이 어디예요?', '혹시 지하철역이 어디에 있어요?', '지하철역이 어디에 있나요?',
        '지하철역이 어디 있나요?', '지하철역은 어디에 있나요?', '지하철역은 어디 있나요?', '지하철역 어디에 있나요?', '지하철역 어디 있나요?', '지하철역이 어딘가요?', '지하철역은 어딘가요?',
        '전철역이 어디에 있나요?', '전철역이 어디 있나요?', '전철역은 어디에 있나요?', '전철역은 어디 있나요?', '전철역 어디에 있나요?', '전철역 어디 있나요?', '전철역이 어딘가요?', '전철역은 어딘가요?',
      ],
      wrongStyle: ['지하철역이 어디야?', '지하철역 어디야?', '지하철역이 어디에 있어?'],
    },
    {
      ...meta, id: 'u07-i18', lesson: 2, theme, kind: 'word', korean: '오다', politeness: 'N',
      cue: 'to come (dictionary form)',
      accepted: [],
      notSameDayAs: ['u03-i17'],
      example: example('P', '친구가 우리 집에 왔어요.', 'My friend came to my place.', [
        '친구가 저희 집에 왔어요.', '친구가 집에 왔어요.', '제 친구가 우리 집에 왔어요.', '제 친구가 저희 집에 왔어요.', '제 친구가 집에 왔어요.', '우리 집에 친구가 왔어요.', '우리 집에 제 친구가 왔어요.',
        '저희 집에 친구가 왔어요.', '저희 집에 제 친구가 왔어요.',
      ]),
    },
    {
      ...meta, id: 'u07-i09', lesson: 3, theme, kind: 'word', korean: '오른쪽', politeness: 'N',
      cue: 'right (the side or direction)',
      accepted: [],
      notSameDayAs: ['u07-i02'],
      example: example('P', '은행은 편의점 오른쪽에 있어요.', 'The bank is to the right of the convenience store.', [
        '은행은 편의점 오른쪽이에요.', '은행이 편의점 오른쪽에 있어요.', '은행이 편의점 오른쪽이에요.', '은행 편의점 오른쪽에 있어요.', '은행 편의점 오른쪽이에요.', '편의점 오른쪽에 은행이 있어요.',
        '편의점 오른쪽에 있어요.',
      ]),
    },
    {
      ...meta, id: 'u07-i10', lesson: 3, theme, kind: 'word', korean: '타다', politeness: 'N',
      cue: 'to ride, or to get on (dictionary form)',
      accepted: [],
      notSameDayAs: ['u07-i13'],
      example: example('P', '어제는 택시를 탔어요.', 'I took a taxi yesterday.', [
        '저는 어제 택시를 탔어요.', '저는 어제 택시 탔어요.', '전 어제 택시를 탔어요.', '전 어제 택시 탔어요.', '저 어제는 택시를 탔어요.', '저 어제는 택시 탔어요.', '저 어제 택시를 탔어요.',
        '저 어제 택시 탔어요.', '어제는 택시 탔어요.', '어제 택시를 탔어요.', '어제 택시 탔어요.', '어제 저는 택시를 탔어요.',
      ]),
    },
    {
      ...meta, id: 'u07-i11', lesson: 3, theme, kind: 'word', korean: '병원', politeness: 'N',
      cue: "hospital, or doctor's office",
      accepted: [],
      example: example('P', '병원은 몇 시에 문을 열어요?', "What time does the doctor's office open?", [
        '병원은 몇 시에 문 열어요?', '병원은 몇 시에 열어요?', '병원은 몇 시에 여나요?', '병원이 몇 시에 문을 열어요?', '병원이 몇 시에 문 열어요?', '병원이 몇 시에 열어요?', '병원이 몇 시에 여나요?',
        '병원 몇 시에 문을 열어요?', '병원 몇 시에 문 열어요?', '병원 몇 시에 열어요?', '병원 몇 시에 여나요?', '몇 시에 병원이 문을 열어요?', '몇 시에 병원 문을 열어요?',
      ]),
    },
    {
      ...meta, id: 'u07-i12', lesson: 3, theme, kind: 'phrase', korean: '책 빌리러 도서관에 갔어요.', politeness: 'P',
      cue: 'To an aunt: "I went to the library to borrow books."',
      accepted: [
        '저는 책 빌리러 도서관에 갔어요.', '저는 책 빌리러 도서관에 갔다 왔어요.', '저는 책을 빌리러 도서관에 갔어요.', '저는 책을 빌리러 도서관에 갔다 왔어요.', '전 책 빌리러 도서관에 갔어요.',
        '전 책 빌리러 도서관에 갔다 왔어요.', '전 책을 빌리러 도서관에 갔어요.', '전 책을 빌리러 도서관에 갔다 왔어요.', '저 책 빌리러 도서관에 갔어요.', '저 책 빌리러 도서관에 갔다 왔어요.',
        '책 빌리러 도서관에 갔다 왔어요.', '책을 빌리러 도서관에 갔어요.', '책을 빌리러 도서관에 갔다 왔어요.', '저는 도서관에 책 빌리러 갔어요.', '저는 도서관에 책 빌리러 갔다 왔어요.',
        '저는 도서관에 책을 빌리러 갔어요.', '저는 도서관에 책을 빌리러 갔다 왔어요.', '전 도서관에 책 빌리러 갔어요.', '전 도서관에 책 빌리러 갔다 왔어요.', '전 도서관에 책을 빌리러 갔어요.',
        '전 도서관에 책을 빌리러 갔다 왔어요.', '저 도서관에 책 빌리러 갔어요.', '저 도서관에 책 빌리러 갔다 왔어요.', '저 도서관에 책을 빌리러 갔어요.', '저 도서관에 책을 빌리러 갔다 왔어요.',
        '도서관에 책 빌리러 갔어요.', '도서관에 책 빌리러 갔다 왔어요.', '도서관에 책을 빌리러 갔어요.', '도서관에 책을 빌리러 갔다 왔어요.',
      ],
      wrongStyle: ['책 빌리러 도서관에 갔어.', '나 책 빌리러 도서관에 갔어.', '도서관에 책 빌리러 갔어.'],
    },
    {
      ...meta, id: 'u07-i19', lesson: 3, theme, kind: 'word', korean: '누구', politeness: 'N',
      cue: 'who (as in "Who is it?")',
      accepted: [],
      example: example('P', '도서관에 누구하고 갔어요?', 'Who did you go to the library with?', [
        '도서관에 누구랑 갔어요?', '도서관에 누구와 갔어요?', '도서관에 누구하고 같이 갔어요?', '도서관에 누구랑 같이 갔어요?', '도서관에 누구와 같이 갔어요?', '도서관에 누구와 함께 갔어요?',
        '도서관 누구하고 갔어요?', '도서관 누구랑 갔어요?', '도서관 누구와 갔어요?', '도서관 누구하고 같이 갔어요?', '도서관 누구랑 같이 갔어요?', '도서관 누구와 같이 갔어요?', '도서관 누구와 함께 갔어요?',
        '도서관에는 누구하고 갔어요?', '도서관에는 누구랑 갔어요?', '도서관에는 누구와 갔어요?', '도서관에는 누구하고 같이 갔어요?', '도서관에는 누구랑 같이 갔어요?', '도서관에는 누구와 같이 갔어요?',
        '도서관에는 누구와 함께 갔어요?', '누구하고 도서관에 갔어요?', '누구하고 도서관 갔어요?', '누구랑 도서관에 갔어요?', '누구랑 도서관 갔어요?', '누구와 도서관에 갔어요?', '누구와 도서관 갔어요?',
        '누구하고 같이 도서관에 갔어요?', '누구하고 같이 도서관 갔어요?', '누구랑 같이 도서관에 갔어요?', '누구랑 같이 도서관 갔어요?',
      ]),
    },
    {
      ...meta, id: 'u07-i13', lesson: 4, theme, kind: 'word', korean: '내리다', politeness: 'N',
      cue: 'to get off, as from a bus or train (dictionary form)',
      accepted: [],
      notSameDayAs: ['u07-i10'],
      example: example('P', '저는 여기서 내려요.', "I'm getting off here.", [
        '저는 여기에서 내려요.', '저는 이번에 내려요.', '전 여기서 내려요.', '전 여기에서 내려요.', '전 이번에 내려요.', '저 여기서 내려요.', '저 여기에서 내려요.', '저 이번에 내려요.',
        '여기서 내려요.', '여기에서 내려요.', '이번에 내려요.',
      ]),
    },
    {
      ...meta, id: 'u07-i14', lesson: 4, theme, kind: 'word', korean: '우체국', politeness: 'N',
      cue: 'post office',
      accepted: [],
      example: example('P', '소포 보내러 우체국에 가요.', "I'm going to the post office to send a package.", [
        '저는 소포 보내러 우체국에 가요.', '저는 소포 보내러 우체국에 가고 있어요.', '저는 소포 부치러 우체국에 가요.', '저는 소포 부치러 우체국에 가고 있어요.', '저는 소포를 보내러 우체국에 가요.',
        '저는 소포를 보내러 우체국에 가고 있어요.', '저는 소포를 부치러 우체국에 가요.', '저는 소포를 부치러 우체국에 가고 있어요.', '저는 택배 보내러 우체국에 가요.', '저는 택배 보내러 우체국에 가고 있어요.',
        '저는 택배 부치러 우체국에 가요.', '저는 택배 부치러 우체국에 가고 있어요.', '저는 택배를 보내러 우체국에 가요.', '저는 택배를 보내러 우체국에 가고 있어요.', '저는 택배를 부치러 우체국에 가요.',
        '저는 택배를 부치러 우체국에 가고 있어요.', '전 소포 보내러 우체국에 가요.', '전 소포 보내러 우체국에 가고 있어요.', '전 소포 부치러 우체국에 가요.', '전 소포 부치러 우체국에 가고 있어요.',
        '전 소포를 보내러 우체국에 가요.', '전 소포를 보내러 우체국에 가고 있어요.', '전 소포를 부치러 우체국에 가요.', '전 소포를 부치러 우체국에 가고 있어요.', '전 택배 보내러 우체국에 가요.',
        '전 택배 보내러 우체국에 가고 있어요.', '전 택배 부치러 우체국에 가요.', '전 택배 부치러 우체국에 가고 있어요.', '전 택배를 보내러 우체국에 가요.', '전 택배를 보내러 우체국에 가고 있어요.',
        '전 택배를 부치러 우체국에 가요.', '전 택배를 부치러 우체국에 가고 있어요.', '저 소포 보내러 우체국에 가요.', '저 소포 보내러 우체국에 가고 있어요.', '저 소포 부치러 우체국에 가요.',
        '저 소포 부치러 우체국에 가고 있어요.', '저 택배 보내러 우체국에 가요.', '저 택배 보내러 우체국에 가고 있어요.', '저 택배 부치러 우체국에 가요.', '저 택배 부치러 우체국에 가고 있어요.',
        '소포 보내러 우체국에 가고 있어요.', '소포 부치러 우체국에 가요.', '소포 부치러 우체국에 가고 있어요.', '소포를 보내러 우체국에 가요.', '소포를 보내러 우체국에 가고 있어요.',
        '소포를 부치러 우체국에 가요.', '소포를 부치러 우체국에 가고 있어요.', '택배 보내러 우체국에 가요.', '택배 보내러 우체국에 가고 있어요.', '택배 부치러 우체국에 가요.',
        '택배 부치러 우체국에 가고 있어요.', '택배를 보내러 우체국에 가요.', '택배를 보내러 우체국에 가고 있어요.', '택배를 부치러 우체국에 가요.', '택배를 부치러 우체국에 가고 있어요.',
        '저는 우체국에 소포 보내러 가요.', '저는 우체국에 소포 보내러 가고 있어요.', '저는 우체국에 소포 부치러 가요.', '저는 우체국에 소포 부치러 가고 있어요.', '저는 우체국에 소포를 보내러 가요.',
        '저는 우체국에 소포를 보내러 가고 있어요.', '저는 우체국에 소포를 부치러 가요.', '저는 우체국에 소포를 부치러 가고 있어요.', '저는 우체국에 택배 보내러 가요.', '저는 우체국에 택배 보내러 가고 있어요.',
        '저는 우체국에 택배 부치러 가요.', '저는 우체국에 택배 부치러 가고 있어요.', '저는 우체국에 택배를 보내러 가요.', '저는 우체국에 택배를 보내러 가고 있어요.', '저는 우체국에 택배를 부치러 가요.',
        '저는 우체국에 택배를 부치러 가고 있어요.', '전 우체국에 소포 보내러 가요.', '전 우체국에 소포 보내러 가고 있어요.', '전 우체국에 소포 부치러 가요.', '전 우체국에 소포 부치러 가고 있어요.',
        '전 우체국에 소포를 보내러 가요.', '전 우체국에 소포를 보내러 가고 있어요.', '전 우체국에 소포를 부치러 가요.', '전 우체국에 소포를 부치러 가고 있어요.', '전 우체국에 택배 보내러 가요.',
        '전 우체국에 택배 보내러 가고 있어요.', '전 우체국에 택배 부치러 가요.', '전 우체국에 택배 부치러 가고 있어요.', '전 우체국에 택배를 보내러 가요.', '전 우체국에 택배를 보내러 가고 있어요.',
        '전 우체국에 택배를 부치러 가요.', '전 우체국에 택배를 부치러 가고 있어요.', '저 우체국에 소포 보내러 가요.', '저 우체국에 소포 보내러 가고 있어요.', '저 우체국에 소포 부치러 가요.',
        '저 우체국에 소포 부치러 가고 있어요.', '저 우체국에 소포를 보내러 가요.', '저 우체국에 소포를 보내러 가고 있어요.', '저 우체국에 소포를 부치러 가요.', '저 우체국에 소포를 부치러 가고 있어요.',
        '저 우체국에 택배 보내러 가요.', '저 우체국에 택배 보내러 가고 있어요.', '저 우체국에 택배 부치러 가요.', '저 우체국에 택배 부치러 가고 있어요.', '저 우체국에 택배를 보내러 가요.',
        '저 우체국에 택배를 보내러 가고 있어요.', '저 우체국에 택배를 부치러 가요.', '저 우체국에 택배를 부치러 가고 있어요.', '우체국에 소포 보내러 가요.', '우체국에 소포 보내러 가고 있어요.',
        '우체국에 소포 부치러 가요.', '우체국에 소포 부치러 가고 있어요.', '우체국에 소포를 보내러 가요.', '우체국에 소포를 보내러 가고 있어요.', '우체국에 소포를 부치러 가요.',
        '우체국에 소포를 부치러 가고 있어요.', '우체국에 택배 보내러 가요.', '우체국에 택배 보내러 가고 있어요.', '우체국에 택배 부치러 가요.', '우체국에 택배 부치러 가고 있어요.',
        '우체국에 택배를 보내러 가요.', '우체국에 택배를 보내러 가고 있어요.', '우체국에 택배를 부치러 가요.', '우체국에 택배를 부치러 가고 있어요.',
      ]),
    },
    {
      ...meta, id: 'u07-i15', lesson: 4, theme, kind: 'phrase', korean: '여기서 오른쪽으로 가세요.', politeness: 'H',
      cue: 'To an older woman asking the way: "Go right from here."',
      accepted: [
        '여기서 오른쪽으로 가시면 돼요.', '여기서 오른쪽으로 가시면 됩니다.', '여기서 오른쪽으로 가십시오.', '여기서 오른쪽으로 도세요.', '여기서 우회전하세요.', '여기에서 오른쪽으로 가세요.',
        '여기에서 오른쪽으로 가시면 돼요.', '여기에서 오른쪽으로 가시면 됩니다.', '여기에서 오른쪽으로 가십시오.', '여기에서 오른쪽으로 도세요.', '여기에서 우회전하세요.',
      ],
      wrongStyle: ['여기서 오른쪽으로 가요.', '여기서 오른쪽으로 가.'],
    },
    {
      ...meta, id: 'u07-i16', lesson: 4, theme, kind: 'phrase', korean: '우리 집에 저녁 먹으러 와.', politeness: 'C',
      cue: 'To a friend: "Come to my place for dinner." (use 우리)',
      accepted: [
        '우리 집에 저녁을 먹으러 와.', '우리 집에 저녁밥 먹으러 와.', '우리 집으로 저녁 먹으러 와.', '우리 집으로 저녁을 먹으러 와.', '우리 집으로 저녁밥 먹으러 와.', '너 우리 집에 저녁 먹으러 와.',
        '너 우리 집에 저녁을 먹으러 와.', '너 우리 집에 저녁밥 먹으러 와.', '저녁 먹으러 우리 집에 와.', '저녁 먹으러 우리 집으로 와.', '저녁을 먹으러 우리 집에 와.', '저녁을 먹으러 우리 집으로 와.',
        '저녁밥 먹으러 우리 집에 와.', '저녁밥 먹으러 우리 집으로 와.', '저녁 먹으러 우리 집 와.',
      ],
      wrongStyle: ['우리 집에 저녁 먹으러 와요.', '저녁 먹으러 우리 집에 와요.', '저희 집에 저녁 드시러 오세요.'],
    },
    {
      ...meta, id: 'u07-i20', lesson: 4, theme, kind: 'word', korean: '사다', politeness: 'N',
      cue: 'to buy (dictionary form)',
      accepted: [],
      notSameDayAs: ['u09-i13'],
      example: example('P', '편의점에서 물을 샀어요.', 'I bought water at a convenience store.', [
        '저는 편의점에서 물을 샀어요.', '저는 편의점에서 물 샀어요.', '저는 편의점에서 물을 하나 샀어요.', '저는 편의점에서 물 하나 샀어요.', '전 편의점에서 물을 샀어요.', '전 편의점에서 물 샀어요.',
        '전 편의점에서 물을 하나 샀어요.', '전 편의점에서 물 하나 샀어요.', '편의점에서 물 샀어요.', '편의점에서 물을 하나 샀어요.', '편의점에서 물 하나 샀어요.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'A gift for Mom',
      lines: [
        said('A', 'C', '안녕! 어디 가?', 'Hi! Where are you going?'),
        said('B', 'C', '백화점에 선물 사러 가. 내일이 엄마 생신이야.', "To the department store to buy a gift. Tomorrow is my mom's birthday. (생신 is the respectful word for 생일.)"),
        said('A', 'C', '진짜? 나도 옷 사러 거기 가. 같이 가자!', "Really? I'm going there too, to buy clothes. Let's go together! (-자 is \"let's,\" with friends.)"),
        said('B', 'C', '좋아! 지하철역은 어느 쪽이야?', 'Great! Which way is the subway station?'),
        said('A', 'C', '저기 은행 보여? 은행 왼쪽에 있어.', "See the bank over there? It's to the left of the bank."),
        said('B', 'C', '아, 보여. 그런데 선물은 뭐가 좋을까?', 'Oh, I see it. By the way, what would make a good gift?'),
        said('A', 'C', '가방 어때? 우리 엄마는 가방을 좋아해.', 'How about a bag? My mom likes bags.'),
        said('B', 'C', '좋다! 우리 엄마도 가방 좋아해.', 'Good idea! My mom likes bags too.'),
      ],
      questions: [
        { prompt: 'Where is the subway station?', options: ['To the left of the bank', 'To the right of the bank', 'In front of the department store'], answer: 0 },
        { prompt: 'Why is A going to the department store?', options: ['To buy a gift', 'To buy clothes', "To meet A's mom"], answer: 1 },
      ],
    },
    {
      lesson: 2,
      title: 'Which way is the station?',
      lines: [
        said('A', 'P', '저기요, 지하철역이 어디예요?', 'Excuse me, where is the subway station?'),
        said('B', 'H', '저기 편의점 보이세요? 편의점 왼쪽에 있어요.', "Do you see the convenience store over there? It's to the left of it."),
        said('A', 'P', '아, 네. 여기서 멀어요?', 'Oh, okay. Is it far from here?'),
        said('B', 'P', '아니요, 걸어서 오 분이에요.', "No, it's five minutes on foot."),
        said('A', 'P', '저는 백화점에 가요. 버스도 있어요?', "I'm going to the department store. Is there a bus too?"),
        said('B', 'H', '네, 저기서 타세요. 버스가 더 빨라요.', 'Yes, catch it over there. The bus is faster.'),
        said('A', 'P', '그럼 버스를 탈게요. 감사합니다!', "Then I'll take the bus. Thank you!"),
      ],
      questions: [
        { prompt: 'Where is the subway station?', options: ['Next to the department store', 'To the left of the convenience store', 'To the right of the convenience store'], answer: 1 },
        { prompt: 'How will A get to the department store?', options: ['By bus', 'By subway', 'On foot'], answer: 0 },
      ],
    },
    {
      lesson: 3,
      title: 'Bus or subway?',
      lines: [
        said('A', 'C', '나 오늘 우체국 옆 병원에 가. 버스 탈까, 지하철 탈까?', "I'm going to the doctor's office next to the post office today. Should I take the bus or the subway?"),
        said('B', 'C', '어디 아파?', 'Are you sick?'),
        said('A', 'C', '감기야. 목이 많이 아파.', "It's a cold. My throat hurts a lot."),
        said('B', 'C', '그럼 지하철을 타. 지금 길이 많이 막혀.', "Then take the subway. There's a lot of traffic right now."),
        said('A', 'C', '알았어. 병원은 역에서 가까워?', "Okay. Is the doctor's office close to the station?"),
        said('B', 'C', '응, 역 바로 오른쪽에 있어.', "Yes, it's just to the right of the station."),
        said('A', 'C', '고마워. 너는 지금 어디 가?', 'Thanks. Where are you going now?'),
        said('B', 'C', '나는 책 빌리러 도서관에 가. 빨리 나아!', "I'm going to the library to borrow books. Get well soon!"),
      ],
      questions: [
        { prompt: 'Why does B suggest the subway?', options: ["It's cheaper", 'The roads are busy', "The bus doesn't go there"], answer: 1 },
        { prompt: 'Where is B going?', options: ["To the doctor's office", 'To the convenience store', 'To the library'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'Finding the post office',
      lines: [
        said('A', 'P', '저기요, 우체국은 어디서 내려요?', 'Excuse me, where do I get off for the post office?'),
        said('B', 'H', '다음 역에서 내리세요.', 'Get off at the next station.'),
        said('A', 'P', '그다음에는 어디로 가요?', 'And where do I go after that?'),
        said('B', 'H', '역에서 오른쪽으로 가세요. 편의점이 있어요.', "Go right from the station. There's a convenience store."),
        said('A', 'P', '네, 오른쪽이요. 거기서 멀어요?', 'Okay, to the right. Is it far from there?'),
        said('B', 'P', '아니요, 편의점 바로 왼쪽에 있어요.', "No, it's just to the left of the convenience store."),
        said('A', 'P', '감사합니다. 오늘 몇 시에 문을 닫아요?', 'Thank you. What time does it close today?'),
        said('B', 'P', '여섯 시에 닫아요. 아직 시간 있어요.', 'It closes at six. You still have time.'),
      ],
      questions: [
        { prompt: 'Where should A get off?', options: ['At this station', 'At the next station', 'Two stations from here'], answer: 1 },
        { prompt: 'When does the post office close today?', options: ['At six', 'At five', 'At seven'], answer: 0 },
      ],
    },
    {
      lesson: 5,
      title: 'A day of errands',
      lines: [
        line('P', '저는 어제 아주 바빴어요.', 'I was very busy yesterday.'),
        line('P', '아침에는 소포 보내러 우체국에 갔어요.', 'In the morning, I went to the post office to send a package.'),
        line('P', '그다음에 책을 빌리러 도서관에 갔어요.', 'After that, I went to the library to borrow books.'),
        line('P', '오후에는 버스를 탔어요. 백화점 앞에서 내렸어요.', 'In the afternoon, I took the bus. I got off in front of the department store.'),
        line('P', '백화점에서 친구 선물을 샀어요.', 'At the department store, I bought a gift for a friend.'),
        line('P', '저녁에는 친구 집에 밥 먹으러 갔어요.', "In the evening, I went to my friend's place to eat."),
        line('P', '정말 재미있었어요. 그런데 다리가 아팠어요.', 'It was really fun. But my legs hurt.'),
      ],
      questions: [
        { prompt: 'Where did the writer go first?', options: ['The library', 'The department store', 'The post office'], answer: 2 },
        { prompt: 'What did the writer do in the evening?', options: ["Ate at a friend's place", 'Borrowed books', 'Bought a gift'], answer: 0 },
      ],
    },
  ],
  soundRule: {
    ...meta,
    politeness: 'N',
    title: 'ㅎ joins or fades',
    text: 'When ㅎ meets ㄱ, ㄷ, ㅂ, or ㅈ, the two join into ㅋ, ㅌ, ㅍ, or ㅊ. '
      + "When ㅎ ends a syllable and a vowel comes next, you don't hear it.",
    examples: [
      { written: '백화점', sounds: '배콰점', english: 'department store' },
      { written: '좋아요', sounds: '조아요', english: 'is good, or I like it' },
      { written: '많이', sounds: '마니', english: 'a lot' },
    ],
  },
};

export default u07;
