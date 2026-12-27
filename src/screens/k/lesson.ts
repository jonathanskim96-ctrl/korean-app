import { CURRICULUM } from '../../course2/content';
import { silentParts, hiddenParts } from '../../course2/checks';
import {
  createDriver, DayDoneError, NotStartedError, OutOfLessonsError, PausedError, type CourseSitting,
} from '../../course2/driver';
import type { Exercise, Screenful } from '../../course2/driver-types';
import { databaseName, readFlags } from '../../course2/flag';
import { allResults, position } from '../../course2/position';
import { completed, parseStep, savedCheck, type StepInfo } from '../../course2/session';
import type { Curriculum, LessonDef, SoundSet } from '../../course2/types';
import { dayKey } from '../../dates';
import { StaleLessonError } from '../../db';
import { dollars } from '../../fund';
import { SOUND_SETS } from '../../hangul/sounds';
import { normalize } from '../../judge';
import { keepsFocus } from '../../letters/tap';
import { activePause } from '../../pause';
import { button, el, enterGoesOn, sayNotSaved, withKorean, type App, type ScreenName } from '../../ui';
import { answerArea, audioControl, cue, instruction, NO_SOUND, phoneKeyboard, type AudioControl } from './exercise';
import { missedList, soundMisses, todaysMisses } from './missed';
import { plansNow } from './plans';
import { lessonNumber } from './where';

/** One sitting of the new course, screen by screen. The driver saves everything. */

/** How long taps are ignored after a screen changes, so a double tap can't act on the new one. */
const SETTLE_MS = 350;

type Mode = { kind: 'lesson' } | { kind: 'review'; short: boolean };

const PHASES: Record<StepInfo['phase'], string> = {
  review: 'Review', new: 'New', practice: 'Practice', say: 'Listen and say', check: 'Check',
};

const list = (parts: readonly string[]) =>
  new Intl.ListFormat('en-US', { style: 'long', type: 'conjunction' }).format(parts);

/** "ㄱ, ㅋ, and ㄲ" */
const setName = (set: SoundSet) => list(SOUND_SETS[set]);

/** "Stage 1, lesson 2", as Home numbers them. */
const lessonName = (lesson: LessonDef) => `Stage ${lesson.stage}, lesson ${lessonNumber(lesson)}`;

/** A check's question answered from sound. Nothing is said about it until the end, or later ones could be worked out. */
const unmarked = (exercise: Exercise) => exercise.graded === 'check' && (exercise.kind === 'ear' || exercise.kind === 'spell');

interface Place { queue: string[]; done: Set<string> }

/**
 * The sitting's steps, read from where the driver saves them: the newest progress row of the lesson, or this
 * device's storage for review alone. The driver doesn't hand them out.
 */
async function placeOf(app: App, name: string, mode: Mode, lessonId: string): Promise<Place | undefined> {
  let saved: { queue: string[]; done: string[] } | undefined;
  if (mode.kind === 'lesson') {
    saved = (await app.db.getProgress()).filter((r) => r.k?.lessonId === lessonId)
      .sort((a, b) => a.unit - b.unit || a.lesson - b.lesson).at(-1)?.k;
  } else {
    try {
      saved = JSON.parse(localStorage.getItem(`course2:${name}:review`) ?? 'null') ?? undefined;
    } catch { /* no progress is shown */ }
  }
  return saved && { queue: saved.queue, done: new Set(saved.done) };
}

/** Whether a long review dropped the new material and the check. */
async function wasCut(app: App, curriculum: Curriculum, lessonId: string): Promise<boolean> {
  const rows = (await app.db.getProgress()).filter((r) => r.k);
  const mine = rows.filter((r) => r.k!.lessonId === lessonId).sort((a, b) => a.unit - b.unit || a.lesson - b.lesson).at(-1);
  if (!mine) return false;
  const results = allResults(rows.filter((r) => r !== mine));
  const input = { curriculum, results, cards: new Map(), now: app.now(), seed: 0 };
  return !!savedCheck(input, mine.k!).cut;
}

