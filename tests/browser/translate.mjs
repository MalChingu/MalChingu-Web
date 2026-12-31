// Suites: translate
// Translate: your own words first, then the AI, then the browser's translator.
import { COMPUTER, check, db, visit, server, shot, signedIn, site, test } from "./lib/korimal.mjs";

/** Translate beside a guide, on a computer. */
async function translateBesideAGuide() {
  const page = await visit("#guides", { viewport: COMPUTER });
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  const card = page.locator(".guide-side .translate-card");
  const field = card.locator("textarea");
  const translate = async (text) => {
    await field.fill(text);
    await card.getByRole("button", { name: "Translate", exact: true }).click();
    await card.locator(".translate-results").waitFor();
    await page.waitForTimeout(150);
  };
  const direction = () => card.locator(".translate-direction span").first().innerText();
  const known = () => card.locator(".translate-known").innerText();
  return { page, card, field, translate, direction, known };
}

// Translate: a form's own meaning comes first (했어요 is 하다's past: "to do"), and romanized Korean ("gayo") is read
// as the Korean it spells, with its English. Plain English, and one syllable ("son"), stay English.
test("Your words, their forms, and Korean typed in English letters", async () => {
  const { page, card, field, translate, direction, known } = await translateBesideAGuide();
  await translate("했어요");
  check((await known()).includes("Past of 하다") && (await known()).includes("to do"), `Translate 했어요: Past of 하다 and to do (${await known()})`);
  // Any other form too, without asking the AI: 많아서 is 많다 and "so".
  const asked = server.translateCalls.length;
  await translate("많아서");
  /** What a form is, and under it in bold what the word means. */
  const lines = async () => (await card.locator(".translate-open > span span").allInnerTexts()).join(" / ");
  check(await lines() === "많다 + -서 (so) / to be many", `Translate 많아서: 많다 + -서 (so), and in bold "to be many" (${await lines()})`);
  check(server.translateCalls.length === asked, "Translate 많아서: the app knows it itself, without the AI");
  // From Your Words opens the word it comes from, in both directions; a particle on its own has no word to open.
  const opens = async (row, hangul) => {
    await row.click();
    const usage = page.getByRole("dialog", { name: "Usage and Tenses" });
    await usage.waitFor();
    const right = await usage.locator('[lang="ko"]').first().innerText() === hangul && await usage.getByText("Tenses", { exact: true }).isVisible();
    await usage.getByRole("button", { name: "Close" }).click();
    await usage.waitFor({ state: "detached" });
    return right;
  };
  await translate("masyeosseoyo");
  check((await known()).includes("Past of 마시다"), `Translate masyeosseoyo: Past of 마시다 (${await known()})`);
  await shot(card, "translate-opens-word");
  check(await opens(card.locator(".translate-open"), "마시다"), "Translate, Korean → English: tapping Past of 마시다 opens its Usage and Tenses");
  await translate("to drink");
  check(await opens(card.locator(".word-row", { hasText: "마시다" }), "마시다"), "Translate, English → Korean: tapping 마시다 opens it too");
  await translate("은/는");
  check((await known()).includes("Topic marker") && await card.locator(".translate-open").count() === 0,
    "Translate 은/는: a particle's note has no word to open");
  // A noun with a particle: the noun's meaning is the bold line, and a subject marker isn't even named.
  await field.fill("");
  await translate("기분이");
  check(await lines() === "기분 + 이 / mood" && await card.locator(".translate-open .translate-text").last().innerText() === "mood", `Translate 기분이: 기분 + 이, and in bold "mood" (${await lines()})`);
  await field.fill("");
  await translate("학교에서");
  check(await lines() === "학교 + 에서 (at / from) / school", `Translate 학교에서: what a particle means is above the word's meaning (${await lines()})`);
  await field.fill("");
  await translate("gayo");
  check(await direction() === "Korean" && await card.locator(".translate-read strong").innerText() === "가요"
    && await card.locator(".translate-read .muted").innerText() === "gayo" && (await known()).includes("to go"),
    `Translate gayo: read as 가요 (Korean → English), with "to go" (${await known()})`);
  await shot(card, "translate-romanized");
  await translate("yeohaeng");
  check(await card.locator(".translate-read strong").innerText() === "여행" && (await known()).includes("trip"),
    `Translate yeohaeng: read as 여행, with its English (${await known()})`);
  await translate("son");
  check(await direction() === "English" && await card.locator(".translate-read").count() === 0,
    "Translate son: one syllable stays English (not 손)");
  // The swap button decides: Korean → English picked, then English picked again, keeps "gayo" English.
  await field.fill("");
  await card.getByRole("button", { name: /^Swap/ }).click();
  await card.getByRole("button", { name: /^Swap/ }).click();
  await translate("gayo");
  check(await direction() === "English" && await card.locator(".translate-read").count() === 0,
    "after the swap button picks English, gayo stays English");
});

