# Korimal Web

Korimal (코리말, formerly Malchingu) in the browser: the same Korean study app as the iPhone, iPad and Mac version ([MalChingu-Swift](https://github.com/MalChingu/MalChingu-Swift)), on the same accounts and data.

- **Today**: a greeting, your streak, and the word of the day with its quiz (red X to give up, green ✓ to check, three tap-to-reveal hints). It's the same word the app shows that day, and the quiz itself is shared: hints and the result carry over between the web and the app.
- **Flashcards**: built-in words, your own words or a mix; drag or swipe the card (or use the arrow keys), segmented progress, and every card turns over after you answer.
  Cards can show the **Dictionary**, **Past** or **Present** form (가다, 갔어요, 가요) and you type what that form means
  (to go, went, goes; "I went" counts too), with an optional **timer** of 10, 20 or 30 seconds per card. The setup is
  saved with your account (shared with the Mac app). The answer box is ready to type in on every card; Enter submits
  and moves on, Ctrl+L listens, Ctrl+D is "I don't know", and the ? button lists the shortcuts.
- **Guides**: study guides that Claude writes from your notes, day by day, with checkable tasks and vocabulary practice. Create Guide gives you a one-sentence request to paste into Claude. The round Notes button opens your notes and saved translations (a guide's own inside a guide) on two tabs, with **+** in its header for a new note; on a computer it floats above the button so the guide stays readable and scrollable. Each day's words are flashcards for their meaning or a form the guide has taught: Past Form, Future Form, -서 (so), -고 (and) or one that Claude gave with the day, like -지만 (but); what you say goes in the answer box to check before you submit. On a computer both sidebars can make room: ☰ shrinks the left one to its icons, and the button right of ⋯ closes a guide's Translate and Days.
- **Stats** and **Profile**: picture, name, level, languages, word-of-the-day settings, the Claude connector link (one per account, shown on every device), achievements and earned titles (see `src/core/achievements.ts`), and a listen button using the browser's Korean voice.
- **korimal.com** for someone who isn't signed in: home, a sample guide that works without an account, pricing, questions, contact and signing in, each a page of its own in every language. `/start` is where links in posts, ads and emails lead: `korimal.com/start?utm_source=instagram&utm_campaign=new-year` says which one it was.
- **Your language**: English, Italian, Spanish, Simplified Chinese, Japanese or Korean (never the one they learn), chosen on a public page, at sign-up or in Profile → Settings. Buttons, meanings, example sentences, hints, typed answers, Translate and Claude's new guides are all in it. Korean is the one language to learn for now.

Not on the web: widgets, the lock screen and notifications. Those stay in the app.

## Run it

Requires Node 22.12 or later.

```bash
npm install
```

```bash
npm run dev
```

Then open http://localhost:5173. Signing in needs the Apple and Google setup below.

## Tests

```bash
npm run suite
```

lists the suites: one test suite for the website, the server, Android and the iPhone, run by topic ("flashcards", "free android",
"languages it", "changed", "all"). [TESTING.md](TESTING.md) says how to use it and add to it. Browser tests need Playwright with Chromium.

`npm test` runs only the unit tests. The ones in `src/core/__tests__/golden.test.ts` compare the web logic with outputs produced by the Swift app's own code (word of the day for every day of 2026–2027, 1,553 romanizations, answer checking, quizzes, streaks, levels), so both versions behave the same.

## How it's put together

| Path | What |
| --- | --- |
| `src/core` | Word list and app logic ported from the Swift app, with tests |
| `src/core/languages` | The site's texts in each language (`it.json`), and its meanings, examples and hints for the built-in words (`it.words.json`, built from `Tools/languages` in the iPhone repo) |
| `src/lib` | Supabase client, the data store, settings, speech, picture resizing |
| `src/components` | Shared pieces: cards, buttons, the quiz panel, icons |
| `src/pages` | The screens |
| `src/site`, `tools/pages.mjs` | korimal.com's public pages, and what makes them when the site is built: a page for each address and language, the sitemap, and what search engines and chats show |
| `tests/browser`, `tests/live` | Tests that open the site in a browser, and the ones for the real server |
| `suite.mjs`, `suites.json` | The test suite, the same in all three repositories |

There is no server of its own. The site talks to the Supabase project directly; row-level security limits every query to the signed-in user, exactly as for the app. Settings are the same `profiles.settings` record the app uses, and edits only change the fields the web knows about, so app-only settings (notification times, widget options) are left alone.

## Deploying

The site is a static build (`npm run build` → `dist/`). On Vercel, import this repo with the defaults (Vite is detected); every page is a file of its own, and `vercel.json` passes the connector on to Supabase. `npm run dev` draws the public pages as they're asked for. Page views go to Vercel Web Analytics once it's enabled on the project's Analytics tab. The exercises answered on the sample guide, and how `/start` does, are counted in Amplitude (`src/site/count.ts`), without cookies, once `VITE_AMPLITUDE_API_KEY`, the public key of its project, is one of the project's environment variables. On a computer it goes in `.env.local`, which git leaves out; without it the site works the same, and says so in the console.

## One-time setup for Sign in with Apple on the web

The app's native sign-in already works. The web needs a few more pieces, done once:

1. **Apple Developer → Certificates, Identifiers & Profiles → Identifiers → +** → **Services IDs**. Description `Korimal Web`, identifier e.g. `com.rezpoint.ktalk.web`. Enable **Sign in with Apple** → **Configure**: primary App ID `com.rezpoint.ktalk`; **Domains** `nxlsnpzfbazwlccxtwpt.supabase.co`; **Return URLs** `https://nxlsnpzfbazwlccxtwpt.supabase.co/auth/v1/callback`. Save.
2. **Keys → +**: enable **Sign in with Apple** (configure it with the same primary App ID), download the `.p8` file, and note the Key ID and your Team ID.
3. **Supabase → Authentication → Sign In / Providers → Apple**: in **Client IDs** add the Services ID next to the app's bundle ID, e.g. `com.rezpoint.ktalk,com.rezpoint.ktalk.web`. In **Secret Key (for OAuth)** paste a client secret generated from the `.p8` key, Key ID, Team ID and Services ID (Supabase's Apple guide links a generator). Save.
4. **Supabase → Authentication → URL Configuration**: set **Site URL** to the web address, and add it plus `http://localhost:5173` under **Redirect URLs**. Signing in comes back to `/`, and from the Delete Account page to that one.

The client secret expires after at most 6 months. Make a new one from the same `.p8` key and paste it into Supabase before then, or web sign-in stops working (the app is unaffected).

## Sign in with Google

Google is already set up in **Supabase → Authentication → Sign In / Providers → Google** with the Web client from Google Cloud (its secret lives only in Supabase). The web button uses Supabase's redirect sign-in and comes back to the site, so it needs only the redirect URLs above. An account with the same verified email address is the same account whichever button is used.

## The logo

The logo is drawn inline (`Logo` in `src/components/Logo.tsx`, the same drawing as `public/logo.svg`) so its eyes can blink: every few seconds on the sign-in page, and once each time the pointer moves onto the sidebar logo or the About the App logo in Profile when signed in. Reduced motion stops it.
