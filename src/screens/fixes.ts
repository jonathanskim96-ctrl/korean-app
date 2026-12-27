import { canRead, readTaught } from '../course2/taught';
import type { FixRecord } from '../db';
import { normalize } from '../judge';
import { createFixCard } from '../schedule';
import type { Style } from '../types';
import { button, el, field, koreanInput, loadItems, once, STYLE_NAMES, tappable, trySave, withKorean, type App } from '../ui';

/** A Fix list card is a sentence, so Neutral is not offered. */
export const FIX_STYLES: Style[] = ['C', 'P', 'H'];

/** The same words as tests/data/share-note.md. It is only shown, for the user to pass on: nothing is sent. */
function shareNote(): Node[] {
  const point = (lead: string, ...rest: (Node | string)[]) => el('li', {}, el('strong', { textContent: lead }), ' ', ...rest);
  const note = el('div', { className: 'card', id: 'share-note', hidden: true },
    el('p', { textContent: 'Thanks for helping me with Korean. Three things help most:' }),
    el('ol', {},
      point('Give me a hint first.', 'Say "', el('span', { lang: 'ko', textContent: '다시?' }),
        '" or repeat the part that was off, and let me try again. Then tell me the answer.'),
      point('Pick one or two things.', 'Let the rest go so we can keep talking.'),
      point('Keep it in Korean a little longer than feels natural.', 'If I get stuck, give me the first word.')));
  const toggle = button('A note to share with her', () => {
    note.hidden = !note.hidden;
    toggle.setAttribute('aria-expanded', String(!note.hidden));
  });
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-controls', note.id);
  return [toggle, note];
}

/** `fromLesson` is the visit from a lesson's last step, which offers the way back to it. */
export const fixesScreen = async (app: App, root: HTMLElement, fromLesson = false): Promise<void> => {
  const self = fromLesson ? 'lesson-fixes' : 'fixes';
  const { db } = app;
  const items = await loadItems(app);
  const run = once();

  const meant = el('input', { type: 'text', autocomplete: 'off' });
  const said = koreanInput();
  const better = koreanInput();
  const type = el('select', {},
    el('option', { value: 'word', textContent: 'Word' }),
    el('option', { value: 'grammar', textContent: 'Grammar' }),
    el('option', { value: 'pronunciation', textContent: 'Pronunciation' }));
  const style = el('select', {}, ...FIX_STYLES.map((s) =>
    el('option', { value: s, textContent: STYLE_NAMES[s] })));
  const error = el('p', { className: 'notice', hidden: true });
  error.setAttribute('aria-live', 'assertive');

  const save = () => run(async () => {
    if (!meant.value.trim() || !better.value.trim()) {
      error.textContent = 'Fill in what you meant and what she said.';
      error.hidden = false;
      return;
    }
    const now = app.now();
    const fix: FixRecord = {
      at: now, meant: meant.value.trim(), said: said.value.trim(), better: better.value.trim(),
      type: type.value as FixRecord['type'], style: style.value as Style,
    };
    let write = () => db.saveFix(fix);
    if (fix.type !== 'pronunciation') {
      const id = `fix-${crypto.randomUUID()}`;
      fix.phraseId = id;
      write = () => db.saveFix(fix, { id, phrase: {
        id, group: 0, pattern: 'Fix list', korean: fix.better, cue: fix.meant, style: fix.style, level: 1,
        source: 'Fix list', status: 'unchecked', accepted: [], wrongStyle: [],
      } }, createFixCard(id, now));
    }
    if (!await trySave(app, saveFix, write)) return;
    // In the new course a card waits until all of its letters have been taught.
    const waits = !!app.course && !!fix.phraseId && !canRead(fix.better, await readTaught(db, app.course));
    app.go(self, !fix.phraseId ? 'Saved as a reminder.'
      : waits ? "Saved. It comes up for review once you've learned all of its letters."
        : 'Saved. It comes up for review tomorrow.');
  });

  const saveFix: HTMLButtonElement = button('Save', save, 'primary');

  root.append(
    el('h1', { tabIndex: -1, textContent: 'Fix list' }),
    el('p', { className: 'soft', textContent: app.sync
      ? 'This list is saved on this device, and also goes to your private Supabase account.'
      : 'This list stays on this computer.' }),
    field('meant', 'What you meant (in English)', meant),
    field('said', 'What you said', said),
    field('better', 'What she said', better),
    field('type', 'Type', type),
    field('style', 'Style', style),
    error,
    saveFix,
    ...(fromLesson ? [button("Back to today's lesson", () => app.go('lesson'))] : []),
    button('Home', () => app.go('home')),
    ...shareNote());

  // The new course leaves out questions about the old one's phrases, so they get no heading either.
  const asks = (await db.getAsks()).filter((a) => a.status === 'open' && !items.hidden.has(a.phraseId)
    && (!app.course || items.byId.has(a.phraseId)));
  if (asks.length) root.append(el('h2', { textContent: 'Ask her about these' }));
  for (const ask of asks) {
    const phrase = items.byId.get(ask.phraseId);
    if (!phrase) continue;
    const close = (ok: boolean) => run(async () => {
      const write = async () => {
        if (!ok) return db.putAsk({ ...ask, id: ask.id!, status: 'no' });
        const record = (await loadItems(app)).record(phrase.id);
        await db.acceptAsk({ ...ask, id: ask.id! }, { ...record, extraAccepted: [...(record.extraAccepted ?? []), ask.answer] });
      };
      if (await trySave(app, answers, write)) app.go(self, ok ? 'That answer is now accepted.' : 'Closed.');
    });
    const answers: HTMLElement = el('div', { className: 'row' },
      button('She says OK', () => close(true)), button('She says no', () => close(false)));
    root.append(el('div', { className: 'card' },
      el('p', { className: 'soft' }, ...withKorean(`${STYLE_NAMES[phrase.style]} · ${phrase.cue}`)),
      el('p', { className: 'soft', textContent: 'You answered:' }),
      tappable(app, ask.answer),
      el('p', { className: 'soft', textContent: 'Answer:' }),
      tappable(app, phrase.korean),
      answers));
  }

  const reminders = new Map<string, { text: string; count: number }>();
  for (const f of await db.getFixes()) {
    if (f.type !== 'pronunciation') continue;
    const key = normalize(f.better);
    reminders.set(key, { text: f.better, count: (reminders.get(key)?.count ?? 0) + 1 });
  }
  if (reminders.size) root.append(el('h2', { textContent: 'Pronunciation reminders' }));
  for (const { text, count } of reminders.values()) {
    root.append(el('div', { className: 'card' }, tappable(app, text),
      count >= 3 ? el('p', { className: 'notice', textContent: `This has come up ${count} times. Ask her about it.` }) : null));
  }
};
