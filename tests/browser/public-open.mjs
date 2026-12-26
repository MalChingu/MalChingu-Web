// Suites: public, learning, max, guides
// Only: onsale
// korimal.com once there's more to learn than Korean, and Max: the other languages on the home page, three plans on a phone, and the pages in
// Korean, which are about learning English, with a sample guide of their own.
import { readFileSync } from "node:fs";
import { LEARNING, PHONE, check, shot, signedOut, site, test } from "./lib/korimal.mjs";

const json = (path) => JSON.parse(readFileSync(new URL(`../../${path}`, import.meta.url), "utf8"));
const TEXT = json("src/site/sample/ko.json"), KO = { ...json("src/core/languages/ko.json"), ...json("src/site/texts/ko.json") }, PREFIX = json("src/site/addresses.json");
const phone = { viewport: PHONE, hasTouch: true, isMobile: true };
const at = (page, language) => site + [PREFIX[language], page].filter(Boolean).join("/");

test("The other languages on the home page", async () => {
  const page = await (await signedOut()).newPage(), names = Object.fromEntries(LEARNING);
  for (const language of ["en", "it", "ko"]) {
    await page.goto(at("", language));
    const listed = await page.locator(".site-languages .hello").evaluateAll((all) => all.map((h) => [h.lang, h.textContent, h.nextElementSibling.textContent]));
    const main = language === "ko" ? "en" : "ko", others = Object.keys(names).filter((l) => l !== language && l !== main);
    check(listed.map(([l]) => l).join() === others.join() && listed.every(([, hello, name]) => hello && name), `${language}: every other one there is, with a greeting (${listed.map((l) => l.slice(1).join(" ")).join(", ")})`);
  }
  await page.goto(at("faq", "en"));
  const answer = (await page.locator("#others .question-answer").textContent()).trim();
  check(answer.startsWith("Yes: Italian, Spanish, Chinese and Japanese."), `and the questions name them: ${answer.slice(0, 60)}…`);
});

test("Three plans on a phone", async () => {
  const page = await (await signedOut(phone)).newPage();
  await page.goto(at("pricing", "it"));
  const table = page.locator(".plan-table");
  await table.scrollIntoViewIfNeeded();
  const rows = await table.locator("tbody tr").evaluateAll((all) => all.map((row) => {
    const [name, ...cells] = [...row.children].map((c) => c.getBoundingClientRect()), wide = row.getBoundingClientRect().width;
    return { above: cells.every((c) => c.top >= name.bottom - 1), beside: new Set(cells.map((c) => Math.round(c.top))).size === 1, even: cells.every((c) => Math.abs(c.width - wide / 3) < 1), fits: [...row.children].every((c) => c.scrollWidth <= c.clientWidth + 1) };
  }));
  check(rows.length >= 13 && rows.every((r) => r.above && r.beside && r.even && r.fits), `each of ${rows.length} rows is what it's about, and the three plans under it`);
  await table.locator("tbody tr").nth(9).evaluate((row) => scrollTo(0, row.getBoundingClientRect().top + scrollY - 120));
  await page.waitForTimeout(150);
  const heads = await table.locator("thead th").evaluateAll((all) => all.map((h) => ({ name: h.textContent, top: h.getBoundingClientRect().top, middle: h.getBoundingClientRect().x + h.getBoundingClientRect().width / 2 })));
  const cells = await table.locator("tbody tr").nth(9).locator("td").evaluateAll((all) => all.map((c) => c.getBoundingClientRect().x + c.getBoundingClientRect().width / 2));
  check(heads.map((h) => h.name).join() === "Gratis,Pro,Max" && heads.every((h, i) => h.top >= 0 && h.top < 60 && Math.abs(h.middle - cells[i]) < 1), "their names stay in sight over their columns");
  await shot(page, "plans-phone");
  const said = await page.getByRole("table").getByRole("row").nth(1).getByRole("cell").count();
  check(said === 3, "and to a screen reader it's a table still");
});

test("The pages in Korean are about learning English", async () => {
  const page = await (await signedOut({ locale: "ko-KR" })).newPage();
  for (const name of ["", "sample-guide", "pricing", "faq", "contact", "login"]) {
    await page.goto(site + name).catch(() => {});
    await page.waitForURL(at(name, "ko"));
    if (name === "faq") await page.evaluate(() => document.querySelectorAll("details").forEach((d) => { d.open = true; }));
    const text = await page.locator("main").innerText();
    check(/[가-힣]{3}/.test(text) && !/한국어(를| 수업| 과외)|한글|로마자/.test(text), `/${name} opens in Korean, and says nothing of learning Korean`);
  }
  await page.goto(at("", "ko"));
  check(/worked/.test(await page.locator(".hero .paper").innerText()) && /영어 수업/.test(await page.locator(".hero").innerText()), "its notes are an English lesson's");
});

test("The sample guide in Korean teaches English", async () => {
  const page = await (await signedOut(phone)).newPage(), t = (key) => KO[key];
  // Whatever this browser's last account learned.
  await page.addInitScript(() => localStorage.setItem("korimal.learning", "ja"));
  await page.goto(at("sample-guide", "ko"));
  const card = page.locator("[data-live] .day-card");
  await card.waitFor();
  check((await card.locator("h2").innerText()).startsWith(TEXT.days[0].title), "it starts with its first day");
  const says = async (word) => {
    const key = card.locator(".notes-panel .note-key").filter({ hasText: new RegExp(`^${word}$`) }).first(), tip = page.locator("#gloss-tip");
    await key.tap();
    await tip.waitFor();
    const text = (await tip.innerText()).replace(/\s+/g, " ");
    await page.keyboard.press("Escape");
    await tip.waitFor({ state: "detached" });
    return text;
  };
  const [ed, worked] = [await says("-ed"), await says("worked")];
  check(ed.includes("과거형 어미") && worked.includes("work의 과거형 · 일하다"), `a purple word says what it means in Korean (${ed}; ${worked})`);
  await card.locator(".section-toggle", { hasText: t("Practice") }).tap();
  const parts = card.locator(".practice-part"), row = (p, i) => parts.nth(p).locator(".practice-row").nth(i);
  await row(0, 0).getByRole("button", { name: "worked", exact: true }).tap();
  for (const tile of ["I", "cleaned", "my", "room", "yesterday."]) await row(1, 0).locator(".practice-chip", { hasText: new RegExp(`^${tile.replace(".", "\\.?")}$`) }).first().tap();
  await row(1, 0).getByRole("button", { name: t("Check") }).tap();
  await page.waitForTimeout(300);
  const scores = [0, 1].map((p) => parts.nth(p).locator(".practice-score").innerText());
  check((await Promise.all(scores)).every((s) => / 1개 정답/.test(s)), `its exercises are checked (${(await Promise.all(scores)).join(", ")})`);
  await shot(page, "sample-korean");
  await card.getByRole("button", { name: new RegExp(`^${t("Meaning")}`) }).tap();
  const shown = page.locator(".flashcard").first();
  await shown.waitFor();
  const text = await shown.innerText();
  check(/[a-z]{3}/.test(text) && !/\//.test(text), `its flashcards are English words, without the phonetic symbols that Koreans don't use (${text.split("\n").slice(0, 2).join(" ")})`);
});
