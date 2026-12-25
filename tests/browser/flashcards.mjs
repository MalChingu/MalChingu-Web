// Suites: flashcards
// A round of flashcards, answering by keyboard or touch, and the hints.
import { COMPUTER, PHONE, USER, check, db, visit, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

test("A round of flashcards, all wrong", async () => {
  const label = "phone";
  delete db.profiles[0].deck_size;
  const before = structuredClone(db.study_days[0]);
  const page = await visit("#today", { viewport: PHONE });
  await page.getByRole("button", { name: "Flashcards" }).click();
  await page.getByRole("button", { name: "Fewer cards" }).click();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.getByRole("heading", { name: /1 \/ \d+/ }).waitFor();
  await shot(page, `flashcard-${label}`);
  const total = Number((await page.getByRole("heading", { name: /1 \/ \d+/ }).textContent()).split("/")[1]);
  check(total === 5, `a round has as many cards as chosen: 10, and one step fewer (${total})`);
  const answerBox = page.getByLabel("Meaning of the dictionary form, in English");
  const backs = [];
  for (let i = 0; i < total; i++) {
    backs.push(await page.locator(".deck-back").count());
    if (i % 2 === 0) {
      await page.getByRole("button", { name: "I don't know" }).click();
    } else if (i === 1) {
      // Return submits the answer (and shows it, since it's wrong).
      await answerBox.fill("definitely wrong");
      await page.keyboard.press("Enter");
      await page.getByText("Your answer: “definitely wrong”").waitFor();
      check(await answerBox.count() === 0, "Return submits a flashcard");
    } else {
      await answerBox.fill("definitely wrong");
      await page.getByRole("button", { name: "Submit answer" }).click();
    }
    await page.getByRole("button", { name: i === total - 1 ? "Finish round" : "Next card" }).click();
    if (i < 2 && i < total - 1) {
      // Moving on: a copy of the card swipes off and tucks behind the deck, then it's gone. Every card, not just the
      // first (later ones have risen into place, and their copy must not rise again).
      const ghost = page.locator(".deck-ghosts .flashcard.leaving");
      const animation = await ghost.evaluateAll((els) => els.map((el) => getComputedStyle(el).animationName));
      check(animation.length === 1 && animation[0] === "card-to-back",
        `${label}: card ${i + 1} goes to the back of the deck (${animation})`);
      await page.waitForTimeout(150);
      if (i === 0) await shot(page, `flashcard-moving-${label}`);
      await page.locator(".deck-ghosts .flashcard").waitFor({ state: "detached", timeout: 3000 });
      check(await page.locator(".flashcard.arriving").count() === 1, `${label}: the next card rises from the deck`);
    }
  }
  check(backs[0] === Math.min(2, total - 1) && backs.at(-1) === 0 && (total < 2 || backs.at(-2) === 1),
    `${label}: the deck shows up to two cards underneath, one fewer as the round runs out (${backs})`);
  await page.getByRole("heading", { name: "Round Complete" }).waitFor();
  await page.waitForLoadState("networkidle");
  check(true, `flashcard round of ${total} completes`);
  // Every answer was wrong: a streak that dropped shows a red flame; one that stayed at 0 keeps the grey badge.
  const changes = await page.locator(".word-row-right > span[aria-label^=\"Streak\"]").evaluateAll((els) => els.map((el) =>
    [el.classList.contains("streak-change") ? (el.classList.contains("good") ? "up" : "down") : "same", el.getAttribute("aria-label")]));
  check(changes.length > 0 && changes.every(([c, l]) => c === "down" ? /^Streak down to 0$/.test(l) : c === "same" && l === "Streak 0"),
    `${label}: Round Complete flames: red when the round lowered a streak, grey when it stayed at 0 (${JSON.stringify(changes)})`);
  await shot(page, `round-complete-${label}`);
  check(db.word_progress.every((p) => p.user_id === USER) && db.word_progress.length > 6, `word_progress rows saved for the user (${db.word_progress.length})`);
  check(db.study_days.length === 1 && db.study_days[0].quiz_answers === before.quiz_answers && db.study_days[0].flashcard_answers === before.flashcard_answers + total,
    `study_days counts the flashcard answers (${JSON.stringify(db.study_days[0] ?? {})})`);
});

// Flashcards and the keyboard: with a mouse and keyboard the answer box is ready to type in; on a touch phone it
// waits for a tap, so the on-screen keyboard doesn't jump up over the card.
test("The answer box, with a keyboard and on a touch phone", async () => {
  for (const touch of [true, false]) {
    const context = await signedIn(touch ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 860 } });
    // A Korean voice that writes down what it says (the test browser has none).
    await context.addInitScript(() => {
      window.__spoken = [];
      const voice = { lang: "ko-KR", name: "Test Korean", localService: true, default: false, voiceURI: "test-ko" };
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, "speechSynthesis", { value: {
        getVoices: () => [voice], cancel() {}, speak: (u) => window.__spoken.push(u.text),
        addEventListener() {}, removeEventListener() {},
      } });
    });
    const page = await context.newPage();
    await page.goto(`${site}#flashcards`);
    await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 15000 });
    await page.getByRole("heading", { name: /1 \/ \d+/ }).waitFor();
    await page.waitForTimeout(300);
    const focused = await page.evaluate(() => document.activeElement?.classList.contains("flashcard-input") ?? false);
    check(focused === !touch, touch ? "touch phone: a flashcard doesn't open the keyboard on its own" : "desktop: a flashcard's answer box is ready to type in");
    if (touch) {
      await page.locator(".flashcard-input").tap();
      check(await page.evaluate(() => document.activeElement?.classList.contains("flashcard-input") ?? false), "touch phone: tapping the box opens it");
    } else {
      // Alt+H shows the hint while typing, without typing anything; Alt+L shows it and listens to its sentence.
      check(await page.locator(".hint").count() === 0 && await page.locator(".hint-button").count() === 1, "flashcard: the hint starts hidden");
      await page.locator(".flashcard-input").pressSequentially("ab");
      await page.keyboard.press("Alt+KeyH");
      await page.locator(".hint").waitFor({ timeout: 3000 });
      check(await page.locator(".flashcard-input").inputValue() === "ab", "Alt+H doesn't type into the answer box");
      check(await page.evaluate(() => document.activeElement?.classList.contains("flashcard-input") ?? false), "Alt+H leaves the answer box focused");
      await page.locator(".flashcard-input").fill("");
      await page.keyboard.press("Control+KeyD");
      await page.keyboard.press("Enter");
      await page.getByRole("heading", { name: /2 \/ \d+/ }).waitFor();
      check(await page.locator(".hint").count() === 0, "the next card's hint is hidden again");
      await page.locator(".flashcard-input").focus();
      await page.keyboard.press("Alt+KeyL");
      await page.locator(".hint").waitFor({ timeout: 3000 });
      const said = await page.evaluate(() => window.__spoken.at(-1) ?? "");
      await page.locator(".hint").getByRole("button", { name: "Listen" }).click();
      const sentence = await page.evaluate(() => window.__spoken.at(-1) ?? "");
      check(/[가-힣]/.test(said) && said === sentence, `Alt+L shows the hint and listens to its sentence, like its Listen button ("${said}" / "${sentence}")`);
      await page.getByRole("button", { name: "Keyboard Shortcuts" }).click();
      const rows = await page.locator(".shortcut-row").allInnerTexts();
      check(rows.some((r) => /Alt\s*H\s*Show the hint/.test(r)) && rows.some((r) => /Alt\s*L\s*Listen to the hint/.test(r)),
        `Keyboard Shortcuts lists Alt+H and Alt+L (${JSON.stringify(rows)})`);
    }
    await context.close();
  }
});

