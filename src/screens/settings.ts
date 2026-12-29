import { audioFlagId } from '../course2/audio/manifest';
import { databaseName, readFlags } from '../course2/flag';
import { addDays, dayKey } from '../dates';
import { STORES, type MergeSummary, type Store } from '../db';
import { downloadJson, exportData } from '../export';
import { hideId, resolveDecks } from '../flashcards/resolve';
import { ImportError, readImportFile, type ImportFile } from '../importfile';
import type { Data } from '../merge';
import { pendingTalk } from '../newday';
import { activePause } from '../pause';
import { SafetyCopyError } from '../backup';
import { button, el, field, korean, loadItems, MACHINE_VOICE, once, trySave, withKorean, type Screen } from '../ui';
import { phoneKeyboard, phoneKeyboardOffered } from './k/exercise';
import { courseTexts } from './k/texts';
import { textLabels } from './reading';

const NAMES: Record<Store, string> = {
  items: 'Phrase changes and Fix list cards', cards: 'Review cards', reviews: 'Answers', lessons: 'Lessons',
  talks: 'Lines to say', fixes: 'Fix list entries', asks: 'Questions to ask her', settings: 'Settings',
  checkState: 'Starting check', progress: 'Course lessons', rewards: 'Coffee fund entries',
};

function counts(title: string, rows: [Store, number][]): Node[] {
  const some = rows.filter(([, n]) => n > 0);
  return [el('h2', { textContent: title }), some.length
    ? el('ul', { className: 'card' }, ...some.map(([s, n]) => el('li', { textContent: `${NAMES[s]}: ${n}` })))
    : el('p', { className: 'soft', textContent: 'None.' })];
}

