# Korimal web app: conventions

- **Design:** read `DESIGN.md` before any UI change (colours, type, button kinds, cards, sheets, page headers), and
  follow it. If a change alters the design, update `DESIGN.md` in the same commit, in all three repos
  (`malchingu-web`, `malchingu-android`, `malchingu-swift`); the copies stay identical.
- **Selects:** every `<select>` uses the one global `select` style in `src/styles.css`. Its arrow sits as far in from the right edge as the text is from the left (`--select-pad`). Don't add per-select arrow, padding or `appearance` rules; change the shared rule if selects need to look different.
- **Shared rules:** logic that also lives in the iPhone/Mac (`malchingu-swift`) and Android (`malchingu-android`) apps sits in `src/core/` with a `*.cases.json` file in `src/core/__tests__/`. The same JSON is copied into the other two apps' tests, so change all three together. Examples: names, hints, gloss, avatars, plan.
- **Data shared with the apps:** `src/core/words.json`, `src/core/hintWords.json` (the hint lexicon) and `src/core/learn/` (the words of the
  other languages to learn, and those of duels between people who learn different ones) are identical copies in the other two apps. On the
  iPhone the last ones are called `Shared/learn/learn-*.json`, as Xcode puts every file of the app in one folder.
- **Languages:** the site is in English, Italian, Spanish, Simplified Chinese, Japanese and Korean (`DESIGN.md`, section 5).
  - Every text people see goes through `t()` (or `tn()`, `msg()`, `Rich`) from `src/core/text.ts`. The English sentence is
    the key, and `|note` after it tells two uses of the same English apart.
  - A new or changed text needs its line in all five files in `src/core/languages/` (`it.json`, `es.json`, `zh-Hans.json`,
    `ja.json`, `ko.json`) in the same commit. `languages.test.ts` fails while one is missing or left over.
  - The public pages' texts are in `src/site/texts/<code>.json` instead, and the sample guide's in `src/site/sample/<code>.json`. The
    phone apps don't have those. The Korean ones aren't a translation: they're about learning English, with a sample guide in English.
  - How a word is read depends on who reads it (`core/readings.ts`): show a reading with `shownReading` or `readAs`, never as it's kept.
  - `src/core/languages/<code>.words.json` (meanings, examples and hints of the built-in words) is built from
    `Tools/languages` in `malchingu-swift`. Change it there, not here.
  - `src/core/learn/` (the words of the other languages to learn, their sentences split into words, and what each means) is built from
    `Tools/languages/learn` there. Hints for Korean read `src/core/hintWords.json`; its translations are in `Tools/languages/hints.txt`.
- **Public pages (`src/site`):** korimal.com for someone who isn't signed in. The build makes a real page of each one in each language
  (`tools/pages.mjs`), so what draws them can't use the browser, the store or the server. `site/early.ts` runs before a page shows,
  `site/live.ts` makes the menu and the selects work, and `islands.tsx` loads the parts that are the app's own code. A new page goes
  into `site/pages.ts`; the sitemap, the languages' addresses and the checks follow. `DESIGN.md`, section 13, says how they look.
- **Languages to learn:** guides, words, answers, notes and saved translations have a `learning` column, the language they're
  in. `src/core/learning.ts` picks out the current one's, so pages read `store.data` and never look at it. A new table whose
  rows belong to a language gets the column and goes in there too.
- **Phones:** look at every UI change at 360 px and 390 px wide, in Italian or Spanish too, as their texts are the longest.
- **Never run tests without the owner's yes.** That goes for every test, suite and test build, however small, before a push or a merge too.
  When the work is done, say what changed and which tests you recommend (why, and about how long they take), then wait for the answer. A yes is
  for those tests, that once. For a text, a translation, a colour, a size, spacing, an icon, a picture or a document, recommend none. Ask
  before setting up tools for tests too. The rules below say which tests to write and recommend, not to run them.
- **Tests:** a change to how something works comes with its test, in the suite of what changed: `TESTING.md` says how (one suite for the website, the
  server, Android and the iPhone, run by topic). A new file goes into `suites.json`, a new test file says its suites at the top, and a
  bug gets a test that fails without the fix.
- **Checks to recommend before pushing:** `npm run suite changed` runs only what the change touches; it has to be all right. `npm run build` also has to work.
  `npm run suite ui compare` shows what looks different from the merged version.
