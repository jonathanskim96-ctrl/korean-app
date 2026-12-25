import { dayKey } from '../dates';
import { countStages, LEVELS, mapIsOpen, STAGES, type StageCounts } from '../levels';
import type { Stage } from '../types';
import { button, el, loadItems, type Screen } from '../ui';

const NAMES: Record<Stage, string> = { new: 'New', understand: 'Understand', recall: 'Recall', used: 'Used' };

const any = (counts: StageCounts) => STAGES.some((s) => counts[s]);

/** `all` includes hidden items, to tell "all hidden" from "none". */
function card(title: string, counts: StageCounts, all: StageCounts): HTMLElement {
  return el('div', { className: 'card' },
    el('h2', { textContent: title }),
    any(counts)
      ? el('ul', { className: 'week' }, ...STAGES.map((s) =>
        el('li', {}, el('span', { textContent: NAMES[s] }), el('span', { textContent: String(counts[s]) }))))
      : el('p', {
        className: 'soft',
        textContent: any(all) ? 'Everything here is hidden. You can show it again in Settings.' : 'Nothing in the app yet.',
      }));
}

export const mapScreen: Screen = async (app, root) => {
  const { db } = app;
  const title = el('h1', { tabIndex: -1, textContent: 'Level map' });
  const home = button('Home', () => app.go('home'));
  if (!mapIsOpen(await db.getSetting<string>('firstUse'), dayKey(app.now()), await db.getPauses())) {
    root.append(title, el('p', {
      textContent: 'Your level map opens after your first 10 weeks. Until then, showing up is the goal.',
    }), home);
    return;
  }
  const items = await loadItems(app);
  const cards = await db.getCards();
  const counts = countStages(items.byId.values(), cards, items.hidden);
  const all = countStages(items.byId.values(), cards, new Set());
  root.append(title,
    el('p', { className: 'soft', textContent: 'Levels are estimates.' }),
    ...LEVELS.map((level) => card(`Level ${level}`, counts.levels[level], all.levels[level])),
    card('From her fixes', counts.fixes, all.fixes),
    home);
};
