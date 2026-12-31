// Every screen for someone who learns a language other than Korean, whichever they speak: the word of the day, a word's page, flashcards in
// every form, My Words, guides, Translate, stats and settings. Each is checked for Korean (when neither language is Korean), for English left
// over, for anything too wide, cut off or squeezed, and for accessibility. Then one guide in the language, written as Claude writes it: it
// goes through the real connector and the real database rules, and is read, answered and tapped on the site.
//
// A language's own file is three lines: tests/browser/learning-es.mjs. SHOTS=1 saves a picture of each screen, in screenshots/languages.
import { mkdirSync, readFileSync } from "node:fs";
import { describe } from "node:test";
import { AXE, check, knownWords, sharedTest, site as SITE, stamp, USER } from "./korimal.mjs";
import { LANGUAGES, LONG, SIZES, account, standIn, visiting } from "./languages.mjs";
import { RULES, layoutProblems, strayTexts } from "./layout.mjs";
import { claude, device, person, realTest, sql } from "./real.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const GUIDES = read("../fixtures/learned-guides.json");
const PICTURES = process.env.KORIMAL_SHOTS ?? "screenshots/languages";
/** The voice each is listened for in, and how an answer from the AI in it is read. */
const VOICE = { en: "en-US", es: "es-MX", it: "it-IT", ja: "ja-JP", "zh-Hans": "zh-CN" };
/** How that's read as it's kept, and as it's shown to someone who speaks `own`: kana to Korean and Chinese speakers (core/readings.ts). */
const READING = { ja: "eki wa doko desu ka?", "zh-Hans": "chēzhàn zài nǎlǐ?" };
const shownReading = (learned, own) => (learned === "ja" && ["ko", "zh-Hans"].includes(own) ? "えきはどこですか？" : READING[learned]);
const STATION = { en: "Where is the station?", es: "¿Dónde está la estación?", it: "Dov'è la stazione?", ja: "駅はどこですか？", "zh-Hans": "车站在哪里？", ko: "역이 어디예요?" };

/** The built-in words of a language as they are for someone who speaks `own`: the first line of each file (core/learned.ts reads them). */
function wordsOf(learned, own) {
  const its = read(`../../../src/core/learn/${learned}.json`).words, theirs = read(`../../../src/core/learn/${learned}.${own}.json`).words;
  return its.map((line, i) => {
    const [word, pos, level, under, past, present] = line.split("¦"), [shown, , was = "", is = ""] = theirs[i].split("¦"), list = (s) => (s ? s.split("; ") : []);
    return { word, pos, level, under, past, present, meanings: list(shown), was: list(was), is: list(is) };
  });
}
const bare = (meaning) => meaning.split(" / ")[0].replace(/\s*[(（][^()（）]*[)）]$/, "");

