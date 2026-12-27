import { answerPings, askForWorker } from './tabs';

/** Built app only, so the dev server never has a worker. */
export function registerServiceWorker(): void {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  answerPings();
  askForWorker();
}
