// Suites: account, max, pro, free, languages
// The two languages of an account, in Settings and at sign-up, with their Switch. Once there's a second one to learn: what Free and Pro
// are told and lose, and My Words carrying over on Max. On an S24, with a guide, its two words and one they added.
import { LEARNING, MAX_ON_SALE, check, db, server, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

const [code, name] = LEARNING.find(([language]) => language === "es") ?? [];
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
  // (Language to Learn is locked for good while there's only one.)
  await page.waitForFunction((locked) => document.querySelectorAll(".language-row select")[1]?.disabled === locked, !code);
  const ask = page.getByRole("alertdialog", { name: `Change to ${name}?` });
  const learning = page.getByRole("combobox", { name: "Language to Learn", exact: true }), own = page.getByRole("combobox", { name: "Your Language", exact: true });
  const save = page.getByRole("button", { name: "Switch", exact: true }), learn = async (to) => { await learning.selectOption(to); await save.click(); };
  return { page, ask, learning, own, save, learn, said: () => ask.locator("#confirm-message").innerText(),
    until: async (done) => { for (let i = 0; i < 100 && !await done(); i++) await page.waitForTimeout(100); } };
}

test("Your Language: any of them, any time, once Switch is pressed", async () => {
  const { page, own, learning, save, until } = await settings("free"), same = page.getByText("Pick two different languages.", { exact: true });
  const at = async (l) => { const b = await l.boundingBox(); return [b.x, b.x + b.width].map(Math.round).join(" to "); };
  const under = async () => await at(save) === await at(own) && (await save.boundingBox()).y - (await learning.boundingBox()).y - (await learning.boundingBox()).height < 30;
  check(await own.locator("option").count() === 6 && await page.locator(".language-row option[disabled]").count() === 0, "every language can be picked, Korean too");
  check(await save.isDisabled() && await same.count() === 0 && await under(), "Switch is right under the two and as wide, faded until something's picked");
  await own.selectOption("it");
  check(await save.isEnabled() && db.profiles[0].language === "en" && await page.evaluate(() => document.documentElement.lang) === "en", "picking one changes nothing yet");
  await own.selectOption("ko");
  await same.waitFor();
  check(await save.isDisabled(), "Korean while learning Korean: it says to pick two different ones, and Switch stays faded");
  await page.waitForTimeout(200);
  await shot(page, "same");
  await own.selectOption("en");
  check(await save.isDisabled() && await same.count() === 0, "back to what it was: nothing to switch to");
  await own.selectOption("it");
  await save.click();
  await page.waitForFunction(() => document.documentElement.lang === "it");
  await until(() => db.profiles[0].language === "it");
  check([db.profiles[0].language, db.profiles[0].learning].join() === "it,ko" && !db.profiles[0].learning_changed_at && db.study_guides.length === 1 && await page.locator(".language-switch button").isDisabled(),
    "Switch changes it without a question, and doesn't use up the month's change");
  await page.setViewportSize({ width: 1280, height: 860 });
  const [box, boxes] = [await page.locator(".language-switch button").boundingBox(), await Promise.all([0, 1].map((n) => page.locator(".language-row select").nth(n).boundingBox()))];
  check(boxes.every((b) => Math.abs(b.x - box.x) < 1 && Math.abs(b.width - box.width) < 1), "on a computer it's at the right, under the two boxes");
  await shot(page, "computer");
});

test("Signing up waits for two different languages", async () => {
  Object.assign(server, { plan: "free", subscription: {} });
  [db.public_profiles, db.profiles, db.study_guides] = [[], [], []];
  const page = await (await signedIn({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true })).newPage();
  await page.goto(site);
  const [own, learning] = [0, 1].map((n) => page.locator(".language-row select").nth(n)), on = page.locator(".onboarding-step button[type=submit]");
  await own.waitFor();
  check(await on.isEnabled() && await page.locator(".language-row option[disabled]").count() === 0, "sign-up offers every language too");
  await own.selectOption("ko");
  await page.waitForFunction(() => document.documentElement.lang === "ko");
  await page.getByText("서로 다른 두 언어를 선택하세요.").waitFor();
  check(await on.isDisabled() && await learning.inputValue() === "ko", "Korean, to learn Korean: the page is in Korean, says to pick two different ones, and Continue waits");
  await shot(page, "sign-up");
  await own.selectOption("ja");
  await page.waitForFunction(() => document.documentElement.lang === "ja");
  check(await on.isEnabled() && await page.getByRole("status").count() === 0, "with two different ones it goes on");
});