/** Every screen for someone who speaks `own` and learns `learned`. */
async function visitPair(learned, own, size) {
  const { t, open, peek } = visiting(own, size, `${learned}-`, false, learned), words = wordsOf(learned, own), forms = learned !== "zh-Hans";
  const db = account(own), row = { user_id: USER, created_at: new Date().toISOString(), updated_at: stamp };
  // Two of My Words are like built-in ones: one with every form, and a long phrase.
  const mine = [words.find((w) => w.pos === "verb"), words.filter((w) => w.pos === "phrase").sort((a, b) => b.word.length - a.word.length)[0]];
  Object.assign(db, {
    custom_words: mine.map((w, i) => ({ ...row, id: `77777777-7777-4777-8777-77777777777${i}`, learning: learned, hangul: w.word, romanization: w.under, meanings: w.meanings, pos: w.pos, tenses: null,
      examples: [], level: w.level, source: "claude", guide_id: null, day_number: null })),
    // Intermediate, so that there are forms to ask for.
    word_progress: [...knownWords(150, learned), ...mine.map((_, i) => ({ ...row, word_id: `b-${learned}:${words[i].word}`, learning: learned, streak: i + 1, best_streak: 3, correct: 3, wrong: 1, dont_know: 0, hints_used: 0, last_reviewed: stamp, first_reviewed: stamp }))],
    study_guides: [], guide_sessions: [], guide_tasks: [], user_notes: [], challenges: [],
    saved_translations: [{ ...row, id: "77777777-7777-4777-8777-777777777778", guide_id: null, day_number: null, source: STATION[learned], source_lang: "ko", translation: STATION[own], language: own, learning: learned, reading: READING[learned] ?? null }],
    plan: { plan: "pro", guide_limit: null, guides: 0, source: "stripe", status: "active", interval: "year", renews_at: null, trial_end: null, cancel_at_period_end: false, trial_available: false, max: true, words_to_carry: 0 },
    translated: ({ from }) => ({ translation: STATION[from === "ko" ? own : learned], korean: from === "ko" ? null : STATION[learned], reading: READING[learned] }),
  });
  Object.assign(db.profiles[0], { learning: learned, deck_size: 5, flashcard_types: ["verb"], flashcard_forms: ["dictionary", "past", "present"] });
  const server = standIn(db), pair = `${learned} for ${own} · ${size}`;
  const site = await open(server), { page, look, button, tab, heading, close } = site;
  await page.goto(SITE);
  const today = page.locator(".wotd .headline-hangul");
  await today.waitFor();
  await look("Today");
  // The word of the day: in the language, not written the same in their own, and their own word for it is right.
  const word = await today.innerText(), { meanings } = words.find((w) => w.word === word) ?? { meanings: [] };
  const plain = (text) => text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  check(meanings.length > 0 && await today.getAttribute("lang") === learned && !meanings.some((m) => plain(m) === plain(word)), `${pair}: the word of the day is one to guess (${word}: ${meanings})`);
  const asks = page.getByRole("textbox", { name: t("Meaning in English|own"), exact: true });
  await asks.fill("zzz");
  await button("Check answer").click();
  await page.getByText(t("Not quite. {n} tries left.", { n: 2 }), { exact: true }).waitFor();
  await look("Today, a wrong answer");
  await asks.fill(bare(meanings[0]));
  await button("Check answer").click();
  await page.locator(".quiz-result").waitFor();
  check(await page.locator(".quiz-result.right").count() === 1, `${pair}: “${bare(meanings[0])}” is right for ${word}`);
  const [quiz] = db.daily_quiz_languages;
  check(db.daily_quiz.length === 0 && quiz?.learning === learned && quiz.word_id === `b-${learned}:${word}`, `${pair}: today's quiz is saved as this language's (${JSON.stringify(quiz)})`);
  await look("Today, the right answer");
  await peek(site, "A word's page", button(forms ? "Usage and Tenses" : "Usage"), page.getByRole("dialog"));

  // Flashcards: every form, answered in their own language.
  await tab("Flashcards");
  await heading("Flashcards").waitFor();
  check(await page.getByRole("group", { name: t("Forms"), exact: true }).count() === (forms ? 1 : 0), `${pair}: the forms to ask for${forms ? "" : " aren't there, as verbs don't change"}`);
  await look("Flashcards");
  await page.getByRole("button", { name: t("Start"), exact: true }).click();
  const card = page.locator(".flashcard");
  for (let n = 1; n <= 5; n++) {
    await page.getByRole("heading", { name: `${n} / 5`, exact: true }).waitFor();
    const shown = await card.locator(".headline-hangul").innerText(), tag = await card.locator(".form-tag").count() ? await card.locator(".form-tag").innerText() : "";
    const form = tag === t("Past").toUpperCase() ? "past" : tag ? "present" : "word";
    const answers = words.filter((w) => w.pos === "verb" && w[form] === shown).map((w) => ({ word: w.meanings, past: w.was, present: w.is })[form][0]).filter(Boolean).map(bare);
    if (n === 1) {
      await look("A card");
      await button("Show Hint").click();
      await look("A card, its hint");
    }
    // (English works its forms out in the app.)
    if (n === 5 || answers.length !== 1) await button("I don't know").click();
    else {
      await card.locator("input").fill(answers[0]);
      await button("Submit answer").click();
      check(await card.getByText(t("Correct!"), { exact: true }).count() === 1, `${pair}: “${answers[0]}” is right for ${shown} (${form})`);
    }
    if (n === 1 || n === 5) await look(`A card, ${n === 1 ? "answered" : "not known"}`);
    await button(n === 5 ? "Finish round" : "Next card").click();
  }
  await button("New Round").waitFor();
  await look("Round Complete");
  await button("New Round").click();
  await page.locator(".nav-row").click();
  await button("Select Words").waitFor();
  await look("My Words");
  await peek(site, "How to Add Words", button("How to Add Words"), page.getByRole("dialog"));

  // Guides and Translate: what the app knows, and a sentence it asks for.
  await tab("Guides");
  await heading("Study Guides").waitFor();
  await peek(site, "Create Guide", button("Create Guide").first(), page.getByRole("dialog"));
  await button("Open Translate").click();
  const translate = page.locator(".translate-card"), box = translate.locator("textarea"), go = translate.getByRole("button", { name: t("Translate"), exact: true });
  await box.fill(mine[0].word);
  await go.click();
  await translate.locator(".translate-known, .translate-match").first().waitFor();
  await look("Translate, from your words");
  await box.fill("");
  await box.fill(STATION[own]);
  await go.click();
  await translate.locator(".translate-out").waitFor();
  check(server.asked.length === 1 && server.asked[0].from === "en" && server.asked[0].language === own && server.asked[0].learning === learned, `${pair}: Translate asks from their language into the one they learn (${JSON.stringify(server.asked)})`);
  check(await translate.locator(".translate-out .translate-text").getAttribute("lang") === learned && await translate.locator(".translate-out").innerText().then((text) => text.replace(/ (?=[ぁ-ん])/g, "")) === [STATION[learned], shownReading(learned, own)].filter(Boolean).join("\n"),
    `${pair}: and shows it${READING[learned] ? " with how it's read" : ""}`);
  await look("Translate");
  await translate.getByRole("button", { name: t("Save"), exact: true }).click();
  for (let i = 0; i < 60 && !db.saved_translations[1]; i++) await page.waitForTimeout(50);
  check((db.saved_translations[1]?.reading ?? null) === (READING[learned] ?? null) && db.saved_translations[1].learning === learned, `${pair}: a saved translation keeps how it's read (${JSON.stringify(db.saved_translations[1])})`);
  await close();
  await page.locator(".nav-row").click();
  await page.getByRole("radio", { name: t("Translations"), exact: true }).click();
  await page.locator(".notebook-item").first().waitFor();
  await look("My Notes, translations");

  await tab("Stats");
  await heading("Stats").waitFor();
  await look("Stats");
  await page.locator(".tabs .profile-tab").click();
  await page.getByRole("radio", { name: t("Settings"), exact: true }).click();
  await page.locator(".language-row select").first().waitFor();
  await look("Settings");
  check(await page.getByText(t("Show Word In"), { exact: true }).count() === (READING[learned] ? 1 : 0), `${pair}: Show Word In is there only for a language with another writing`);
  await site.context.close();
}

