// Suites: friends, max, languages
// Only: onsale
// Duels between friends who learn different languages: everyone gets the same words, each in the language they learn.
import { readFileSync } from "node:fs";
import { COMPUTER, FRIEND, LEARNING, PHONE, USER, check, db, server, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(`../../src/core/${path}`, import.meta.url), "utf8"));
const WORDS = Object.fromEntries(read("words.json").map((w) => [w.id, w])), SPANISH = read("languages/es.words.json").words, CLEAR = new Set(read("duelWords.json").map((w) => `b-${w}`));
const [, [other]] = LEARNING[1] ? LEARNING : [[], ["es"]];
const player = (more) => ({ username: null, avatar: "Rocket", accepted: true, done: false, score: null, correct: 0, total: 0, ...more });

/** Minji, a friend who learns `theirs`, and this account, which learns `mine`; on Minji's page. */
async function together(mine, theirs, options = { viewport: PHONE, isMobile: true, hasTouch: true }, prepare = () => {}) {
  server.others = {};
  Object.assign(db.profiles[0], { learning: mine, challenge_settings: { cards: 5, hints: true } });
  server.friends = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji", name: "Minji", avatar: "Rocket",
    level: "beginner", email: null, created_at: stamp, learning: theirs }];
  const context = await signedIn(options);
  // A Korean and a Spanish voice, and what they said.
  await context.addInitScript(() => {
    window.__spoken = [];
    const voice = (lang, name) => ({ lang, name, localService: true, default: false, voiceURI: name });
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => [voice("ko-KR", "Yuna"), voice("es-ES", "Mónica")], cancel() {}, speak: (u) => window.__spoken.push([u.text, u.lang]), addEventListener() {}, removeEventListener() {} } });
  });
  await prepare(context);
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  return { page, friend: page.locator(".page", { hasText: "Minji" }).first(), card: page.locator(".duel-screen .flashcard"), started: () => server.challengeCalls.find((c) => c.fn === "start_challenge") };
}
/** Answers a duel's cards, each with what `answer` makes of its word; says what each card showed. */
async function play(page, ids, answer) {
  const shown = [];
  for (const id of ids) {
    const card = page.locator(".duel-screen .flashcard:not(.leaving)"), word = card.locator(".headline-hangul");
    shown.push({ text: await word.innerText(), lang: await word.getAttribute("lang") });
    await card.locator(".flashcard-input").fill(answer(id));
    await page.getByRole("button", { name: "Submit answer" }).click();
    await card.getByText(/Correct!|Your answer/).first().waitFor();
    await page.getByRole("button", { name: /^(Next card|Finish round)$/ }).click();
    await page.waitForTimeout(450);
  }
  await page.getByText(/Round Complete|Your score is in|You win|wins|tie/).first().waitFor();
  return shown;
}

test("Learning Korean, against a friend who learns Spanish", async () => {
  const { page, friend, started } = await together("ko", other);
  await friend.getByRole("button", { name: "Challenge Friend" }).click();
  check(await friend.getByText("5 words, the same for both of you. The higher score wins. Each of you gets them in the language you learn. Hints on.").isVisible()
    && await friend.getByText(/Whoever gets the most answers right .* wins\. Answers in every language count\./).isVisible(), "Challenge Friend says that each of you gets them in your own language, and that every language counts");
  await shot(page, "challenge-two-languages");
  await friend.getByRole("button", { name: /^Flashcard Duel/ }).click();
  await friend.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator(".duel-screen").waitFor();
  const { p_words: ids } = started();
  check(ids.length === 5 && ids.every((id) => CLEAR.has(id)), `its words are ones that are clear in both (${ids.join(", ")})`);
  const shown = await play(page, ids, (id) => WORDS[id].meanings[0]);
  check(shown.every((s, n) => s.lang === "ko" && s.text === WORDS[ids[n]].hangul), "this one sees them in Korean");
  const sent = server.challengeCalls.find((c) => c.fn === "submit_duel");
  check(sent.p_score === 5 && sent.p_answers.map((a) => a.word_id).join() === ids.join(), "and all five answers are right");

  // Minji plays too, in Spanish, with one wrong.
  const [duel] = server.challenges;
  duel.players = duel.players.map((p) => (p.me ? p : { ...p, done: true, score: 4, learning: other, answers: ids.map((word_id, n) => ({ word_id, answer: n ? WORDS[word_id].meanings[0] : "no sé", correct: n > 0 })) }));
  Object.assign(duel, { their_done: true, their_score: 4 });
  await page.reload();
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  await page.getByRole("button", { name: /^Review Duel/ }).click();
  const rows = page.locator(".duel-review-row"), theirs = rows.locator(".duel-answer-word");
  await theirs.first().waitFor();
  const words = await rows.evaluateAll((list) => list.map((r) => ({ mine: r.querySelector(".word-row-hangul").textContent, theirs: [...r.querySelectorAll(".duel-answer-word")].map((w) => [w.textContent, w.lang]) })));
  check(words.length === 5 && words.every((w, n) => w.mine === WORDS[ids[n]].hangul && w.theirs.length === 1 && SPANISH[w.mine].meanings.includes(w.theirs[0][0]) && w.theirs[0][1] === other),
    `the review has each word as each of them saw it (${words.map((w) => `${w.mine} · ${w.theirs[0]?.[0]}`).join(", ")})`);
  await shot(page, "duel-review-two-languages", { fullPage: true });
});

