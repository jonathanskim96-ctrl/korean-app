import { describe, expect, it } from 'vitest';
import { judge, normalize } from '../src/judge';
import { UNITS } from '../src/content';
import { unitPhrases } from '../src/course';
import { PHRASES } from '../src/data/phrases';
import { buildTiles } from '../src/tiles';
import { FAKE, phrase } from './fixtures';

const p = phrase('p001', 1, '나 지금 가는데, 뭐 사 갈까?', { accepted: ['난 지금 가는데 뭐 사 갈까'], wrongStyle: ['저 지금 가는데 뭐 사 갈까요?'] });

describe('judge', () => {
  it('ignores spacing but reports it', () => {
    const r = judge('나지금 가는데 뭐 사갈까', p);
    expect(r).toMatchObject({ result: 'match', spacingDiffers: true, matched: p.korean });
    expect(judge('나 지금 가는데 뭐 사 갈까', p).spacingDiffers).toBe(false);
  });
  it('ignores punctuation, including fullwidth forms', () => {
    expect(judge('“나 지금 가는데， 뭐 사 갈까？！~～〜…\'"', p)).toMatchObject({ result: 'match', spacingDiffers: false });
  });
  it('treats decomposed (Mac) input as the same', () => {
    expect(judge(p.korean.normalize('NFD'), p).result).toBe('match');
  });
  it('requires correct spelling', () => {
    expect(judge('나 지금 가는대 뭐 사 갈까', p).result).toBe('notMatched');
    expect(judge('', p).result).toBe('notMatched');
    expect(judge(' ?! ', p).result).toBe('notMatched');
  });
  it('never strips particles itself', () => {
    const q = phrase('p002', 2, '밥을 먹어.');
    expect(judge('밥 먹어', q).result).toBe('notMatched');
    expect(judge('밥 먹어', { ...q, accepted: ['밥 먹어.'] }).result).toBe('match');
  });
  it('accepts listed and user-added versions', () => {
    expect(judge('난 지금 가는데 뭐 사 갈까', p).result).toBe('match');
    expect(judge('나 지금 가', p, ['나 지금 가.']).result).toBe('match');
  });
  it('flags the wrong politeness', () => {
    expect(judge('저 지금 가는데 뭐 사 갈까요', p).result).toBe('wrongStyle');
  });
  it.each([
    ['p001', '나는 커피가 좋아요'], ['p004', '저는 매운 게 좋아'], ['p011', '나 지금 밥 먹어요'], ['p037', '아니야 내가 할게요'],
    ['p001', '저는 커피가 좋아'], ['p001', '저는 커피가 좋아요'], ['p004', '나는 매운 게 좋아요'], ['p004', '난 매운 게 좋아'],
  ])('explains wrong politeness for %s: %s', (id, input) => {
    expect(judge(input, PHRASES.find((x) => x.id === id)!).result).toBe('wrongStyle');
  });
  it.each([
    ['p020', '설거지는 제가 할게요.', '제가 설거지를 할게요.'],
    ['p029', '저는 한국에 몇 번 가 봤어요.', '한국에 몇 번 가 봤어요.'],
    ['p078', '추우니까 안으로 들어가세요.', '추우니까 안에 들어가세요.'],
    ['p095', '죄송한데 다시 말씀해 주시겠어요?', '죄송한데 다시 말씀해 주세요.'],
    ['p097', '아까 전화했는데 안 받더라.', '아까 전화했는데 안 받았어.'],
  ])('accepts both the new and the old sentence for %s', (id, korean, old) => {
    const x = PHRASES.find((y) => y.id === id)!;
    expect(x.korean).toBe(korean);
    expect(judge(korean, x).result).toBe('match');
    expect(judge(old, x).result).toBe('match');
  });
  it('explains casual style for the reworded p020', () => {
    expect(judge('설거지는 내가 할게.', PHRASES.find((x) => x.id === 'p020')!).result).toBe('wrongStyle');
  });
  it.each([
    ['제가 설거지할게요.', 'match'], ['설거지 제가 할게요.', 'match'],
    ['제가 설거지할게', 'wrongStyle'], ['설거지 내가 할게.', 'wrongStyle'], ['설거지 할게요', 'notMatched'],
  ])('judges the p020 variant %s as %s', (input, result) => {
    expect(judge(input, PHRASES.find((x) => x.id === 'p020')!).result).toBe(result);
  });
  it('reports the spacing of 설거지할게요 for p020', () => {
    expect(judge('제가 설거지 할게요', PHRASES.find((x) => x.id === 'p020')!))
      .toMatchObject({ result: 'match', spacingDiffers: true, matched: '제가 설거지할게요.' });
  });
  it('handles the copula both ways', () => {
    expect(judge('학생이에요', phrase('c', 1, '학생이야.')).result).toBe('wrongStyle');
    expect(judge('친구야', phrase('c', 1, '친구예요.', { style: 'P' })).result).toBe('wrongStyle');
    expect(judge('제 친구예요', phrase('c', 1, '내 친구야.')).result).toBe('wrongStyle');
  });
  it('never turns a correct answer into wrongStyle, or accepts a swapped one', () => {
    for (const x of PHRASES) {
      for (const s of [x.korean, ...x.accepted]) expect(judge(s, x).result, s).toBe('match');
    }
    expect(judge('커피가 좋아요', phrase('c', 1, '커피가 좋아.')).result).toBe('wrongStyle');
    expect(judge('커피가 좋아요요', phrase('c', 1, '커피가 좋아.')).result).toBe('notMatched');
  });
  it('normalizes', () => expect(normalize(' 가 나. ')).toBe('가나'));
});