/** What an answer may look like when it's typed: as it's written, or how it's read. */
const typedAs = (learned, form, reading) => (learned === "ja" ? [form, ...reading.split(" · ")] : learned === "zh-Hans" ? [reading, reading.normalize("NFD").replace(/[^a-z]/g, ""), form]
  : [form, learned === "en" ? form.toUpperCase() : `${{ es: "yo", it: "io" }[learned]} ${form}`]);
/** Japanese in the past, typed in our letters. */
const PAST = { 飲む: "nomimashita", 行く: "いきました", 寝坊する: "neboushimashita" };

/** A day's flashcards: a button for what the words mean, the past once the guide has got to it, and the forms that Claude gave with the day. Each
 *  card takes its own answer, also typed the way it's read. */
async function practiseForms(page, card, t, { who, learned, day, n }) {
  const names = await card.locator(".flash-buttons button").allInnerTexts(), given = day.word_forms ?? [], own = names.slice(1, names.length - given.length);
  check(names[0] === t("Meaning") && given.every((g, i) => names[1 + own.length + i] === g.name) && own.every((name) => [t("Past Form"), t("Future Form")].includes(name)),
    `${learned}, day ${n + 1}: Vocabulary can be practised for ${names.join(", ")}`);
  const verbs = day.vocabulary.filter((w) => w.tenses?.past);
  check(own.includes(t("Past Form")) === verbs.length > 0, `${learned}, day ${n + 1}: ${verbs.length ? "the past" : "no past, as no word has one"}`);
  const [{ word_forms: saved }] = await sql(`select word_forms from public.guide_sessions where user_id = '${who.id}' and day_number = ${day.day}`);
  const rounds = saved.map((g) => [g.name, Object.fromEntries(g.forms.map((f) => [f.word, typedAs(learned, f.form, f.reading)]))]);
  if (learned === "ja" && n === 0) rounds.push([t("Past Form"), Object.fromEntries(Object.entries(PAST).map(([word, typed]) => [word, [typed]]))]);
  for (const [name, answers] of rounds) {
    await card.getByRole("button", { name, exact: true }).click();
    const deck = page.locator(".deck > .flashcard"), count = Object.keys(answers).length;
    await page.getByRole("heading", { name: `1 / ${count}` }).waitFor();
    const wrong = [];
    for (let i = 0; i < count; i++) {
      const word = (await deck.locator(".flashcard-top").innerText()).split("\n").map((line) => line.trim()).find((line) => answers[line]), typed = answers[word]?.[i % answers[word].length] ?? "?";
      await page.locator(".flashcard-input").fill(typed);
      await page.locator(".round-controls .round-button").last().click();
      if (!await deck.getByText(t("Correct!"), { exact: true }).count()) wrong.push(`${word}: ${typed}`);
      if (process.env.SHOTS && i === 0) await page.screenshot({ path: `${PICTURES}/guide-${learned}-form-${n + 1}.png` });
      await page.locator(".round-controls .round-button").last().click();
    }
    check(!wrong.length, `${learned}, day ${n + 1}: ${name} takes ${Object.values(answers).map((a, i) => a[i % a.length]).join(", ")}${wrong.length ? ` (not ${wrong.join("; ")})` : ""}`);
    await page.getByRole("button", { name: t("Back to Guide"), exact: true }).click();
    await card.getByRole("heading", { name: day.title }).waitFor();
  }
}

