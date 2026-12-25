// Suites: max, pro, free, languages
// Changing the language to learn, once there's a second one: what Free and Pro are told and lose, and My Words carrying over on
// Max. On an S24, with a guide, its two words and one they added.
import { LEARNING, MAX_ON_SALE, check, db, server, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

const [code, name] = LEARNING[1] ?? [];
const words = () => db.custom_words.map((w) => `${w.hangul} ${w.learning}`).join();
const inThirtyDays = new Date(Date.now() + 30 * 86400000).toLocaleDateString("en", { month: "short", day: "numeric" });
const active = { source: "stripe", status: "active", interval: "month", renews_at: new Date(Date.now() + 33 * 86400000).toISOString(), trial_available: false };

/** Settings, learning Korean, with the words on the server. */
async function settings(plan, subscription = {}) {
  const word = (n, hangul, more) => ({ ...db.custom_words[0], id: `77777777-7777-4777-8777-7777777${n}0000`, shared_id: `77777777-7777-4777-8777-7777777${n}1111`,
    hangul, learning: "ko", created_at: stamp, ...more });
  db.custom_words = [word(1, "바다"), word(2, "역", { romanization: "yeok", meanings: ["station"] }),
    word(3, "도서관", { romanization: "doseogwan", meanings: ["library"], guide_id: null, day_number: null, source: "manual" })];
  Object.assign(server, { plan, subscription, others: {} });
  const page = await (await signedIn({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
  await page.goto(`${site}#profile`);
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll(".language-row select")[1]?.disabled === false);
  const ask = page.getByRole("alertdialog", { name: `Change to ${name}?` });
  return { page, ask, learning: page.getByRole("combobox", { name: "Language to Learn", exact: true }), said: () => ask.locator("#confirm-message").innerText(),
    until: async (done) => { for (let i = 0; i < 100 && !await done(); i++) await page.waitForTimeout(100); } };
}

test("Free: what changing deletes, and the 30 days", { on: "onsale" }, async () => {
  const { page, ask, learning, said } = await settings("free");
  await learning.selectOption(code);
  await ask.waitFor();
  check(await said() === "Your 1 study guide and 3 words in My Words will be deleted. Your streak and stats stay. You can change again in 30 days.",
    `free: changing says first what it deletes (${await said()})`);
  const offer = ask.getByRole("button", { name: "Upgrade to Max" });
  check(await offer.count() === (MAX_ON_SALE ? 1 : 0) && await ask.getByText("With Max you keep everything, and your words carry over, translated.").count() === (MAX_ON_SALE ? 1 : 0),
    `free: ${MAX_ON_SALE ? "and what Max keeps, with Upgrade to Max" : "nothing about Max until it's on sale"}`);
  const drawn = (el) => { const s = getComputedStyle(el), b = el.getBoundingClientRect(); return [s.color, s.border, s.backgroundColor, b.height].join(" "); };
  const [change, leave] = [await ask.getByRole("button", { name: "Change Language" }).evaluate(drawn), await page.locator(".card .delete-account").evaluate(drawn)];
  check(change === leave && await ask.getByRole("button").evaluateAll((all) => new Set(all.slice(-2).map((b) => b.getBoundingClientRect().top)).size) === 1,
    `free: Change Language is outlined in red like Delete Account, level with Cancel (${change})`);
  await page.waitForTimeout(400);   // it has faded in
  await shot(page, "free");
  if (MAX_ON_SALE) {
    await offer.click();
    const modal = page.getByRole("dialog", { name: "Upgrade to Max" });
    await modal.waitFor();
    check(await modal.getByRole("button", { name: "Start Free Trial" }).evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); }),
      "free: Upgrade to Max opens on top of the question");
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    check(await ask.isVisible(), "free: closing it goes back to the question");
  }
  await ask.getByRole("button", { name: "Cancel" }).click();
  check(await ask.count() === 0 && await learning.inputValue() === "ko" && db.profiles[0].learning === "ko" && db.study_guides.length === 1, "free: Cancel changes nothing");
  await learning.selectOption(code);
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText(`You can change it again on ${inThirtyDays}.`).waitFor();
  check(await learning.inputValue() === code && await learning.isDisabled() && db.profiles[0].learning === code && db.study_guides.length === 0 && words() === "",
    `free: it changes, and is locked until ${inThirtyDays}`);
  await shot(page, "locked");
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByText("No Words Yet").waitFor();
  check(server.carryCalls === 0, "free: My Words starts empty, and nothing is translated");
});

test("Changed on another device a moment ago: the server refuses", { on: "onsale" }, async () => {
  const { page, ask, learning } = await settings("free");
  db.profiles[0].learning_changed_at = stamp;
  await learning.selectOption(code);
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText("You can change the language you learn once a month. Upgrade to Max to change it any time.").waitFor();
  check(await learning.inputValue() === "ko" && db.profiles[0].learning === "ko" && db.study_guides.length === 1, "too soon: it says so, and stays on Korean");
});

