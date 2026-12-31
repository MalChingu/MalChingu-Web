// Suites: flashcards
// A round of flashcards, answering by keyboard or touch, and the hints.
import { COMPUTER, PHONE, USER, ZOOM, check, db, knownWords, visit, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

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
  db.word_progress = knownWords(400);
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
  const box = await page.locator(".flashcard-input").evaluate((el, zoom) => { const st = getComputedStyle(el); return [Math.round(el.getBoundingClientRect().height / zoom), st.fontSize]; }, ZOOM);
  check(box[0] === 44 && box[1] === "17.6px", `a flashcard's answer box is the size of Today's (44px tall, 1.1rem text) (${box})`);
  // Its placeholder is Text 2, the apps' grey, not the browser's own (Safari's is much lighter).
  const hintText = await page.locator(".flashcard-input").evaluate((el) => getComputedStyle(el, "::placeholder").color);
  check(hintText === "rgba(21, 19, 43, 0.6)", `a flashcard's placeholder is Text 2, like the apps' (${hintText})`);
  check(whites.input === whites.want && whites.hint === whites.want && whites.want === "rgb(255, 255, 255)",
    `a flashcard's answer box and hint are the field white, like Today's (${JSON.stringify(whites)})`);
  await shot(page.locator(".flashcard-bottom"), "flashcard-hint-white");
  await shot(page, "flashcard-hint-glossed");
});

// Every word of a hint has its meaning under it, also in a sentence Claude wrote for a guide's word: worked out from the word and its
// ending, or as Claude gave it (the 2nd one: 온천 and 빙수 are in no list).
test("A guide word's hint, word by word", async () => {
  const row = { user_id: USER, tenses: null, source: "claude", guide_id: null, day_number: null, pos: "noun", level: "beginner", created_at: stamp, updated_at: stamp };
  const sentences = { 저희: ["거기는 저희 자리예요.", "geogineun jeohui jariyeyo.", "Those are our seats.", "거기는 there · 저희 — · 자리예요. seat (is)"],
    온천: ["온천에서 빙수를 먹었어요.", "oncheoneseo bingsureul meogeosseoyo.", "We had shaved ice at the hot spring.", "온천에서 — · 빙수를 shaved ice · 먹었어요. ate"],
    시장: ["시장에서 산 과일이 싸고 맛있어요.", "sijangeseo san gwairi ssago masisseoyo.", "The fruit I bought at the market is cheap and delicious.", "시장에서 — · 산 buy (past) · 과일이 fruit · 싸고 to be cheap · 맛있어요. to be delicious"] };
  db.custom_words = Object.entries(sentences).map(([hangul, [korean, romanization, english]], i) => ({ ...row, id: `77777777-7777-4777-8777-77777777770${i}`, hangul, romanization: "", meanings: ["x"],
    examples: [{ korean, romanization, english, ...(hangul === "온천" ? { words: [["온천에서", "at the hot spring"], ["빙수를", "shaved ice"], ["먹었어요", "ate"]] } : {}) }] }));
  const page = await visit("#flashcards", { viewport: { width: 360, height: 780 } });
  await page.getByRole("button", { name: "Recently Added Words" }).click();
  for (let i = 0; i < 3; i++) {
    await page.locator(".hint-button").click();
    const pairs = await page.locator(".hint .glossed-word").evaluateAll((all) => all.map((w) => [...w.children].map((x) => x.textContent.trim() || "—").join(" ")));
    const word = Object.keys(sentences).find((w) => pairs.join(" · ").startsWith(sentences[w][3].split(" ")[0]));
    check(pairs.join(" · ") === sentences[word]?.[3], `${word}: every word has its meaning, but the one asked about (${pairs.join(" · ")})`);
    const cut = await page.locator(".hint").evaluate((h) => h.scrollWidth - h.clientWidth);
    check(cut <= 0, `${word}: the hint fits 360 px`);
    await shot(page.locator(".hint"), `hint-word-by-word-${i + 1}`);
    await page.getByRole("button", { name: "I don't know" }).click();
    if (i < 2) await page.getByRole("button", { name: "Next card" }).click();
  }
});

