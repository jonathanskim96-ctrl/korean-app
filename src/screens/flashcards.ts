import { canRead, readTaught } from '../course2/taught';
import { isRight } from '../flashcards/check';
import {
  COURSE_MARK, courseMarks, hiddenWords, hideId, resolveDecks, visibleCards, type FlashCard, type ResolvedDeck,
} from '../flashcards/resolve';
import { markKey, pickRound, Round, type Direction } from '../flashcards/round';
import { FINALS, INITIALS, VOWELS } from '../hangul/jamo';
import { letterKeyboard } from '../letters/keyboard';
import {
  button, el, enterGoesOn, field, korean, koreanInput, MACHINE_VOICE, onEnter, once, playButton, trySave, withKorean,
  type Screen,
} from '../ui';
import { NO_SOUND } from './k/exercise';
import { HIDDEN } from './reading';

/** Every letter, for the on-screen keyboard: what is practiced here can be ahead of the lessons. */
const LETTERS: ReadonlySet<string> = new Set([...INITIALS, ...VOWELS, ...FINALS.map((f) => `-${f}`)]);
/** How long taps are ignored after an answer, so a double tap on Check can't also press Next. */
const SETTLE_MS = 350;

/**
 * Word practice, apart from the course. It only reads and writes its own marks and the items that hide its
 * words, so nothing here counts as a lesson, a review, or a day showing up. No scores are shown.
 */