test("Hints by level, and the answer box", async () => {
  // Hints for an advanced learner: no English under the words.
  const page = await visit("#flashcards", { viewport: COMPUTER });
  const progressBefore = db.word_progress;
  db.word_progress = Array.from({ length: 400 }, (_, i) => ({ user_id: USER, word_id: `b-known${i}`, streak: 3, best_streak: 3, correct: 3, wrong: 0,
    dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, updated_at: stamp }));
  await page.reload();   // a hash change alone doesn't reload the data
  await page.getByRole("button", { name: "Start", exact: true }).click({ timeout: 15000 });
  await page.locator(".hint-button").click();
  await page.locator(".hint").waitFor();
  check(await page.locator(".hint .glossed").count() === 0, "advanced: a flashcard hint has no English under the words");
  db.word_progress = progressBefore;
  await page.reload();
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator(".hint-button").click();
  await page.locator(".hint").waitFor();
  check(await page.locator(".hint .glossed").count() === 1, "beginner: a flashcard hint shows the English under the words");
  // The answer box and the hint are the same white as Today's quiz (--field), not tinted.
  const whites = await page.evaluate(() => {
    const field = getComputedStyle(document.documentElement).getPropertyValue("--field").trim();
    const probe = document.createElement("span"); probe.style.background = field; document.body.append(probe);
    const want = getComputedStyle(probe).backgroundColor; probe.remove();
    return { want, input: getComputedStyle(document.querySelector(".flashcard-input")).backgroundColor,
      hint: getComputedStyle(document.querySelector(".hint")).backgroundColor };
  });
  const box = await page.locator(".flashcard-input").evaluate((el) => { const st = getComputedStyle(el); return [Math.round(el.getBoundingClientRect().height), st.fontSize]; });
  check(box[0] === 44 && box[1] === "17.6px", `a flashcard's answer box is the size of Today's (44px tall, 1.1rem text) (${box})`);
  // Its placeholder is Text 2, the apps' grey, not the browser's own (Safari's is much lighter).
  const hintText = await page.locator(".flashcard-input").evaluate((el) => getComputedStyle(el, "::placeholder").color);
  check(hintText === "rgba(21, 19, 43, 0.6)", `a flashcard's placeholder is Text 2, like the apps' (${hintText})`);
  check(whites.input === whites.want && whites.hint === whites.want && whites.want === "rgb(255, 255, 255)",
    `a flashcard's answer box and hint are the field white, like Today's (${JSON.stringify(whites)})`);
  await shot(page.locator(".flashcard-bottom"), "flashcard-hint-white");
  await shot(page, "flashcard-hint-glossed");
});