// With a translator (a stand-in for Chrome's): romanized Korean it turns into Korean ("gom" → 곰) is shown as Korean
// with its English, translated back; real English ("zebra") still translates to Korean.
test("The browser's translator", async () => {
  const { page, card, translate, direction } = await translateBesideAGuide();
  await page.evaluate(() => {
    const answers = { "en>gom": "곰", "ko>곰": "bear", "en>zebra": "얼룩말", "ko>참외": "Korean melon" };
    window.Translator = {
      availability: async () => "available",
      create: async ({ sourceLanguage }) => ({ translate: async (t) => answers[`${sourceLanguage}>${t}`] ?? t }),
    };
  });
  await translate("gom");
  await card.locator(".translate-out", { hasText: "bear" }).waitFor({ timeout: 5000 });
  check(await direction() === "Korean" && await card.locator(".translate-read strong").innerText() === "곰"
    && await card.locator(".translate-read .muted").innerText() === "gom",
    "Translate gom (the translator's 곰): shown as 곰 · gom, with its English, bear");
  await translate("zebra");
  await card.locator(".translate-out", { hasText: "얼룩말" }).waitFor({ timeout: 5000 });
  check(await direction() === "English" && await card.locator(".translate-read").count() === 0,
    "Translate zebra: English still translates to Korean");
});

// AI translation (the translate function) comes before the browser's translator, here with none at all (Safari,
// Firefox): the translation, then the dictionary form, the note and the "AI translation" label.
test("AI translation", async () => {
  const { page, card, field, translate, direction } = await translateBesideAGuide();
  await page.evaluate(() => { delete window.Translator; });   // no browser translator
  server.translations = {
    "ko>주차장에서": { translation: "from the parking lot", korean: null, dictionaryForm: "주차장", dictionaryMeaning: "parking lot",
      note: "-에서 marks where something comes from." },
    "en>parking lot": { translation: "주차장", korean: "주차장", dictionaryForm: null, dictionaryMeaning: null, note: null },
    "en>juchajang": { translation: "parking lot", korean: "주차장", dictionaryForm: null, dictionaryMeaning: null, note: null },
  };
  await translate("주차장에서");
  await card.locator(".translate-out", { hasText: "from the parking lot" }).waitFor({ timeout: 5000 });
  const extras = card.locator(".ai-extras");
  check((await extras.innerText()).includes("Dictionary form: 주차장 · parking lot") && (await extras.innerText()).includes("-에서 marks")
    && await extras.locator(".ai-label", { hasText: "AI translation" }).isVisible(),
    "AI translation: the translation, dictionary form, note and AI label, with no browser translator");
  await shot(card, "translate-ai");
  await translate("parking lot");
  await card.locator(".translate-out", { hasText: "주차장" }).waitFor({ timeout: 5000 });
  check(await direction() === "English", "AI translation: English → Korean");
  await field.fill("");
  await translate("juchajang");
  await card.locator(".translate-out", { hasText: "parking lot" }).waitFor({ timeout: 5000 });
  check(await direction() === "Korean" && await card.locator(".translate-read strong").innerText() === "주차장"
    && await card.locator(".translate-read .muted").innerText() === "juchajang",
    "AI translation: romanized Korean it reads (juchajang) shows as 주차장 with its English");
  await translate("참외");
  await card.locator(".translate-results", { hasText: "Couldn't translate this right now" }).waitFor({ timeout: 5000 });
  check(true, "AI translation unavailable and no browser translator: says it couldn't translate right now");
});

// Once today's AI translations are used up, it says that instead, and when there are more, unless the browser can
// translate.
test("Today's AI translations are used up", async () => {
  const { page, card, translate } = await translateBesideAGuide();
  await page.evaluate(() => { delete window.Translator; });   // no browser translator
  const usedUp = card.getByText("You've used up today's AI translations.", { exact: false });
  const says = async () => (await card.locator(".translate-results").innerText()).replace(/\s+/g, " ");
  for (const [hours, when] of [[5, "in 5 hours."], [1, "in 1 hour."]]) {
    server.translateLimit = hours;
    await translate("참외");
    await usedUp.waitFor({ timeout: 5000 });
    check((await says()).endsWith(`You've used up today's AI translations. You'll get more ${when}`), `today's AI translations are used up: it says so, and when there are more (${await says()})`);
    if (hours === 5) await shot(card, "translate-used-up");
  }
  await page.evaluate(() => { window.Translator = { availability: async () => "available", create: async () => ({ translate: async () => "Korean melon" }) }; });
  await translate("참외");
  await card.locator(".translate-out", { hasText: "Korean melon" }).waitFor({ timeout: 5000 });
  check(await usedUp.count() === 0, "today's AI translations are used up, but the browser can translate: it shows that, and no message");
  await page.evaluate(() => { delete window.Translator; });
});

