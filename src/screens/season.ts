import { SEASON } from '../course';
import { dayKey } from '../dates';
import { recallLine, seasonCounts, seasonSpan, usedLine } from '../season';
import { button, el, type Screen } from '../ui';
import { NO_NEXT_SEASON } from './home';

/** The season summary, open once the season check is done. It shows counts, and no score. */
export const seasonScreen: Screen = async (app, root) => {
  const { db } = app;
  const firstUse = (await db.getSetting<string>('firstUse')) ?? dayKey(app.now());
  const span = seasonSpan(await db.getProgress(), firstUse);
  if (!span) return app.go('home');
  const counts = seasonCounts(span, await db.getReviews(), await db.getTalks(), await db.getCheckState());
  root.append(
    el('h1', { tabIndex: -1, textContent: `Season ${SEASON} summary` }),
    el('div', { className: 'card' },
      el('p', { textContent: recallLine(counts.recall) }),
      el('p', { textContent: usedLine(counts.used) })),
    el('p', { textContent: NO_NEXT_SEASON }),
    button('Home', () => app.go('home')));
};