test("Learning Spanish, against a friend who learns Korean", async () => {
  const ids = ["b-가다", "b-하다", "b-겨울", "b-무겁다", "b-커피"], said = { "b-가다": "ir", "b-하다": "hacer", "b-겨울": "invierno", "b-무겁다": "pesado", "b-커피": "café" };
  const { page, card } = await together(other, "ko", { viewport: COMPUTER }, () => {
    server.challenges = [{ id: "d1", kind: "duel", status: "active", sent: false, friend_id: FRIEND, friend_username: "minji", friend_name: "Minji", friend_avatar: "Rocket", words: ids, start_day: null, end_day: null,
      my_score: null, their_score: null, my_done: false, their_done: true, my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, created_at: stamp, settings: { v: 1, hints: true, seconds: 0, cards: 5 },
      players: [player({ user_id: FRIEND, me: false, host: true, name: "Minji", done: true, learning: "ko" }), player({ user_id: USER, me: true, host: false, name: "Test", learning: other })] }];
  });
  await page.getByRole("button", { name: "Play Duel" }).click();
  await card.waitFor();
  check(await card.locator(".headline-roman").count() === 0, "a Spanish card has no romanization");
  await card.getByRole("button", { name: "Listen" }).first().click();
  check(JSON.stringify(await page.evaluate(() => window.__spoken)) === JSON.stringify([["ir", "es-ES"]]), "Listen says it with a Spanish voice");
  await card.getByRole("button", { name: "Show Hint" }).click();
  check(SPANISH["가다"].examples.includes(await card.locator(".hint [lang=es]").innerText()) && await card.locator(".glossed").count() === 0, `its hint is a sentence in Spanish (${await card.locator(".hint").innerText()})`);
  await shot(page, "duel-in-spanish");
  // "hacer" is to do and to make: either is right.
  const shown = await play(page, ids, (id) => (id === "b-하다" ? "to make" : id === "b-커피" ? "tea" : WORDS[id].meanings[0]));
  check(shown.every((s, n) => s.text === said[ids[n]] && s.lang === other), `the same words, in Spanish (${shown.map((s) => s.text).join(", ")})`);
  const sent = server.challengeCalls.find((c) => c.fn === "submit_duel");
  check(sent.p_score === 4 && sent.p_answers.map((a) => a.word_id).join() === ids.join() && !sent.p_answers[4].correct, "four right and one wrong, sent by the words everyone has");
  const [duel] = server.challenges;
  duel.players = duel.players.map((p) => (p.me ? p : { ...p, score: 3, answers: ids.map((word_id, n) => ({ word_id, answer: n < 3 ? "x" : "", correct: n < 3 })) }));
  duel.their_score = 3;
  await page.reload();
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  await page.getByRole("button", { name: /^Review Duel/ }).click();
  await page.locator(".duel-review-row .word-row-hangul", { hasText: /^ir$/ }).waitFor();
  const words = await page.locator(".duel-review-row").evaluateAll((list) => list.map((r) => [r.querySelector(".word-row-hangul").textContent, r.querySelector(".duel-answer-word")?.textContent].join(" · ")));
  check(words.join() === ids.map((id) => `${said[id]} · ${WORDS[id].hangul}`).join(), `the review: ${words.join(", ")}`);
  check(await page.getByText("You win!").isVisible(), "and the higher score wins");
});

test("When the words of the language can't be loaded", async () => {
  const { page, friend } = await together(other, "ko", { viewport: COMPUTER }, (context) => context.route(/assets\/es\.words-/, (route) => route.abort()));
  await friend.getByRole("button", { name: "Challenge Friend" }).click();
  await friend.getByRole("button", { name: /^Flashcard Duel/ }).click();
  await friend.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByText("Couldn't load the words. Check your connection.").waitFor();
  check(!server.challengeCalls.some((c) => c.fn === "start_challenge") && await page.locator(".duel-screen").count() === 0, "it says so, and no duel is started");
});