// Translate on a phone: no card at the bottom of a guide page; its button opens it as a sheet.
test("Translate on a phone", async () => {
  const context = await signedIn({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.locator(".guide-card").first().click({ timeout: 15000 });
  await page.getByRole("heading", { name: "Greetings", exact: true }).waitFor();
  check(await page.locator(".translate-card").count() === 0, "a phone's guide page has no Translate card at the bottom");
  await page.getByRole("button", { name: "Open Translate" }).click();
  const sheet = page.getByRole("dialog", { name: "Translate" });
  await sheet.waitFor({ timeout: 5000 });
  check(await sheet.locator(".translate-card").count() === 1 && await sheet.evaluate((d) => !d.classList.contains("floating-panel")),
    "the Translate button opens the full Translate card in a sheet");
  await shot(page, "translate-phone");
});

// The word pop-up in the notes: Translate asks the AI with the note line as context, and shows the AI label.
test("The word pop-up asks the AI, with the note's line as context", async () => {
  const day = db.guide_sessions[0];
  const notes = day.grammar_notes;
  day.grammar_notes = "- **주차장에서** 우유를 꺼냈어요.\n- 시장에서 **참외를** 샀어요.";
  server.translations = { "ko>주차장에서": { translation: "from the parking lot", korean: null, dictionaryForm: "주차장", dictionaryMeaning: "parking lot", note: null } };
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
  // Hovering shows the pop-up; a click keeps it open.
  await page.locator(".note-key", { hasText: "주차장에서" }).first().hover();
  await page.locator("#gloss-tip").waitFor({ timeout: 5000 });
  await page.locator(".note-key", { hasText: "주차장에서" }).first().click();
  const before = server.translateCalls.length;
  await page.locator("#gloss-tip .gloss-translate").click();
  await page.locator("#gloss-tip .ai-label").waitFor({ timeout: 5000 });
  await shot(page, "gloss-tip-ai");
  const sent = server.translateCalls[before];
  check(sent?.text === "주차장에서" && sent?.context === "주차장에서 우유를 꺼냈어요."
    && (await page.locator("#gloss-tip").innerText()).includes("from the parking lot"),
    `word pop-up: Translate asks the AI with the note line as context (${JSON.stringify(sent)}), and shows the AI label`);
  server.translations = null;
  // Once today's AI translations are used up, the pop-up says so too, and when there are more. (Without Chrome's own
  // translator: this one has it, but would wait for its languages to download.)
  server.translateLimit = 5;
  await page.evaluate(() => { delete window.Translator; });
  await page.keyboard.press("Escape");
  await page.locator(".note-key", { hasText: "참외를" }).first().click();
  await page.locator("#gloss-tip .gloss-translate").click();
  await page.locator("#gloss-tip").getByText("You've used up today's AI translations. You'll get more in 5 hours.", { exact: true }).waitFor({ timeout: 5000 });
  check(!(await page.locator("#gloss-tip").innerText()).includes("Couldn't translate"), "word pop-up: today's AI translations are used up, and it says when there are more");
  await shot(page, "gloss-tip-used-up");
  server.translateLimit = null;
  day.grammar_notes = notes;
});

// The word pop-up on a whole example sentence shows the English its line already gives ("From the notes"), with no
// Translate and nothing sent to the AI; one word of a sentence still offers Translate.
test("The word pop-up on a whole sentence", async () => {
  const day = db.guide_sessions[0];
  const notes = day.grammar_notes;
  day.grammar_notes = "- **아무것도 안 했어요.** — I didn't do anything.\n- 저는 **주차장에서** 우유를 꺼냈어요. — I took out the milk in the parking lot.";
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
  const before = server.translateCalls.length;
  await page.locator(".note-key", { hasText: "아무것도" }).first().hover();
  await page.locator("#gloss-tip").waitFor({ timeout: 5000 });
  await page.locator(".note-key", { hasText: "아무것도" }).first().click();
  const tipText = await page.locator("#gloss-tip").innerText();
  check(tipText.includes("I didn't do anything.") && tipText.includes("From the notes")
    && await page.locator("#gloss-tip .gloss-translate").count() === 0 && server.translateCalls.length === before,
    `word pop-up: a whole example sentence shows its line's English, from the notes, without Translate (${tipText.replace(/\s+/g, " ")})`);
  await shot(page, "gloss-tip-from-notes", { clip: (await page.locator("#gloss-tip").boundingBox()) ?? undefined });
  await page.keyboard.press("Escape");
  await page.locator(".note-key", { hasText: "주차장에서" }).first().hover();
  await page.locator("#gloss-tip .gloss-translate").waitFor({ timeout: 5000 });
  check(!(await page.locator("#gloss-tip").innerText()).includes("From the notes"), "word pop-up: one word of a sentence still offers Translate");
  day.grammar_notes = notes;
});