describe('answers checked in the Korean review', () => {
  const all = [...PHRASES, ...unitPhrases(UNITS)];
  const find = (id: string) => all.find((x) => x.id === id)!;
  it.each([
    ['p001', '나는 커피 좋아.'], ['p001', '난 커피 좋아.'], ['p004', '저는 매운 음식 좋아해요.'],
    ['p022', '저 뉴욕에 살아요.'],
    ['p017', '한국어를 열심히 배우고 있습니다.'],
    ['p022', '전 뉴욕에서 살고 있어요.'], ['p022', '전 뉴욕에 살고 있어요.'],
    ['p022', '저 뉴욕에 살고 있어요.'], ['p022', '뉴욕에 살고 있어요.'],
    ['p045', '길이 많이 막혔어.'], ['p045', '차 진짜 막혔어.'],
    ['p075', '지금 바쁘니까 좀 이따 전화할게.'], ['p075', '지금 바빠서 좀 이따 전화할게.'],
    ['p078', '할머니, 추우니까 들어가세요.'], ['p080', '너무 매워서 많이 못 먹겠어요.'],
    ['p091', '나 지금 가고 있는데, 뭐 사 갈까?'], ['p091', '지금 가고 있는데, 뭐 사 갈까?'],
    ['p032', '만나서 정말 반갑습니다.'], ['p032', '정말 반갑습니다.'],
    ['p036', '먼저 가 보겠습니다.'], ['p036', '저 먼저 가 보겠습니다.'],
    ['p048', '생일 선물 정말 감사했습니다.'],
    ['p066', '운동 갔다 왔어.'], ['p067', '인사드리러 왔습니다.'], ['p070', '다음에 또 올게요.'],
    ['p072', '늦어서 정말 죄송합니다.'], ['p072', '늦어서 진짜 죄송합니다.'], ['p072', '늦어서 너무 죄송합니다.'],
    ['p076', '만나서 정말 반가웠습니다.'], ['p099', '한국말 어려운데 재미있어요.'],
    ['u02-i15', '제 친구 고기를 안 먹어요.'], ['u04-i08', '제 동생 은행에서 일해요.'],
    ['u04-i16', '제 친구 학교에서 한국어를 가르쳐요.'], ['u06-i12', '성함 어떻게 되세요?'],
  ])('accepts, for %s, %s', (id, input) => {
    expect(judge(input, find(id))).toMatchObject({ result: 'match', spacingDiffers: false });
  });
  // Natural answers that miss what the item practices, so the cue has to ask for it.
  it.each([
    ['p001', '나 커피 좋아해.', '는'], ['p002', '오늘 날씨 좋네.', '가'], ['p003', '너무 배고파.', '가'], ['p005', '이거 제일 맛있어.', '이게'],
    ['p007', '제 여자친구 한국말 잘해요.', '는'], ['p008', '주말에는 시간 있어요.', '이'], ['p010', '나 괜찮아, 너는?', '는'],
    ['p017', '한국말 열심히 배우고 있어요.', '을'], ['p021', '지금 집이야.', '에'], ['p022', '저는 뉴욕 살아요.', '에서'],
    ['p025', '토요일 시간 있어요?', '에'], ['p028', '방금 집 나왔어.', '에서'], ['p029', '저는 한국 몇 번 가 봤어요.', '에'],
    ['p074', '비 오는데 우산 가져가.', '-니까'], ['p075', '지금 바쁜데 이따 전화할게.', '-니까'],
    ['p078', '추운데 안으로 들어가세요.', '-니까'], ['p091', '나 지금 가. 뭐 사 갈까?', '-는데'], ['p092', '맛있지만 좀 매워.', '-는데'],
    ['p094', '미안하지만 조금 늦을 것 같아.', '-ㄴ데'], ['p095', '죄송하지만 다시 말씀해 주시겠어요?', '-ㄴ데'],
    ['p096', '저는 괜찮아요. 엄마는요?', '-은데'], ['p097', '아까 전화했지만 안 받았어.', '-는데'], ['p098', '비 와. 어디 가?', '-는데'],
    ['p099', '한국어는 어렵지만 재미있어요.', '-ㄴ데'], ['p100', '내일 쉬는 날이니까 뭐 할까?', '-ㄴ데'],
    ['u03-i04', '친구 방에 있어요.', '가'],
    ['u08-i12', '더운데 물 많이 마셔.', '-니까'], ['u08-i15', '비 오는데 택시 타세요.', '-니까'],
  ])('asks in the cue for what %s needs, since %s is not matched', (id, input, asked) => {
    expect(judge(input, find(id)).result).toBe('notMatched');
    expect(/\((?:use|include) (.+)\)$/.exec(find(id).cue)?.[1]).toContain(asked);
  });
  it.each([
    ['u02-i03', '저 빵을 먹어요.'], ['p012', '저 커피를 안 마셔요.'], ['p064', '저 친구를 만나러 가요.'],
  ])('does not accept, for %s, %s, which reads as "that"', (id, input) => {
    expect(judge(input, find(id)).result).toBe('notMatched');
  });
  it('writes the day of the month with a space, and still matches it without one', () => {
    expect(find('u05-i16').korean).toBe('팔월 이십 일에 이사했어요.');
    expect(judge('팔월 이십일에 이사했어요', find('u05-i16'))).toMatchObject({ result: 'match', spacingDiffers: true });
  });
});

