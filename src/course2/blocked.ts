// Spellings the app must never make up: coarse words, insults, and slurs. The course generates syllable pairs
// and near-miss choices by combining letters, and some combinations would spell one of these. This list is
// only ever used to leave such a combination out. It doesn't apply to words the course teaches.
//
// To extend it, add a spelling to LIST (or to WHOLE). Spellings that sound the same, and the reverse of a pair, are covered
// without being listed. AI-compiled, and no fluent speaker has checked it, so it is unlikely to be complete.
import { pronKey } from '../hangul/sounds.ts';

const LIST: readonly string[] = [
  // coarse words
  '씹', '좆', '썅', '씨발', '시발', '씨바', '시바', '씨팔', '시팔', '씨파', '시파', '쓰발', '씨부', '씨댕', '시댕', '씨방',
  '조까', '조또', '조지', '자지', '보지', '꼬추', '빠구', '빠굴', '후장', '야동', '자위', '뻐큐', '퍼큐', '섹스',
  // insults
  '새끼', '쌔끼', '새꺄', '지랄', '미친', '바보', '빠가', '쪼다', '또라', '호로', '후레', '니미', '니기', '느금', '애미', '애비',
  '꺼져', '뒤져', '디져', '뒈져', '병신', '등신', '개년', '쌍년', '걸레', '창녀', '갈보', '화냥',
  // slurs
  '니거', '니그', '깜씨', '깜둥', '검둥', '짱깨', '짱개', '짱꼴', '쪽바', '되놈', '왜놈', '튀기', '코쟁', '호모', '애자', '애꾸',
  '째보', '찐따', '흑형', '양키', '조센', '틀딱', '맘충',
  // more coarse words
  '존나', '졸라', '조낸', '쉬발', '쉬팔', '슈발', '쉬바', '슈바', '쓰바', '쓰파', '씨빠', '씨불', '시불', '쓰불', '씨벌', '시벌', '씨버', '시버', '십새',
  '십할', '염병', '옘병', '젠장', '우라질', '닥쳐', '뻑큐', '빡큐', '퍽큐', '똥꼬', '조빠', '아가리', '처먹', '쳐먹', '뻑유', '쌍욕', '니엄', '똘아', '찌질', '짭새', '매춘', '몸파', '빡대', '골빈', '개돼', '쪼까', '쌔꺄', '봊', '잦',
  // sexual
  '뽀지', '자쥐', '보쥐', '보짓', '잠지', '짬지', '찌찌', '젖', '불알', '부랄', '사까', '아다', '후다', '딸딸', '딸치', '딸먹', '빨통', '따먹', '떡치', '꼴려',
  '후빨', '보추', '섹시', '에로', '포르', '콘돔', '정액', '강간', '성교', '음부', '음경', '항문',
  // more insults and slurs
  '고자', '개새', '개자', '개소', '쌍놈', '쌍것', '창놈', '창년', '엠창', '네미', '쉐끼', '호구', '머저', '멍청', '거지', '그지', '꼴통', '변태', '뒈지',
  '뒤지', '디지', '도라이', '쪽발', '떼놈', '때놈', '게이', '레즈', '한남', '한녀', '메갈', '일베', '빠순', '빠돌', '문둥', '벙어', '병자', '곰보', '언청',
  '난쟁',
];

/** Barred only as the whole text, because they sit inside an ordinary word (아버지, 섹터). */
const WHOLE: readonly string[] = ['버지', '섹'];

/** Ordinary words that sound like a listed one (뒈지). Always allowed, as spelled here. */
const ORDINARY: ReadonlySet<string> = new Set(['돼지']);

/**
 * Pieces of ordinary words that sound like a listed one (계세 in 안녕히 계세요, like 개새). Spelled this way, they are
 * passed over inside a longer text, or every wrong choice for the phrase would be barred. Alone, they stay barred.
 */
const ORDINARY_PIECES: readonly string[] = ['계세'];

const KEYS = LIST.map(pronKey);
const WHOLE_KEYS = new Set(WHOLE.map(pronKey));

/**
 * Whether the text holds a listed spelling, or one that sounds the same. A pair is read in both orders.
 * `allowed` are spellings the course teaches, which are never barred.
 */
export function blocked(text: string, allowed?: ReadonlySet<string>): boolean {
  const plain = [...text.normalize('NFC').replace(/[\s\p{P}]/gu, '')];
  if (ORDINARY.has(plain.join('')) || allowed?.has(plain.join(''))) return false;
  const readings = [plain.join(''), ...(plain.length === 2 ? [[...plain].reverse().join('')] : [])];
  const pieces = plain.length > 2
    ? ORDINARY_PIECES.reduce((texts, piece) => texts.flatMap((t) => t.split(piece)), readings) : readings;
  return readings.some((t) => WHOLE_KEYS.has(pronKey(t)))
    || pieces.map(pronKey).some((key) => KEYS.some((word) => key.includes(word)));
}
