import type { Line, Politeness, Unit } from '../types';

const theme = 'My week';
const meta = { level: 1, source: 'AI-written', status: 'unchecked' } as const;
const line = (politeness: Politeness, korean: string, english: string): Line => ({ ...meta, politeness, korean, english });
const said = (speaker: string, politeness: Politeness, korean: string, english: string) =>
  ({ ...line(politeness, korean, english), speaker });
const example = (politeness: 'C' | 'P' | 'H', korean: string, english: string, accepted: string[] = []) =>
  ({ ...line(politeness, korean, english), accepted });
/** Every combination of the parts in order, without the main answer. '' means the part is left out. */
const mix = (main: string, ...parts: string[][]): string[] =>
  parts.reduce((all, part) => all.flatMap((a) => part.map((b) => `${a} ${b}`.trim())), ['']).filter((s) => s !== main);

const u05: Unit = {
  id: 'u05',
  number: 5,
  theme,
  mainPattern: 'Past tense: -았/었어요',
  pattern: {
    title: 'Past tense: -았/었어요',
    text: 'Start from the 해요 form. Take off 요, and add ㅆ어요: 가요 becomes 갔어요, 먹어요 becomes 먹었어요, and 해요 becomes 했어요. '
      + '이에요 is different: use 이었어요 after a consonant, and 였어요 after a vowel. '
      + 'With friends, drop the last 요. For "not," 안 still goes before the verb. '
      + 'With an action made of a noun plus 하다, it goes in the middle: 청소 안 했어요. '
      + 'Dates use Sino-Korean numbers plus 월 and 일: 이십 일 is the 20th. But June is 유월, and October is 시월. '
      + 'The months in order: 일월, 이월, 삼월, 사월, 오월, 유월, 칠월, 팔월, 구월, 시월, 십일월, and 십이월.',
    examples: [
      line('P', '아침에 커피를 마셨어요.', 'I drank coffee in the morning.'),
      line('C', '어제 집에서 영화 봤어.', 'I watched a movie at home yesterday.'),
      line('P', '저는 아침을 안 먹었어요.', "I didn't eat breakfast."),
      line('P', '작년에는 학생이었어요.', 'Last year, I was a student.'),
    ],
  },
  basic: null,
  items: [
    {
      ...meta, id: 'u05-i01', lesson: 1, theme, kind: 'word', korean: '일월', politeness: 'N',
      cue: 'January (in Hangul, not digits)',
      accepted: [],
      notSameDayAs: ['u05-i09'],
      example: example('P', '일월에 한국어 수업을 시작했어요.', 'I started a Korean class in January.', [
        ...mix('일월에 한국어 수업을 시작했어요.', ['저는', '전', '저', ''], ['일월에', '1월에'], ['한국어 수업을', '한국어 수업'], ['시작했어요.']),
        '한국어 수업을 일월에 시작했어요.', '한국어 수업을 1월에 시작했어요.', '저는 한국어 수업을 일월에 시작했어요.', '저는 한국어 수업을 1월에 시작했어요.',
      ]),
    },
    {
      ...meta, id: 'u05-i02', lesson: 1, theme, kind: 'word', korean: '일어나다', politeness: 'N',
      cue: 'to get up (dictionary form)',
      accepted: [],
      example: example('P', '오늘은 일곱 시에 일어났어요.', 'I got up at seven today.', [
        ...mix('오늘은 일곱 시에 일어났어요.', ['저는', '전', '저', ''], ['오늘은', '오늘'], ['일곱 시에', '7시에'], ['일어났어요.']),
        '오늘 저는 일곱 시에 일어났어요.', '오늘 저는 7시에 일어났어요.', '오늘 아침 일곱 시에 일어났어요.', '오늘 아침에 일곱 시에 일어났어요.', '오늘 아침 7시에 일어났어요.', '오늘 아침에 7시에 일어났어요.',
      ]),
    },
    {
      ...meta, id: 'u05-i03', lesson: 1, theme, kind: 'word', korean: '어제', politeness: 'N',
      cue: 'yesterday',
      accepted: ['어저께'],
      example: example('C', '어제 뭐 했어?', 'What did you do yesterday?', [
        ...mix('어제 뭐 했어?', ['너', '넌', '너는', ''], ['어제', '어제는', '어젠'], ['뭐 했어?', '뭐 했니?']),
        '어제 너 뭐 했어?', '어제 너는 뭐 했어?', '어제 넌 뭐 했어?',
      ]),
    },
    {
      ...meta, id: 'u05-i04', lesson: 1, theme, kind: 'phrase', korean: '어제 친구를 만났어요.', politeness: 'P',
      cue: 'To an aunt: "I met a friend yesterday."',
      accepted: [
        // 저 only goes before 어제: 저 친구 means "that friend."
        ...mix('어제 친구를 만났어요.', ['저는', '전', '저', ''], ['어제', '어제는'], ['친구를', '친구', '제 친구를', '친구 한 명을'], ['만났어요.', '봤어요.']),
        ...mix('', ['저는', '전', '저', ''], ['어제', '어제는'], ['친구랑', '친구하고'], ['만났어요.']),
        '어제 저는 친구를 만났어요.', '어제 전 친구를 만났어요.', '어제 저는 친구 만났어요.',
      ],
      wrongStyle: ['어제 친구를 만났어.', '어제 친구 만났어.', '나 어제 친구 만났어.'],
    },
    {
      ...meta, id: 'u05-i17', lesson: 1, theme, kind: 'word', korean: '수요일', politeness: 'N',
      cue: 'Wednesday',
      accepted: [],
      notSameDayAs: ['u03-i05'],
      example: example('P', '수요일에 영화를 봤어요.', 'I watched a movie on Wednesday.', [
        '저는 수요일에 영화를 봤어요.', '저는 수요일에 영화 봤어요.', '저는 수요일에는 영화를 봤어요.', '저는 수요일에는 영화 봤어요.', '저는 수요일엔 영화를 봤어요.', '저는 수요일엔 영화 봤어요.',
        '전 수요일에 영화를 봤어요.', '전 수요일에 영화 봤어요.', '전 수요일에는 영화를 봤어요.', '전 수요일에는 영화 봤어요.', '전 수요일엔 영화를 봤어요.', '전 수요일엔 영화 봤어요.',
        '저 수요일에 영화를 봤어요.', '저 수요일에 영화 봤어요.', '저 수요일에는 영화를 봤어요.', '저 수요일에는 영화 봤어요.', '저 수요일엔 영화를 봤어요.', '저 수요일엔 영화 봤어요.', '수요일에 영화 봤어요.',
        '수요일에는 영화를 봤어요.', '수요일에는 영화 봤어요.', '수요일엔 영화를 봤어요.', '수요일엔 영화 봤어요.',
      ]),
    },
    {
      ...meta, id: 'u05-i05', lesson: 2, theme, kind: 'word', korean: '유월', politeness: 'N',
      cue: 'June (in Hangul, not digits)',
      accepted: [],
      notSameDayAs: ['u05-i13'],
      example: example('P', '제 생일은 유월이에요.', 'My birthday is in June.', [
        ...mix('제 생일은 유월이에요.', ['제 생일은', '제 생일이', '제 생일', '생일은', '생일이', '저는 생일이', '전 생일이'], ['유월이에요.', '6월이에요.']),
        '제 생일은 유월에 있어요.', '제 생일은 6월에 있어요.', '제 생일이 유월에 있어요.', '제 생일이 6월에 있어요.',
      ]),
    },
    {
      ...meta, level: 2, id: 'u05-i06', lesson: 2, theme, kind: 'word', korean: '출근하다', politeness: 'N',
      cue: 'to go to work, to start the workday (dictionary form)',
      accepted: [],
      notSameDayAs: ['u05-i10'],
      example: example('P', '저는 매일 아홉 시에 출근해요.', 'I go to work at nine every day.', mix('저는 매일 아홉 시에 출근해요.',
        ['저는', '전', '저', ''], ['매일 아홉 시에', '매일 9시에', '아홉 시에 매일', '9시에 매일'], ['출근해요.', '회사에 출근해요.', '회사에 가요.', '회사 가요.', '일하러 가요.'])),
    },
    {
      ...meta, id: 'u05-i07', lesson: 2, theme, kind: 'phrase', korean: '오늘 몇 시에 일어났어?', politeness: 'C',
      cue: 'To a friend: "What time did you get up today?"',
      accepted: [
        ...mix('오늘 몇 시에 일어났어?', ['너', '넌', '너는', ''], ['오늘', '오늘은', '오늘 아침', '오늘 아침에', ''], ['몇 시에'], ['일어났어?', '일어났니?']),
        '오늘 너 몇 시에 일어났어?', '오늘 너는 몇 시에 일어났어?', '오늘 넌 몇 시에 일어났어?',
      ],
      wrongStyle: ['오늘 몇 시에 일어났어요?', '몇 시에 일어났어요?', '오늘 몇 시에 일어나셨어요?'],
    },
    {
      ...meta, id: 'u05-i08', lesson: 2, theme, kind: 'phrase', korean: '생일이 언제예요?', politeness: 'P',
      cue: 'To someone about your age: "When is your birthday?"',
      accepted: [
        ...mix('생일이 언제예요?', ['생일이', '생일은', '생일'], ['언제예요?', '언제죠?', '언제세요?', '며칠이에요?', '몇 월 며칠이에요?']),
        '생일이 언제인가요?', '언제가 생일이에요?', '생일이 어떻게 돼요?', '생일이 어떻게 되세요?',
      ],
      wrongStyle: ['생일이 언제야?', '너 생일이 언제야?', '너는 생일이 언제야?'],
    },
    {
      ...meta, id: 'u05-i18', lesson: 2, theme, kind: 'word', korean: '칠', politeness: 'N',
      cue: 'seven (Sino-Korean, as in dates)',
      accepted: [],
      notSameDayAs: ['u01-i12', 'u01-i04', 'u04-i17'],
      example: example('P', '오늘은 유월 칠 일이에요.', 'Today is June 7.', [
        '오늘은 6월 7일이에요.', '오늘은 유월 칠 일입니다.', '오늘은 6월 7일입니다.', '오늘이 유월 칠 일이에요.', '오늘이 6월 7일이에요.', '오늘이 유월 칠 일입니다.', '오늘이 6월 7일입니다.',
        '오늘 유월 칠 일이에요.', '오늘 6월 7일이에요.', '오늘 유월 칠 일입니다.', '오늘 6월 7일입니다.',
      ]),
    },
    {
      ...meta, id: 'u05-i09', lesson: 3, theme, kind: 'word', korean: '십이월', politeness: 'N',
      cue: 'December (in Hangul, not digits)',
      accepted: [],
      notSameDayAs: ['u05-i01'],
      example: example('P', '십이월에는 정말 바빴어요.', 'I was really busy in December.', mix('십이월에는 정말 바빴어요.',
        ['저는', '전', '저', ''], ['십이월에는', '12월에는', '십이월에', '12월에', '십이월엔', '12월엔'], ['정말', '진짜', '너무', '아주', '많이'], ['바빴어요.'])),
    },
    {
      ...meta, level: 2, id: 'u05-i10', lesson: 3, theme, kind: 'word', korean: '퇴근하다', politeness: 'N',
      cue: 'to leave work, to finish the workday (dictionary form)',
      accepted: [],
      notSameDayAs: ['u05-i06'],
      example: example('C', '너 보통 몇 시에 퇴근해?', 'What time do you usually get off work?', [
        ...mix('너 보통 몇 시에 퇴근해?', ['너', '넌', '너는', ''], ['보통'], ['몇 시에 퇴근해?', '몇 시에 퇴근하니?', '몇 시에 일 끝나?', '몇 시에 일이 끝나?', '일 몇 시에 끝나?']),
        '몇 시에 보통 퇴근해?', '보통 너 몇 시에 퇴근해?', '보통 너는 몇 시에 퇴근해?',
      ]),
    },
    {
      ...meta, id: 'u05-i11', lesson: 3, theme, kind: 'word', korean: '작년', politeness: 'N',
      cue: 'last year',
      accepted: ['지난해'],
      example: example('P', '작년에는 학교에서 일했어요.', 'Last year, I worked at a school.', [
        ...mix('작년에는 학교에서 일했어요.', ['저는', '전', '저', ''], ['작년에는', '작년에', '작년엔', '지난해에는', '지난해에'], ['학교에서 일했어요.']),
        '작년에 저는 학교에서 일했어요.', '작년에 전 학교에서 일했어요.',
      ]),
    },
    {
      ...meta, id: 'u05-i12', lesson: 3, theme, kind: 'phrase', korean: '작년에 한국에 갔어요.', politeness: 'P',
      cue: 'To an aunt: "I went to Korea last year."',
      accepted: [
        ...mix('작년에 한국에 갔어요.', ['저는', '전', '저', ''], ['작년에', '작년에는', '작년엔', '지난해에'], ['한국에', '한국'],
          ['갔어요.', '갔었어요.', '갔다 왔어요.', '다녀왔어요.']),
        '작년에 저는 한국에 갔어요.', '작년에 전 한국에 갔어요.',
      ],
      wrongStyle: ['작년에 한국에 갔어.', '나 작년에 한국에 갔어.', '나는 작년에 한국에 갔어.'],
    },
    {
      ...meta, id: 'u05-i19', lesson: 3, theme, kind: 'word', korean: '금요일', politeness: 'N',
      cue: 'Friday',
      accepted: [],
      example: example('P', '금요일에 늦게 퇴근했어요.', 'I got off work late on Friday.', [
        '저는 금요일에 늦게 퇴근했어요.', '저는 금요일에 퇴근을 늦게 했어요.', '저는 금요일에는 늦게 퇴근했어요.', '저는 금요일에는 퇴근을 늦게 했어요.', '저는 금요일엔 늦게 퇴근했어요.',
        '저는 금요일엔 퇴근을 늦게 했어요.', '전 금요일에 늦게 퇴근했어요.', '전 금요일에 퇴근을 늦게 했어요.', '전 금요일에는 늦게 퇴근했어요.', '전 금요일에는 퇴근을 늦게 했어요.', '전 금요일엔 늦게 퇴근했어요.',
        '전 금요일엔 퇴근을 늦게 했어요.', '저 금요일에 늦게 퇴근했어요.', '저 금요일에 퇴근을 늦게 했어요.', '저 금요일에는 늦게 퇴근했어요.', '저 금요일에는 퇴근을 늦게 했어요.', '저 금요일엔 늦게 퇴근했어요.',
        '저 금요일엔 퇴근을 늦게 했어요.', '금요일에 퇴근을 늦게 했어요.', '금요일에는 늦게 퇴근했어요.', '금요일에는 퇴근을 늦게 했어요.', '금요일엔 늦게 퇴근했어요.', '금요일엔 퇴근을 늦게 했어요.',
      ]),
    },
    {
      ...meta, id: 'u05-i13', lesson: 4, theme, kind: 'word', korean: '시월', politeness: 'N',
      cue: 'October (in Hangul, not digits)',
      accepted: [],
      notSameDayAs: ['u05-i05'],
      example: example('P', '우리는 시월에 처음 만났어요.', 'We first met in October.',
        mix('우리는 시월에 처음 만났어요.', ['우리는', '우린', '우리', '저희는', '저흰', '저희', ''], ['시월에 처음', '10월에 처음'], ['만났어요.'])),
    },
    {
      ...meta, id: 'u05-i14', lesson: 4, theme, kind: 'word', korean: '청소하다', politeness: 'N',
      cue: 'to clean, as in a room (dictionary form)',
      accepted: [],
      example: example('P', '토요일에 방을 청소했어요.', 'I cleaned my room on Saturday.', mix('토요일에 방을 청소했어요.',
        ['저는', '전', '저', ''], ['토요일에', '토요일에는'], ['방을 청소했어요.', '방 청소했어요.', '방 청소를 했어요.', '제 방을 청소했어요.', '제 방 청소했어요.', '제 방 청소를 했어요.', '방을 치웠어요.', '제 방을 치웠어요.'])),
    },
    {
      ...meta, id: 'u05-i15', lesson: 4, theme, kind: 'phrase', korean: '어제는 안 바빴어.', politeness: 'C',
      cue: 'To a friend: "I wasn\'t busy yesterday."',
      accepted: [
        ...mix('어제는 안 바빴어.', ['나', '난', '나는', ''], ['어제는', '어제', '어젠'], ['안 바빴어.', '바쁘지 않았어.', '별로 안 바빴어.']),
        '어제 나 안 바빴어.', '어제 난 안 바빴어.', '어제 나는 안 바빴어.',
      ],
      wrongStyle: ['어제는 안 바빴어요.', '저 어제는 안 바빴어요.', '어제 안 바빴어요.'],
    },
    {
      ...meta, id: 'u05-i16', lesson: 4, theme, kind: 'phrase', korean: '팔월 이십 일에 이사했어요.', politeness: 'P',
      cue: 'To an aunt: "I moved on August 20." (to a new home)',
      accepted: mix('팔월 이십 일에 이사했어요.', ['저는', '전', '저', ''], ['팔월 이십 일에', '8월 20일에'], ['이사했어요.', '이사를 했어요.', '이사 왔어요.', '이사 갔어요.']),
      wrongStyle: ['팔월 이십 일에 이사했어.', '나 팔월 이십 일에 이사했어.', '8월 20일에 이사했어.'],
    },
    {
      ...meta, id: 'u05-i20', lesson: 4, theme, kind: 'word', korean: '토요일', politeness: 'N',
      cue: 'Saturday',
      accepted: [],
      notSameDayAs: ['u05-i19'],
      example: example('P', '토요일에는 집에서 쉬었어요.', 'I rested at home on Saturday.', [
        '저는 토요일에는 집에서 쉬었어요.', '저는 토요일에 집에서 쉬었어요.', '저는 토요일엔 집에서 쉬었어요.', '저는 토요일은 집에서 쉬었어요.', '전 토요일에는 집에서 쉬었어요.', '전 토요일에 집에서 쉬었어요.',
        '전 토요일엔 집에서 쉬었어요.', '전 토요일은 집에서 쉬었어요.', '저 토요일에는 집에서 쉬었어요.', '저 토요일에 집에서 쉬었어요.', '저 토요일엔 집에서 쉬었어요.', '저 토요일은 집에서 쉬었어요.',
        '토요일에 집에서 쉬었어요.', '토요일엔 집에서 쉬었어요.', '토요일은 집에서 쉬었어요.',
      ]),
    },
  ],
  readings: [
    {
      lesson: 1,
      title: 'A friend back from Korea',
      lines: [
        said('A', 'P', '어제 뭐 했어요?', 'What did you do yesterday?'),
        said('B', 'P', '친구를 만났어요. 그 친구는 일월에 한국에 갔어요.', 'I met a friend. That friend went to Korea in January.'),
        said('A', 'P', '한국에서 뭐 했어요?', 'What did your friend do in Korea?'),
        said('B', 'P', '이월까지 한국어를 배웠어요. 삼월에 돌아왔어요.', 'My friend studied Korean until February, and came back in March.'),
        said('A', 'P', '어제 이야기 많이 했어요?', 'Did you two talk a lot yesterday?'),
        said('B', 'P', '네, 밤 열두 시까지 했어요. 그래서 오늘 늦게 일어났어요!', 'Yes, until midnight. So I got up late today!'),
      ],
      questions: [
        { prompt: "When did B's friend come back?", options: ['January', 'February', 'March'], answer: 2 },
        { prompt: 'What did the friend do in Korea?', options: ['Studied Korean', 'Taught English', 'Worked at a bank'], answer: 0 },
      ],
    },
    {
      lesson: 2,
      title: 'Comparing birthdays',
      lines: [
        said('A', 'C', '너 생일이 언제야?', 'When is your birthday?'),
        said('B', 'C', '사월 십 일이야. 너는?', 'April 10. You?'),
        said('A', 'C', '나는 유월 칠 일이야. 내 동생은 오월이야.', "Mine is June 7. My younger sibling's is in May."),
        said('B', 'C', '올해 생일에는 뭐 했어?', 'What did you do on your birthday this year?'),
        said('A', 'C', '아침에 출근했어. 저녁은 가족하고 먹었어.', 'I went to work in the morning. I had dinner with my family.'),
        said('B', 'C', '생일에도 출근했어? 몇 시에 일어났어?', 'You went to work even on your birthday? What time did you get up?'),
        said('A', 'C', '여섯 시. 진짜 피곤했어!', 'Six. I was really tired!'),
      ],
      questions: [
        { prompt: "When is A's birthday?", options: ['April 10', 'June 7', 'May 7'], answer: 1 },
        { prompt: "What did A do on the morning of A's birthday?", options: ['Went to work', 'Slept late', 'Ate with family'], answer: 0 },
      ],
    },
    {
      lesson: 3,
      title: 'Last summer in Korea',
      lines: [
        said('A', 'P', '작년 여름에 뭐 했어요?', 'What did you do last summer?'),
        said('B', 'P', '칠월에 한국에 갔어요. 구월에 돌아왔어요.', 'I went to Korea in July. I came back in September.'),
        said('A', 'P', '와, 한국에서 일했어요?', 'Wow, did you work in Korea?'),
        said('B', 'P', '네, 팔월까지 학원에서 영어를 가르쳤어요.', 'Yes, I taught English at a private academy until August.'),
        said('A', 'P', '매일 늦게 퇴근했어요?', 'Did you get off work late every day?'),
        said('B', 'P', '아니요, 네 시에 퇴근했어요. 저녁에는 친구를 만났어요.', 'No, I got off at four. In the evenings, I met friends.'),
      ],
      questions: [
        { prompt: 'When did B go to Korea?', options: ['July', 'August', 'September'], answer: 0 },
        { prompt: 'What time did B get off work?', options: ['Two', 'Three', 'Four'], answer: 2 },
      ],
    },
    {
      lesson: 4,
      title: 'A busy fall',
      lines: [
        said('A', 'C', '요즘도 바빠?', 'Are you still busy these days? (바쁘다 becomes 바빠요, and 아프다 becomes 아파요.)'),
        said('B', 'C', '아니, 이제 안 바빠. 시월에는 진짜 바빴어.', 'No, not anymore. I was really busy in October.'),
        said('A', 'C', '왜? 시월에 뭐 했어?', 'Why? What did you do in October?'),
        said('B', 'C', '이사했어. 십일월에는 매일 늦게 퇴근했어.', 'I moved. And in November, I got off work late every day.'),
        said('A', 'C', '그럼 십이월에는 좀 쉬었어?', 'Then did you get some rest in December?'),
        said('B', 'C', '응, 많이 쉬었어. 어제는 집도 청소했어!', 'Yeah, I rested a lot. Yesterday, I even cleaned the house!'),
      ],
      questions: [
        { prompt: 'When did B move?', options: ['October', 'November', 'December'], answer: 0 },
        { prompt: 'What did B do yesterday?', options: ['Moved', 'Cleaned the house', 'Worked late'], answer: 1 },
      ],
    },
    {
      lesson: 5,
      title: 'Diary: a good Saturday',
      lines: [
        line('P', '어제는 시월 십 일, 토요일이었어요.', 'Yesterday was Saturday, October 10.'),
        line('P', '저는 아홉 시에 일어났어요.', 'I got up at nine.'),
        line('P', '오전에는 방을 청소했어요.', 'In the morning, I cleaned my room.'),
        line('P', '오후에는 카페에서 친구를 만났어요.', 'In the afternoon, I met a friend at a café.'),
        line('P', '친구는 작년에 한국에서 일했어요.', 'My friend worked in Korea last year.'),
        line('P', '우리는 한국 이야기를 많이 했어요.', 'We talked a lot about Korea.'),
        line('P', '정말 좋은 하루였어요.', 'It was a really good day. (Before a noun, 좋다 becomes 좋은.)'),
      ],
      questions: [
        { prompt: 'What did the writer do in the morning?', options: ['Met a friend', 'Went to work', 'Cleaned the room'], answer: 2 },
        { prompt: 'What did the two friends talk about?', options: ['Work', 'Korea', 'Movies'], answer: 1 },
      ],
    },
  ],
  soundRule: {
    ...meta,
    politeness: 'N',
    title: 'ㄱ and ㅂ before ㄴ',
    text: 'Before ㄴ, a final ㄱ sounds like ㅇ, and a final ㅂ sounds like ㅁ. '
      + "The air goes through your nose, which makes the two sounds easier to join. The spelling doesn't change.",
    examples: [
      { written: '작년', sounds: '장년', english: 'last year' },
      { written: '감사합니다', sounds: '감사함니다', english: 'thank you' },
      { written: '십 년', sounds: '심 년', english: 'ten years' },
    ],
  },
};

export default u05;
