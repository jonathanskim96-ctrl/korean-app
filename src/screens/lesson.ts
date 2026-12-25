import { catchingUp, NO_NEW_AFTER_SECONDS } from '../away';
import { examplePhrase } from '../content/adapt';
import type { Explanation, LessonNo, Unit } from '../content/types';
import {
  advanceStep, answerCheck, catchUpNumber, catchUpSlot, CHECK_SECONDS, checkItems, confirmedToday, confirmOptions, isCatchUp,
  isSeasonCheck, LESSONS, newPicks, pairsOf, nextQuizId, position, quizAnswer, quizPicks,
  reviewLimitMinutes, SEASON, SEASON_CHECK_LESSON, SEASON_CHECK_UNIT, startProgress, UNIT_COUNT, unitPhrases,
  untaught, type LessonProgress, type PendingAnswer, type Position,
} from '../course';
import { PHRASES } from '../data/phrases';
import { dayKey } from '../dates';
import { StaleLessonError, type AskRecord, type CompleteResult, type HeldAnswer, type ItemRecord, type ReviewRecord } from '../db';
import { dollars } from '../fund';
import { Lesson, MAX_CARD_SECONDS } from '../lesson';
import { activePause } from '../pause';
import { applyAnswer, createCard, introduceUnrated, type Card } from '../schedule';
import type { Mode, Phrase } from '../types';
import { button, el, korean, answerSaves, loadItems, once, playButton, STYLE_NAMES, tappable, trySave, withKorean, type Screen } from '../ui';
import { lineChoices, pickLines } from './line';
import { answerView, judgeAnswer, questionView } from './question';
import { ASKED, explanationCard, HIDDEN, readingView, saidNote, soundRuleCard, textId, type TextOptions } from './reading';

const CHANGED = 'This lesson changed somewhere else. Here is where it is now.';
/** The longest gap between two saves that counts as time spent. */
const MAX_GAP_MINUTES = 7;

/** What this screen runs: a unit's lesson, a catch-up lesson, or the season check (which have no unit). */
function todays(at: Position): { number: number; lesson: LessonNo; unit?: Unit; progress?: LessonProgress } | undefined {
  // The check isn't a lesson, so a lesson finished today doesn't hold it back.
  if (at.kind === 'season-check') {
    return { number: SEASON_CHECK_UNIT, lesson: SEASON_CHECK_LESSON, ...(at.progress ? { progress: at.progress } : {}) };
  }
  if (at.kind === 'lesson') {
    return at.doneToday ? undefined : { ...at, number: at.unit.number };
  }
  if ((at.kind !== 'catchup' && at.kind !== 'free') || !at.lesson || at.doneToday) return undefined;
  const { unit: number, lesson } = catchUpSlot(at.lesson);
  return { number, lesson, ...(at.progress ? { progress: at.progress } : {}) };
}

/**
 * Today's lesson, or the season check. Every screen is worked out from the saved progress, so leaving at any point and coming
 * back shows the same one.
 */
