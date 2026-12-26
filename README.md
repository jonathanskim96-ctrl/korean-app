# Korean App

A web app for practicing Korean, with review cards, short daily lessons in ten themed units, and optional sync between devices. The Korean was written by AI and hasn't been checked by a fluent speaker.

## Run it
You need Node.js 22.12 or newer in version 22, any version 24, or version 26 or newer. Versions 23 and 25 aren't supported. Get Node.js from nodejs.org. The first run needs the internet.

On Windows, double-click `start-app.bat`. Elsewhere, run `npm install`, then `npm start`, and open http://localhost:5317.

## Pauses
In **Settings**, choose **Pause from today**, with a return date if you like. Reviews, skip days, and the course freeze, and nothing piles up. To end the pause, choose **Resume** on the home screen, or **Resume now** in **Settings**.

## Flashcards
**Flashcards** on the home screen is extra word practice, from Korean to English or from English to Korean. It doesn't count as a lesson, and shows no score. Choose **This sounds off** to hide a word that seems wrong, and bring it back in **Settings** under **Hidden**.

## Listening
There's no recorded audio yet. If your device has a Korean voice, you can hear answers, words, and readings. Without one, you just read.

## After the ten units
The season ends with catch-up lessons, a free week, a short check with no score, and then a summary. Only the first season is written.

## Level map
The **Level map** opens 70 days after first use, not counting paused days. It shows how many words and phrases are New, Understand, Recall, or Used in Levels 1 to 6. The levels are estimates, and only Levels 1 and 2 have items so far.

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