export const settingsScreen: Screen = async (app, root) => {
  const { db } = app;
  const items = await loadItems(app);
  const run = once();

  const moment = el('input', { type: 'text', value: (await db.getSetting<string>('moment')) ?? '' });
  const skips = el('select', {}, ...Array.from({ length: 8 }, (_, n) => el('option', { value: String(n), textContent: String(n) })));
  skips.value = String((await db.getSetting<number>('skipDays')) ?? 2);
  const lastExport = (await db.getSetting<string>('lastExport')) ?? 'never';

  const day = (key: string) => new Date(`${key}T12:00:00`)
    .toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });

  function pauseSection(paused: ReturnType<typeof activePause>): Node[] {
    const heading = el('h2', { textContent: 'Pause' });
    if (paused) {
      const resume: HTMLButtonElement = button('Resume now', () => run(async () => {
        if (await trySave(app, resume, () => db.endPause(dayKey(app.now())))) app.go('settings', 'Welcome back.');
      }));
      return [heading,
        el('p', { textContent: `Paused since ${day(paused.since)}.` }),
        ...(paused.back ? [el('p', { textContent: `Back on ${day(paused.back)}.` })] : []),
        resume];
    }
    const back = el('input', { type: 'date', min: dayKey(addDays(app.now(), 1)) });
    const problem = el('p', { id: 'back-problem', className: 'notice', hidden: true });
    // A half-typed date has no value and fires no input event, so sync is told not to redraw over it.
    back.addEventListener('keydown', (e) => { if (/^(\d|Arrow(Up|Down))$/.test(e.key)) back.dataset.keep = ''; });
    const pause: HTMLButtonElement = button('Pause from today', () => run(async () => {
      const today = dayKey(app.now());
      // A half-typed date reads as empty, and must not turn into a pause with no return day.
      if (back.validity.badInput || (back.value && !(back.value.length === 10 && back.value > today))) {
        problem.textContent = 'Choose a day after today, or leave the date empty.';
        problem.hidden = false;
        back.setAttribute('aria-describedby', problem.id);
        back.setAttribute('aria-invalid', 'true');
        app.announce(problem.textContent);
        back.focus();
        return;
      }
      if (await trySave(app, pause, () => db.startPause(today, back.value || undefined))) app.go('settings', 'Paused.');
    }));
    return [heading,
      el('p', { textContent: 'Going away or busy? A pause freezes reviews, skip days, and your course. Nothing piles up.' }),
      field('back', 'Back on (optional)', back),
      problem,
      pause];
  }

  const saveSettings: HTMLButtonElement = button('Save', () => run(async () => {
    const values = { moment: moment.value.trim(), skipDays: Number(skips.value) };
    if (await trySave(app, saveSettings, () => db.putSettings(values))) app.go('settings', 'Saved.');
  }), 'primary');

  /** From the lesson that brings it in, the phone's keyboard can take the app's place. */
  async function keyboardSection(): Promise<Node[]> {
    if (!app.course || !phoneKeyboardOffered(app.course, await db.getProgress())) return [];
    const name = databaseName(readFlags(location.search));
    const label = () => `Use your phone's keyboard: ${phoneKeyboard.get(name) ? 'On' : 'Off'}`;
    const toggle: HTMLButtonElement = button(label(), () => {
      const on = !phoneKeyboard.get(name);
      if (!phoneKeyboard.set(name, on)) return app.announce("That didn't save. Nothing was changed.");
      toggle.textContent = label();
      toggle.setAttribute('aria-pressed', String(on));
      app.announce(label());
    });
    toggle.setAttribute('aria-pressed', String(phoneKeyboard.get(name)));
    return [el('h2', { textContent: 'Keyboard' }),
      el('p', { textContent: "In lessons, type with your phone's Korean keyboard instead of the app's. This device only." }),
      toggle];
  }

  root.append(
    el('h1', { tabIndex: -1, textContent: 'Settings' }),
    field('moment', 'Your usual moment', moment),
    field('skips', 'Skip days a week', skips),
    saveSettings,
    el('p', { className: 'soft', textContent: MACHINE_VOICE }),
    ...pauseSection(activePause(await db.getPauses(), dayKey(app.now()))),
    ...await keyboardSection(),
    el('h2', { textContent: 'Hidden' }));

  const showAgain = (id: string, message: string) => {
    const again: HTMLButtonElement = button('Show again', () => run(async () => {
      const shown = { ...items.record(id), hidden: false, hiddenAt: Date.now() };
      if (await trySave(app, again, () => db.putItem(shown))) app.go('settings', message);
    }));
    return again;
  };
  const labels = textLabels(app.units);
  // The new course's items come first. What was hidden before it stays listed, so it can still be shown again.
  const older = app.course ? await loadItems({ db, units: app.units }) : undefined;
  // A letter has no English, so its hint names it.
  const hints = new Map((app.course?.items ?? []).flatMap((i) => (i.kind === 'letter' ? [[i.id, i.hint] as const] : [])));
  // Words hidden in flashcards have ids of their own.
  const flash = new Map(resolveDecks(app.decks, app.units).flatMap((d) => d.cards).map((c) => [hideId(c.id), c]));
  // Ids this build doesn't know are left out.
  const hidden = [...items.hidden].flatMap((id) => {
    const phrase = items.byId.get(id) ?? older?.byId.get(id);
    const label = labels.get(id);
    const word = flash.get(id);
    if (phrase) {
      return el('div', { className: 'card' }, korean(phrase.korean),
        el('p', { className: 'soft' }, ...withKorean(phrase.cue || (hints.get(id) ?? ''))),
        showAgain(id, 'That phrase will show again.'));
    }
    if (word) {
      return el('div', { className: 'card' }, korean(word.korean),
        el('p', { className: 'soft' }, 'Flashcards: ', ...withKorean(word.english)), showAgain(id, 'That word will show again.'));
    }
    if (label) {
      return el('div', { className: 'card' }, el('p', {}, ...withKorean(label)), showAgain(id, 'That text will show again.'));
    }
    return [];
  });
  // Flagged audio. Its id holds only a hash of the text, so each course text's id is worked out to name it.
  const flagged = new Set([...items.hidden].filter((id) => id.startsWith('audio:')));
  if (app.course && flagged.size) {
    const texts = [...courseTexts(app.course), ...items.all.map((p) => p.korean)];
    const named = new Map(texts.flatMap((text) => (['device', 'clip'] as const)
      .map((source) => [audioFlagId(source, text), text] as const)));
    for (const id of flagged) {
      const text = named.get(id);
      hidden.push(el('div', { className: 'card' }, text ? korean(text) : el('p', { textContent: 'A sound' }),
        el('p', { className: 'soft', textContent: `Flagged audio (${id.startsWith('audio:clip:') ? 'computer' : 'phone'} voice)` }),
        showAgain(id, 'That audio will play again.')));
    }
  }
  root.append(...(hidden.length ? hidden : [el('p', { className: 'soft', textContent: 'None.' })]));

  /** Show what a file would change, and wait for a yes. */
  function preview({ exportedAt, data, repeated }: ImportFile, summary: MergeSummary): void {
    const changed = STORES.some((s) => summary[s].added + summary[s].updated > 0);
    const title = el('h1', { tabIndex: -1, textContent: 'Import a file' });
    const cancel = () => app.go('settings');
    root.replaceChildren(title,
      el('p', { textContent: exportedAt ? `File from ${dayKey(exportedAt)}.` : 'The file has no date.' }),
      ...counts('In the file', STORES.map((s) => [s, data[s].length])),
      ...(repeated ? [el('p', { className: 'soft', textContent: `Old records repeated in the file: ${repeated}. Only the first of each is used.` })] : []),
      ...(changed
        ? [
          ...counts('Would be added', STORES.map((s) => [s, summary[s].added])),
          ...counts('Would be updated', STORES.map((s) => [s, summary[s].updated])),
          el('p', { className: 'notice', textContent: 'Nothing will be removed.' }),
          button('Add to this app', () => run(() => apply(data)), 'primary'),
          button('Cancel', cancel),
        ]
        : [el('p', { className: 'notice', textContent: 'Nothing in this file is new.' }), button('Close', cancel, 'primary')]));
    title.dataset.keep = ''; // sync must not redraw over the preview
    title.focus();
  }

  async function apply(data: Data): Promise<void> {
    try {
      await db.mergeIn(data);
    } catch (error) {
      console.error(error);
      app.go('settings', error instanceof SafetyCopyError
        ? "Couldn't make a safety copy, so nothing was imported."
        : "The import didn't finish. Nothing was changed.");
      return;
    }
    app.askTalkId = pendingTalk(await db.getTalks(), dayKey(app.now()));
    app.go('settings', 'Imported. Nothing was removed.');
  }

  const picker = el('input', { type: 'file', accept: '.json,application/json', hidden: true });
  picker.addEventListener('change', () => void run(async () => {
    const file = picker.files?.[0];
    picker.value = '';
    if (!file) return;
    const reading = el('p', { className: 'notice', textContent: 'Reading the file…' });
    reading.dataset.keep = ''; // sync must not redraw over it
    picker.after(reading);
    app.announce(reading.textContent!);
    // Lets it be drawn and announced before the checking, which holds the page still.
    await new Promise((done) => setTimeout(done, 50));
    try {
      const read = await readImportFile(file);
      preview(read, await db.mergeSummary(read.data));
    } catch (error) {
      console.error(error);
      app.go('settings', error instanceof ImportError ? error.message : "Couldn't read that file. Nothing was changed.");
    }
  }));

  // A broken safety copy store must not take Settings down with it.
  const safety = await db.hasSafetyCopy().catch(() => false);

  const sync = app.sync;
  const account = await sync?.status();
  if (sync && account) {
    root.append(el('h2', { textContent: 'Sync' }), ...(account.email !== null
      ? [
        el('p', { textContent: `Signed in as ${account.email}` }),
        el('p', { className: 'soft', textContent: account.lastSync
          ? `Last synced: ${new Date(account.lastSync).toLocaleString('en-US')}`
          : 'Not synced yet.' }),
        ...(account.updateNeeded ? [el('p', { className: 'notice', textContent: 'Update the app to finish syncing.' })] : []),
        ...(account.failed ? [el('p', { className: 'notice', textContent: "The last sync didn't finish. It will be tried again." })] : []),
        button('Sign out', () => run(async () => {
          await sync.signOut();
          app.go('settings', 'Signed out. Everything stays on this device.');
        })),
      ]
      : [
        el('p', { textContent: account.needsSignIn ? 'Sign in again to keep syncing.' : 'Not signed in.' }),
        button('Sign in', () => app.go('signin')),
      ]));
  }

  root.append(
    el('h2', { textContent: 'Back up' }),
    el('p', { textContent: `Last export: ${lastExport}` }),
    el('p', { className: 'soft', textContent: 'The file includes your Fix list notes, so keep it private.' }),
    button('Export my data', () => run(async () => {
      const name = await exportData(db, app.now());
      app.go('settings', `Downloaded ${name}.`);
    })),
    button('Import a file', () => picker.click()),
    picker,
    ...(safety ? [button('Download the last safety copy', () => run(async () => {
      const copy = await db.lastSafetyCopy().catch(() => undefined);
      if (!copy) return app.go('settings', "Couldn't read the safety copy. Use Export my data instead.");
      const { takenAt: exportedAt, schemaVersion, stores } = copy;
      const name = `korean-app-export-safety-${dayKey(new Date(exportedAt))}.json`;
      downloadJson(name, { exportedAt, schemaVersion, stores });
      app.go('settings', `Downloaded ${name}.`);
    }))] : []),
    button('Home', () => app.go('home')));
};