test("Free: what changing deletes, and the 30 days", async () => {
  const { page, ask, learning, learn, own, save, said } = await settings("free");
  await learn(code);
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
    // Not the list that shows while the button is pointed at, which has the same name and is back once this is closed.
    const modal = page.getByRole("dialog", { name: "Upgrade to Max" }).and(page.locator(":not(.hovering)"));
    await modal.waitFor();
    check(await modal.getByRole("button", { name: "Start Free Trial" }).evaluate((el) => { const b = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)); }),
      "free: Upgrade to Max opens on top of the question");
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    check(await ask.isVisible(), "free: closing it goes back to the question");
  }
  await ask.getByRole("button", { name: "Cancel" }).click();
  check(await ask.count() === 0 && await save.isEnabled() && db.profiles[0].learning === "ko" && db.study_guides.length === 1, "free: Cancel saves nothing, and what they picked is still there");
  await save.click();
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText(`You can change it again on ${inThirtyDays}.`).waitFor();
  check(await learning.inputValue() === code && await learning.isDisabled() && db.profiles[0].learning === code && db.study_guides.length === 0 && words() === "",
    `free: it changes, and is locked until ${inThirtyDays}`);
  await shot(page, "locked");
  // The month's change is used up, so the one they learn can't become their own either.
  await own.selectOption(code);
  await page.getByText("Pick two different languages.", { exact: true }).waitFor();
  check(await save.isDisabled() && await own.locator("option[disabled]").count() === 0, `free: ${name} can still be picked as Your Language, but not saved beside itself`);
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByText("No Words Yet").waitFor();
  check(server.carryCalls === 0, "free: My Words starts empty, and nothing is translated");
});

test("Changed on another device a moment ago: the server refuses", async () => {
  const { page, ask, learning, learn } = await settings("free");
  db.profiles[0].learning_changed_at = stamp;
  await learn(code);
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText("You can change the language you learn once a month. Upgrade to Max to change it any time.").waitFor();
  check(await learning.inputValue() === "ko" && db.profiles[0].learning === "ko" && db.study_guides.length === 1, "too soon: it says so, and stays on Korean");
  // Picked again, and only then does the page hear of the change (back in the tab after a while).
  await learning.selectOption(code);
  await page.evaluate(() => { const now = Date.now; Date.now = () => now() + 3600000; window.dispatchEvent(new Event("focus")); });
  await page.waitForFunction(() => document.querySelectorAll(".language-row select")[1].disabled);
  check(await learning.inputValue() === "ko" && await page.locator(".language-switch button").isDisabled(), "it's locked on Korean, with nothing to switch to");
});

test("Pro: only the word they added goes", async () => {
  const { page, ask, learn, said } = await settings("pro", active);
  await learn(code);
  await ask.waitFor();
  check(await said() === "The word you added to My Words will be deleted. Your Korean guides come back if you change back. You can change again in 30 days.", `pro: only the word they added goes (${await said()})`);
  await ask.getByRole("button", { name: "Change Language" }).click();
  await page.getByText(`You can change it again on ${inThirtyDays}.`).waitFor();
  check(words() === "바다 ko,역 ko" && db.study_guides.length === 1, `pro: the guide stays with its words (${words()})`);
  await page.goto(`${site}#guides`);
  await page.getByRole("heading", { name: "Study Guides", exact: true }).waitFor();
  check(await page.locator(".guide-card").count() === 0, "pro: put away while learning the other language");
});

