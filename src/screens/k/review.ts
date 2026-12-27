import type { App } from '../../ui';
import { runSitting } from './lesson';

/** Review alone. It never pays, and never uses up the day's lesson. */
export const kReviewScreen = (app: App, root: HTMLElement, short: boolean): Promise<void> =>
  runSitting(app, root, { kind: 'review', short });
