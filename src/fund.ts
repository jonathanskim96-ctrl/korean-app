/** The coffee fund. It tracks money and never moves it. All amounts are whole cents. */

export const REWARD_CENTS = 300;
/** The most that can be earned in a calendar month. Spending doesn't change it. */
export const MONTH_CAP_CENTS = 6500;

export interface RewardRecord {
  uid: string; // 'lesson:u01-l1' or 'spent:<uuid>'
  at: Date;
  day: string;
  kind: 'earned' | 'spent';
  cents: number; // always above zero
  note?: string;
}

/** A lesson is paid once ever. */
export const rewardUid = (lessonUid: string) => `lesson:${lessonUid}`;

/** "$3", "$2.50", or "-$3". */
export function dollars(cents: number): string {
  const size = Math.abs(cents);
  return `${cents < 0 ? '-' : ''}$${size % 100 ? (size / 100).toFixed(2) : size / 100}`;
}

/** What someone typed, as whole cents, or why it can't be used. The balance is checked separately. */
export function parseAmount(text: string): number | string {
  const value = text.trim();
  if (value.startsWith('-')) return 'Enter an amount above zero.';
  const m = /^\$?\s*(\d*)(?:\.(\d{0,2}))?$/.exec(value);
  if (!m || !(m[1] || m[2])) return 'Enter an amount, like 4 or 4.50.';
  return Number(m[1] || 0) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
}

/** `month` is YYYY-MM, or any day in it. */
export function earnedInMonth(rewards: readonly RewardRecord[], month: string): number {
  return rewards
    .filter((r) => r.kind === 'earned' && r.day.slice(0, 7) === month.slice(0, 7))
    .reduce((sum, r) => sum + r.cents, 0);
}

/** What a lesson finished on `day` pays: the full reward, what is left under the cap, or nothing. */
export function lessonReward(rewards: readonly RewardRecord[], day: string): number {
  return Math.max(0, Math.min(REWARD_CENTS, MONTH_CAP_CENTS - earnedInMonth(rewards, day)));
}

export function balance(rewards: readonly RewardRecord[]): number {
  return rewards.reduce((sum, r) => sum + (r.kind === 'earned' ? r.cents : -r.cents), 0);
}

/** Why this amount can't be spent, ready to show, or null. */
export function spendProblem(rewards: readonly RewardRecord[], cents: number): string | null {
  if (!Number.isSafeInteger(cents) || cents <= 0) return 'Enter an amount above zero.';
  if (cents > balance(rewards)) return 'That is more than the balance.';
  return null;
}
