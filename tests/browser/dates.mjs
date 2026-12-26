// Suites: dates, today, guides
// Only: real
// Midnight passing while the site is open, and the same moment in Seoul and Honolulu. (The other tests also run on New Year's Eve,
// on February 29 and in the night the clocks change: the suite moves their clock, see "Days:" in today.mjs.)
import { readFileSync } from "node:fs";
import { MOVED } from "./lib/clock.mjs";
import { PHONE, check, db, signedIn, site, test } from "./lib/korimal.mjs";

const WORDS = JSON.parse(readFileSync(new URL("../../src/core/words.json", import.meta.url), "utf8"));
const day = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

if (!MOVED) test("Midnight passes while the site is open", async () => {
  const night = new Date();
  night.setHours(23, 58, 20, 0);
  const today = day(night), tomorrow = day(new Date(night.getTime() + 3 * 60_000));
  const context = await signedIn({ viewport: PHONE });
  await context.clock.install({ time: night });
  const page = await context.newPage();
  await page.goto(`${site}#today`);
  const word = page.locator(".wotd .headline-hangul"), asks = page.getByRole("textbox", { name: "Meaning in English", exact: true });
  await asks.or(page.locator(".quiz-result")).first().waitFor();
  const before = await word.innerText();
  db.daily_quiz = db.daily_quiz.filter((q) => q.day !== today);
  check(/day 1 of 2/i.test(await page.locator(".page-content").innerText()), "before midnight, it's the guide's first day");
  await context.clock.fastForward("03:00");
  await page.waitForFunction((old) => document.querySelector(".wotd .headline-hangul")?.innerText !== old, before);
  check(await word.innerText() !== before, `after midnight there's a new word, without reloading (${before}, then ${await word.innerText()})`);
  await page.getByText(/Day 2 of 2/i).first().waitFor();
  check(true, "and the guide is on its second day");
  await asks.waitFor();
  const shown = await word.innerText(), right = WORDS.find((w) => w.hangul === shown).meanings[0].replace(/\s*\(.*\)$/, "");
  await asks.fill(right);
  await page.getByRole("button", { name: "Check answer" }).click();
  await page.locator(".quiz-result.right").waitFor();
  await context.clock.runFor(2000);
  for (let i = 0; i < 40 && !db.study_days.some((d) => d.day === tomorrow && d.quiz_answers); i++) await new Promise((done) => setTimeout(done, 100));
  check(db.study_days.find((d) => d.day === tomorrow)?.quiz_answers === 1, "an answer now counts for the new day");
  // The last 14 days end with the new one.
  await page.getByRole("button", { name: "Stats", exact: true }).click();
  const bars = page.locator(".bar-column");
  await bars.last().waitFor();
  check(await bars.count() === 14 && /: 1 word/.test(await bars.last().getAttribute("aria-label")), `Stats' chart ends today (${await bars.last().getAttribute("aria-label")})`);
});

test("The same moment is another day elsewhere", async () => {
  // 18:30 in London: already tomorrow in Seoul, still today in Honolulu.
  const at = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), new Date().getUTCDate(), 18, 30)), shown = {};
  if (MOVED) return check(true, "(only with the clock as it is)");
  for (const [city, timezoneId, hours] of [["Seoul", "Asia/Seoul", 9], ["Honolulu", "Pacific/Honolulu", -10]]) {
    const local = new Date(at.getTime() + hours * 3_600_000).toISOString().slice(0, 10);
    db.daily_quiz = [];
    const context = await signedIn({ viewport: PHONE, timezoneId });
    await context.clock.install({ time: at });
    const page = await context.newPage();
    await page.goto(`${site}#today`);
    const asks = page.getByRole("textbox", { name: "Meaning in English", exact: true });
    await asks.waitFor();
    shown[city] = await page.locator(".wotd .headline-hangul").innerText();
    await asks.fill("zzz");
    await page.getByRole("button", { name: "Check answer" }).click();
    for (let i = 0; i < 40 && !db.daily_quiz.length; i++) { await context.clock.runFor(100); await new Promise((done) => setTimeout(done, 50)); }
    check(db.daily_quiz.at(-1)?.day === local, `in ${city} a quiz is saved for the ${local} on their wall (${db.daily_quiz.at(-1)?.day})`);
  }
  check(shown.Seoul !== shown.Honolulu, `and each has their own date's word (${JSON.stringify(shown)})`);
});