// A guide's words in the forms it has got to: the past, the future, -서 (so) and -고 (and) once its days have had them, and any other that came
// with the day. From Intermediate on.
test("A guide's words in the forms it has taught", async () => {
  const [first, second] = db.guide_sessions;
  Object.assign(first, { grammar_notes: "## Joining with -고\nAdd **-고** (go) to the stem: 가고 (gago).", notes_format: 2, vocabulary: ["오다", "보다", "학교"],
    word_forms: [{ name: "-지만 (but)", forms: [{ word: "오다", form: "오지만" }, { word: "보다", form: "보지만" }] }] });
  Object.assign(second, { grammar_notes: "## So: -아서/어서\n- 오다 → **와서** (waseo)\n- 어제 봤어요. (eoje bwasseoyo.) — I saw it yesterday.\n\n## What's next\n**-(으)ㄹ 거예요** says what you'll do.", notes_format: 2, vocabulary: ["오다", "보다", "학교"] });
  const before = { ...db.study_days[0] };
  db.word_progress = knownWords(149);
  const page = await visit("#guides", { viewport: { width: 1280, height: 1000 } });
  const row = page.locator(".flash-row"), names = async () => (await row.getByRole("button").allInnerTexts()).join(", ");
  const guide = page.getByRole("button", { name: /Travel Basics/ });
  await guide.click();
  await row.waitFor();
  check(await names() === "Meaning", `an Upper Beginner practises what the words mean (${await names()})`);
  db.word_progress = knownWords(150);
  await page.reload();
  await guide.or(row).first().waitFor();
  if (await guide.count()) await guide.click();
  await row.waitFor();
  check(await names() === "Meaning, -고 (and), -지만 (but)", `day 1 has taught -고 and brings -지만, and nothing is in the past yet (${await names()})`);
  // (In the page's own pixels: a computer's page is zoomed, a phone's isn't.)
  const meaning = () => row.getByRole("button", { name: "Meaning" }).evaluate((b) => b.getBoundingClientRect().width / Number(document.documentElement.style.zoom || 1)), wide = await meaning();
  await page.getByRole("button", { name: "Next Day" }).click();
  await page.getByText("Day 2 of 2").waitFor();
  check(await names() === "Meaning, Past Form, Future Form, -서 (so), -고 (and)", `day 2 has the past, the future and -서 too (${await names()})`);
  const sides = new Set();
  /** All of them beside "Flashcards" if they fit there, else all of them under it: whichever it has to be, by their widths. */
  for (const [width, day] of [[1280, 2], [900, 2], [768, 2], [390, 2], [360, 2], [390, 1], [768, 1]]) {
    await page.getByRole("button", { name: day === 1 ? "Previous Day" : "Next Day" }).click({ timeout: 300 }).catch(() => {});
    await page.getByText(`Day ${day} of 2`).waitFor();
    await page.setViewportSize({ width, height: 1000 });
    const look = await row.evaluate((el) => {
      const box = el.getBoundingClientRect(), label = el.querySelector("span").getBoundingClientRect(), all = [...el.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
      return { inside: all.every((b) => b.left >= box.left - 1 && b.right <= box.right + 1), widths: new Set(all.map((b) => Math.round(b.width))).size, page: document.documentElement.scrollWidth <= innerWidth,
        fits: label.width + 24 + all.reduce((sum, b) => sum + b.width + 8, -8) <= box.width,
        beside: all.every((b) => b.left > label.right && b.top < label.bottom && b.bottom > label.top) && Math.abs(Math.max(...all.map((b) => b.right)) - box.right) < 2,
        under: all.every((b) => b.top >= label.bottom) && Math.abs(all[0].left - label.left) < 2 };
    });
    // Each as wide as its text, however many there are: Meaning is the same as with three of them.
    check(look.inside && look.page && look.widths > 2 && Math.abs(await meaning() - wide) < 1.5 && (look.fits ? look.beside && !look.under : look.under && !look.beside),
      `day ${day}, ${width} px: the buttons are as wide as their text, all ${look.fits ? "beside" : "under"} their label (${JSON.stringify(look)})`);
    sides.add(look.fits);
    await shot(page.locator(".day-card").first(), `drills-${day}-${width}`);
  }
  check(sides.size === 2, "some fit beside their label, and some don't");
  await page.setViewportSize({ width: 1280, height: 1000 });
  await page.getByRole("button", { name: "Next Day" }).click();
  await page.getByText("Day 2 of 2").waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "Previous Day" }).click();
  await row.getByRole("button", { name: "-지만 (but)" }).click();
  await page.getByRole("heading", { name: "1 / 2" }).waitFor();
  check(await page.locator(".answer-stack .small.muted").first().innerText() === "With -지만 (but)", "a form that came with the guide: the card says which");
  await page.getByRole("button", { name: "Show Hint" }).click();
  const first1 = (await page.locator(".deck > .flashcard .flashcard-top").innerText()).match(/오다|보다/)[0], but = first1[0] + "지만";
  check((await page.locator(".deck > .flashcard").innerText()).includes(`${first1[0]}지`), "its hint is as far as it's like the word, and a letter more");
  await page.locator(".flashcard-input").fill(but);
  await page.getByRole("button", { name: "Submit answer" }).click();
  check(await page.locator(".deck > .flashcard").getByText("Correct!").count() === 1 && await page.locator(".deck > .flashcard .meaning-line").innerText() === but, `${but} is right`);
  await shot(page, "drill-given");
  await page.getByRole("button", { name: "Close" }).click();
  await row.waitFor();
  await page.getByRole("button", { name: "Next Day" }).click();
  await page.getByText("Day 2 of 2").waitFor();
  const box = page.locator(".flashcard-input"), answers = { "-서 (so)": { 오다: "waseo", 보다: "보아서" }, "Future Form": { 오다: "올 거예요", 보다: "볼거에요" }, "-고 (and)": { 오다: "오고", 보다: "봐고" } };
  for (const [button, right] of Object.entries(answers)) {
    await row.getByRole("button", { name: button }).click();
    await page.getByRole("heading", { name: "1 / 2" }).waitFor();
    const asked = await page.locator(".answer-stack .small.muted").first().innerText(), hints = await page.getByRole("button", { name: "Show Hint" }).count();
    check(asked === { "-서 (so)": "With -서 (so)", "Future Form": "Future form (polite)", "-고 (and)": "With -고 (and)" }[button], `the card says what it asks for (${asked})`);
    check(hints === (button === "-고 (and)" ? 0 : 1), `${button}: ${hints ? "a hint" : "no hint, as it would be the word itself"}`);
    for (let i = 0; i < 2; i++) {
      const word = (await page.locator(".deck > .flashcard .flashcard-top").innerText()).match(/오다|보다/)[0];
      await box.fill(right[word]);
      await page.getByRole("button", { name: "Submit answer" }).click();
      const ok = await page.locator(".deck > .flashcard").getByText("Correct!").count() === 1, shown = await page.locator(".deck > .flashcard .meaning-line").innerText();
      const form = { "-서 (so)": { 오다: "와서", 보다: "봐서" }, "Future Form": { 오다: "올 거예요", 보다: "볼 거예요" }, "-고 (and)": { 오다: "오고", 보다: "보고" } }[button][word];
      check(shown === form && ok === (right[word] !== "봐고"), `${word}, answered ${right[word]}: ${ok ? "right" : "not right"}, it's ${shown}`);
      if (button === "-서 (so)" && i === 0) await shot(page, "drill-so");
      await page.locator(".round-controls .round-button").last().click();
    }
    await page.getByRole("button", { name: "Back to Guide" }).click();
    await row.waitFor();
    check(await page.getByText("Day 2 of 2").count() === 1, "Back to Guide comes back to the day it was started from");
  }
  // 봐고 was wrong, and the rest right: they count for the day, not for the words.
  const answered = () => db.word_progress.filter((p) => !p.word_id.startsWith("b-known")).map((p) => p.word_id), [day] = db.study_days;
  const since = () => { const now = db.study_days.find((d) => d.day === day.day); return [now.reviews - before.reviews, now.correct - before.correct]; };
  check(!answered().length && since().join() === "7,6", `a form leaves the word's streak alone (${answered()}), and counts for the day (${since()[1]} of ${since()[0]})`);
  await row.getByRole("button", { name: "Meaning" }).click();
  await page.getByRole("button", { name: "I don't know" }).click();
  await page.waitForTimeout(400);
  check(answered().length === 1 && since().join() === "8,6", `what it means counts for the word too (${answered()})`);
});