describe('neutral words', () => {
  it('never guesses a politeness mistake', () => {
    expect(judge('저', phrase('w', 1, '나', { style: 'N' })).result).toBe('notMatched');
    expect(judge('물요', phrase('w', 1, '물', { style: 'N' })).result).toBe('notMatched');
    expect(judge('물', phrase('w', 1, '물', { style: 'N' })).result).toBe('match');
  });
});

describe('syllable tiles', () => {
  const others = [...FAKE.slice(0, 5), phrase('y', 1, '학교에 가')];
  it.each([['학생', ['학', '생']], ['물', ['물']]])('splits %s into syllables, out of order', (text, answer) => {
    const target = phrase('w', 1, text, { kind: 'word', style: 'N' });
    for (let seed = 0; seed < 100; seed++) {
      const t = buildTiles(target, others, seed);
      expect(t.answer).toEqual(answer);
      expect(t.joiner).toBe('');
      expect([2, 3]).toContain(t.tiles.length - answer.length);
      expect(t.tiles.every((s) => [...s].length === 1)).toBe(true);
      expect(t.tiles.filter((s) => t.answer.includes(s))).toEqual(expect.arrayContaining(answer));
      if (answer.length > 1) expect(t.tiles.filter((s) => t.answer.includes(s))).not.toEqual(answer);
      else expect(t.tiles[0]).not.toBe(answer[0]);
      expect(judge(t.answer.join(t.joiner), target)).toMatchObject({ result: 'match', spacingDiffers: false });
    }
  });
  it('keeps word tiles for phrases, joined with spaces', () => {
    expect(buildTiles(phrase('z', 1, '나 가.'), others, 1)).toMatchObject({ answer: ['나', '가'], joiner: ' ' });
  });
});

describe('buildTiles', () => {
  const target = phrase('x', 1, '나는 커피가 좋아.', { accepted: ['난 커피가 좋아.'] });
  const others = [...FAKE.slice(0, 5), phrase('y', 1, '난 커피 좋아')];
  it('is deterministic, has 2-3 safe distractors, and is never in order', () => {
    for (let seed = 0; seed < 200; seed++) {
      const t = buildTiles(target, others, seed);
      expect(buildTiles(target, others, seed)).toEqual(t);
      expect(t.answer).toEqual(['나는', '커피가', '좋아']);
      expect([2, 3]).toContain(t.tiles.length - 3);
      expect(t.tiles).not.toContain('난');
      expect(t.tiles).not.toContain('커피');
      expect(t.tiles.filter((w) => t.answer.includes(w))).not.toEqual(t.answer);
    }
  });
  it('does not hand a one-word answer out first', () => {
    for (let seed = 0; seed < 50; seed++) {
      expect(buildTiles(phrase('z', 1, '좋아.'), FAKE, seed).tiles[0]).not.toBe('좋아');
    }
  });
});
