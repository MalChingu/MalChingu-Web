# Korimal web app: conventions

- **Design:** read `DESIGN.md` before any UI change (colours, type, button kinds, cards, sheets, page headers), and
  follow it. If a change alters the design, update `DESIGN.md` in the same commit, in all three repos
  (`malchingu-web`, `malchingu-android`, `malchingu-swift`); the copies stay identical.
- **Selects:** every `<select>` uses the one global `select` style in `src/styles.css`. Its arrow sits as far in from the right edge as the text is from the left (`--select-pad`). Don't add per-select arrow, padding or `appearance` rules; change the shared rule if selects need to look different.
- **Shared rules:** logic that also lives in the iPhone/Mac (`malchingu-swift`) and Android (`malchingu-android`) apps sits in `src/core/` with a `*.cases.json` file in `src/core/__tests__/`. The same JSON is copied into the other two apps' tests, so change all three together. Examples: names, hints, gloss, avatars, plan.
- **Data shared with the apps:** `src/core/words.json` and `src/core/hintWords.json` (the hint lexicon) are identical copies in the other two apps.
- **Languages:** the site is in English, Italian, Spanish, Simplified Chinese, Japanese and Korean (`DESIGN.md`, section 5).
  - Every text people see goes through `t()` (or `tn()`, `msg()`, `Rich`) from `src/core/text.ts`. The English sentence is
    the key, and `|note` after it tells two uses of the same English apart.
  - A new or changed text needs its line in all five files in `src/core/languages/` (`it.json`, `es.json`, `zh-Hans.json`,
    `ja.json`, `ko.json`) in the same commit. `languages.test.ts` fails while one is missing or left over.
  - `src/core/languages/<code>.words.json` (meanings, examples and hints of the built-in words) is built from
    `Tools/languages` in `malchingu-swift`. Change it there, not here.
- **Languages to learn:** guides, words, answers, notes and saved translations have a `learning` column, the language they're
  in. `src/core/learning.ts` picks out the current one's, so pages read `store.data` and never look at it. A new table whose
  rows belong to a language gets the column and goes in there too.
- **Phones:** look at every UI change at 360 px and 390 px wide, in Italian or Spanish too, as their texts are the longest.
- **Checks before pushing:** `npx vitest run`, `npx tsc --noEmit -p .`, `npm run build`, then `node scripts/e2e.mjs` (it serves the build itself on port 4173, so that port has to be free) and `node scripts/e2e-languages.mjs` (every screen in every language, on port 4174; `SHOTS=1` also saves a picture of each).
