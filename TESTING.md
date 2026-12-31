# Testing Korimal

One test suite for the website, the server, Android and the iPhone, run by topic. After a change, run only what it touches.
This file, `suite.mjs` and `suites.json` are the same in all three repositories (`malchingu-web`, `malchingu-swift`,
`malchingu-android`), and the command works from each of them. Clone the three beside each other.

```
npm run suite                     lists the suites
npm run suite changed             only what the latest change touches
npm run suite changed list        says what that is, without running it
npm run suite flashcards          one topic, on every platform
npm run suite free android        one kind of account, on one platform
npm run suite ui iphone           the look of one platform
npm run suite languages it        the site and the apps in one language
npm run suite learning es         learning one language: its words, rules and screens
npm run suite billing,connector   several at once
npm run suite all                 everything
npm run suite ui compare          which screens look different from the merged version, side by side
npm run suite prove               breaks Korimal on purpose, to see that the suites notice
npm run suite live                the real server (see below)
```

In `malchingu-swift` and `malchingu-android`, which have no `package.json`, it's `node suite.mjs …`. Words can be in any order.
Platforms: `web`, `server`, `android`, `iphone`. Languages: `en`, `it`, `es`, `zh-Hans`, `ja`, `ko`.

It ends with a table: what passed, what failed and why, how long it took, what couldn't run on this computer, and what one
platform still lacks. It exits with an error when something failed.

How long it takes, on a computer with 4 cores: one topic half a minute to a minute and a half, `all` about 9 minutes. The iPhone's screens
take about an hour and a half on a Mac for all of them, one device after another, and a few minutes for a topic.

## The suites

| | |
|---|---|
| **Accounts and money** | `free` `pro` `max` `billing` |
| **Features** | `today` `flashcards` `words` `guides` `notes` `learning` `translate` `friends` `stats` `account` `public` |
| **Apps only** | `offline` `widget` (with notifications) |
| **Claude and safety** | `connector` `security` |
| **Across everything** | `sync` `dates` `voice` `speed` `release` |
| **How it looks** | `ui` `languages` |
| **The real server** | `live`, never part of `all` |

`suites.json` says what each one is for and which files it covers. `changed` picks suites by those lists. A file that no suite
covers is an error, so nothing new stays untested by accident.

## With a change to how something works

A small one (a text, a translation, a colour, a size, spacing, an icon, a picture, a document) needs none of this: look at it once, and push.

1. Add a test to the suite of what changed, or change the one that's there. A bug gets a test that fails without the fix.
2. A new file goes into `suites.json` under the suites that cover it. A new test file says its suites at the top:
   `// Suites: flashcards, words`.
3. When all of the work is done, say what changed and which tests you recommend, and run them only after the owner's yes: usually
   `npm run suite changed`, and before a release `all`, then `live`.
4. When a fault could have slipped through, add it to that platform's `faults.json` and, with the same yes, run `npm run suite prove <suite> <platform>`. Every run
   says so when the code that a fault breaks has changed since.

## Where the tests are

Everything runs on made-up accounts and a private copy of the server. Nobody real, and no money, is ever involved.

- **Website:** units next to the code (`src/**/*.test.ts`, Vitest) and `tests/browser/*.mjs`, which open the built site in a
  browser with an account from `tests/browser/lib/account.mjs` and a stand-in server. Each test starts afresh:
  `test("What it checks", async () => { const page = await visit("#today"); check(…, "what's true"); })`.
  - `// Also: closed` runs a test on a copy too that has only Korean to learn and no Max (the switches in `src/lib/features.ts` off).
  - `// Days: 2028-02-29T10:00, Europe/Rome 2027-03-28T01:50` also runs a test on those days, in `dates` and `all`.
  - `// Alone` measures time, so nothing runs beside it.
  - `lib/real.mjs` opens the site on the real rules: the private copy of the server.
  - `node tests/pictures.mjs` takes the home page's pictures of the app again, in every language, when what's in them looks different.
- **Server:** `supabase/tests/*_test.ts` and `supabase/functions/**/*_test.ts` in `malchingu-swift`. A real Postgres and PostgREST with
  every migration, and the functions themselves. Only Stripe, Apple, the AI, Google's voices and the push services are
  stand-ins; requests to Stripe are checked against Stripe's own specification.
- **Android:** `app/src/test`, in Robolectric. `AppFlow` taps through the app, `EveryScreen` opens every screen in every
  language and size and has Google's accessibility checker look at it.
- **iPhone and iPad:** `KTalkTests` (the rules, two devices, offline; most of it runs on any computer) and `KTalkUITests`, which taps
  through the app on a Mac with Xcode. The app then has a made-up account and a stand-in server inside it (`SampleServer`),
  which the App Store's version doesn't. `ScreensTests` has Apple's accessibility audit look at every screen on a small iPhone, a
  normal one and the smallest iPad. The suite makes its own simulators, one at a time, and removes them afterwards. The first minutes go to
  building the app and to a new simulator setting itself up.

What a computer lacks (Postgres, PostgREST, Deno) is downloaded the first time, into `~/.cache/korimal-suite`. Android needs its SDK,
and the iPhone's screens a Mac with Xcode; without them the suite says what it couldn't run.

## How it should look

`DESIGN.md` decides. The checks take its exceptions as right: some buttons deliberately aren't Liquid Glass or Material. What
they call a fault: text that's cut off, overlapping, too pale to read or smaller than allowed, buttons too small to tap, things a
screen reader can't name, colours and button kinds the guide doesn't have. A difference from Apple's or Google's advice that
the guide doesn't explain is a question for the owner, not a fault.

## The real server (`live`)

Run it before a release. It's in two halves, and each says when it couldn't run:

- **Three test accounts** (`tests/live/live.mjs` in `malchingu-web`): Free, Pro and Max sign in, save, read back and delete, meet their
  limits, use the connector and one AI translation, and open the published site. They delete everything they made, and read or
  change nothing of anyone else's. Their password is new for each run, `KORIMAL_LIVE_PASSWORD`, and taken away afterwards
  (`supabase/tests/live/accounts.sql` in `malchingu-swift`). Leave `suite_free`, `suite_pro` and `suite_max` out when counting users.
- **The database and the functions** (`supabase/tests/live_test.ts`): the live database is made of exactly what the migrations make, and
  every function does there what it does here. `supabase/tests/live/schema.sql` only reads. Whoever puts a function live writes it
  down (`supabase/tests/live/functions.ts` says how), so one that was forgotten is found.

Claude can run both through the Supabase connector, after asking the owner.

## Not covered

Real payments and Stripe's own test mode, real phones, thousands of people at once, how good the AI's translations are, older apps
with a newer server, and whether a text sounds right to a native speaker.
