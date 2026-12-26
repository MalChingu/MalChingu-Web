// Suites: public, guides
// Only: real
// Days: Europe/Rome 2027-03-28T01:50, 2028-02-29T10:00, 2026-12-31T23:40
// korimal.com/sample-guide: a guide that works like one's own, for someone without an account.
import { readFileSync } from "node:fs";
import { COMPUTER, PHONE, check, dayOf, shot, signedOut, site, test } from "./lib/korimal.mjs";

const TEXT = JSON.parse(readFileSync(new URL("../../src/site/sample/en.json", import.meta.url), "utf8"));

test("The sample guide, without an account", async () => {
  const context = await signedOut({ viewport: PHONE, hasTouch: true, isMobile: true }), asked = [], page = await context.newPage();
  context.on("request", (r) => asked.push(r.url()));
  await page.goto(`${site}sample-guide`);
  const card = page.locator("[data-live] .day-card"), days = page.locator(".day-switcher");
  await card.waitFor();
  check(await page.locator(".paper p").count() === TEXT.lesson.length && (await page.locator(".sample-request p").innerText()).includes(TEXT.request), "first what the learner sent, and what they asked for");
  const today = new Date(`${dayOf(new Date())}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" });
  check(await card.locator("h2").innerText().then((title) => title.startsWith(TEXT.days[0].title)) && (await days.innerText()).includes(today), `then their guide, which starts today (${today})`);
  check(await page.evaluate(() => scrollY) === 0, "and the page is at its top");
  const levels = await page.locator("h1, h2, h3, h4, h5, h6").evaluateAll((all) => all.map((h) => +h.tagName[1]));
  check(levels.length > 5 && levels.every((level, i) => level <= (levels[i - 1] ?? 0) + 1), `its titles come in order, the notes' own under their day's (${levels.join(" ")})`);

  // Its notes are open, and a word in purple says what it means.
  const word = card.locator(".notes-panel strong:not(th *)").filter({ hasText: /[가-힣]/ }).first();
  await word.tap();
  const meaning = page.locator(".word-popup, .gloss-popup, [role=tooltip], .word-pop").first();
  await meaning.waitFor();
  check(/[a-z]{2}/i.test(await meaning.innerText()), `a word in the notes says what it means (${(await word.innerText()).trim()}: ${(await meaning.innerText()).replace(/\s+/g, " ").slice(0, 60)})`);
  await shot(page, "sample-meaning");
  await page.keyboard.press("Escape");

  // A task, and an exercise of each kind.
  const task = card.locator(".task").first();
  await task.getByRole("checkbox").tap();
  check(await card.locator(".task.done").count() === 1, "a task can be ticked off");
  await card.locator(".section-toggle", { hasText: "Practice" }).tap();
  const parts = card.locator(".practice-part"), row = (p, i) => parts.nth(p).locator(".practice-row").nth(i);
  await parts.first().waitFor();
  await row(0, 0).getByRole("button", { name: "에", exact: true }).tap();
  check((await parts.nth(0).locator(".practice-score").innerText()).startsWith("1 / 3"), "an exercise is checked at once");
  for (const tile of ["주말에", "바다에", "가요."]) await row(1, 0).locator(".practice-chip", { hasText: tile.replace(".", "") }).first().tap();
  await row(1, 0).getByRole("button", { name: "Check" }).tap();
  await page.waitForTimeout(300);
  check((await parts.nth(1).locator(".practice-score").innerText()).startsWith("1 / 2"), "and so is a sentence made of tiles");
  await shot(page, "sample-practice");

  // The next days, then the first one again, as it was left.
  await days.getByRole("button", { name: "Next Day" }).tap();
  check((await card.locator("h2").innerText()).startsWith(TEXT.days[1].title), "the next day is one tap away");
  await days.getByRole("button", { name: "Previous Day" }).tap();
  check(await card.locator(".task.done").count() === 1, "and the first one is as it was left");

  // Its flashcards: to the end, and back.
  await card.getByRole("button", { name: /^Meaning/ }).tap();
  const round = page.locator(".round-body");
  await round.waitFor();
  check(await round.evaluate((r) => r.getBoundingClientRect().top < innerHeight / 2), "the day's flashcards open on the screen");
  await page.getByRole("button", { name: "I don't know" }).tap();
  await page.locator(".flashcard").waitFor();
  await shot(page, "sample-flashcard");
  await page.getByRole("button", { name: /^(Close|End Round|Exit)/ }).first().tap();
  await card.waitFor();
  check(true, "and close back onto the guide");

  const elsewhere = asked.filter((url) => !url.startsWith(site) && !/^(data|blob):|^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url));
  check(!elsewhere.length, `nothing of it is sent anywhere${elsewhere.length ? ` (${[...new Set(elsewhere)].slice(0, 3)})` : ""}`);
  await page.reload();
  await card.waitFor();
  check(await card.locator(".task.done").count() === 0, "or kept: it starts anew the next time");
  await page.locator(".site-end").getByRole("link", { name: "Start Free" }).tap();
  await page.waitForURL(`${site}login`);
});

test("Every day of the sample guide, on a computer", async () => {
  const page = await (await signedOut({ viewport: COMPUTER })).newPage();
  await page.goto(`${site}sample-guide`);
  const card = page.locator("[data-live] .day-card"), items = page.locator("[data-live] .day-item");
  await card.waitFor();
  check(await items.count() === TEXT.days.length, `its ${TEXT.days.length} days are listed beside it`);
  const seen = [];
  for (const [n, day] of TEXT.days.entries()) {
    await items.nth(n).click();
    await page.waitForFunction((title) => document.querySelector("[data-live] .day-card h2").textContent.startsWith(title), day.title);
    seen.push(await card.evaluate((c) => ({ tasks: c.querySelectorAll(".task").length, sections: [...c.querySelectorAll(".section-label")].map((s) => s.textContent) })));
  }
  check(seen.every((day, n) => day.tasks === TEXT.days[n].tasks.length), `each with its tasks (${seen.map((d) => d.tasks)})`);
  check(seen.every((day, n) => day.sections.includes("Notes") && day.sections.some((s) => s.startsWith("Practice")) === TEXT.days[n].practice.length > 0), "its notes and its exercises");
  check(await page.getByRole("button", { name: /Edit Guide|Delete Guide|Add Note|My Notes/ }).filter({ visible: true }).count() === 0, "and nothing that needs an account");
});
