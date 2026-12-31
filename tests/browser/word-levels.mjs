// Suites: today, words, flashcards
// Words by level: which ones Today and Flashcards pick.
import { readFileSync } from "node:fs";
import { USER, check, db, knownWords, shot, signedIn, site, stamp, test, today, visit } from "./lib/korimal.mjs";

// Word levels: Today's word comes from the words of the learner's level (a Beginner gets a Beginner word; an
// Advanced learner one from Advanced, or Intermediate, the level it borrows from), a quiz already saved today keeps
// its word.
test("Words by the learner's level", async () => {
  const builtIn = JSON.parse(readFileSync(new URL("../../src/core/words.json", import.meta.url), "utf8"));
  const levelOf = new Map(builtIn.map((w) => [w.hangul, w.level]));
  const [quizBefore, progressBefore] = [db.daily_quiz, db.word_progress];
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  const todaysWord = async () => {
    // A fresh load each time (going to the same #today address again wouldn't reload the data).
    await page.goto("about:blank");
    await page.goto(`${site}#today`);
    const word = page.locator(".wotd .headline-hangul").first();
    await word.waitFor({ timeout: 15000 });
    return word.innerText();
  };
  db.daily_quiz = [];
  db.word_progress = [];
  const beginner = await todaysWord();
  check(levelOf.get(beginner) === "beginner", `a Beginner's word of the day is a Beginner word (${beginner}: ${levelOf.get(beginner)})`);
  // 400 known words make an Advanced learner (and no quiz saved yet today, which would keep its word).
  db.daily_quiz = [];
  db.word_progress = builtIn.slice(0, 400).map((w) => ({ user_id: USER, word_id: w.id, streak: 3, best_streak: 3, correct: 3, wrong: 0,
    dont_know: 0, hints_used: 0, last_reviewed: stamp, first_reviewed: stamp, updated_at: stamp }));
  const advanced = await todaysWord();
  check(["advanced", "intermediate"].includes(levelOf.get(advanced)),
    `an Advanced learner's word of the day is Advanced or Intermediate (${advanced}: ${levelOf.get(advanced)})`);
  // A quiz saved today keeps its word, whatever the level.
  db.daily_quiz = [{ user_id: USER, day: today, word_id: `b-${beginner}`, mistakes: 1, state: "playing", revealed_hints: [],
    recorded: false, updated_at: stamp }];
  check(await todaysWord() === beginner, "a quiz already saved today keeps its word after moving up a level");
  db.daily_quiz = quizBefore;
  db.word_progress = progressBefore;
});