test("Pro: only the word they added goes", { on: "onsale" }, async () => {
  const { page, ask, learning, said } = await settings("pro", active);
  await learning.selectOption(code);
  await ask.waitFor();
  check(await said() === "The word you added to My Words will be deleted. Your Korean guides come back if you change back. You can change again in 30 days.", `pro: only the word they added goes (${await said()})`);
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText(`You can change it again on ${inThirtyDays}.`).waitFor();
  check(words() === "바다 ko,역 ko" && db.study_guides.length === 1, `pro: the guide stays with its words (${words()})`);
  await page.goto(`${site}#guides`);
  await page.getByRole("heading", { name: "Study Guides", exact: true }).waitFor();
  check(await page.locator(".guide-card").count() === 0, "pro: put away while learning the other language");
});

// No question. The words come over a few at a time, and each says what it was.
test("Max: My Words carries over, translated", { on: "onsale" }, async () => {
  const { page, ask, learning, until } = await settings("pro", { ...active, max: true });
  await learning.selectOption(code);
  await until(() => db.profiles[0].learning === code);
  check(await ask.count() === 0, "max: it changes without asking");
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByText(new RegExp(`^Translating \\d words? to ${name}…$`)).waitFor();
  await shot(page, "carrying");
  await page.getByRole("button", { name: "Delete biblioteca" }).waitFor();
  await page.locator(".carrying").waitFor({ state: "detached" });
  check(await page.locator(".row .word-row").count() === 3 && server.carryCalls >= 2 && words() === `바다 ko,역 ko,도서관 ko,mar ${code},estación ${code},biblioteca ${code}`,
    `max: My Words has all three in ${name} (${words()})`);
  const inList = (await page.locator(".row .word-row-left").allInnerTexts()).sort().join();
  check(inList === "biblioteca,estación,mar", `max: a word that's written as it's read shows once, with no reading under it (${JSON.stringify(inList)})`);
  await page.locator(".word-row", { hasText: "biblioteca" }).click();
  const card = page.getByRole("dialog");
  await card.getByText("Translated from 도서관, Korean").waitFor();
  check(await card.getByText("biblioteca", { exact: true }).count() === 1 && await card.getByText("La biblioteca abre a las nueve.", { exact: true }).count() === 1,
    "max: on its page too, with its sentence");
  await page.waitForTimeout(400);
  await shot(page, "word");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Delete biblioteca" }).click();
  const gone = page.getByRole("alertdialog", { name: "Delete biblioteca?" });
  check((await gone.locator("#confirm-message").innerText()).endsWith("It stays in your other languages."), "max: deleting it says that it stays in the others");
  await gone.getByRole("button", { name: "Delete" }).click();
  await until(() => !words().includes("biblioteca"));
  const calls = server.carryCalls;
  await page.reload();
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByRole("button", { name: "Delete mar" }).waitFor();
  await page.waitForTimeout(1500);
  check(words() === `바다 ko,역 ko,도서관 ko,mar ${code},estación ${code}` && server.carryCalls === calls && await page.locator(".carrying").count() === 0,
    `max: it's gone in ${name} only, and doesn't come back (${words()})`);
  await page.goto(`${site}#profile`);
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  check(await learning.isEnabled() && await page.getByText("You can change it again on").count() === 0, "max: the language can be changed again right away");
  await learning.selectOption("ko");
  await until(() => db.profiles[0].learning === "ko");
  await page.goto(`${site}#guides`);
  await page.locator(".guide-card").waitFor();
  check(db.study_guides.length === 1, "max: changing back brings the guides back");
});

test("Max: the translator is busy, or can't be used now", { on: "onsale" }, async () => {
  const first = await settings("pro", { max: true });
  server.carry = (call) => (call === 1 ? { saved: 0, left: 3, wait: 1 } : null);
  await first.learning.selectOption(code);
  await first.until(() => words().includes("biblioteca"));
  check(server.carryCalls === 3, `max: a busy translator is asked again (${server.carryCalls} calls)`);
  await first.page.context().close();

  db.profiles[0].learning = "ko";
  const { page, learning, until } = await settings("pro", { max: true });
  [server.carry, server.carryCalls] = [() => ({ error: "unavailable" }), 0];
  await learning.selectOption(code);
  await until(() => server.carryCalls > 0);
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByText(`3 words are still to be translated to ${name}. Korimal tries again later.`).waitFor();
  check(await page.getByText("No Words Yet").count() === 0, "max: when it can't be done now, My Words says how many are still to come");
});
