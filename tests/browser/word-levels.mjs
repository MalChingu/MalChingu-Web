// Suites: today, words, flashcards
// Words by level: which ones Today and Flashcards pick.
import { readFileSync } from "node:fs";
import { USER, check, db, shot, signedIn, site, stamp, test, today } from "./lib/korimal.mjs";

// Word levels: Today's word comes from the words of the learner's level (a Beginner gets a Beginner word; an
// Advanced learner one from Advanced, or Intermediate, the level it borrows from), a quiz already saved today keeps
// its word, and flashcards can be limited by Word Level, saved with the account.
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

  await page.goto(`${site}#flashcards`);
  const levels = page.getByRole("group", { name: "Word Level" });
  await levels.waitFor({ timeout: 15000 });
  const labels = await levels.getByRole("button").allInnerTexts();
  check(JSON.stringify(labels) === JSON.stringify(["All", "Beginner", "Upper Beginner", "Intermediate", "Advanced"]),
    `Flashcards has Word Level chips (${labels.join(", ")})`);
  const typesBox = await page.getByText("Word Types", { exact: true }).boundingBox();
  const levelBox = await page.getByText("Word Level", { exact: true }).boundingBox();
  const formsBox = await page.getByText("Forms", { exact: true }).boundingBox();
  check(typesBox.y < levelBox.y && levelBox.y < formsBox.y, "Word Level sits under Word Types, above Forms");
  await levels.getByRole("button", { name: "Advanced" }).click();
  await page.waitForTimeout(400);
  check(await levels.getByRole("button", { name: "Advanced" }).getAttribute("aria-pressed") === "true"
    && JSON.stringify(db.profiles[0].flashcard_levels) === JSON.stringify(["advanced"]),
    `picking Advanced saves it to the account (${JSON.stringify(db.profiles[0].flashcard_levels)})`);
  await shot(page, "flashcards-word-level");
  // My Words added before levels have none, so they don't match a level.
  await page.getByRole("radio", { name: "My Words" }).click();
  check(await page.getByText("No words match these filters.").isVisible(), "My Words without a level don't show under Advanced");
  await page.getByRole("radio", { name: "Built-in" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  const card = page.locator(".headline-hangul").first();
  await card.waitFor({ timeout: 10000 });
  const first = await card.innerText();
  check(levelOf.get(first) === "advanced", `an Advanced round deals Advanced words (${first}: ${levelOf.get(first)})`);
});