export const lessonScreen: Screen = async (app, root) => {
  const { db, units } = app;
  const pauses = await db.getPauses();
  if (activePause(pauses, dayKey(app.now()))) return app.go('home');
  const waiting = untaught(units, await db.getCards(), (await loadItems(app)).hidden);
  const at = todays(position(units, await db.getProgress(), dayKey(app.now()), pauses, waiting));
  if (!at || !(await db.getCheckState())?.finished) return app.go('home');
  const { unit, lesson } = at;
  const catchUp = isCatchUp(at.number);
  const seasonCheck = isSeasonCheck(at.number);
  let progress = at.progress ?? startProgress(at.number, lesson, app.now());

  /** If someone else has saved this lesson, show it as it is now. Nothing after this write runs. */
  async function current<T>(write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (!(error instanceof StaleLessonError)) throw error;
      await redraw();
      return new Promise<never>(() => {});
    }
  }
  async function redraw(): Promise<void> {
    const stored = await db.getLessonProgress(progress.uid);
    const done = stored?.completedDay || (seasonCheck && stored?.step === 'take');
    app.go(done ? 'home' : 'lesson', CHANGED);
  }

  if (!at.progress) progress = await current(() => db.putProgress(progress));
  const items = await loadItems(app);
  const cards = new Map((await db.getCards()).filter((c) => items.byId.has(c.phraseId)).map((c) => [c.phraseId, c]));
  const apart = pairsOf(units);
  let reviewing: Lesson | undefined;
  let longer = false; // the review has the catch-up limit
  /** Saved as the review goes, so stopping and coming back can't forget that it ran long. */
  const ranLong = (seconds: number) => (longer && seconds > NO_NEW_AFTER_SECONDS ? { reviewOver: true } : {});

  /** What was just done, shown once on the page that follows. It is announced when it happens, not again. */
  let said: string | undefined;

  const title = el('h1', { tabIndex: -1 });
  const place = unit ? `Unit ${unit.number} · Lesson ${lesson} of ${LESSONS.length}`
    : catchUp ? `Catch-up · Lesson ${catchUpNumber(at.number, lesson)}` : `Season ${SEASON}`;
  const where = el('p', { className: 'soft', textContent: place });
  /** `part` says where in the step this page is. */
  const page = (name: string, part: string, ...nodes: Node[]) => {
    app.voice.stop();
    title.textContent = name;
    where.textContent = part ? `${place} · ${part}` : place;
    root.replaceChildren(title, where, ...(said ? [saidNote(said)] : []), ...nodes);
    said = undefined;
    title.focus();
    window.scrollTo(0, 0);
  };
  const show = (name: string, ...nodes: Node[]) => page(name, '', ...nodes);
  const stop = () => app.go('home', 'Stopped. Your place is saved.');

  let marked = app.now().getTime();
  let spare = 0; // minutes not yet saved, as rows keep one decimal
  function minutes(): number {
    const now = app.now().getTime();
    spare += Math.min(MAX_GAP_MINUTES, Math.max(0, (now - marked) / 60000));
    marked = now;
    const whole = Math.floor(spare * 10) / 10;
    spare -= whole;
    return whole;
  }

  /** Save progress with anything answered, all at once. Today counts as showing up. */
  async function save(
    change: Partial<LessonProgress>,
    extra: { review?: ReviewRecord; card?: Card; ask?: AskRecord; item?: ItemRecord; held?: HeldAnswer } = {},
  ): Promise<void> {
    const next = { ...progress, ...change, updatedAt: app.now() };
    const spent = minutes();
    const saved = await current(() => db.recordLessonAnswer(next, { ...extra, minutes: spent }))
      .catch((error: unknown) => {
        spare += spent; // nothing was saved, so the time still counts next time
        throw error;
      });
    progress = saved.progress;
    if (saved.card) cards.set(saved.card.phraseId, saved.card);
    if (extra.item?.hidden) items.hidden.add(extra.item.id);
  }

  /** Save progress that holds no answer, so it doesn't count as showing up. */
  async function keep(change: Partial<LessonProgress>): Promise<void> {
    const next = { ...progress, ...change, updatedAt: app.now() };
    progress = await current(() => db.putProgress(next));
  }

  /** An answer as it is held on screen, with how its card stands now. */
  const held = (id: string, phrase: Phrase, answer: string, mode: Mode): PendingAnswer => ({
    uid: crypto.randomUUID(), id, answer, mode, at: app.now().getTime(),
    correct: judgeAnswer(items, phrase, answer)?.result === 'match',
    confirm: !!cards.get(id)?.confirm, introduced: !!cards.get(id)?.introducedAt,
  });
  /** For saving a held answer: the change applies only if its card hasn't moved on. */
  const heldCard = (
    pending: PendingAnswer, apply: (stored: Card | undefined) => Card, applied?: Partial<LessonProgress>,
  ): HeldAnswer => ({
    at: pending.at,
    card: { id: pending.id, confirm: pending.confirm, introduced: pending.introduced, apply, ...(applied ? { applied } : {}) },
  });

  const hiddenRecord = (id: string): ItemRecord => ({ ...items.record(id), hidden: true, hiddenAt: Date.now() });

  /** "This sounds off" on a text. It leaves the lesson's progress and the day alone. */
  const textOptions = (id: string): TextOptions => ({
    id,
    hidden: items.hidden.has(id),
    onSoundsOff: async () => {
      await db.putItem(hiddenRecord(id));
      items.hidden.add(id);
    },
  });
  const explanation = (text: Explanation) =>
    explanationCard(app, text, textOptions(text === unit!.basic ? textId.basic(unit!) : textId.pattern(unit!)));

  /** After a save, show what comes next. If that fails, redraw from what is saved, which says so if it can't. */
  async function draw(next: () => Promise<void>): Promise<void> {
    try {
      await next();
    } catch (error) {
      console.error(error);
      app.go('lesson');
    }
  }

  /** Time used, when "Stop" is tapped on a question. Losing it is no reason to stay. */
  const keepTime = (change: Partial<LessonProgress>) => keep(change).catch((error: unknown) => console.error(error));

  async function run(): Promise<void> {
    switch (progress.step) {
      case 'check': return check();
      case 'review': return review();
      case 'new': return teach();
      case 'quiz': return quiz();
      case 'read': return read();
      case 'take': return take();
      default: app.go('home');
    }
  }

  /** `tapped` when a button asked for it, so that a failure is said on screen. */
  async function nextStep(tapped = false): Promise<void> {
    const next = advanceStep(progress, app.now());
    const write = async () => { progress = await current(() => db.putProgress(next)); };
    if (!tapped) {
      await write();
      return run();
    }
    if (await trySave(app, root, write)) await draw(run);
  }

  // Skip-ahead check

  async function check(): Promise<void> {
    const answered = progress.check?.answers ?? {};
    const used = progress.check?.secondsUsed ?? 0;
    const item = checkItems(unit!, [...cards.values()], items.hidden).find((i) => !(i.id in answered));
    if (!item || used >= CHECK_SECONDS) return nextStep();

    const shownAt = app.now().getTime();
    const guard = once();
    const answer = (known: boolean) => () => guard(async () => {
      const seconds = used + Math.min(MAX_CARD_SECONDS, Math.max(0, (app.now().getTime() - shownAt) / 1000));
      const result = answerCheck(progress, item.id, known, seconds, app.now(), cards.get(item.id));
      const write = () => save({ check: result.progress.check! }, result.card ? { card: result.card } : {});
      if (await trySave(app, root, write)) await draw(check);
    });
    show('Quick check',
      el('p', { textContent: 'Could you say this in Korean right now? This takes 3 minutes at most.' }),
      el('div', { className: 'card' },
        el('p', { className: 'soft', textContent: STYLE_NAMES[item.politeness] }),
        el('p', { className: 'cue' }, ...withKorean(item.cue))),
      button('I can say it', answer(true), 'primary'),
      button('Not yet', answer(false)),
      button('Stop', stop));
  }

  // Review

  async function review(): Promise<void> {
    if (progress.pending) return reviewAnswer();
    if (!reviewing) {
      longer = catchingUp([...cards.values()], (await db.getLessons()).map((l) => l.day), dayKey(app.now()),
        pauses, items.hidden);
      reviewing = new Lesson([...cards.values()], 'full', app.now, items.hidden, {
        ...confirmOptions(units, await db.getReviews(), app.now()),
        pauses,
        noNew: true,
        // Only a unit's first lesson is shorter, to make room for its check.
        limitMinutes: reviewLimitMinutes(unit ? lesson : 2, longer),
        usedSeconds: progress.reviewSecondsUsed,
        disputed: progress.disputed ?? [],
      });
    }
    const timer = reviewing;
    const id = timer.next();
    if (id === null) {
      progress = {
        ...progress, reviewSecondsUsed: timer.countedSeconds(),
        reviewOver: timer.dueRemaining() > 0, ...ranLong(timer.countedSeconds()),
        ...(progress.reviewOver ? { reviewOver: true } : {}),
      };
      return nextStep();
    }
    const card = cards.get(id)!;
    const view = questionView({
      app, items, phrase: items.byId.get(id)!, mode: card.mode,
      onAnswer: async (answer) => {
        const seconds = timer.countedSeconds();
        const pending = held(id, items.byId.get(id)!, answer, card.mode);
        const write = () => save({ pending, reviewSecondsUsed: seconds, ...ranLong(seconds) });
        if (await trySave(app, root, write)) await draw(reviewAnswer);
      },
      onStop: async () => {
        const seconds = timer.countedSeconds();
        await keepTime({ reviewSecondsUsed: seconds, ...ranLong(seconds) });
        stop();
      },
    });
    show('Review', ...view.nodes);
    view.focus();
  }

  async function reviewAnswer(): Promise<void> {
    const pending = progress.pending!;
    const { id, answer, mode } = pending;
    const phrase = items.byId.get(id);
    if (!phrase || !cards.has(id)) {
      await keep({ pending: undefined });
      return review();
    }
    const judgement = judgeAnswer(items, phrase, answer);
    const used = () => reviewing?.countedSeconds() ?? progress.reviewSecondsUsed;
    const commit = (extra: { item?: ItemRecord } = {}) => {
      const when = new Date(pending.at);
      const correct = judgement?.result === 'match';
      return save({ pending: undefined, reviewSecondsUsed: used() }, {
        ...extra,
        review: { uid: pending.uid, phraseId: id, at: when, correct, mode, answer, context: 'review' },
        held: heldCard(pending, (stored) => applyAnswer(stored!, correct, mode, when)),
      });
    };
    const saves = answerSaves(app, root);
    const view = answerView(app, phrase, answer, judgement, {
      next: async () => { if (await saves.save(() => commit())) await draw(review); },
      mayBeRight: async () => {
        const ok = await saves.save(() => save(
          { pending: undefined, reviewSecondsUsed: used(), disputed: [...(progress.disputed ?? []), id] },
          { ask: { uid: pending.uid, at: app.now(), phraseId: id, answer, status: 'open' }, held: { at: pending.at } }));
        if (!ok) return;
        reviewing?.askLater(id);
        app.announce(said = ASKED);
        await draw(review);
      },
      soundsOff: async () => {
        if (!await saves.save(() => commit({ item: hiddenRecord(id) }))) return;
        app.announce(said = HIDDEN);
        await draw(review);
      },
      stop: () => saves.stop(() => commit(), stop),
    });
    show('Review', ...view.nodes);
    view.shown();
    app.announce(view.announcement);
  }

  // New

  const confirmPartners = async () =>
    confirmedToday(await db.getReviews(), await db.getAsks(), [...cards.values()], app.now());

  /** The word item whose example is wanted, as a phrase to practice. */
  function exampleOf(id: string): Phrase | undefined {
    for (const u of units) {
      const item = u.items.find((i) => i.id === id);
      if (item?.kind === 'word') return examplePhrase(u, item);
    }
    return undefined;
  }

  /** Unit 1's basic (이에요/예요) comes before its pattern, which builds on it. */
  function explanations(): Explanation[] {
    if (!unit) return [];
    const both = [unit.pattern, ...(unit.basic ? [unit.basic] : [])];
    return unit.number === 1 ? both.reverse() : both;
  }

  /** The explanations again, a tap away under a new item, one at a time with the pattern first. */
  function patternBlock(): Node[] {
    if (!unit) return [];
    const texts = [unit.pattern, ...(unit.basic ? [unit.basic] : [])];
    let showing = 0;
    const block = el('div', { hidden: true });
    const draw = () => {
      const next = button('Next explanation', () => {
        showing = (showing + 1) % texts.length;
        draw();
        block.querySelector<HTMLElement>(':scope > button')?.focus();
      });
      block.replaceChildren(explanation(texts[showing]!), ...(texts.length > 1 ? [next] : []));
    };
    draw();
    const toggle = button('Show the pattern', () => {
      block.hidden = !block.hidden;
      toggle.textContent = block.hidden ? 'Show the pattern' : 'Hide the pattern';
      toggle.setAttribute('aria-expanded', String(!block.hidden));
    });
    toggle.setAttribute('aria-expanded', 'false');
    return [toggle, block];
  }

  /** The Korean of a new item: shown first, then hidden while it is built, until asked for again. */
  function newItemCard(phrase: Phrase, label: string) {
    const word = tappable(app, phrase.korean);
    word.tabIndex = -1;
    // The button goes away, so focus moves to what it showed.
    const again = button('Show it again', () => { peek(true); word.focus(); }, 'again');
    const peek = (visible: boolean) => {
      word.style.visibility = visible ? 'visible' : 'hidden';
      again.style.visibility = visible ? 'hidden' : 'visible';
    };
    peek(true);
    const play = playButton(app, phrase.korean);
    play.classList.add('small');
    const card = el('div', { className: 'card intro' },
      el('p', { className: 'soft', textContent: label }),
      el('div', { className: 'line' }, el('div', { className: 'swap' }, word, again), play),
      el('p', { className: 'cue' }, ...withKorean(phrase.cue)));
    return { card, hide: () => peek(false) };
  }

  async function teach(): Promise<void> {
    if (!progress.newIds) {
      await keep({
        newIds: newPicks({
          // A catch-up lesson takes anything from any unit that was never introduced.
          units, ...(unit ? { unit: unit.number, lesson } : { unit: UNIT_COUNT, lesson: 4 as const }),
          cards: [...cards.values()], phrases: PHRASES, hidden: items.hidden,
          askedToday: await confirmPartners(),
          // Catch-up exists to teach what's left, so a long review doesn't stop it, or the wait could never end.
          reviewOver: !catchUp && progress.reviewOver,
        }),
      });
    }
    // A unit's first lesson starts with one page for each explanation.
    const pages = lesson === 1 ? explanations() : [];
    const seen = progress.introPages ?? 0;
    if (seen < pages.length) {
      const guard = once();
      page('New', `Page ${seen + 1} of ${pages.length}`,
        explanation(pages[seen]!),
        button('Next', () => guard(async () => {
          if (await trySave(app, root, () => keep({ introPages: seen + 1 }))) await draw(teach);
        }), 'primary'),
        button('Stop', stop));
      return;
    }
    const ids = progress.newIds!;
    // With nothing left to catch up on, a catch-up lesson goes straight on.
    if (!ids.length && catchUp) return nextStep();
    if (!ids.length) {
      const guard = once();
      show('New',
        el('p', { textContent: 'Nothing new today.' }),
        ...(lesson === 1 ? [] : patternBlock()),
        button('Next', () => guard(() => nextStep(true)), 'primary'),
        button('Stop', stop));
      return;
    }
    if (progress.pending) return teachAnswer();

    const id = ids.find((i) => !progress.newDone.includes(i));
    if (!id) return nextStep();
    const isExample = progress.exampleFor === id;
    const phrase = isExample ? exampleOf(id) : items.byId.get(id);
    const clash = async () => {
      const asked = await confirmPartners();
      return [...(apart.get(id) ?? [])].some((other) => asked.has(other));
    };
    // Anything skipped here and not yet introduced comes up again in a later lesson.
    if (!phrase || items.hidden.has(id) || (!isExample && (cards.get(id)?.introducedAt || await clash()))) {
      await keep({ newDone: [...progress.newDone, id], exampleFor: undefined });
      return teach();
    }

    const item = newItemCard(phrase, `${isExample ? 'Now in a phrase · ' : ''}${STYLE_NAMES[phrase.style]}`);
    const view = questionView({
      app, items, phrase, mode: 'tiles', intro: item.card, onTile: item.hide,
      onAnswer: async (answer) => {
        const pending = held(id, phrase, answer, 'tiles');
        if (await trySave(app, root, () => save({ pending }))) await draw(teachAnswer);
      },
      onStop: stop,
    });
    page('New', `Item ${ids.indexOf(id) + 1} of ${ids.length}`, ...view.nodes, ...patternBlock());
  }

  async function teachAnswer(): Promise<void> {
    const pending = progress.pending!;
    const { id, answer } = pending;
    const isExample = progress.exampleFor === id;
    const phrase = isExample ? exampleOf(id) : items.byId.get(id);
    if (!phrase) {
      await keep({ pending: undefined, exampleFor: undefined, newDone: [...progress.newDone, id] });
      return teach();
    }
    const judgement = judgeAnswer(items, phrase, answer);
    const when = new Date(pending.at);
    const card = (stored: Card | undefined) => stored ?? createCard(id, when);
    const finished = () => ({ pending: undefined, exampleFor: undefined, newDone: [...progress.newDone, id] });
    /** A word is followed by its example. */
    const onward = () => (!isExample && items.byId.get(id)?.kind === 'word'
      ? { pending: undefined, exampleFor: id }
      : finished());
    /** Only the item's own answer goes to its card. The example is practice. */
    const answered = () => {
      if (isExample) return { held: { at: pending.at } };
      const correct = judgement?.result === 'match';
      return {
        review: { uid: pending.uid, phraseId: id, at: when, correct, mode: 'tiles' as const, answer, context: 'new' as const },
        held: heldCard(pending, (stored) => applyAnswer(card(stored), correct, 'tiles', when)),
      };
    };
    const saves = answerSaves(app, root);
    const view = answerView(app, phrase, answer, judgement, {
      next: async () => { if (await saves.save(() => save(onward(), answered()))) await draw(teach); },
      ...(isExample ? {} : {
        mayBeRight: async () => {
          const ok = await saves.save(() => save(onward(), {
            held: heldCard(pending, (stored) => introduceUnrated(card(stored), when)),
            ask: { uid: pending.uid, at: app.now(), phraseId: id, answer, status: 'open' },
          }));
          if (!ok) return;
          app.announce(said = ASKED);
          await draw(teach);
        },
      }),
      soundsOff: async () => {
        if (!await saves.save(() => save(finished(), { ...answered(), item: hiddenRecord(id) }))) return;
        app.announce(said = HIDDEN);
        await draw(teach);
      },
      stop: () => saves.stop(() => save(onward(), answered()), stop),
    });
    show('New', ...view.nodes);
    view.shown();
    app.announce(view.announcement);
  }

  // Unit quiz and season check: no score, and a correct answer leaves the card as it is.
  const quizName = seasonCheck ? 'Season check' : 'Unit quiz';

  async function quiz(): Promise<void> {
    if (!progress.quizIds) {
      await keep({
        // The season check asks from every unit of the season.
        quizIds: quizPicks(unit ?? { items: units.flatMap((u) => u.items) }, [...cards.values()], items.hidden,
          Number(dayKey(app.now()).replace(/-/g, ''))),
      });
    }
    if (progress.pending) return quizAnswerScreen();
    const id = nextQuizId(progress);
    if (id === null) return quizEnd();
    const card = cards.get(id);
    const phrase = items.byId.get(id);
    if (!card?.introducedAt || !phrase || items.hidden.has(id)) {
      await keep({ quizDone: [...progress.quizDone, id] });
      return quiz();
    }
    const shownAt = app.now().getTime();
    const used = () => progress.quizSecondsUsed
      + Math.min(MAX_CARD_SECONDS, Math.max(0, (app.now().getTime() - shownAt) / 1000));
    const view = questionView({
      app, items, phrase, mode: card.mode,
      onAnswer: async (answer) => {
        const pending = held(id, phrase, answer, card.mode);
        const write = () => save({ pending, quizSecondsUsed: used() });
        if (await trySave(app, root, write)) await draw(quizAnswerScreen);
      },
      onStop: async () => {
        await keepTime({ quizSecondsUsed: used() });
        stop();
      },
    });
    show(quizName, ...view.nodes);
    view.focus();
  }

  async function quizAnswerScreen(): Promise<void> {
    const pending = progress.pending!;
    const { id, answer, mode } = pending;
    const phrase = items.byId.get(id);
    const done = () => ({ pending: undefined, quizDone: [...progress.quizDone, id] });
    if (!phrase || !cards.has(id)) {
      await keep(done());
      return quiz();
    }
    const judgement = judgeAnswer(items, phrase, answer);
    const correct = judgement?.result === 'match';
    const commit = (extra: { item?: ItemRecord } = {}) => {
      const when = new Date(pending.at);
      // A miss is listed at the end only if it sends the card back, which a newer answer prevents.
      return save(done(), {
        ...extra,
        review: { uid: pending.uid, phraseId: id, at: when, correct, mode, answer, context: 'quiz' },
        held: heldCard(pending, (stored) => quizAnswer(stored!, correct, when),
          correct ? undefined : { quizMissed: [...(progress.quizMissed ?? []), id] }),
      });
    };
    const after = correct ? undefined
      : judgement?.result === 'notMatched' ? 'This one comes back for another go, unless yours may be right.'
        : 'This one comes back for another go.';
    const saves = answerSaves(app, root);
    const view = answerView(app, phrase, answer, judgement, {
      next: async () => { if (await saves.save(() => commit())) await draw(quiz); },
      mayBeRight: async () => {
        const ok = await saves.save(() => save(done(), {
          ask: { uid: pending.uid, at: app.now(), phraseId: id, answer, status: 'open' }, held: { at: pending.at },
        }));
        if (!ok) return;
        app.announce(said = ASKED);
        await draw(quiz);
      },
      soundsOff: async () => {
        if (!await saves.save(() => commit({ item: hiddenRecord(id) }))) return;
        app.announce(said = HIDDEN);
        await draw(quiz);
      },
      stop: () => saves.stop(() => commit(), stop),
    }, after);
    show(quizName, ...view.nodes);
    view.shown();
    app.announce(view.announcement);
  }

  /** What will come back, with no count and no grade. */
  function quizEnd(): void {
    const back = (progress.quizMissed ?? []).filter((id) => !items.hidden.has(id))
      .flatMap((id) => items.byId.get(id) ?? []);
    const guard = once();
    show(quizName,
      ...(back.length
        ? [el('h2', { textContent: 'Coming back for another go' }),
          ...back.map((p) => el('div', { className: 'card' }, korean(p.korean), el('p', { className: 'soft' }, ...withKorean(p.cue))))]
        : [el('p', {
          textContent: progress.quizIds!.length ? 'Nothing to bring back this time.'
            : seasonCheck ? 'Nothing to check this time.' : 'Nothing to quiz this time.',
        })]),
      button('Next', () => guard(() => nextStep(true)), 'primary'),
      button('Stop', stop));
  }

  // Read and listen

  const readingName = () => (app.voice.available() ? 'Read and listen' : 'Read');

  async function read(): Promise<void> {
    if (!unit) return app.go('home');
    const reading = unit.readings.find((r) => r.lesson === lesson)!;
    const guard = once();
    if (lesson === 1 && unit.soundRule && !progress.ruleSeen) {
      show(readingName(),
        soundRuleCard(app, unit.soundRule, textOptions(textId.rule(unit))),
        button('Next', () => guard(async () => {
          if (await trySave(app, root, () => keep({ ruleSeen: true }))) await draw(read);
        }), 'primary'),
        button('Stop', stop));
      return;
    }
    // Each save is made from the one before, so two quick taps mustn't overlap.
    let saved: Promise<unknown> = Promise.resolve();
    const inTurn = (work: () => Promise<void>) => {
      const next = saved.then(work);
      saved = next.catch(() => {});
      return next;
    };
    const text = textOptions(textId.read(unit, reading.lesson));
    // Next waits until the reading is read alone, or hidden.
    const next = button('Next', () => guard(() => inTurn(() => nextStep(true))), 'primary');
    next.hidden = true;
    const onward = () => { next.hidden = false; };
    show(readingName(),
      readingView(app, reading, progress.picks, (question, option) =>
        inTurn(() => save({ picks: { ...progress.picks, [question]: option } })),
      // In turn with the answers, so Next waits for both.
      { ...text, onSoundsOff: (id) => inTurn(async () => { await text.onSoundsOff(id); onward(); }) },
      onward),
      next,
      button('Stop', stop));
  }

  // Take it with you

  async function take(): Promise<void> {
    // The season check is done on reaching this step. It is never completed, so it pays nothing and leaves
    // the day's lesson free.
    if (seasonCheck) return app.go('season', 'Season check done.');
    const now = app.now();
    const lines = pickLines([...cards.values()], await db.getTalks(), items.hidden, unit?.number ?? UNIT_COUNT,
      Number(dayKey(now).replace(/-/g, '')), [...PHRASES, ...unitPhrases(units)]);
    const guard = once();
    let chosen: string | null = null;
    const complete = () => guard(async () => {
      const when = app.now();
      let result!: CompleteResult;
      const write = async () => {
        result = await current(() => db.completeLesson(progress, when,
          chosen ? { day: dayKey(when), phraseId: chosen, used: null } : undefined));
      };
      if (!await trySave(app, root, write)) return;
      if (result.status === 'already') return app.go('home', CHANGED);
      if (result.status === 'day-taken') {
        return app.go('home', 'A lesson was already finished today. This one is saved for tomorrow.');
      }
      const what = unit && lesson === LESSONS.length ? `Unit ${unit.number} done.` : 'Lesson done.';
      app.go('home', result.cents ? `${what} ${dollars(result.cents)} added to your coffee fund.` : what);
    });
    const done = button('Done', complete, 'primary');
    done.disabled = lines.length > 0;
    show('Take it with you',
      lines.length
        ? lineChoices(app, lines, (id) => { chosen = id; done.disabled = !id; }, (id) => textOptions(id).onSoundsOff(id))
        : el('p', { textContent: 'No casual phrases are ready yet.' }),
      button('Add something she fixed', () => app.go('lesson-fixes')),
      done,
      ...(lines.length ? [button('Skip today', () => { chosen = null; return complete(); })] : []),
      button('Stop', stop));
  }

  root.className = 'lesson';
  root.append(title);
  await run();
};
