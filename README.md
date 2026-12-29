# Korean App

A web app for learning Korean from the first letter, with short daily lessons, review, and optional sync between devices. The first three stages are here so far: the alphabet, first words, and first sentences. The Korean was written by AI, and no fluent speaker has checked it.

## Run it
You need Node.js 22.12 or newer in version 22, any version 24, or version 26 or newer. Versions 23 and 25 aren't supported. Get Node.js from nodejs.org. The first run needs the internet.

On Windows, double-click `start-app.bat`. Elsewhere, run `npm install`, then `npm start`, and open http://localhost:5317.

## Pauses
In **Settings**, choose **Pause from today**, with a return date if you like. Reviews, skip days, and the course freeze, and nothing piles up. To end the pause, choose **Resume** on the home screen, or **Resume now** in **Settings**.

## The course
Tap **Get started** on the home screen. Each lesson aims for about 20 minutes, with one a day. A word counts as learned only once you've spelled it from sound yourself, on a later day than you first met it. Checks show no score. The last stage, themed units, arrives as an update.

## Listening
Most Korean comes with audio, made by a computer voice and checked by speech recognizers, not by a fluent speaker. The clips are generated with Supertonic 2 and 3 by Supertone, whose models are under the OpenRAIL-M license. A few sounds, mostly tight ones such as 따, never came out clearly and have none. For those, the app uses your device's Korean voice. On Android, search the phone's Settings for "text-to-speech", and install Korean. A clip is saved on the device the first time it plays, and works offline from then on.

`scripts/make-audio.mjs` makes the audio. Run it again after changing Korean text; the steps are at the top of the file.

## Flashcards
**Flashcards** on the home screen is extra word practice, from Korean to English or from English to Korean. You type each answer. If the app marks a good answer wrong, choose **Count mine as right**. The native Korean numbers and the days of the week are there from the start. Any other word appears once you've learned its letters. It doesn't count as a lesson, and shows no score. Choose **This sounds off** to hide a word that seems wrong, and bring it back in **Settings** under **Hidden**.

## Test and build
Run `npm install` first.

- `npm test` runs the unit tests.
- `npm run test:e2e` runs the browser tests on port 5318. It needs Chrome.
- `npm run build` checks the types and writes the app to `dist`.

## Your data
Progress is saved in your browser, so export it from **Settings** now and then. Keep the file private, because it includes your Fix list notes, and never commit it.

## Sync
Sync is off until you set it up. Create a Supabase project, run `supabase/schema.sql` in its SQL editor, check that row-level security is on for every table, create your account in Supabase under **Authentication**, then **Users**, and turn off new sign-ups. Supabase's Email sign-in provider must be on. Then copy `.env.example` to `.env.local`, and fill in the project URL and the publishable key. Never use the secret or service_role key.

## Publishing
`.github/workflows/pages.yml` tests, builds, and publishes the app to GitHub Pages. In the repository settings, set Pages to use GitHub Actions. For sync, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` as repository variables. Do both before the first push. On a free GitHub account, Pages needs a public repository.
