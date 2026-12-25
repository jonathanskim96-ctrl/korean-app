import { catchingUp, CATCH_UP_MINUTES, NO_NEW_AFTER_SECONDS } from '../away';
import { confirmOptions, position, untaught } from '../course';
import { dayKey } from '../dates';
import type { ItemRecord, LessonRecord } from '../db';
import { Lesson, type LessonKind } from '../lesson';
import { activePause } from '../pause';
import { applyAnswer, type Card } from '../schedule';
import type { Phrase } from '../types';
import { answerSaves, el, loadItems, sayNotSaved, type App } from '../ui';
import { answerView, judgeAnswer, questionView } from './question';
import { ASKED, HIDDEN, saidNote } from './reading';

export async function reviewScreen(app: App, root: HTMLElement, kind: LessonKind): Promise<void> {
  const { db } = app;
  const pauses = await db.getPauses();
  if (activePause(pauses, dayKey(app.now()))) return app.go('home');
  const items = await loadItems(app);
  const cards = new Map((await db.getCards()).filter((c) => items.byId.has(c.phraseId)).map((c) => [c.phraseId, c]));
  // While a unit is being taught, and in the catch-up week, only lessons introduce new items.
  const { kind: at } = position(app.units, await db.getProgress(), dayKey(app.now()), pauses,
    untaught(app.units, [...cards.values()], items.hidden));
  const noNew = at === 'lesson' || at === 'catchup';
  // The short review stays short.
  const longer = kind === 'full' && catchingUp([...cards.values()], (await db.getLessons()).map((l) => l.day),
    dayKey(app.now()), pauses, items.hidden);
  const lesson = new Lesson([...cards.values()], kind, app.now, items.hidden, {
    noNew, pauses, ...confirmOptions(app.units, await db.getReviews(), app.now()),
    ...(longer ? { limitMinutes: CATCH_UP_MINUTES, noNewAfterMinutes: NO_NEW_AFTER_SECONDS / 60 } : {}),
  });
  const title = el('h1', { tabIndex: -1, textContent: kind === 'short' ? 'Short review' : "Today's review" });
  let finished = 0;
  /** What was just done, shown once on the question that follows. */
  let said: string | undefined;
  /** The row for the latest day with an answer. `from` is the minutes that belong to earlier days. */
  let row: { id: number; day: string; from: number; total: number } | undefined;
  const show = (...nodes: (Node | string)[]) => {
    root.replaceChildren(title, ...nodes);
    title.focus();
  };

  const tenth = (minutes: number) => Math.round(minutes * 10) / 10;

  /** The day's row as an answer leaves it. It is saved with that answer, and only then kept here. */
  function dayRow(day: string) {
    const total = lesson.minutes();
    const same = row?.day === day ? row : undefined;
    const from = same ? same.from : row?.total ?? 0;
    const record: LessonRecord = { ...(same ? { id: same.id } : {}), day, kind, minutes: tenth(total - from) };
    return { record, saved: (id: number) => { row = { id, day, from, total }; } };
  }

  /**
   * Bring the row's minutes up to date. Only an answer starts a row, so stopping after midnight doesn't count
   * that day. A failure loses only minutes, so it is logged and holds nothing up.
   */
  async function addMinutes(): Promise<void> {
    if (!row || row.day !== dayKey(app.now())) return;
    const total = lesson.minutes();
    try {
      await db.updateLesson(row.id, tenth(total - row.from));
      row.total = total;
    } catch (error) {
      console.error(error);
    }
  }

  async function stop(): Promise<void> {
    await addMinutes();
    app.go('home', finished ? 'Stopped. Your answers are saved.' : undefined);
  }

  async function advance(): Promise<void> {
    const id = lesson.next();
    if (id !== null) {
      if (said) app.announce(said);
      return question(cards.get(id)!, items.byId.get(id)!);
    }
    await addMinutes();
    const message = finished ? 'Review done.' : 'Nothing is due right now.';
    // Said here as part of this message, so it isn't announced twice.
    app.go(kind === 'full' ? 'line' : 'home', said ? `${said} ${message}` : message);
  }

  async function question(card: Card, phrase: Phrase): Promise<void> {
    const view = questionView({
      app, items, phrase, mode: card.mode, onStop: stop, onAnswer: (answer) => answered(card, phrase, answer),
    });
    show(...(said ? [saidNote(said)] : []), ...view.nodes);
    said = undefined;
    view.focus();
  }

  /**
   * A judged answer is saved before its screen is shown, once. A "Not matched" one waits until the user leaves,
   * so "Mine may be right" leaves the card unchanged. `card` is the card as it was shown.
   */
  async function answered(card: Card, phrase: Phrase, answer: string): Promise<void> {
    const judgement = judgeAnswer(items, phrase, answer);
    const correct = judgement?.result === 'match';
    const at = app.now(); // when it was answered, even if it is saved later
    let stored = false;
    const save = async (item?: ItemRecord) => {
      if (stored) {
        if (item) await db.putItem(item);
        return addMinutes();
      }
      const day = dayRow(dayKey(at));
      const result = await db.recordAnswer(
        { phraseId: phrase.id, at, correct, mode: card.mode, answer, context: 'review' },
        (old) => applyAnswer(old ?? card, correct, card.mode, at),
        { shown: card, day: day.record, ...(item ? { item } : {}) });
      stored = true;
      day.saved(result.rowId!);
      cards.set(phrase.id, result.card!);
      finished++;
    };

    let failed = false;
    if (judgement?.result !== 'notMatched') {
      try {
        await save();
      } catch (error) {
        console.error(error);
        failed = true; // every way off the answer screen tries again
      }
    }

    const saves = answerSaves(app, root);
    const view = answerView(app, phrase, answer, judgement, {
      next: async () => { if (await saves.save(save)) await advance(); },
      mayBeRight: async () => {
        const ok = await saves.save(async () => {
          const day = dayRow(dayKey(at));
          day.saved(await db.recordAsk({ at, phraseId: phrase.id, answer, status: 'open' }, day.record));
        });
        if (!ok) return;
        lesson.askLater(phrase.id);
        finished++;
        said = ASKED;
        await advance();
      },
      soundsOff: async () => {
        const hidden = { ...items.record(phrase.id), hidden: true, hiddenAt: Date.now() };
        if (!await saves.save(() => save(hidden))) return;
        items.hidden.add(phrase.id);
        said = HIDDEN;
        await advance();
      },
      // Leaving without saving gets no "Your answers are saved."
      stop: () => saves.stop(save, stop, () => app.go('home')),
    });
    show(...view.nodes);
    view.shown();
    if (failed) sayNotSaved(app, root, view.announcement);
    else app.announce(view.announcement);
  }

  root.append(title);
  await advance();
}
