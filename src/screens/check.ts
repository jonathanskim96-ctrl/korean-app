import { answerSpot, finishCheck, nextStep, rate, startCheck, type CheckRating, type CheckState } from '../check';
import { PHRASES } from '../data/phrases';
import { judge } from '../judge';
import { button, el, field, korean, koreanInput, onEnter, once, STYLE_NAMES, trySave, withKorean, type Screen } from '../ui';
import { HIDDEN } from './reading';

export const checkScreen: Screen = async (app, root) => {
  let state = await app.db.getCheckState();
  const run = once();
  const title = el('h1', { tabIndex: -1, textContent: 'Starting check' });
  const show = (...nodes: (Node | string)[]) => {
    root.replaceChildren(title, ...nodes);
    title.focus();
  };
  const stop = () => button('Stop for now', () => app.go('home', 'Your place is saved.'));

  async function save(next: CheckState): Promise<void> {
    // The last answer and the cards it makes are saved together.
    const done = nextStep(next).kind === 'done' ? finishCheck(next, PHRASES, app.now()) : undefined;
    const write = () => (done ? app.db.saveCheck(done.state, done.cards) : app.db.saveCheck(next));
    if (!await trySave(app, root, write)) return;
    state = done?.state ?? next;
    await draw();
  }

  async function result(s: CheckState): Promise<void> {
    const cards = await app.db.getCards();
    const count = (stage: string) => cards.filter((c) => c.stage === stage).length;
    const failed = Object.values(s.spotResults).filter((passed) => !passed).length;
    show(
      el('p', { textContent: 'Done. Your phrases are sorted.' }),
      el('ul', { className: 'card' },
        el('li', { textContent: `New: ${count('new')}` }),
        el('li', { textContent: `Understand: ${count('understand')}` }),
        el('li', { textContent: `Recall: ${count('recall')}` })),
      ...(failed >= 4 ? [el('p', { className: 'notice', textContent: "Some typed checks were hard. That's fine, and reviews will sort it out." })] : []),
      button('Go to Home', () => app.go('home'), 'primary'),
    );
    app.announce(`Done. New ${count('new')}, Understand ${count('understand')}, Recall ${count('recall')}.`);
  }

  async function draw(): Promise<void> {
    if (!state) {
      show(
        el('p', { textContent: 'Rate 60 phrases and type a few, so reviews start at your level.' }),
        button('Start', () => run(() => save(startCheck(PHRASES, app.now().getTime() % 100000))), 'primary'),
        stop(),
      );
      return;
    }
    const current = state;
    if (current.finished) return result(current);
    const step = nextStep(current);
    if (step.kind === 'done') {
      const done = finishCheck(current, PHRASES, app.now());
      await app.db.saveCheck(done.state, done.cards);
      state = done.state;
      return result(done.state);
    }
    const phrase = PHRASES.find((p) => p.id === step.phraseId)!;
    const cue = el('div', { className: 'card' },
      el('p', { className: 'soft', textContent: STYLE_NAMES[phrase.style] }),
      el('p', { className: 'cue' }, ...withKorean(phrase.cue)));

    if (step.kind === 'rate') {
      const answer = (rating: CheckRating) => () => run(() => save(rate(current, phrase.id, rating, PHRASES)));
      const progress = el('p', { textContent: `${Object.keys(current.ratings).length + 1} of ${current.order.length}` });
      const choices = el('div', {},
        button('I can say it', answer('say'), 'primary'),
        button('Not sure', () => {
          // The rating is still asked for after "This sounds off".
          const off: HTMLButtonElement = button('This sounds off', () => run(async () => {
            const hide = async () => {
              const record = (await app.db.getItems()).find((i) => i.id === phrase.id);
              await app.db.putItem({ ...record, id: phrase.id, hidden: true, hiddenAt: Date.now() });
            };
            if (!await trySave(app, off, hide)) return;
            const said = el('p', { className: 'notice', tabIndex: -1, textContent: HIDDEN });
            off.replaceWith(said);
            app.announce(HIDDEN);
            said.focus();
          }));
          choices.replaceChildren(
            korean(phrase.korean),
            button('I get what it means', answer('understand'), 'primary'),
            button('New to me', answer('new')),
            off,
          );
          app.announce(phrase.korean);
          choices.querySelector('button')?.focus();
        }));
      show(progress, cue, choices, stop());
    } else {
      const input = koreanInput();
      const submit = (passed: () => boolean) => run(() => save(answerSpot(current, phrase.id, passed())));
      const check = () => {
        if (input.value.trim()) void submit(() => judge(input.value, phrase).result === 'match');
      };
      onEnter(input, check);
      show(
        el('p', { textContent: `Spot check ${Object.keys(current.spotResults).length + 1} of ${current.spot!.length}: type it in Korean.` }),
        cue,
        field('spot', 'Your answer', input),
        button('Check', check, 'primary'),
        button("I can't", () => submit(() => false)),
        stop(),
      );
      requestAnimationFrame(() => input.focus());
    }
  }

  root.append(title);
  await draw();
};
