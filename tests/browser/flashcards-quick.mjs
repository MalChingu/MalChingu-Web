// Suites: flashcards, words, guides
// Quick Round, above New Round: the last round again, and the words added in the last 7 days. And Repeat Round at a round's end.
import { COMPUTER, PHONE, check, db, shot, site, test, visit } from "./lib/korimal.mjs";

const ago = (days) => new Date(Date.now() - days * 86400000).toISOString();
/** My Words: [Korean, meaning, how many days ago it was added] each. */
const words = (...list) => list.map(([hangul, meaning, days], n) => ({ ...db.custom_words[0], id: `77777777-7777-4777-8777-77777777${7100 + n}`, hangul, romanization: "", meanings: [meaning],
  pos: "noun", tenses: null, examples: [], guide_id: null, day_number: null, source: "manual", created_at: ago(days) }));
const card = (page) => page.locator(".card", { hasText: "Quick Round" });
const button = (page, name) => page.getByRole("button", { name });

/** Goes through a round without knowing anything; the words, in their order. */
async function play(page) {
  const seen = [];
  for (;;) {
    seen.push(await page.locator(".flashcard:not(.leaving) .headline-hangul").first().innerText());
    await button(page, "I don't know").click();
    const last = await button(page, "Finish round").count();
    await button(page, last ? "Finish round" : "Next card").click();
    if (last) break;
    await page.locator(".deck-ghosts .flashcard").waitFor({ state: "detached" });
  }
  await page.getByRole("heading", { name: "Round Complete" }).waitFor();
  return seen;
}
const same = (a, b) => [...a].sort().join() === [...b].sort().join();

test("The last round again", async () => {
  db.custom_words = words(["바다", "sea", 30]);
  const page = await visit("#flashcards", { viewport: PHONE });
  await button(page, "Start").waitFor();
  check(await card(page).count() === 0, "nobody sees Quick Round before there's anything in it");
  for (let i = 0; i < 8 && await button(page, "Fewer cards").isEnabled(); i++) await button(page, "Fewer cards").click();
  await page.getByRole("button", { name: "20 s", exact: true }).or(page.getByRole("radio", { name: "20 s", exact: true })).click();
  await button(page, "Start").click();
  const first = await play(page);
  const [back, repeat] = [button(page, "New Round"), button(page, "Repeat Round")];
  check(first.length === 5 && await back.isVisible() && await repeat.isVisible(), "Round Complete has New Round, and Repeat Round");
  await repeat.scrollIntoViewIfNeeded();
  await shot(page, "complete");
  await repeat.click();
  await page.getByRole("heading", { name: "1 / 5" }).waitFor();
  check(await page.getByRole("timer").count() === 1 && await page.evaluate(() => window.scrollY) === 0, "Repeat Round starts it again, from the top and with its timer");
  const second = await play(page);
  check(same(first, second) && first.join() !== second.join(), `with the same cards in another order (${first} and ${second})`);
  await back.click();
  await card(page).waitFor();
  check((await button(page, "Repeat Last Round").innerText()).replace(/\s+/g, " ") === "Repeat Last Round 5 cards" && await button(page, "Recently Added Words").count() === 0,
    "back on Flashcards, Quick Round has Repeat Last Round, with how many cards. A word added a month ago isn't recent");
  await shot(page, "last-round");
  // Kept in this browser, for this account.
  await page.reload();
  await button(page, "Repeat Last Round").click();
  const third = await play(page);
  check(same(first, third), "it's still there after a reload, with the same cards");
  check(await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("korimal.lastRound."))), "this browser keeps it");
  await page.goto(`${site}#profile`);
  await button(page, "Sign Out").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Sign Out" }).click();
  await page.waitForFunction(() => !Object.keys(localStorage).some((k) => k.startsWith("korimal.lastRound.")));
  check(true, "until they sign out");
});

test("Recently added words", async () => {
  db.custom_words = words(["바다", "sea", 1], ["역", "station", 6.9], ["도서관", "library", 7.1], ["가방", "bag", 60]);
  const page = await visit("#flashcards", { viewport: COMPUTER });
  await card(page).waitFor();
  check((await button(page, "Recently Added Words").innerText()).replace(/\s+/g, " ") === "Recently Added Words 2 from the last 7 days" && await button(page, "Repeat Last Round").count() === 0,
    "Quick Round has the words of the last 7 days, and no round to repeat yet");
  await button(page, "Recently Added Words").click();
  const seen = await play(page);
  check(same(seen, ["바다", "역"]), `a round of just those (${seen})`);
  await button(page, "New Round").click();
  const [again, recent] = [await button(page, "Repeat Last Round").boundingBox(), await button(page, "Recently Added Words").boundingBox()];
  check(again.y === recent.y && Math.abs(again.width - recent.width) < 1 && recent.x > again.x, "now both, side by side and as wide on a computer");
  await shot(page, "both-computer");
  await page.setViewportSize({ width: 360, height: 780 });
  const [top, under] = [await button(page, "Repeat Last Round").boundingBox(), await button(page, "Recently Added Words").boundingBox()];
  check(under.y > top.y && under.x === top.x && under.width === top.width, "and under each other on a small phone");
  await shot(page, "both-phone");
  // A word that's deleted leaves the last round too.
  await page.locator(".nav-row").click();
  await button(page, "Delete 바다").click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await button(page, "Delete 바다").waitFor({ state: "detached" });
  // To another page first, and only then back: two addresses at once are one to the app, which would stay on My Words.
  await page.goto(`${site}#today`);
  await page.locator(".wotd").first().waitFor();
  await page.goto(`${site}#flashcards`);
  await card(page).waitFor();
  check(/1 card$/.test((await button(page, "Repeat Last Round").innerText()).trim()) && /^1 from/m.test(await button(page, "Recently Added Words").innerText()), "a word that's deleted is gone from both");
});

test("More recent words than a round has cards", async () => {
  db.custom_words = words(...Array.from({ length: 12 }, (_, n) => [`${"가나다라마바사아자차카타"[n]}방`, `bag ${n}`, n / 3]));
  db.profiles[0].deck_size = 5;
  const page = await visit("#flashcards", { viewport: PHONE });
  await button(page, "Recently Added Words").click();
  await page.getByRole("heading", { name: "1 / 5" }).waitFor();
  check(true, "a round of 12 new words has as many cards as Cards per Round says");
});

test("A guide's round can be repeated too", async () => {
  const page = await visit("#guides", { viewport: PHONE });
  await page.locator(".guide-card").first().click();
  await button(page, "Meaning").first().scrollIntoViewIfNeeded();
  await button(page, "Meaning").first().click();
  const seen = await play(page);
  check(await button(page, "Back to Guide").isVisible() && await button(page, "Repeat Round").isVisible(), "a guide's round ends with Back to Guide, and Repeat Round");
  await button(page, "Repeat Round").click();
  check(same(await play(page), seen), "with the guide's cards");
  await button(page, "Back to Guide").click();
  await page.goto(`${site}#flashcards`);
  await button(page, "Repeat Last Round").click();
  check(same(await play(page), seen), "and it's the last round on Flashcards too");
});