/** One guide of the language, saved through the connector and gone through on the site, day by day: read, tapped and answered. */
async function readGuide(learned, size) {
  const { own, guide } = GUIDES[learned], { width, height, phone = false } = SIZES[size];
  const who = await person({ learning: learned, language: own, plan: "pro" }), saved = await claude(who, "save_study_guide", guide);
  check(saved.days_saved === undefined || saved.days_saved === guide.days.length, `the connector takes the guide as Claude wrote it (${JSON.stringify(saved).slice(0, 300)})`);
  // Intermediate: a guide's words can be practised in its forms.
  await sql(`insert into public.word_progress (user_id, word_id, learning, best_streak, correct) select '${who.id}', 'b-known' || n, '${learned}', 3, 3 from generate_series(1, 150) n`);
  const context = await device(who, { viewport: { width, height }, isMobile: phone, hasTouch: phone });
  // A recogniser that hears window.__say, and says which language it was asked for; a voice for every language, and what they read.
  await context.addInitScript((voices) => {
    window.__spoken = [];
    window.webkitSpeechRecognition = window.SpeechRecognition = class {
      start() { window.__asked = this.lang; setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 30); }
      stop() { this.onend?.(); }
    };
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("none", "NotFoundError"); };
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => voices.map((lang) => ({ lang, name: `Voice ${lang}`, localService: true })), cancel() {}, speak: (u) => window.__spoken.push([u.text, u.lang]),
      addEventListener() {}, removeEventListener() {} } });
  }, ["ko-KR", ...Object.values(VOICE)]);
  const page = await context.newPage();
  await page.goto(`${SITE}#guides`);
  const texts = own === "en" ? null : JSON.parse(readFileSync(new URL(`../../../src/core/languages/${own}.json`, import.meta.url), "utf8")), t = (key) => (texts ? texts[key] : key.split("|")[0]);
  await page.addScriptTag({ content: AXE });
  let shots = 0;
  const look = async (name) => {
    await page.waitForTimeout(350);
    await page.evaluate(() => Promise.all(document.getAnimations().map((a) => a.finished.catch(() => null))));   // a section still unfolding
    const [layout, stray, access] = await Promise.all([page.evaluate(layoutProblems, guide.title), page.evaluate(strayTexts, [learned, own]),
      page.evaluate(async (rules) => (await window.axe.run(document, { runOnly: rules })).violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`)), RULES)]);
    // (A guide in one language for someone who speaks it has words of theirs in its own sentences, so only what's marked can be checked.)
    const problems = [...layout, ...stray, ...access];
    check(problems.length === 0, `${learned} · ${size} · ${name}${problems.length ? `\n    ${problems.slice(0, 12).join("\n    ")}` : ""}`);
    if (process.env.SHOTS) await page.screenshot({ path: `${PICTURES}/guide-${learned}-${size.replace(/ /g, "-")}-${String(++shots).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png`, fullPage: true });
  };
  await page.locator(".guide-card").click();
  const card = page.locator(".day-card");
  await card.waitFor();
  for (const [n, day] of guide.days.entries()) {
    if (n) await page.getByRole("button", { name: t("Next day"), exact: true }).click();
    await card.getByRole("heading", { name: day.title }).waitFor();
    for (const section of await card.locator(".section-toggle").all()) if (await section.getAttribute("aria-expanded") === "false") await section.click();
    await look(`day ${n + 1}`);
    // Examples: each sentence in the language, with how it's read where it isn't in our letters, and what it means.
    const examples = await card.locator(".note-example").evaluateAll((all) => all.map((e) => ({ text: e.querySelector(".note-korean")?.innerText.trim(), lang: e.querySelector(".note-korean")?.lang,
      reading: e.querySelector(".note-roman")?.innerText ?? "", meaning: e.querySelector(".note-english")?.innerText ?? "" })));
    const poor = examples.filter((e) => !e.text || e.lang !== learned || !e.meaning || !e.reading === !!READING[learned]);
    const written = [...day.grammar_notes.matchAll(/^(?:> )*- \*\*.*?— /gm)].length;
    check(examples.length >= written && !poor.length, `${learned}, day ${n + 1}: ${examples.length} examples, each with its meaning${READING[learned] ? " and how it's read" : ""} (${JSON.stringify(poor.slice(0, 3))})`);
    const raw = await card.locator(".notes-panel").innerText();
    check(!/\*\*|<\/?u>|\|\s*-{3}/.test(raw), `${learned}, day ${n + 1}: no marks of the notes are left over`);
    // What stands out can be tapped, and says what it means, or offers to translate it.
    const keys = card.locator(".note-key"), means = [];
    for (let i = 0; i < await keys.count(); i++) {
      await keys.nth(i).evaluate((k) => k.click());
      const tip = page.locator("#gloss-tip");
      await tip.waitFor();
      means.push(`${await keys.nth(i).innerText()}: ${(await tip.innerText()).replace(/\s+/g, " ")}`);
      await page.keyboard.press("Escape");
      await tip.waitFor({ state: "detached" });
    }
    const unknown = means.filter((m) => m.includes(t("Not in your words.")));
    check(means.length >= 3 && unknown.length <= means.length * 0.35, `${learned}, day ${n + 1}: the app knows most of the ${means.length} forms that stand out (not: ${unknown.join(" | ")})`);
    if (process.env.SHOTS) console.log(means.join("\n"));
    // Listen reads the sentence, in the language's voice.
    if (examples.length) {
      await card.locator(".note-example .icon-button").first().evaluate((b) => b.click());
      const said = await page.evaluate(() => window.__spoken.at(-1));
      check(said?.[0] === examples[0].text && said[1] === VOICE[learned], `${learned}, day ${n + 1}: Listen reads the example (${JSON.stringify(said)})`);
    }
    // Every exercise takes the answer Claude gave it.
    const items = day.practice.flatMap((part) => part.items), rows = card.locator(".practice-row");
    check(await rows.count() === items.length, `${learned}, day ${n + 1}: all ${items.length} exercises are there`);
    for (const [i, item] of items.entries()) {
      const row = rows.nth(i);
      if (item.mode === "choice") await row.locator("button[data-menu-text]").nth((await row.locator("button[data-menu-text]").evaluateAll((all) => all.map((b) => b.dataset.menuText))).findIndex((shown) => item.answer === shown || item.answer.startsWith(`${shown} (`))).click();
      if (item.mode === "tiles") {
        for (const tile of item.tiles ?? item.answer.split(" ").map((w) => w.replace(/[.?!,]+$/, ""))) await row.locator(".practice-chips .practice-chip").filter({ hasText: new RegExp(`^${tile.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`) }).first().click();
        await row.getByRole("button", { name: t("Check"), exact: true }).click();
      }
      if (item.mode === "speak") { await page.evaluate((say) => { window.__say = say; }, item.answers[0].toLowerCase()); await row.locator(".practice-mic").click(); await row.locator(".practice-said, .practice-problem").first().waitFor(); }
      if (item.mode === "speak") check(await page.evaluate(() => window.__asked) === VOICE[learned], `${learned}: the microphone listens for ${VOICE[learned]}`);
      if (item.mode === "reveal") { await row.locator(".check-hint").click(); await row.locator(".practice-marks button").first().click(); }
    }
    const scored = items.filter((item) => item.mode !== "free").length;
    const wrong = await card.locator(".practice-row").evaluateAll((all) => all.filter((r) => r.querySelector(".wrong")).map((r) => r.innerText.replace(/\s+/g, " ")));
    check(!wrong.length && (await card.locator(".section-toggle", { hasText: t("Practice · {n}").split(" ·")[0] }).locator("xpath=..").locator(".practice-score").innerText()).replace(/\s/g, "") === `${scored}/${scored}`,
      `${learned}, day ${n + 1}: every exercise takes its own answer (${wrong.join(" | ")})`);
    await look(`day ${n + 1}, answered`);
    await practiseForms(page, card, t, { who, learned, day, n });
  }
  // Its words: those that aren't built in are in My Words, with the line under them.
  const mine = await sql(`select hangul, romanization, learning from public.custom_words where user_id = '${who.id}' order by hangul`);
  check(mine.length > 0 && mine.every((w) => w.learning === learned), `${learned}: the words that aren't built in are saved as ${learned} (${JSON.stringify(mine)})`);
  await context.close();
}

/** The tests of a language someone learns, all at the same time: each has an account and a server of its own. */
export function everyScreenLearning(learned) {
  if (process.env.SHOTS) mkdirSync(PICTURES, { recursive: true });
  // The longest texts are looked at on the smallest phone and on a computer too.
  const longest = learned === "it" ? "es" : "it";
  describe(`Learning ${learned}`, { concurrency: true }, () => {
    for (const own of Object.keys(LANGUAGES).filter((code) => code !== learned)) {
      for (const size of own === longest ? ["small", "s24", "laptop"] : ["s24"]) sharedTest(`${learned} for ${own} · ${size}: every screen`, LONG, () => visitPair(learned, own, size));
    }
  });
  describe(`A guide in ${learned}`, () => { for (const size of ["s24", "laptop"]) realTest(`${learned} · ${size}: a guide from Claude`, () => readGuide(learned, size)); });
}
