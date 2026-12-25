import { AuthError } from '../sync/adapter';
import { WrongAccountError } from '../sync/engine';
import { button, el, field, onEnter, once, type Screen } from '../ui';

export const signinScreen: Screen = async (app, root) => {
  const run = once();
  const email = el('input', { type: 'email', autocomplete: 'username', spellcheck: false });
  const password = el('input', { type: 'password', autocomplete: 'current-password' });
  const problem = el('p', { className: 'notice', hidden: true });
  problem.setAttribute('aria-live', 'assertive');
  const say = (text: string) => { problem.textContent = text; problem.hidden = false; };

  const submit = () => run(async () => {
    if (!email.value.trim() || !password.value) return say('Fill in your email and password.');
    problem.hidden = true;
    try {
      await app.sync!.signIn(email.value.trim(), password.value);
    } catch (error) {
      if (error instanceof WrongAccountError) {
        return say(`This device already syncs with ${error.email}. Sign in with that account. Nothing was uploaded or changed. If that account was deleted, or you moved to a new Supabase project, ask for help before changing anything.`);
      }
      return say(error instanceof AuthError
        ? "That email and password didn't work."
        : "Couldn't reach the server. Check your connection, then try again.");
    }
    app.go('home', 'Signed in. Your progress is syncing.');
  });
  onEnter(email, submit);
  onEnter(password, submit);

  root.append(
    el('h1', { tabIndex: -1, textContent: 'Sign in' }),
    el('p', { textContent: "Signing in adds this device's progress to your account, and brings your account's progress here. Nothing is removed." }),
    el('p', { className: 'soft', textContent: 'This device stays with the first account it syncs with, so check the email.' }),
    field('email', 'Email', email),
    field('password', 'Password', password),
    problem,
    button('Sign in', submit, 'primary'),
    button('Not now', () => app.go('home')));
};