export async function runSitting(app: App, root: HTMLElement, mode: Mode): Promise<void> {
  const name = databaseName(readFlags(location.search));
  const curriculum = app.course ?? CURRICULUM;
  const driver = createDriver({ db: app.db, curriculum, audio: app.audio, voice: app.voice, now: app.now, name });
  let sitting: CourseSitting | undefined;
  let stops = 0; // moves on whenever the audio is stopped on purpose
  let busy = false;
  let refresh = () => {}; // redraws what depends on the voices
  root.classList.add('k');

  const stop = () => {
    stops++;
    sitting?.stop();
  };
  const leave = (to: ScreenName) => {
    stop();
    app.go(to);
  };
  // Before main.ts stops the audio, so a hidden page doesn't look like broken sound.
  let attached = false; // main.ts adds the page after the first screen is drawn
  const onHide = () => {
    attached ||= root.isConnected;
    if (attached && !root.isConnected) return document.removeEventListener('visibilitychange', onHide, true);
    if (document.visibilityState === 'hidden') stop();
  };
  document.addEventListener('visibilitychange', onHide, true);

  /** Plays text that isn't the screen's own audio. */
  const playText = async (text: string) => {
    stop(); // whatever it cuts off was stopped on purpose
    const before = stops;
    const played = await app.audio.play(text);
    return stops === before ? played : 'stopped';
  };

  /** The screen's own sound, through the driver, so the answer records what was heard. */
  const ownSound = () => {
    stop();
    return sitting!.play();
  };

  function show(title: string, body: (Node | null | undefined)[], actions: Node[], options: { top?: Node[]; keyboard?: boolean } = {}) {
    const heading = el('h1', { tabIndex: -1 }, ...withKorean(title));
    const bar = el('div', { className: `k-actions${options.keyboard ? ' k-loose' : ''}` }, ...actions);
    const first = !root.isConnected;
    attached ||= !first;
    root.replaceChildren(...(options.top ?? []), heading, ...body.filter((n): n is Node => !!n), bar);
    // main.ts does this for the first screen.
    if (!first) {
      heading.focus();
      window.scrollTo(0, 0);
    }
  }

  function settle(): void {
    root.style.pointerEvents = 'none';
    setTimeout(() => { root.style.pointerEvents = ''; }, SETTLE_MS);
  }

  /** One action at a time. A failed save says so, and a sitting changed elsewhere is opened again. */
  async function act(work: () => Promise<unknown>): Promise<void> {
    if (busy) return;
    busy = true;
    try {
      await work();
    } catch (error) {
      console.error(error);
      if (error instanceof StaleLessonError) await open('This changed somewhere else, so here it is again.');
      else sayNotSaved(app, root.querySelector('.k-actions')!);
    } finally {
      busy = false;
    }
  }

  /** A screen for when there is no sitting to show. */
  async function closed(error: unknown): Promise<void> {
    const home = (className = '') => button('Home', () => leave('home'), className);
    const review = (className = '') => button('Review', () => leave('k-review'), className);
    if (error instanceof NotStartedError) {
      show('Start the new course first', [], [button('Start', () => leave('k-start'), 'primary'), home()]);
    } else if (error instanceof PausedError) {
      show('Lessons are paused', [el('p', { textContent: 'You can resume in Settings.' })],
        [button('Settings', () => leave('settings'), 'primary'), home()]);
    } else if (error instanceof DayDoneError) {
      const rows = await app.db.getProgress();
      // With no lesson left there is nothing to come back for, so it says what there is instead.
      const after = position(curriculum, allResults(rows)).lesson ? 'Come back tomorrow.' : await whatNext();
      const misses = todaysMisses(curriculum, rows, dayKey(app.now()));
      // As on Home: today's misses aren't reviewed until another day, so review may have nothing to ask.
      const offer = !misses.length || (await plansNow(app, curriculum)).review;
      show('Today\'s lesson is done', [el('p', { textContent: after }), ...missedList(app, misses, playText)],
        [home('primary'), ...(offer ? [review()] : [])]);
    } else if (error instanceof OutOfLessonsError) {
      show('You\'ve finished every lesson so far', [
        el('p', { textContent: 'Well done. More lessons arrive with an app update.' }),
        el('p', { textContent: 'Nothing is lost, and review keeps working.' }),
      ], [review('primary'), home()]);
    } else {
      console.error(error);
      show('Something went wrong', [el('p', { textContent: 'Your saved progress is kept.' })],
        [button('Try again', () => void act(() => open()), 'primary'), home()]);
    }
  }

  async function open(notice?: string): Promise<void> {
    stop();
    try {
      sitting = await (mode.kind === 'lesson' ? driver.begin() : driver.review(mode.short));
      await draw(notice);
    } catch (error) {
      sitting = undefined;
      await closed(error);
    }
  }

  const next = () => act(async () => {
    stop();
    await sitting!.next();
    await draw();
    settle();
  });

  // ---- the top of a screen ----

  function top(place: Place | undefined, id: string | undefined, notice?: string): Node[] {
    const lesson = curriculum.lessons.find((l) => l.id === sitting!.lessonId)!;
    const where = mode.kind === 'review' ? ['Review']
      : [`Lesson ${lessonNumber(lesson)}`, ...(id ? [PHASES[parseStep(id).phase]] : [])];
    const line = el('p', { className: 'soft', textContent: where.join(' · ') });
    const nodes: Node[] = [el('div', { className: 'k-top' }, line, button('Home', () => leave('home')))];
    if (place && id) {
      const total = place.queue.length;
      const now = place.queue.filter((step) => place.done.has(step)).length + 1;
      const bar = el('progress', { max: total, value: now - 1 });
      bar.setAttribute('aria-label', 'Progress through this sitting');
      line.append(` · ${Math.min(now, total)} of ${total}`);
      nodes.push(bar);
    }
    if (notice) {
      nodes.push(el('p', { className: notice === 'Answer saved.' ? 'soft k-saved' : 'notice', textContent: notice }));
      app.announce(notice);
    }
    return nodes;
  }

  // ---- "This sounds off" ----

  /**
   * Offers to flag the audio once it has sounded, and, with `itemId`, to hide the item. Gives the node, and
   * a function to call when the audio's state changes.
   */
  function soundsOff(text: string | undefined, control: () => AudioControl | undefined, itemId = '', sounded = false) {
    const node = el('div', { className: 'k-off' });
    let said = '';
    let choosing = false;
    const item = curriculum.items.find((i) => i.id === itemId);
    const noun = item?.kind ?? 'phrase';

    const done = (message: string) => {
      said = message;
      choosing = false;
      app.announce(message);
      // The button that had the focus is gone, so the message takes it.
      const note = el('p', { className: 'notice', tabIndex: -1, textContent: message });
      node.replaceChildren(note);
      note.focus();
    };
    const flagAudio = () => act(async () => {
      stop();
      await app.audio.flag(text!);
      control()?.refresh();
      done('That audio won\'t be used. You can bring it back in Settings.');
    });
    const hideItem = () => act(async () => {
      const record = (await app.db.getItems()).find((i) => i.id === itemId);
      await app.db.putItem({ ...record, id: itemId, hidden: true, hiddenAt: Date.now() });
      done(`That ${noun} is hidden. You can bring it back in Settings.`);
    });

    function draw(): void {
      const heard = !!text && (sounded || !!control()?.heard());
      if (said) return; // the message stays, with the focus
      if (choosing) {
        node.replaceChildren(el('p', { textContent: 'What sounds off?' }),
          ...(heard ? [button('The audio', flagAudio)] : []), button(`This ${noun}`, hideItem));
      } else if (heard || itemId) {
        node.replaceChildren(keepsFocus(button('This sounds off', () => {
          if (!itemId) return flagAudio();
          choosing = true;
          draw();
          node.querySelector('button')?.focus();
        }, 'k-quiet')));
      } else node.replaceChildren();
    }
    draw();
    return { node, update: draw };
  }

  // ---- screens ----

  /** A page to read, or a syllable or word to hear and say. */
  function pageView(screen: Screenful & { type: 'page' | 'listen' }, id: string | undefined, head: Node[]): void {
    const step = id ? parseStep(id) : undefined;
    const lesson = curriculum.lessons.find((l) => l.id === sitting!.lessonId);
    const item = curriculum.items.find((i) => i.id === step?.ref);
    const lines = screen.text.split('\n').filter((line) => line.trim());
    const title = screen.type === 'listen' ? 'Listen and say' : item ? `New ${item.kind}` : lesson?.title ?? 'Lesson';

    let control: AudioControl | undefined;
    let off: ReturnType<typeof soundsOff> | undefined;
    if (screen.audio !== undefined) {
      off = soundsOff(screen.audio, () => control);
      control = audioControl({
        app, text: screen.audio, label: 'Play', play: () => ownSound(), onState: () => off?.update(),
      });
    }
    // An item's page or a listen screen leads with its Korean, large.
    const lead = screen.audio !== undefined ? lines.shift() : undefined;
    const card = el('div', { className: 'card k-page' },
      ...(lead ? [el('p', { className: 'k-big' }, ...withKorean(lead))] : []),
      ...lines.map((line) => el('p', {}, ...withKorean(line))));

    // The other Korean on the page. A lone letter would be read by its name, so it gets no button.
    const words = [...new Set(screen.type === 'page' ? screen.text.match(/[가-힣]+/g) ?? [] : [])]
      .filter((word) => word !== screen.audio);
    const chips = el('div', { className: 'k-chips' });
    chips.setAttribute('role', 'group');
    chips.setAttribute('aria-label', 'Hear the Korean on this page');
    const silence = el('p', { className: 'notice', textContent: NO_SOUND, hidden: true });
    const drawChips = () => {
      const playable = words.filter((w) => app.audio.source(w) !== null);
      chips.hidden = !playable.length;
      chips.replaceChildren(...playable.map((word) => {
      const chip = keepsFocus(button(`▶ ${word}`, async () => {
        chip.setAttribute('aria-busy', 'true');
        silence.hidden = true;
        const played = await playText(word).catch(() => 'unavailable' as const);
        chip.removeAttribute('aria-busy');
        if (played !== 'unavailable') return;
        silence.hidden = false;
        app.announce(NO_SOUND);
      }));
      chip.setAttribute('aria-label', `Play ${word}`);
      chip.lang = 'ko';
      return chip;
      }));
    };
    drawChips();
    refresh = () => {
      control?.refresh();
      drawChips();
    };

    const go = button(screen.type === 'listen' ? 'Done' : 'Next', next, 'primary');
    show(title, [
      card,
      control?.node,
      screen.type === 'listen'
        ? el('p', { className: 'soft', textContent: 'Listen, say it aloud, and listen again. Then tap Done.' }) : null,
      chips, silence, off?.node,
    ], [go], { top: head });
    enterGoesOn(go);
  }

  function questionView(exercise: Exercise, head: Node[]): void {
    let control: AudioControl | undefined;
    const off = soundsOff(exercise.audio, () => control);
    // A try that fails after it has sounded leaves the answers. With no source left (flagged, say), they go.
    const needs = () => !!control && control.silent() && sitting!.canSetAside()
      && (!control.heard() || app.audio.source(exercise.audio!) === null);
    const area = answerArea({
      exercise, taught: sitting!.taught(), phoneKeys: phoneKeyboard.get(name),
      onAnswer: (value) => void answer(value),
    });
    const work = el('div', {}, ...area.body);
    const answering = el('div', {}, ...area.actions);
    const aside = el('div');

    const answer = (value: string | null) => act(async () => {
      stop();
      const result = await sitting!.answer(value);
      if (unmarked(exercise)) {
        await sitting!.next();
        await draw('Answer saved.');
        settle();
        return;
      }
      feedback(exercise, value, result, head, !!control?.heard() && exercise.audio === result.correct);
    });
    const unknown = button("I don't know", () => void answer(null));

    // What can't be done without hearing it is put away, so nothing is guessed or given away.
    function update(): void {
      const away = needs();
      work.hidden = away;
      answering.hidden = away;
      unknown.hidden = away;
      off.update();
      if (!control || !sitting!.canSetAside()) return aside.replaceChildren();
      if (aside.childElementCount) return;
      aside.replaceChildren(
        el('p', { className: 'soft', textContent: 'Set it aside, and it comes back later. It doesn\'t count for or against you.' }),
        button('Set aside', () => void act(async () => {
          stop();
          await sitting!.setAside();
          await draw();
          settle();
        }), away ? 'primary' : ''));
    }

    if (exercise.audio !== undefined) {
      control = audioControl({ app, text: exercise.audio, label: 'Play', play: ownSound, onState: update });
    }
    update();
    refresh = () => control?.refresh();
    show(instruction(exercise), [...cue(exercise), control?.node, aside, work, off.node],
      [answering, unknown], { top: head, keyboard: !!area.keyboard });
  }

  function feedback(
    exercise: Exercise, value: string | null, { ok, correct }: { ok: boolean; correct: string },
    head: Node[], sounded: boolean,
  ): void {
    const yours = completed(exercise, value);
    const exact = normalize(yours) === normalize(correct);
    const item = curriculum.items.find((i) => i.id === exercise.itemId);
    // Two spellings sound the same only where the answer was heard. From English, or in a sentence's blank, it is
    // another right answer.
    const another = ok && !exact && (exercise.kind === 'english' || exercise.kind === 'buildWords'
      || (exercise.masked !== undefined && item?.kind === 'sentence'));
    const title = value === null ? 'Here\'s the answer' : !ok ? 'Not quite'
      : exact || another ? 'Right' : 'That sounds the same';
    const meaning = exercise.english ?? item?.english;

    let control: AudioControl | undefined;
    const off = soundsOff(correct, () => control, exercise.itemId, sounded);
    control = audioControl({
      app, text: correct, label: 'Play again', onState: () => off.update(),
      play: () => (exercise.audio === correct ? ownSound() : playText(correct)),
    });
    refresh = () => control!.refresh();

    const korean = (text: string, big = '') => el('p', { lang: 'ko', className: `ko ${big}`, textContent: text });
    const card = el('div', { className: 'card k-answer' },
      el('p', { className: 'soft', textContent: another ? 'Another way to say it' : 'Answer' }), korean(correct, 'k-big'),
      meaning ? el('p', {}, ...withKorean(meaning)) : null,
      ...(value !== null && !(ok && exact)
        ? [el('p', { className: 'soft', textContent: 'Yours' }), korean(yours)] : []));

    const dispute = sitting!.canDispute()
      ? button('Mine may be right', () => void act(async () => {
        stop();
        if (await sitting!.mayBeRight()) {
          await sitting!.next();
          await draw('Another question was added. That one counts neither way.');
          settle();
        } else {
          dispute!.replaceWith(el('p', { className: 'notice', textContent: 'There\'s no other question to swap in, so this one counts.' }));
        }
      })) : null;

    const go = button('Next', next, 'primary');
    // The top is the one of the question just answered.
    show(title, [card, control.node, dispute, off.node], [go], { top: head });
    app.announce(`${title}. ${correct}`);
    enterGoesOn(go);
    settle();
  }

  // ---- the end ----

  const paused = async () => !!activePause(await app.db.getPauses(), dayKey(app.now()));

  /** After a lesson: what comes next, and when. A pause may have arrived by sync, so then no day is promised. */
  async function whatNext(): Promise<string> {
    const next = position(curriculum, allResults(await app.db.getProgress())).lesson;
    return next ? `Next, ${await paused() ? 'after your pause' : 'tomorrow'}: ${lessonName(next)}, "${next.title}."`
      : 'That was the last lesson so far. More arrive with an app update, and review keeps working.';
  }

  async function doneView(screen: Screenful & { type: 'done' }, notice?: string): Promise<void> {
    const place = await placeOf(app, name, mode, sitting!.lessonId);
    const home = button('Home', () => leave('home'), 'primary');
    const say = (text: string) => el('p', {}, ...withKorean(text));
    const saved = notice ? [el('p', { className: 'soft k-saved', textContent: notice })] : [];
    if (mode.kind === 'review') {
      if (place && !place.queue.length) {
        return show('Nothing to review right now', [say('Words come back here when they\'re due.')], [home]);
      }
      if (mode.short && (await plansNow(app, curriculum)).review) {
        return show('Short review done', [say('More is still due, if you\'d like to keep going.')],
          [button('Keep reviewing', () => leave('k-review'), 'primary'), button('Home', () => leave('home'))]);
      }
      return show('Review done', [say('That\'s all for now.')], [home]);
    }
    const result = sitting!.result();
    const lesson = curriculum.lessons.find((l) => l.id === sitting!.lessonId)!;
    const named = `${lessonName(lesson)}, "${lesson.title}."`;
    const notes: string[] = [];
    let title = 'Done for today';
    const row = (await app.db.getProgress()).filter((r) => r.k?.lessonId === lesson.id)
      .sort((a, b) => a.unit - b.unit || a.lesson - b.lesson).at(-1);
    // Something was graded, but another lesson has taken today, so the driver couldn't finish this one.
    const unfinished = !!row?.k?.done.includes('graded|') && !row.completedDay;
    const then = async () => (unfinished
      ? `You already finished a lesson today. Open this again ${await paused() ? 'after your pause' : 'tomorrow'} to finish it.`
      : whatNext());
    if (screen.outcome === 'passed') {
      title = 'Ready';
      notes.push(`You passed ${named}`, await then());
    } else if (screen.outcome === 'failed') {
      title = 'Not yet, these come back';
      notes.push(named, unfinished ? await then() : `Next, ${await paused() ? 'after your pause' : 'tomorrow at the earliest'}: \
you take the check again, and then go over what you missed.`);
    } else if (screen.outcome === 'sounds') {
      title = 'Ready';
      // Not "passed": some sounds are still to be learned.
      notes.push(`You can move on from ${named}`);
      if (result?.sets.length) {
        notes.push('These sounds are hard to tell apart, so they will keep coming back for practice:',
          ...result.sets.map(setName));
      }
      if (result && silentParts(result).length) {
        notes.push('Audio didn\'t play for some sounds on three days, so they are marked "Not tested," not passed.');
      }
      notes.push(await then());
    } else if (screen.outcome === 'waiting') {
      title = 'The check is waiting';
      if (!sitting!.anyAudio()) {
        notes.push('This phone has no Korean voice, and there are no audio clips, so the check can\'t be taken.',
          `Install a Korean voice in the phone's text-to-speech settings.${
            (await plansNow(app, curriculum)).review ? ' You can keep reviewing.' : ''}`);
      } else if (result && silentParts(result).length) {
        notes.push('Some audio didn\'t play, so the check waits for it. This doesn\'t count as a try.');
      }
      if (result && hiddenParts(result).length) {
        notes.push('Too many items are hidden to finish this check. Unhide some in Settings.');
      }
      if (!notes.length) notes.push('This doesn\'t count as a try.');
    } else if (await wasCut(app, curriculum, sitting!.lessonId)) {
      notes.push('Review ran long today, so there was nothing new and no check. Those come next time.');
    }
    notes.push(screen.cents > 0 ? `${dollars(screen.cents)} added to your coffee fund.`
      : 'Nothing was added to your coffee fund this time.');
    // Waiting and cut sittings say nothing of what comes next, so they are told here.
    if (unfinished && (screen.outcome === 'waiting' || !screen.outcome)) notes.push(await then());
    const misses = row?.k ? soundMisses(curriculum, row.k) : [];
    show(title, [...saved, ...notes.map(say), ...missedList(app, misses, playText)], [home]);
    app.announce(`${title}. ${notes.join(' ')}`);
  }

  async function draw(notice?: string): Promise<void> {
    refresh = () => {};
    const screen = sitting!.current();
    if (screen.type === 'done') return doneView(screen, notice);
    const place = await placeOf(app, name, mode, sitting!.lessonId);
    const id = screen.type === 'exercise' ? screen.exercise.id : place?.queue.find((step) => !place.done.has(step));
    const head = top(place, id, notice);
    if (screen.type === 'exercise') questionView(screen.exercise, head);
    else pageView(screen, id, head);
  }

  await open();
  // Voices can load after the screen is drawn.
  app.voice.whenAvailable(() => refresh());
}

export const kLessonScreen = (app: App, root: HTMLElement): Promise<void> => runSitting(app, root, { kind: 'lesson' });