// New Round: Word Level and Forms only have what someone's level has. They're about the built-in words: someone's own are in every round, in the
// dictionary form, whatever their level.
test("New Round grows with the learner's level", async () => {
  const builtIn = JSON.parse(readFileSync(new URL("../../src/core/words.json", import.meta.url), "utf8"));
  const levelOf = new Map(builtIn.map((w) => [w.hangul, w.level])), forms = new Map(builtIn.flatMap((w) => (w.tenses ? [[w.tenses.past, w.level], [w.tenses.present, w.level]] : [])));
  // Two of their own: one Advanced with its forms, and one from before words had a level.
  Object.assign(db.custom_words[0], { hangul: "깨닫다", pos: "verb", meanings: ["to realise"], level: "advanced", tenses: { past: "깨달았어요", present: "깨달아요", future: "깨달을 거예요" }, examples: [] });
  // Saved when everything could still be picked.
  Object.assign(db.profiles[0], { flashcard_source: "mix", flashcard_levels: ["advanced"], flashcard_forms: ["past", "present"], deck_size: 40 });
  const page = await visit("#flashcards", { viewport: { width: 390, height: 844 } });
  const levels = page.getByRole("group", { name: "Word Level" }), shown = page.getByRole("group", { name: "Forms" });
  const chips = async (group) => (await group.count() ? (await group.getByRole("button").allInnerTexts()).join(", ") : "not there");
  const picked = async (group) => (await group.locator('[aria-pressed="true"]').allInnerTexts()).join(", ");
  /** Every word of a round of 40, as the cards show it. */
  const round = async () => {
    await page.getByRole("button", { name: "Start", exact: true }).click();
    const card = page.locator(".deck > .flashcard"), words = [];
    for (let n = 1; ; n++) {
      const heading = await page.getByRole("heading", { name: new RegExp(`^${n} / \\d+$`) }).innerText();
      words.push(await card.locator(".headline-hangul").innerText());
      await page.getByRole("button", { name: "I don't know" }).click();
      if (heading === `${n} / ${n}`) break;
      await page.getByRole("button", { name: "Next card" }).click();
    }
    await page.getByRole("button", { name: "Finish round" }).click();
    await page.getByRole("button", { name: "New Round" }).click();
    await page.getByRole("button", { name: "Start", exact: true }).waitFor();
    return words;
  };
  const all = ["Beginner", "Upper Beginner", "Intermediate", "Advanced"];
  for (const [known, level] of [[0, 0], [50, 1], [150, 2], [400, 3]]) {
    db.word_progress = knownWords(known);
    await page.goto("about:blank");
    await page.goto(`${site}#flashcards`);
    await page.getByRole("button", { name: "Start", exact: true }).waitFor();
    const expected = level ? ["All", ...all.slice(0, level + 1)].join(", ") : "not there", withForms = level > 1 ? "Dictionary, Past, Present" : "not there";
    check(await chips(levels) === expected && await chips(shown) === withForms, `${all[level]}: Word Level ${await chips(levels)} · Forms ${await chips(shown)}`);
    if (level) check(await picked(levels) === (level === 3 ? "Advanced" : "All"), `${all[level]}: ${await picked(levels)} is picked, as Advanced was saved`);
    await shot(page, `new-round-${level}`);
    // (The last two rounds of 40 would say the same as the first two.)
    if (level < 2) {
      const words = await round(), strange = words.filter((w) => w !== "깨닫다" && w !== "역" && all.indexOf({ beginner: "Beginner", upperBeginner: "Upper Beginner" }[levelOf.get(w)]) > level);
      check(words.length === 40 && !strange.length && words.every((w) => levelOf.has(w) || w === "깨닫다"), `${all[level]}: a round only has words up to their level, in the dictionary form (${strange})`);
    }
    await page.getByRole("radio", { name: "My Words" }).click();
    check(await chips(levels) === "not there" && await chips(shown) === "not there", `${all[level]}: neither is there for My Words`);
    const own = await round();
    check(own.sort().join(", ") === "깨닫다, 역", `${all[level]}: all their own words are in, as they were added (${own})`);
    await page.getByRole("radio", { name: "Mix" }).click();
    // Saved, before the page is left.
    while (db.profiles[0].flashcard_source !== "mix") await page.waitForTimeout(50);
  }
  // Advanced now, with everything there.
  const boxes = await Promise.all(["Word Types", "Word Level", "Forms"].map((name) => page.getByText(name, { exact: true }).boundingBox()));
  check(boxes[0].y < boxes[1].y && boxes[1].y < boxes[2].y, "Word Level sits under Word Types, above Forms");
  await levels.getByRole("button", { name: "All" }).click();
  await levels.getByRole("button", { name: "Upper Beginner" }).click();
  await page.waitForTimeout(400);
  check(await picked(levels) === "Upper Beginner" && JSON.stringify(db.profiles[0].flashcard_levels) === '["upperBeginner"]', `picking a level saves it to the account (${JSON.stringify(db.profiles[0].flashcard_levels)})`);
  await page.getByRole("radio", { name: "Built-in" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const first = await page.locator(".deck > .flashcard .headline-hangul").innerText();
  check(forms.get(first) === "upperBeginner", `the round has its words, in the forms picked (${first})`);
});
