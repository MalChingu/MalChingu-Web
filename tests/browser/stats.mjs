// Suites: stats, dates
// Days: 2026-12-31T23:40, 2028-02-29T10:00, Europe/Rome 2027-03-28T01:50, America/New_York 2027-11-07T00:30
// The numbers, their icons and the 14-day chart.
import { PHONE, check, db, visit, test } from "./lib/korimal.mjs";

test("The tiles and the chart", async () => {
  const scheme = "light";
  const page = await visit("#stats", { viewport: { width: 1440, height: 900 } });
  await page.locator(".stat-tile").first().waitFor();
  await page.waitForTimeout(350);
  const tiles = await page.locator(".tiles > *").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
  check(new Set(tiles).size === 2 && tiles.filter((t) => t === tiles[0]).length === 3, `${scheme}: stats tiles are two even rows of three`);
  await page.locator(".bar-column").last().hover();
  await page.waitForTimeout(250);
  check(await page.locator(".bar-column").last().locator(".bar-tip").evaluate((e) => getComputedStyle(e).opacity) === "1",
    `${scheme}: hovering a bar shows its count`);
  const tones = await page.locator(".stat-tile").evaluateAll((els) => Object.fromEntries(els.map((e) =>
    [e.querySelector(".muted").textContent, getComputedStyle(e.querySelector("svg")).color])));
  const v = await page.evaluate(() => Object.fromEntries(["--orange", "--red", "--accent", "--green", "--yellow", "--text"].map((n) => {
    const probe = document.createElement("span"); probe.style.color = `var(${n})`; document.body.append(probe);
    const c = getComputedStyle(probe).color; probe.remove(); return [n, c];
  })));
  const wanted = { "Longest Day Streak": "--orange", "Days Studied": "--red", "Words Practiced": "--accent", "Words Mastered": "--green",
    "Accuracy": "--yellow", "Answers": "--text" };
  const wrong = Object.entries(wanted).filter(([name, token]) => tones[name] !== v[token]);
  check(wrong.length === 0, `${scheme}: stat icons are coloured${wrong.length ? " (" + wrong.map(([n]) => `${n}: ${tones[n]}`).join(", ") + ")" : ""}`);
});

// The numbers are of the language they're learning; the days are of every language.
test("Only the language being learned counts", async () => {
  const progress = db.word_progress;
  progress[0].correct = 5;
  const page = await visit("#stats", { viewport: PHONE });
  await page.locator(".stat-tile").first().waitFor();
  await page.waitForTimeout(500);
  const tiles = await page.locator(".stat-tile").evaluateAll((els) => Object.fromEntries(els.map((e) =>
    [e.querySelector(".muted").textContent, e.textContent.replace(e.querySelector(".muted").textContent, "").trim()])));
  const answers = progress.reduce((n, p) => n + p.correct + p.wrong, 0);
  check(Number(tiles["Words Practiced"]) === progress.length && Number(tiles.Answers) === answers && tiles["Words Mastered"] === "0"
    && tiles["Days Studied"] === "1", `Stats counts Korean's words and answers, not Spanish's (${JSON.stringify(tiles)}, ${progress.length} words, ${answers} answers)`);
  const right = progress.reduce((n, p) => n + p.correct, 0);
  check(tiles.Accuracy === `${Math.round((right / answers) * 100)}%` && right < answers, `accuracy is right answers out of all (${tiles.Accuracy}, ${right} of ${answers})`);
});