// Someone who learns Korean from English can become someone who speaks Korean and learns another language, in one go.
test("Both languages at once", async () => {
  const { page, own, learning, save } = await settings("free"), asked = page.getByRole("alertdialog", { name: "Change Your Languages?" }), said = asked.locator("#confirm-message");
  const now = () => [db.profiles[0].language, db.profiles[0].learning].join();
  await own.selectOption("ko");
  check(await save.isDisabled(), "Korean to Korean can't be saved");
  await learning.selectOption(code);
  await save.click();
  await asked.waitFor();
  check(await said.innerText() === `Korimal will be in 한국어, and you'll learn ${name}. Your 1 study guide and 3 words in My Words will be deleted. Your streak and stats stay. You can change again in 30 days.`,
    `free: it says what both will be, what's deleted, and that it's the month's change (${await said.innerText()})`);
  await page.waitForTimeout(400);
  await shot(page, "both");
  await asked.getByRole("button", { name: "Change Language" }).click();
  await page.waitForFunction(() => document.documentElement.lang === "ko");
  check(now() === `ko,${code}` && db.study_guides.length === 0, `both change at once, and Korimal is in Korean (${now()})`);
  await page.waitForFunction(() => document.querySelectorAll(".language-row select")[1]?.disabled);
  check(!!db.profiles[0].learning_changed_at, "it's the month's change");
});

test("Max: the two swap places as often as they like", async () => {
  const { page, until } = await settings("pro", { ...active, max: true }), now = () => [db.profiles[0].language, db.profiles[0].learning].join();
  const [own, learning] = [0, 1].map((n) => page.locator(".language-row select").nth(n)), save = page.locator(".language-switch button");
  for (const [mine, other] of [[code, "ko"], ["ko", code], [code, "ko"]]) {
    await own.selectOption(mine);
    await learning.selectOption(other);
    await save.click();
    await until(() => now() === `${mine},${other}`);
    await page.waitForFunction((lang) => document.documentElement.lang === lang && document.querySelectorAll(".language-row select")[1]?.disabled === false, mine);
    check(now() === `${mine},${other}` && await page.getByRole("alertdialog").count() === 0, `max: speaking ${mine}, learning ${other}, without a question`);
  }
  check(db.study_guides.length === 1, "max: with everything still there");
});

// No question. The words come over a few at a time, and each says what it was.
test("Max: My Words carries over, translated", async () => {
  const { page, ask, learning, learn, until } = await settings("pro", { ...active, max: true });
  await learn(code);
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
  await learn("ko");
  await until(() => db.profiles[0].learning === "ko");
  await page.goto(`${site}#guides`);
  await page.locator(".guide-card").waitFor();
  check(db.study_guides.length === 1, "max: changing back brings the guides back");
});

test("Max: the translator is busy, or can't be used now", async () => {
  const first = await settings("pro", { max: true });
  server.carry = (call) => (call === 1 ? { saved: 0, left: 3, wait: 1 } : null);
  await first.learn(code);
  await first.until(() => words().includes("biblioteca"));
  check(server.carryCalls === 3, `max: a busy translator is asked again (${server.carryCalls} calls)`);
  await first.page.context().close();

  db.profiles[0].learning = "ko";
  const { page, learn, until } = await settings("pro", { max: true });
  [server.carry, server.carryCalls] = [() => ({ error: "unavailable" }), 0];
  await learn(code);
  await until(() => server.carryCalls > 0);
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByText(`3 words are still to be translated to ${name}. Korimal tries again later.`).waitFor();
  check(await page.getByText("No Words Yet").count() === 0, "max: when it can't be done now, My Words says how many are still to come");
});

test("When the words of the language they learn can't be loaded", async () => {
  Object.assign(server, { plan: "pro", subscription: { ...active, plan: "max" }, others: {} });
  db.profiles[0].learning = "es";
  const context = await signedIn({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
  let broken = true;
  await context.route(/assets\/es\.en-/, (route) => (broken ? route.abort() : route.continue()));
  const page = await context.newPage();
  await page.goto(site);
  await page.getByText("Couldn't load this language. Check you're online, then reload the page.").waitFor();
  check(await page.locator(".tabs").count() === 0, "it says so, and shows no Korean words in place of the Spanish ones");
  await shot(page, "language-not-loaded");
  broken = false;
  await page.getByRole("button", { name: "Try Again" }).click();
  await page.getByRole("heading", { name: "Welcome Back, Test" }).waitFor();
  check(/^[a-z¿¡áéíóúüñ ]+$/i.test(await page.locator(".headline-hangul").first().innerText()), "Try Again loads it, and the word of the day is a Spanish one");
});
