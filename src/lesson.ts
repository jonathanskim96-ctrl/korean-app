import { dayKey } from './dates';
import { effectiveDue, pausedRanges, type Pause } from './pause';
import { isDue, type Card } from './schedule';
import type { Clock } from './types';

export type LessonKind = 'full' | 'short';
export const LIMIT_MINUTES: Record<LessonKind, number> = { full: 7, short: 5 };
export const MAX_NEW = 5;
export const MAX_CONFIRM = 5;
/** When time is counted per card, one card counts for no more than this. */
export const MAX_CARD_SECONDS = 90;
const REQUEUE_GAP = 3;

export interface QueueOptions {
  noNew?: boolean; // never introduce stage-New cards
  confirmLimit?: number; // how many "confirm" cards may still be asked today
  apart?: ReadonlyMap<string, ReadonlySet<string>>; // items not to be asked on the same day
  askedToday?: ReadonlySet<string>;
  pauses?: readonly Pause[]; // they move the day a card is due
}
export interface LessonOptions extends QueueOptions {
  limitMinutes?: number; // replaces the limit for this kind
  /** Past this, no new card is started. */
  noNewAfterMinutes?: number;
  /** Seconds already used. When given, time is counted per card instead of by the clock. */
  usedSeconds?: number;
  /** Ids already disputed with "Mine may be right" before a reload, once for each time. */
  disputed?: readonly string[];
}

/** Due reviews, then Understand cards to introduce, then up to 5 new ones. */
export function buildQueue(
  cards: readonly Card[], now: Date, hidden: ReadonlySet<string> = new Set(), options: QueueOptions = {},
): string[] {
  const shown = cards.filter((c) => !hidden.has(c.phraseId));
  const byId = (a: Card, b: Card) => a.phraseId.localeCompare(b.phraseId);
  const paused = pausedRanges(options.pauses ?? [], dayKey(now));
  const dueDay = (c: Card) => effectiveDue(c, paused);
  const allDue = shown.filter((c) => isDue(c, now, options.pauses))
    .sort((a, b) => dueDay(a).localeCompare(dueDay(b)) || a.fsrs.due.getTime() - b.fsrs.due.getTime() || byId(a, b));
  // A confirm card waits for another day if its partner was asked today or is in this queue.
  const asked = new Set([...(options.askedToday ?? []), ...allDue.filter((c) => !c.confirm).map((c) => c.phraseId)]);
  let confirms = options.confirmLimit ?? MAX_CONFIRM;
  const due = allDue.filter((c) => {
    if (!c.confirm) return true;
    if (confirms <= 0 || [...(options.apart?.get(c.phraseId) ?? [])].some((id) => asked.has(id))) return false;
    confirms--;
    asked.add(c.phraseId);
    return true;
  });
  const waiting = shown.filter((c) => c.introducedAt === null);
  const understand = waiting.filter((c) => c.stage !== 'new').sort(byId);
  const fresh = options.noNew ? [] : waiting.filter((c) => c.stage === 'new').sort(byId).slice(0, MAX_NEW);
  return [...due, ...understand, ...fresh].map((c) => c.phraseId);
}

export class Lesson {
  readonly startedAt: Date;
  private queue: string[];
  private readonly newIds: Set<string>;
  private readonly waitingIds: Set<string>; // Understand, not yet introduced
  private readonly requeued = new Set<string>();
  private readonly dueIds: Set<string>;
  private counted: number; // seconds, for finished cards
  private shownAt: Date | null = null;

  constructor(
    cards: readonly Card[],
    readonly kind: LessonKind,
    private readonly clock: Clock,
    hidden?: ReadonlySet<string>,
    private readonly options: LessonOptions = {},
  ) {
    this.startedAt = clock();
    this.queue = buildQueue(cards, this.startedAt, hidden, options);
    this.dueIds = new Set(cards.filter((c) => isDue(c, this.startedAt, options.pauses)).map((c) => c.phraseId));
    this.counted = options.usedSeconds ?? 0;
    this.newIds = new Set(cards.filter((c) => c.stage === 'new' && !c.introducedAt).map((c) => c.phraseId));
    this.waitingIds = new Set(cards.filter((c) => c.stage !== 'new' && !c.introducedAt).map((c) => c.phraseId));
    this.restore(options.disputed ?? []);
  }

  /** Put disputed cards back where askLater would: once later, and not at all after a second time. */
  private restore(disputed: readonly string[]): void {
    for (const id of new Set(disputed)) {
      const at = this.queue.indexOf(id);
      if (at < 0) continue;
      this.queue.splice(at, 1);
      if (disputed.indexOf(id) === disputed.lastIndexOf(id)) this.askLater(id);
      else this.requeued.add(id);
    }
  }

  minutes(): number {
    return (this.clock().getTime() - this.startedAt.getTime()) / 60000;
  }

  private cardSeconds(): number {
    if (!this.shownAt) return 0;
    return Math.min(MAX_CARD_SECONDS, Math.max(0, (this.clock().getTime() - this.shownAt.getTime()) / 1000));
  }

  /** Time used, counting each card up to the maximum, including the card on screen. */
  countedSeconds(): number {
    return this.counted + this.cardSeconds();
  }

  /** Due cards not yet shown. Above zero when the limit is reached means the review ran over. */
  dueRemaining(): number {
    return this.queue.filter((id) => this.dueIds.has(id)).length;
  }

  /** Call only between cards. null means the lesson is over (time or empty queue). */
  next(): string | null {
    this.counted += this.cardSeconds();
    this.shownAt = null;
    const used = this.options.usedSeconds === undefined ? this.minutes() : this.counted / 60;
    if (used >= (this.options.limitMinutes ?? LIMIT_MINUTES[this.kind])) return null;
    const upcoming = this.queue[0]; // new cards are last, so nothing else is left behind them
    if (used > (this.options.noNewAfterMinutes ?? Infinity) && upcoming !== undefined && this.newIds.has(upcoming)) return null;
    const id = this.queue.shift() ?? null;
    if (id !== null) this.shownAt = this.clock();
    return id;
  }

  /**
   * "Mine may be right": show the card again later, once, and before any new card.
   * With nothing else in between, it waits for the next lesson (it is still due there).
   */
  askLater(phraseId: string): void {
    if (this.requeued.has(phraseId)) return;
    this.requeued.add(phraseId);
    const firstNew = this.queue.findIndex((id) => this.newIds.has(id));
    const end = firstNew >= 0 && !this.newIds.has(phraseId) ? firstNew : this.queue.length;
    const at = Math.min(REQUEUE_GAP, end);
    // A waiting Understand card must come back before any New card, even straight away.
    if (at > 0 || (firstNew === 0 && this.waitingIds.has(phraseId))) this.queue.splice(at, 0, phraseId);
  }
}
