// Suites: today, dates
// Days: 2026-12-31T23:40, 2028-02-29T10:00, Europe/Rome 2027-03-28T01:50, America/New_York 2027-11-07T00:30
// Today: the greeting and streak, the word of the day with its quiz, and today's guide.
import { PHONE, SIZES, check, db, shot, test, today, visit } from "./lib/korimal.mjs";

for (const [label, viewport] of SIZES) {
  test(`Today on a ${label}`, async () => {
    const page = await visit("#today", { viewport });
    await page.getByRole("heading", { name: "Welcome Back, Test" }).waitFor({ timeout: 15000 });
    check(true, `${label}: Today greets by name`);
    await page.getByText(/Travel Basics.* · Day 1 of 2/).waitFor();
    check(true, `${label}: today's guide session shows`);
    // The streak is a star beside the greeting (under it, centred, on a phone); no streak card or stat tiles.
    const star = page.locator(".page-header .streak-star");
    check(await star.isVisible() && /^\d+-day streak$/.test(await star.getAttribute("aria-label")), `${label}: Today shows the streak star`);
    check(await page.locator(".stat-tile").count() === 0 && await page.getByText("Words Practiced").count() === 0,
      `${label}: Today has no streak card or stat tiles`);
    const header = await page.locator(".page-header").boundingBox();
    const titleBox = await page.locator(".page-header h1").boundingBox();
    const starBox = await star.boundingBox();
    if (label === "phone") {
      check(starBox.y >= titleBox.y + titleBox.height - 2 && Math.abs(starBox.x + starBox.width / 2 - (header.x + header.width / 2)) < 3
        && await page.locator(".page-header h1").evaluate((h) => getComputedStyle(h).textAlign) === "center",
        "phone: the star sits under the centred greeting");
    } else {
      check(starBox.x >= titleBox.x + titleBox.width - 2 && starBox.y < titleBox.y + titleBox.height, "desktop: the star sits right of the greeting");
      // Pointed at, a light sweeps along the star and across the number.
      await page.locator(".streak-star").first().hover();
      await page.waitForTimeout(400);
      const sweep = await page.locator(".streak-shine").first().evaluate((el) => getComputedStyle(el).backgroundPositionX);
      check(sweep !== "150%", `desktop: pointing at the streak star sweeps a shine across it (${sweep})`);
      await page.mouse.move(5, 5);
    }
    const [wotd, content, guideCard] = [await page.locator(".wotd").boundingBox(), await page.locator(".page-content").boundingBox(),
      await page.locator(".today-guides .card").first().boundingBox()];
    check(Math.abs(wotd.width - content.width) < 2 && Math.abs(guideCard.width - content.width) < 2,
      `${label}: the word of the day and today's guide run full width`);
    const openGuide = await page.locator(".today-guides .card").first().getByRole("button", { name: "Open Guide" }).boundingBox();
    check(!!openGuide && Math.abs((openGuide.x + openGuide.width / 2) - (guideCard.x + guideCard.width / 2)) < 2,
      `${label}: Open Guide is centred in today's guide card`);
  });
}

// 떡볶이 in a sentence for 맵다 is "tteokbokki (pastelitos de arroz picantes)" in Spanish, the longest meaning a hint has: wider than
// the hint on the narrowest phone.
test("A long meaning in a hint stays inside it", async () => {
  db.profiles[0].language = "es";
  db.daily_quiz = [{ user_id: db.profiles[0].user_id, day: today, word_id: "b-맵다", state: "answering", mistakes: 1, revealed_hints: [0, 1, 2], recorded: false, updated_at: new Date().toISOString() }];
  const page = await visit("#today", { viewport: { width: 320, height: 640 }, locale: "es-MX" });
  const meaning = page.locator(".glossed-english", { hasText: "tteokbokki" });
  await meaning.waitFor();
  // Without wrapping it would be over the hint's padding here, and over its edge with one letter more or a larger text.
  const [room, wide] = await page.locator(".hint-open", { has: meaning }).evaluate((hint) => {
    const { paddingLeft, paddingRight } = getComputedStyle(hint);
    return [hint.clientWidth - parseFloat(paddingLeft) - parseFloat(paddingRight), Math.max(...[...hint.querySelectorAll(".glossed-english")].map((m) => m.getBoundingClientRect().width))];
  });
  check(wide <= room + 1, `the hint has room for ${Math.round(room)}, its longest meaning takes ${Math.round(wide)}`);
  check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "and the page doesn't scroll sideways");
});

