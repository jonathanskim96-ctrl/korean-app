import { catchUpNumber, isCatchUp, position, untaught } from '../course';
import { dayKey } from '../dates';
import { balance, dollars, earnedInMonth, MONTH_CAP_CENTS, parseAmount, REWARD_CENTS, spendProblem, type RewardRecord } from '../fund';
import { button, el, field, loadItems, once, onEnter, type App, type Screen } from '../ui';

/** The coffee fund. Entries are only ever added. */

const dateOf = (day: string) => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y!, m! - 1, d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

/** The new course numbers its sittings from unit 3001, which names no unit the learner knows. */
const isSitting = (unit: number) => unit > 3000 && unit % 1000 < 100;

function entry(reward: RewardRecord, newCourse: boolean): HTMLElement {
  const lesson = /^lesson:u(\d+)-l(\d)$/.exec(reward.uid);
  const what = reward.kind === 'spent' ? 'Spent'
    : !lesson || (newCourse && isSitting(Number(lesson[1]))) ? 'Lesson'
      : isCatchUp(Number(lesson[1])) ? `Catch-up lesson ${catchUpNumber(Number(lesson[1]), Number(lesson[2]))}`
        : `Unit ${Number(lesson[1])}, Lesson ${lesson[2]}`;
  return el('div', { className: 'entry' },
    el('div', {}, el('div', { textContent: what }), el('div', { className: 'soft', textContent: dateOf(reward.day) }),
      reward.note ? el('div', { textContent: reward.note }) : null),
    el('strong', { textContent: `${reward.kind === 'spent' ? '-' : '+'}${dollars(reward.cents)}` }));
}

/** True once this season has no lesson left to pay for. */
async function noneLeft(app: App): Promise<boolean> {
  const { db, units } = app;
  const waiting = untaught(units, await db.getCards(), (await loadItems(app)).hidden);
  const at = position(units, await db.getProgress(), dayKey(app.now()), await db.getPauses(), waiting);
  if (at.kind === 'season-check' || at.kind === 'season-done') return true;
  return (at.kind === 'catchup' || at.kind === 'free') && !at.lesson;
}

export const fundScreen: Screen = async (app, root) => {
  const { db } = app;
  const rewards = await db.getRewards();
  const total = balance(rewards);
  const month = earnedInMonth(rewards, dayKey(app.now()));
  const cap = dollars(MONTH_CAP_CENTS);
  // The new course has no season, so nothing is said about one ending.
  const over = !app.course && await noneLeft(app);
  const title = el('h1', { tabIndex: -1, textContent: 'Coffee fund' });
  const spending = el('div', {});
  const soft = (textContent: string) => el('p', { className: 'soft', textContent });

  function form(amountText = '', noteText = ''): void {
    const amount = el('input', { type: 'text', inputMode: 'decimal', autocomplete: 'off', value: amountText });
    const note = el('input', { type: 'text', autocomplete: 'off', maxLength: 200, value: noteText });
    const error = el('p', { className: 'notice', hidden: true });
    error.setAttribute('aria-live', 'assertive');
    const add = () => {
      const cents = parseAmount(amount.value);
      const problem = typeof cents === 'string' ? cents : spendProblem(rewards, cents);
      if (typeof cents === 'string' || problem) {
        error.textContent = problem;
        error.hidden = false;
        amount.focus();
        return;
      }
      confirm(cents, amount.value, note.value);
    };
    onEnter(amount, add);
    onEnter(note, add);
    spending.replaceChildren(el('h2', { textContent: 'Add money spent' }),
      field('amount', 'Amount in dollars', amount), field('note', 'Note (optional)', note), error,
      button('Add', add, 'primary'));
  }

  /** Entries can't be changed later, so ask first. */
  function confirm(cents: number, amountText: string, noteText: string): void {
    const run = once();
    const question = el('h2', { tabIndex: -1, textContent: `Record ${dollars(cents)} spent?` });
    spending.replaceChildren(question,
      ...(noteText.trim() ? [el('p', { textContent: noteText.trim() })] : []),
      soft("This can't be changed or removed later."),
      button('Yes, record it', () => run(async () => {
        try {
          await db.addSpend(cents, noteText, app.now());
        } catch (error) {
          console.warn(error);
          return app.go('fund', "That wasn't recorded. Check the balance, and try again.");
        }
        app.go('fund', `Recorded ${dollars(cents)} spent.`);
      }), 'primary'),
      button('Cancel', () => form(amountText, noteText)));
    question.focus();
  }

  if (total > 0) form();
  else {
    spending.append(el('p', {
      className: total < 0 ? 'notice' : '',
      textContent: total < 0
        ? 'The balance is below zero, which can happen after two devices sync. Spending is paused until it is above zero.'
        : 'Nothing to spend yet.',
    }));
  }

  root.append(title,
    el('div', { className: 'card' },
      el('p', { className: 'soft', textContent: 'Balance' }),
      el('p', { className: 'big', textContent: dollars(total) }),
      el('p', { textContent: `Earned this month: ${dollars(month)} of ${cap}` }),
      soft(over ? "This season's lessons are done, so nothing new is being added."
        : month >= MONTH_CAP_CENTS
          ? `This month's ${cap} is all earned. Lessons still count, and earning starts again next month.`
          : `Each finished lesson adds ${dollars(REWARD_CENTS)}, up to ${cap} a month.`),
      soft('The app only keeps track. It never moves money.')),
    spending,
    el('h2', { textContent: 'History' }),
    rewards.length ? el('div', { className: 'card' }, ...[...rewards].reverse().map((r) => entry(r, !!app.course))) : soft('Nothing yet.'),
    button('Home', () => app.go('home')));
};