export const flashcardsScreen: Screen = async (app, root) => {
  const { db, course } = app;
  const decks = resolveDecks(app.decks, app.units);
  const run = once();
  let direction: Direction = 'ke';

  /** While the new course is on, whether some word still waits for its letters. */
  let waiting = false;

  /**
   * A deck's words that aren't hidden, as stored now. While the new course is on, only words whose letters
   * have been taught, and only decks that have any. An open deck is always whole.
   */
  async function shown(): Promise<ResolvedDeck[]> {
    const hidden = hiddenWords(await db.getItems(), app.units, course?.items);
    let ready = decks;
    if (course) {
      const taught = await readTaught(db, course);
      const taughtOnly = decks.map((d) => ({ ...d, cards: d.cards.filter((c) => d.open || canRead(c.korean, taught)) }));
      waiting = taughtOnly.some((d, i) => d.cards.length < decks[i]!.cards.length);
      ready = taughtOnly.filter((d) => d.cards.length);
    }
    return ready.map((d) => ({ ...d, cards: visibleCards(d.cards, hidden) }));
  }
  const words = (n: number) => `${n} ${n === 1 ? 'word' : 'words'}`;
  const home = () => button('Home', () => app.go('home'));

  /** Replace what is on screen, and move the focus to the new view. */
  function view(title: string, focus: HTMLElement | null, ...body: (Node | null)[]): void {
    app.voice.stop();
    app.audio.stop();
    const heading = el('h1', { tabIndex: -1, textContent: title });
    root.replaceChildren(heading, ...body.filter((n): n is Node => !!n));
    window.scrollTo(0, 0);
    (focus ?? heading).focus({ preventScroll: true });
  }

  const toList = () => run(async () => list(await shown()));
  function list(all: ResolvedDeck[]): void {
    view('Flashcards', null,
      el('p', { className: 'soft', textContent: "Practice as much as you like. It doesn't count as a lesson." }),
      el('p', { className: 'soft', textContent: MACHINE_VOICE }),
      ...all.map((d) => button(`${d.title} (${words(d.cards.length)})`, () => setup(d))),
      waiting ? el('p', {
        className: 'notice',
        textContent: all.length
          ? 'More words appear as you learn their letters.'
          : "No flashcards are ready yet. A word appears here once you've learned all of its letters in your lessons.",
      }) : null,
      home());
  }

  function setup(deck: ResolvedDeck): void {
    const choice = (value: Direction, label: string) => {
      const input = el('input', { type: 'radio', name: 'direction', value, checked: direction === value });
      input.addEventListener('change', () => { direction = value; });
      return el('label', { className: 'choice' }, input, label);
    };
    view(deck.title, null,
      el('p', { textContent: words(deck.cards.length) }),
      ...(deck.cards.length
        ? [
          el('fieldset', {}, el('legend', { textContent: 'Direction' }),
            choice('ke', 'Korean to English'), choice('ek', 'English to Korean')),
          button('Start', () => start(deck.id), 'primary'),
        ]
        : [el('p', {
          className: 'notice',
          textContent: `Every word ${course ? 'ready ' : ''}here is hidden. You can show them again in Settings.`,
        })]),
      button('All decks', toList),
      home());
  }

  /** A new round, from the words and marks as they are now. */
  const start = (id: string) => run(async () => {
    const deck = (await shown()).find((d) => d.id === id)!;
    if (!deck.cards.length) return setup(deck);
    const marks = await db.getFlash();
    const cards = pickRound(deck.cards, course ? courseMarks(marks) : marks, direction, app.now().getTime());
    question(deck, new Round(cards));
  });

  /** Plays a clip, or the device's voice. Left out while there is neither. */
  function sound(text: string): HTMLButtonElement {
    if (app.audio.source(text) === null) return playButton(app, text);
    const play = button('Play', async () => {
      if (await app.audio.play(text) !== 'unavailable') return;
      play.textContent = NO_SOUND;
      app.announce(NO_SOUND);
    });
    return play;
  }

  /** The side that asks. */
  const front = (card: FlashCard) => (direction === 'ke'
    ? korean(card.korean) : el('p', { className: 'cue' }, ...withKorean(card.english)));

  function question(deck: ResolvedDeck, round: Round<FlashCard>, message?: string): void {
    const card = round.current();
    if (!card) return done(deck, message);
    const check = (typed: string) => { if (typed.trim()) answer(deck, round, card, typed.trim()); };
    const unknown = button("I don't know", () => answer(deck, round, card, null));
    // The new course has its own Korean keyboard, so the phone doesn't need one.
    const keyboard = direction === 'ek' && !!course;
    let focus: HTMLElement | null = null;
    let typing: Node[];
    if (keyboard) typing = [letterKeyboard({ taught: LETTERS, onSubmit: check }).node];
    else {
      const input = direction === 'ek' ? koreanInput()
        : el('input', { type: 'text', autocomplete: 'off', autocapitalize: 'off', spellcheck: false });
      onEnter(input, () => check(input.value));
      focus = input;
      typing = [field('flash-answer', direction === 'ek' ? 'Type it in Korean' : 'Type it in English', input),
        button('Check', () => check(input.value), 'primary')];
    }
    view(deck.title, focus,
      message ? el('p', { className: 'notice', textContent: message }) : null,
      el('div', { className: 'card flash asks' }, front(card)),
      direction === 'ke' ? sound(card.korean) : null,
      ...typing,
      unknown,
      ...leave(deck, round, card));
  }

  /** "This sounds off" and "Stop", under either side of a card. */
  function leave(deck: ResolvedDeck, round: Round<FlashCard>, card: FlashCard): Node[] {
    const off: HTMLButtonElement = button('This sounds off', () => run(async () => {
      const id = hideId(card.id);
      const hide = async () => {
        const record = (await db.getItems()).find((i) => i.id === id) ?? { id };
        await db.putItem({ ...record, hidden: true, hiddenAt: Date.now() });
      };
      if (!await trySave(app, off, hide)) return;
      round.drop();
      question(deck, round, HIDDEN);
      app.announce(HIDDEN);
    }));
    return [off, button('Stop', toList)];
  }

  /** The answer, and whether what was typed is right. `typed` is null for "I don't know". */
  function answer(deck: ResolvedDeck, round: Round<FlashCard>, card: FlashCard, typed: string | null): void {
    const right = typed !== null && isRight(card, direction, typed);
    const verdict = right ? 'Right' : typed === null ? 'The answer' : 'Not quite';
    const back = direction === 'ke' ? el('p', { className: 'cue' }, ...withKorean(card.english)) : korean(card.korean);
    const face = el('div', { className: 'card flash', tabIndex: -1 },
      el('p', { className: 'verdict', textContent: verdict }),
      front(card),
      back,
      !right && typed !== null ? el('p', { className: 'typed' }, 'You typed: ', ...withKorean(typed)) : null,
      card.note ? el('p', { className: 'soft' }, ...withKorean(card.note)) : null,
      card.polite ? el('p', {}, 'Polite: ', korean(card.polite, 'span')) : null);
    const give = (got: boolean) => run(async () => {
      const key = (course ? COURSE_MARK : '') + markKey(card.id, direction);
      const save = () => db.markFlash(key, got, app.now().getTime());
      if (round.isFirst() && !await trySave(app, answers, save)) return;
      round.answer(got);
      question(deck, round);
    });
    const next = button('Next', () => give(right), 'primary');
    // The app only knows the card's own wording, so the learner has the last word.
    const answers: HTMLElement = el('div', { className: 'row' },
      !right && typed !== null ? button('Count mine as right', () => give(true)) : null, next);
    view(deck.title, face, face, sound(card.korean), answers, ...leave(deck, round, card));
    enterGoesOn(next);
    root.style.pointerEvents = 'none';
    setTimeout(() => { root.style.pointerEvents = ''; }, SETTLE_MS);
    app.announce([`${verdict}.`, direction === 'ke' ? card.english : card.korean, card.note,
      card.polite && `Polite: ${card.polite}`].filter(Boolean).join(' '));
  }

  function done(deck: ResolvedDeck, message?: string): void {
    view(deck.title, null,
      message ? el('p', { className: 'notice', textContent: message }) : null,
      el('p', { textContent: 'Round done.' }),
      button('Another round', () => start(deck.id), 'primary'),
      button('All decks', toList),
      home());
  }

  list(await shown());
};