// A wrong guess opens hint 1, X reveals the answer.
test("The word of the day: a wrong guess, hints, and not knowing it", async () => {
  // Nothing studied yet.
  Object.assign(db, { daily_quiz: [], word_progress: [], study_days: [] });
  const page = await visit("#today", { viewport: PHONE });
  await page.getByLabel("Meaning in English").fill("zzz not it");
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.getByText("Hint 1").waitFor();
  check(await page.getByText("Not quite. 2 tries left.").isVisible(), "wrong guess opens hint 1 and costs a try");
  check(await page.locator(".hint-open .glossed").count() === 1 && await page.locator(".hint-open .glossed-word.target").count() >= 1,
    "beginner: hint 1 shows each word's English, the asked word without");
  await page.getByRole("button", { name: "Tap to Show Hint 3" }).click();
  check(await page.getByText("Hint 3").isVisible(), "tapping a hint opens it");
  await shot(page, `today-quiz-phone`);
  await page.getByRole("button", { name: "I don't know, show the answer" }).click();
  await page.locator(".quiz-result.unknown").waitFor();
  // Line 1: an outlined ? and Didn't Know (the stats' yellow); line 2: the answer. Nothing says "The answer is".
  const result = await page.evaluate(() => {
    const line = document.querySelector(".quiz-result"); const answer = document.querySelector(".quiz-answer");
    return { text: line.querySelector(".grow").textContent, color: getComputedStyle(line).color,
      below: answer.getBoundingClientRect().top >= line.getBoundingClientRect().bottom, answer: answer.textContent,
      today: document.querySelectorAll(".meaning-line").length };
  });
  check(result.text === "Didn't Know" && result.color === "rgb(161, 98, 7)" && result.below && result.answer.length > 0 && result.today === 1
    && await page.getByText(/The answer is/).count() === 0,
    `I don't know: "Didn't Know" with the answer on the line below (${JSON.stringify(result)})`);
  await shot(page.locator(".quiz-result").locator(".."), `quiz-didnt-know-phone`);
  await page.reload();
  await page.locator(".quiz-result.unknown").waitFor({ timeout: 15000 });
  check(true, "quiz result is kept after a reload");
  // Usage and Tenses opens a sheet of that name, which scrolls without a scrollbar.
  await page.getByRole("button", { name: "Usage and Tenses" }).click();
  const usage = page.getByRole("dialog", { name: "Usage and Tenses" });
  await usage.waitFor();
  const bar = await usage.evaluate((el) => [el.offsetWidth - el.clientWidth, el.scrollHeight > el.clientHeight, getComputedStyle(el).scrollbarWidth]);
  check(bar[0] === 0 && bar[2] === "none", `phone: Usage and Tenses is the sheet's title, and it shows no scrollbar (${bar})`);
  await usage.getByRole("button", { name: "Close" }).click();
  await usage.waitFor({ state: "detached" });

  await page.waitForLoadState("networkidle");
  const quiz = db.daily_quiz[0];
  check(db.daily_quiz.length === 1 && quiz.day === today && quiz.state === "failed" && quiz.recorded === true
    && quiz.revealed_hints.includes(2), `today's quiz saved to the shared table (${JSON.stringify(quiz ?? {})})`);
  check(db.word_progress.length === 1 && db.word_progress[0].dont_know === 1 && db.word_progress[0].hints_used > 0, "don't-knows and hints recorded");
  check(db.study_days.length === 1 && db.study_days[0].day === today && db.study_days[0].quiz_answers === 1,
    `study_days counts the quiz answer (${JSON.stringify(db.study_days[0] ?? {})})`);
});

test("Ticking a task of today's guide", async () => {
  db.guide_tasks.forEach((t) => { t.done = false; });
  const page = await visit("#today", { viewport: PHONE });
  await page.getByRole("checkbox", { name: "Read the greetings list" }).click();
  check(await page.getByRole("checkbox", { name: "Read the greetings list" }).getAttribute("aria-checked") === "true", "guide task ticks");
  await page.waitForLoadState("networkidle");
  check(db.guide_tasks.filter((t) => t.done).length === 1, "ticked task saved");
});
