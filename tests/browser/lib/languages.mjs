// Every screen of the site in one language: on the smallest phone, an S24 and a laptop (English only on the phones: the other
// tests have it on wide screens). Signing in and up, every screen, typed answers, Translate, and changing the language. Each
// screen is checked for English left over, for anything too wide, cut off or squeezed, and for accessibility.
//
// A language's own file is two lines: tests/browser/languages-it.mjs. SHOTS=1 saves a picture of each screen, in
// screenshots/languages. The site's font is loaded from Google Fonts as usual: without it, texts are measured in another one.
//
// The ui suite opens the same screens from the smallest phone to a 2K monitor, and looks at each with design.mjs too.
import { mkdirSync, readFileSync } from "node:fs";
import { describe } from "node:test";
import { DESIGN_RULES, contrastOK, designProblems } from "./design.mjs";
import { RULES, layoutProblems, strayTexts, textsShown } from "./layout.mjs";
import { AMPLITUDE, AXE, GUIDE, LEARNING, MAX_ON_SALE, SESSION_KEY, SUPABASE, USER, browser, check, dayOf, knownWords, sharedTest, session, site as SITE, stamp, today } from "./korimal.mjs";
import { CHANCE, fixChance } from "./clock.mjs";
import { source } from "./site.mjs";

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

/** Each language: the locale of a browser in it, and something to translate into Korean. */
export const LANGUAGES = {
  en: { locale: "en-US", ask: "Where can I buy a ticket?" },
  it: { locale: "it-IT", ask: "Dove posso comprare un biglietto?" },
  es: { locale: "es-MX", ask: "¿Dónde puedo comprar un boleto?" },
  "zh-Hans": { locale: "zh-CN", ask: "在哪里可以买票？" },
  ja: { locale: "ja-JP", ask: "切符はどこで買えますか？" },
  // Nobody has it while it's the only one to learn: this looks over its texts, with the words' meanings in English.
  ko: { locale: "ko-KR", ask: "Where can I buy a ticket?" },
};
/** `phone`: the layout without the sidebar, used with a finger. `touch`: a finger, with the sidebar. */
export const SIZES = {
  small: { width: 320, height: 640, phone: true }, s24: { width: 360, height: 780, phone: true }, iphone: { width: 390, height: 844, phone: true },
  tablet: { width: 820, height: 1180, phone: true }, "tablet on its side": { width: 1180, height: 820, touch: true },
  laptop: { width: 1280, height: 860 }, "small laptop": { width: 1366, height: 768 }, monitor: { width: 1920, height: 1080 }, "2K monitor": { width: 2560, height: 1440 },
};
const sizesOf = (code) => ["small", "s24", "laptop"].filter((size) => code !== "en" || size !== "laptop");
const BUILT_IN = read("../../../src/core/words.json"), HINTS = read("../../../src/core/hintWords.json");
const GUIDES = read("../fixtures/guide-languages.json");
/** The languages the public pages are in. */
/** The languages with all of korimal.com's pages: Korean only once its speakers have something to learn. */
const SAMPLES = (await import("../../../src/site/sample/guide.ts")).SAMPLE_LANGUAGES.filter((code) => code !== "ko" || LEARNING[1]);
const PICTURES = process.env.KORIMAL_SHOTS ?? "screenshots/languages";

// ---------------------------------------------------------------- the stand-in for Supabase

const [MINJI, JIN, SORA] = ["1", "2", "3"].map((n) => `99999999-9999-4999-8999-99999999999${n}`);
const uuid = (n) => `66666666-6666-4666-8666-${String(n).padStart(12, "0")}`;

/** One account's data: a guide with notes and practice, two words, a note, a saved translation, two friends with a duel
 *  to play and one that's over, and a request. `isNew`: an account that hasn't signed up yet. */
export function account(code, { isNew = false } = {}) {
  const guide = GUIDES[code];
  const row = { user_id: USER, created_at: stamp, updated_at: stamp };
  const day = (n) => ({ ...row, id: uuid(n), guide_id: GUIDE, day_number: n, title: guide.days[n - 1], goals: n === 1 ? guide.goals : [],
    // The last line has a word that isn't in anyone's words.
    grammar_notes: n === 1 ? `${guide.notes}\n\n- 시장에서 **참외를** 샀어요.` : "", vocabulary: n === 1 ? ["가다", "보다", "학교", "챙기다", "짐"] : ["역"], notes_format: 2,
    practice: n === 1 ? guide.practice : [], day_type: n === 1 ? "study" : "review", minutes: 30 });
  const friend = (n, user_id, name, avatar, status, direction) => ({ id: uuid(20 + n), user_id, direction, status,
    username: name.toLowerCase(), name, avatar, level: "beginner", email: null, created_at: stamp });
  const player = (user_id, name, score) => ({ user_id, me: user_id === USER, host: user_id === MINJI, name, username: name.toLowerCase(),
    avatar: null, accepted: true, done: score !== null, score, correct: 0, total: 0 });
  const duel = (id, mine, theirs) => ({ id, kind: "duel", status: "active", sent: false, friend_id: MINJI, friend_username: "minji",
    friend_name: "Minji", friend_avatar: "Rocket", words: ["b-가다", "b-오다", "b-먹다"], start_day: null, end_day: null, my_score: mine,
    their_score: theirs, my_done: mine !== null, their_done: theirs !== null, my_correct: 0, my_total: 0, their_correct: 0, their_total: 0,
    created_at: stamp, settings: { v: 1, cards: 3 }, players: [player(MINJI, "Minji", theirs), player(USER, "Test Learner", mine)] });
  const progress = (word, streak, best) => ({ ...row, word_id: `b-${word}`, streak, best_streak: best, correct: best, wrong: 1, dont_know: 1,
    hints_used: 0, last_reviewed: stamp, first_reviewed: stamp });
  return {
    profiles: isNew ? [] : [{ ...row, name: "Test Learner", avatar: "Rocket", language: code, learning: "ko", display: "both", tour_done: true,
      deck_size: 5, flashcard_types: ["verb"], flashcard_forms: ["dictionary", "past", "present"], flashcard_hints: true }],
    public_profiles: isNew ? [] : [{ user_id: USER, username: "testlearner" }],
    custom_words: guide.words.map((w, i) => ({ ...row, id: uuid(10 + i), hangul: w.hangul, romanization: i ? "jim" : "chaenggida", meanings: w.meanings,
      pos: i ? "noun" : "verb", tenses: i ? null : { past: "챙겼어요", present: "챙겨요", future: "챙길 거예요" }, meaning_forms: w.forms ?? null,
      examples: [{ korean: i ? "짐이 무거워요." : "짐을 챙겼어요.", romanization: i ? "jimi mugeowoyo." : "jimeul chaenggyeosseoyo.", english: w.example }],
      level: "intermediate", source: "claude", guide_id: GUIDE, day_number: 1 })),
    // The last two have some of the longest meanings. Intermediate, so that Flashcards has Word Level and Forms, and a guide its forms.
    word_progress: [...knownWords(150), progress("먹다", 4, 6), progress("오다", 2, 3), progress("하다", 0, 2), progress("처음 뵙겠습니다", 1, 1), progress("떡볶이", 1, 1)],
    study_days: [{ ...row, day: today, quiz_answers: 1, quiz_correct: 1, flash_answers: 9, flash_correct: 7, dont_know: 1 }],
    study_guides: [{ ...row, id: GUIDE, title: guide.title, overview: guide.overview, start_date: today, total_days: 2, source_summary: "" }],
    guide_sessions: [day(1), day(2)],
    guide_tasks: guide.tasks.map((text, position) => ({ ...row, id: uuid(30 + position), session_id: uuid(1), guide_id: GUIDE, position, text, done: position === 0 })),
    user_notes: [{ ...row, id: uuid(40), guide_id: GUIDE, day_number: 1, section: "notes", body: guide.note }],
    saved_translations: [{ ...row, id: uuid(50), guide_id: GUIDE, day_number: 1, source: "버스 정류장이 어디에 있어요?", source_lang: "ko",
      translation: guide.saved, language: code }],
    connector_tokens: [], daily_quiz: [], daily_quiz_languages: [], practice_attempts: [],
    friends: [friend(1, MINJI, "Minji", "Rocket", "accepted", "outgoing"), friend(2, JIN, "Jin", "Chess", "accepted", "incoming"),
      friend(3, SORA, "Sora", "Coffee", "pending", "incoming")],
    challenges: [duel("d1", null, null), duel("d2", 2, 1)],
    stats: [{ friend_id: MINJI, duel_wins: 4, duel_losses: 2, duel_ties: 1, week_wins: 1, week_losses: 0, week_ties: 0 }],
  };
}

/** The same account on Pro, with a connector link, every kind of challenge, a request sent and someone blocked. */
function busyAccount(code) {
  const db = account(code);
  const day = (n) => dayOf(new Date(Date.now() + n * 86400000));
  const people = { [USER]: ["Test Learner", "testlearner", null], [MINJI]: ["Minji", "minji", "Rocket"], [JIN]: ["Jin", "jin", "Chess"] };
  const player = (user_id, rest) => ({ user_id, me: user_id === USER, host: false, name: people[user_id][0], username: people[user_id][1],
    avatar: people[user_id][2], accepted: true, done: false, score: null, correct: 0, total: 0, ...rest });
  const answers = (...given) => ["b-가다", "b-오다", "b-먹다"].map((word_id, i) => ({ word_id, answer: given[i] ?? "", correct: !!given[i] }));
  const own = ["가다", "오다", "먹다"].map((w) => filesOf(code)[1].words[w].meanings[0]);
  let n = 0;
  const row = (kind, status, players, more) => ({ id: `m${++n}`, kind, status, sent: players[0].me, friend_id: players.find((p) => !p.me).user_id,
    friend_username: null, friend_name: null, friend_avatar: null, words: kind === "duel" ? ["b-가다", "b-오다", "b-먹다"] : null, start_day: null, end_day: null,
    my_score: null, their_score: null, my_done: !!players.find((p) => p.me).done, their_done: false, my_correct: 0, my_total: 0, their_correct: 0,
    their_total: 0, created_at: new Date(Date.now() - n * 60000).toISOString(), settings: { v: 1, cards: 3, seconds: 20, hints: true, days: 7 }, players, ...more });
  const running = { start_day: day(-3), end_day: day(3) };
  return Object.assign(db, {
    plan: { plan: "pro", guide_limit: null, guides: 1, source: "stripe", status: "active", interval: "year",
      renews_at: `${day(200)}T12:00:00Z`, trial_end: null, cancel_at_period_end: false, trial_available: false },
    connector_tokens: [{ user_id: USER, token: "kt_e2etestkey" }],
    friends: [...db.friends, { ...db.friends[2], id: uuid(24), user_id: uuid(94), username: "haneul", name: "Haneul", direction: "outgoing" }],
    blocks: [{ user_id: uuid(95), username: "nari", name: "Nari Kim", avatar: "Astronaut", created_at: stamp }],
    challenges: [
      row("week", "active", [player(USER, { host: true, correct: 41, total: 50 }), player(MINJI, { correct: 30, total: 40 }), player(JIN)], running),
      row("duel", "active", [player(MINJI, { host: true, done: true, score: 2, answers: answers(own[0], own[1]) }),
        player(USER, { done: true, score: 2, answers: answers(own[0], null, own[2]) }), player(JIN, { done: true, score: 1, answers: answers(own[0]) })]),
      row("duel", "active", [player(JIN, { host: true }), player(USER)]),
      row("week", "pending", [player(JIN, { host: true }), player(USER, { accepted: false })]),
      row("duel", "active", [player(USER, { host: true, done: true, score: 3, answers: answers(...own) }), player(JIN), player(MINJI)]),
      row("week", "pending", [player(USER, { host: true }), player(JIN, { accepted: false }), player(MINJI, { accepted: false })]),
    ],
  });
}

const KEYS = { practice_attempts: ["session_id", "item_key"], public_profiles: ["user_id"], profiles: ["user_id"], word_progress: ["word_id"],
  study_days: ["day"], daily_quiz: ["day"] };

/** Answers the site's requests from `db` (a small part of what server.mjs has). What Translate asked for is in `asked`. */
export function standIn(db) {
  const asked = [];
  const answer = async (route) => {
    const request = route.request(), url = new URL(request.url()), method = request.method();
    const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
    const name = url.pathname.split("/").pop();
    if (url.pathname.startsWith("/auth/v1/")) return json({});
    if (url.pathname === "/functions/v1/translate") {
      const body = request.postDataJSON();
      asked.push(body);
      // Today's AI translations are used up: `usedUp` is the hours until there are more.
      if (db.usedUp) return json({ error: "limit", hoursLeft: db.usedUp }, 429);
      return json(db.translated?.(body) ?? { translation: "표를 어디에서 살 수 있어요?", korean: "표를 어디에서 살 수 있어요?" });
    }
    // Max: My Words into another language. It takes forever, or can't be done now.
    if (url.pathname === "/functions/v1/carry-words") return db.carry === "slow" ? new Promise(() => {}) : json({ error: "unavailable" }, 503);
    if (url.pathname.startsWith("/rest/v1/rpc/")) {
      const args = request.postDataJSON() ?? {};
      if (name === "submit_duel") {
        db.challenges = db.challenges.map((c) => c.id !== args.p_id ? c : { ...c, my_done: true, my_score: args.p_score,
          players: c.players.map((p) => p.me ? { ...p, done: true, score: args.p_score, answers: args.p_answers } : p) });
      }
      if (name === "report_user") db.friends = db.friends.filter((f) => f.user_id !== args.p_user);
      const answers = { my_friends: db.friends, my_challenges: db.challenges, friend_stats: db.stats, my_blocks: db.blocks ?? [],
        my_account_status: db.status ?? "active", username_available: true, record_daily_quiz: true, report_user: "reported",
        search_users: [["Minji", MINJI], ["Haneul", uuid(94)], ["Miso", uuid(96)]].map(([who, user_id]) =>
          ({ user_id, username: who.toLowerCase(), name: who, avatar: "Rocket", level: "intermediate" })),
        my_plan: db.plan ?? { plan: "free", guide_limit: 2, guides: db.study_guides.length, source: null, status: null, interval: null, renews_at: null,
          trial_end: null, cancel_at_period_end: false, trial_available: true } };
      return json(answers[name] ?? null);
    }
    const rows = db[name];
    if (!rows) return json({ message: `unknown table ${name}` }, 404);
    const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq.")).map(([k, v]) => [k, v.slice(3)]);
    const matches = (r) => filters.every(([k, v]) => String(r[k]) === v);
    if (method === "GET") return json(Number(url.searchParams.get("offset") ?? 0) ? [] : rows.filter(matches));
    if (method === "POST") {
      for (const item of [].concat(request.postDataJSON())) {
        const found = rows.find((r) => (KEYS[name] ?? ["id"]).every((k) => r[k] === item[k]));
        if (found) Object.assign(found, item); else rows.push({ ...item });
      }
      return route.fulfill({ status: 201, body: "" });
    }
    const changed = rows.filter(matches);
    if (method === "DELETE") db[name] = rows.filter((r) => !changed.includes(r));
    else changed.forEach((r) => Object.assign(r, request.postDataJSON()));
    if ((request.headers().prefer ?? "").includes("return=representation")) return json(changed);
    return route.fulfill({ status: 204, body: "" });
  };
  return { db, asked, answer };
}

// ---------------------------------------------------------------- the texts

/** The texts in a language, by their English: t("Hint {n}", { n: 1 }) is "Indizio 1". */
function textsIn(texts) {
  return (key, blanks = {}) => {
    const found = texts[key];
    if (found === undefined) throw new Error(`no text "${key}"`);
    const text = typeof found === "string" ? found : blanks.n === 1 ? found.one : found.other;
    return text.replace(/\{(\w+)\}/g, (_, name) => blanks[name]);
  };
}

/** The app's texts and the public pages'. */
const written = (code) => ({ ...JSON.parse(source(`src/site/texts/${code}.json`)), ...JSON.parse(source(`src/core/languages/${code}.json`)) });
const INTERFACE = Object.keys(written("it"));
/** A language's files: its texts, and its words' meanings and forms. English is in the code and words.json. */
const filesOf = (code) => [code === "en" ? Object.fromEntries(INTERFACE.map((key) => [key, key.split("|")[0]])) : written(code),
  code === "en" || code === "ko" ? { words: Object.fromEntries(BUILT_IN.map((w) => [w.hangul, { ...w, examples: w.examples.map((e) => e.english) }])),
    hints: Object.fromEntries(Object.entries(HINTS).map(([form, [meaning]]) => [form, meaning])) } : read(`../../../src/core/languages/${code}.words.json`)];

/** Finds English among texts: a whole text of the interface, with anything in its blanks, or a built-in word's meaning, example
 *  or hint. */
function englishFinder(texts, { words, hints }) {
  const own = new Set([...Object.values(texts).flatMap((v) => (typeof v === "string" ? [v] : [v.one, v.other])),
    ...Object.values(words).flatMap((w) => [...w.meanings, w.meanings.join(" / "), ...w.examples]), ...Object.values(hints)]);
  const plain = new Set([...BUILT_IN.flatMap((w) => [...w.meanings, w.meanings.join(" / "), ...w.examples.map((e) => e.english)]),
    ...Object.values(HINTS).map(([meaning]) => meaning)].filter((english) => !own.has(english))), patterns = [];
  for (const [key, value] of Object.entries(texts)) {
    const english = key.includes("|") ? key.slice(0, key.indexOf("|")) : key;
    if (value === english || own.has(english)) continue;
    if (!english.includes("{")) plain.add(english);
    else if (/[a-z]{3}/i.test(english.replace(/\{\w+\}/g, ""))) {
      patterns.push(new RegExp(`^${english.split(/\{\w+\}/).map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(".+")}$`));
    }
  }
  return (shown) => shown.filter((text) => plain.has(text) || patterns.some((p) => p.test(text)));
}

// ---------------------------------------------------------------- going through the site

/** What a visit works with: the language's texts and words, and a window of this size to look over, screen by screen. `learned`: the
 *  language they learn, when it isn't Korean. */
export function visiting(code, size, part = "", design = false, learned = null) {
  const { locale } = LANGUAGES[code], { width, height, phone = false, touch = phone } = SIZES[size];
  const [texts, theirs] = filesOf(code), { words } = theirs;
  const t = textsIn(texts), englishIn = code === "en" ? () => [] : englishFinder(texts, theirs);
  let shots = 0;

  /** A window of this size: signed out, or signed in to an account of its own. */
  const open = async (server, { signedIn = true, browserLocale = locale } = {}) => {
    const context = await browser.newContext({ viewport: { width, height }, locale: browserLocale, reducedMotion: "reduce", hasTouch: touch, isMobile: touch });
    context.setDefaultTimeout(15000);
    await context.addInitScript(fixChance, CHANCE);
    await context.route(SUPABASE, server.answer);
    await context.route(/_vercel/, (route) => route.abort());
    await context.route(AMPLITUDE, (route) => route.abort());
    // This Chrome has its own translator, but would wait for its languages to download.
    await context.addInitScript(() => { delete window.Translator; });
    // Once, as signing in does: the page may sign them out.
    if (signedIn) await context.addInitScript(([key, value]) => { if (!sessionStorage.getItem("signed in")) { sessionStorage.setItem("signed in", "yes"); localStorage.setItem(key, value); } }, [SESSION_KEY, JSON.stringify(session)]);
    // The page doesn't open in the one they'd be learning by itself.
    if (code === "ko" && browserLocale === locale) await context.addInitScript(() => localStorage.setItem("korimal.language", "ko"));
    const page = await context.newPage();
    page.on("pageerror", (e) => check(false, `${code} · ${size}: an error in the page: ${e.message}`));
    /** Looks a screen over: no English, everything fits, accessible. `whole`: its picture is of the whole page (which scrolls
     *  it, and that closes a word's pop-up). */
    const look = async (name, whole = true) => {
      await page.evaluate(() => document.fonts.ready);
      await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => {}))));
      if (!await page.evaluate(() => "axe" in window)) await page.addScriptTag({ content: AXE });
      const [shown, stray, layout, found, looks] = await Promise.all([page.evaluate(textsShown, learned), page.evaluate(strayTexts, [learned ?? "ko", code]), page.evaluate(layoutProblems, GUIDES[code].title),
        page.evaluate(async (options) => (await window.axe.run(document.querySelector(".duel-screen") ?? document, options)).violations.flatMap((v) => v.nodes.map((n) => ({ id: v.id, where: n.target.join(" "), floats: !!document.querySelector(n.target[0])?.closest(".tabs, .tour-card"),
          why: v.id === "color-contrast" ? ` ${n.any[0]?.message.replace("Element has insufficient color ", "").replace(/, font size.*/, ")")}` : "" }))),
        design ? DESIGN_RULES : { runOnly: RULES }), design ? page.evaluate(designProblems, touch) : []]);
      const access = [...found.filter((v) => !contrastOK(v)).map((v) => `${v.id}: ${v.where}${v.why}`), ...looks];
      const max = MAX_ON_SALE || server.db.plan?.max ? [] : shown.filter((text) => /\bMax\b/.test(text));
      const problems = [...englishIn(shown).map((text) => `English: “${text}”`), ...stray, ...max.map((text) => `Max isn't on sale: “${text}”`), ...layout, ...access];
      check(problems.length === 0, `${code} · ${size} · ${name}${problems.length ? `\n    ${problems.slice(0, 12).join("\n    ")}` : ""}`);
      if (process.env.SHOTS) {
        const path = `${PICTURES}/${code}-${size}-${part}${String(++shots).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png`;
        if (!whole || !process.env.KORIMAL_SHOTS) await page.screenshot({ path, fullPage: whole });
        else {
          // To compare (tests/compare.mjs): a window as tall as the page, from its top. A picture of the whole page squeezes the
          // window for a moment, and what a page does then differs from time to time.
          const tall = await page.evaluate(() => { scrollTo(0, 0); return document.documentElement.scrollHeight; });
          await page.setViewportSize({ width, height: Math.min(Math.max(tall, height), 8000) });
          await page.waitForTimeout(700);   // what flashes is over then
          await page.screenshot({ path });
          await page.setViewportSize({ width, height });
        }
      }
      return shown;
    };
    const button = (key, blanks) => page.getByRole("button", { name: t(key, blanks), exact: true });
    const tab = (key) => page.locator(".tabs").getByRole("button", { name: t(key), exact: true }).click();
    const heading = (key) => page.getByRole("heading", { name: t(key), exact: true });
    /** Scrolling closes a menu or a word's pop-up. The page hears of a scroll with its next frame, however busy the computer is. */
    const scrolled = () => page.evaluate(() => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); }));
    const toTop = async () => { await page.evaluate(() => scrollTo(0, 0)); await scrolled(); };
    const close = async () => {
      await page.mouse.move(0, 0);   // off Upgrade to Pro, which opens again under the pointer
      await page.keyboard.press("Escape");
      await page.locator(".sheet-backdrop, .upgrade-modal").waitFor({ state: "detached" });
      // On a computer Translate is a panel over the page, which Escape closes only from inside it.
      const panel = page.locator(".floating-panel");
      if (await panel.count()) await panel.getByRole("button", { name: t("Close"), exact: true }).click({ timeout: 2000 }).catch(() => {});
      await panel.waitFor({ state: "detached" });
    };
    /** Something in a ⋯ menu, which `menu` opens. A page that's still coming to rest closes it: then it's opened again. */
    const pick = async (menu, item) => {
      for (let more = 3; ; more--) {
        await toTop();
        await menu.click();
        try { return await page.getByRole("menuitem", { name: t(item), exact: true }).click({ timeout: 4000 }); } catch (error) { if (!more) throw error; }
      }
    };
    return { context, page, look, button, tab, heading, close, scrolled, toTop, pick };
  };

  /** Opens something, looks it over and closes it. */
  const peek = async (site, name, opener, ready) => {
    await opener.click();
    await ready.waitFor();
    await site.look(name);
    await site.close();
  };
  return { t, words, phone, touch, open, peek };
}

/** Everything a new account sees, from the sign-in page on. */
async function visit(code, size, design) {
  const { t, words, phone, touch, open, peek } = visiting(code, size, "", design), { ask } = LANGUAGES[code];

  // Signed out: the page opens in the browser's language (in Korean once it was picked: site.open).
  {
    const site = await open(standIn(account(code)), { signedIn: false });
    const { page, look, button } = site;
    /** Opens a page at its plain address, which goes on to the one in the browser's language. */
    const to = async (path) => {
      await page.goto(SITE + path).catch(() => {});   // the first address may be left before it has loaded
      await page.waitForFunction((lang) => document.documentElement.lang === lang && document.readyState === "complete", code);
    };
    await to("login");
    await button("Sign in with Apple").waitFor();
    const languages = page.locator(".site-bar > .language-list");
    check(await languages.locator("a[aria-current]").getAttribute("data-language") === code && (await languages.locator("summary").getAttribute("aria-label")).startsWith(t("Your Language")) && await page.evaluate(() => document.documentElement.lang) === code,
      `${code} · ${size}: the sign-in page opens in the browser's language`);
    check((await languages.locator('a[data-language="ko"]').textContent()).trim() === "한국어" && await languages.locator("a").count() === 6, `${code} · ${size}: every language can be picked`);
    await look("Sign-In");
    // The pages about Korimal, where there are any in the language (Korean has only the ones above and below).
    for (const [name, path] of SAMPLES.includes(code) ? [["Home", ""], ["Sample guide", "sample-guide"], ["Pricing", "pricing"], ["Questions", "faq"], ["Campaign page", "start"], ["Contact", "contact"]] : []) {
      await to(path);
      if (path === "sample-guide") await page.locator("[data-live] .day-card").waitFor();
      await look(name);
      if (path !== "faq") continue;
      await page.evaluate(() => document.querySelectorAll("details.question").forEach((d) => { d.open = true; }));
      await look("Questions, open");
    }
    // On the last of those: the campaign page has no menu.
    if (phone) {
      await page.getByRole("banner").getByLabel(t("Menu"), { exact: true }).click();
      await look("The menu", false);
    }
    for (const [name, path] of [["Privacy Policy", "privacy"], ["Delete Account page", "delete-account"]]) {
      await to(path);
      if (path === "delete-account") await page.locator("[data-live]").waitFor();
      await look(name);
      check(await page.getByText(t("This page is only in English."), { exact: true }).count() === (path === "privacy" && code !== "en" ? 1 : 0),
        `${code} · ${size}: ${name} ${path === "privacy" && code !== "en" ? "says it's only in English" : "is in the language"}`);
    }
    await site.context.close();
  }

  // The phone signs up; the laptop is a signed-in account on a browser in English, which takes the account's language.
  const server = standIn(account(code, { isNew: phone }));
  const { db, asked } = server;
  const site = await open(server, phone ? {} : { browserLocale: "en-US" });
  const { page, look, button, tab, heading, close, scrolled, pick } = site;
  await page.goto(SITE);
  if (phone) {
    await heading("Welcome to Korimal").waitFor();
    check(await page.getByRole("combobox", { name: t("Your Language"), exact: true }).inputValue() === code
      && await page.getByRole("combobox", { name: t("Language to Learn"), exact: true }).isDisabled() === !LEARNING[1],
      `${code}: sign-up starts with Your Language filled in${LEARNING[1] ? "" : ", and Language to Learn locked"}`);
    await look("Sign-Up 1 Languages");
  }
  // While Korean is the only one to learn, sign-up doesn't go on in Korean. (The closed version of the site.)
  const waits = phone && code === "ko" && !LEARNING[1];
  if (waits) {
    await page.getByText(t("Pick two different languages."), { exact: true }).waitFor();
    check(await button("Continue").isDisabled(), `${code}: sign-up waits for two different languages`);
    Object.assign(db, account(code), { profiles: [{ ...account(code).profiles[0] }] });
    await page.reload();
  }
  if (phone && !waits) {
    const next = button("Continue");
    await next.click();
    await page.getByRole("textbox").fill("Test Learner");
    await look("Sign-Up 2 Name");
    await next.click();
    await page.getByText(t("Available"), { exact: true }).waitFor();
    await look("Sign-Up 3 Username");
    await next.click();
    await heading("Choose a Picture").waitFor();
    await look("Sign-Up 4 Picture");
    await button("Start Learning").click();
    for (const stop of ["Today", "Flashcards", "Guides", "Stats"]) {
      const card = page.getByRole("dialog", { name: t("Tour: {title}", { title: t(stop) }) });
      await card.waitFor();
      await look(`Tour ${stop}`);
      await card.getByRole("button", { name: t(stop === "Stats" ? "Done" : "Next"), exact: true }).click();
    }
    // Someone who speaks Korean gets another one to learn, once there is one.
    const learns = code === "ko" && LEARNING[1] ? "en" : "ko";
    check(db.profiles[0].language === code && db.profiles[0].learning === learns, `${code}: sign-up saves both languages`);
    Object.assign(db.profiles[0], { learning: "ko", deck_size: 5, flashcard_types: ["verb"], flashcard_forms: ["dictionary", "past", "present"] });
    await page.reload();
  }
  await page.getByRole("heading", { name: t("Welcome Back, {name}", { name: "Test" }), exact: true }).waitFor();
  check(await page.evaluate(() => document.documentElement.lang) === code, `${code} · ${size}: the site is in the account's language`);

  // Today: a wrong answer opens a hint, the right one is in their own language.
  const bare = (meaning) => meaning.split(" / ")[0].replace(/\s*[(（][^()（）]*[)）]$/, "");
  const asks = page.getByRole("textbox", { name: t("Meaning in English|own"), exact: true });
  await asks.waitFor();
  await look("Today");
  const word = await page.locator(".wotd .headline-hangul").innerText();
  await asks.fill("zzz");
  await button("Check answer").click();
  await page.getByText(t("Not quite. {n} tries left.", { n: 2 }), { exact: true }).waitFor();
  await look("Today, a wrong answer");
  await asks.fill(bare(words[word].meanings[0]));
  await button("Check answer").click();
  await page.locator(".quiz-result").waitFor();
  check(await page.locator(".quiz-result.right").count() === 1, `${code} · ${size}: “${bare(words[word].meanings[0])}” is right for ${word}`);
  await look("Today, the right answer");
  await peek(site, "Usage and Tenses", button("Usage and Tenses"), page.getByRole("dialog"));

  // Flashcards: every form answered in their own language, one wrong and one not known.
  await tab("Flashcards");
  await heading("Flashcards").waitFor();
  await look("Flashcards");
  await button("Start").click();
  const card = page.locator(".flashcard");
  for (let n = 1; n <= 5; n++) {
    await page.getByRole("heading", { name: `${n} / 5`, exact: true }).waitFor();
    const shown = await card.locator(".headline-hangul").innerText();
    const tag = await card.locator(".form-tag").count() ? await card.locator(".form-tag").innerText() : "";
    const form = tag === t("Past").toUpperCase() ? "past" : tag ? "present" : "dictionary";
    const found = BUILT_IN.filter((w) => w.pos === "verb" && (form === "dictionary" ? w.hangul : w.tenses[form]) === shown);
    const answers = found.map((w) => (form === "dictionary" ? words[w.hangul].meanings : words[w.hangul].forms?.[form] ?? [])[0]).filter(Boolean).map(bare);
    if (n === 1) {
      await look("Flashcard");
      await button("Show Hint").click();
      await look("Flashcard, its hint");
      if (!touch) await peek(site, "Keyboard Shortcuts", button("Keyboard Shortcuts"), page.getByRole("dialog"));
    }
    // Two verbs can share a form (들었어요): then either one's answer could be the card's. (English works its forms out in the app.)
    const gaveUp = n === 5 || answers.length !== 1;
    if (gaveUp) await button("I don't know").click();
    else {
      await card.locator("input").fill(n === 4 ? "zzz" : answers[0]);
      await button("Submit answer").click();
      if (n < 4) check(await card.getByText(t("Correct!"), { exact: true }).count() === 1, `${code} · ${size}: “${answers[0]}” is right for ${shown} (${form})`);
    }
    if (n === 1 || n > 3) await look(`Flashcard, ${gaveUp ? "not known" : n === 4 ? "wrong" : "right"}`);
    await button(n === 5 ? "Finish round" : "Next card").click();
  }
  await button("New Round").waitFor();
  await look("Round Complete");
  await button("New Round").click();
  await page.locator(".round-buttons.quick").waitFor();
  await look("Quick Round");

  // My Words.
  await page.locator(".nav-row").click();
  await button("Select Words").waitFor();
  await look("My Words");
  await peek(site, "How to Add Words", button("How to Add Words"), page.getByRole("dialog"));
  await button("Select Words").click();
  await look("My Words, select");
  await button("Select All").click();
  await look("My Words, selecting");
  await button("Done Selecting").click();

  // Guides: the list, a new one, a guide's day, its Practice, notes and Translate.
  await tab("Guides");
  await heading("Study Guides").waitFor();
  await look("Guides");
  await peek(site, "Create Guide", button("Create Guide"), page.getByRole("dialog"));
  await page.locator(".guide-card").click();
  await page.locator(".day-card").waitFor();
  for (const key of ["Overview", "Notes", "Practice · {n}", "Vocabulary · {n}"]) {
    const part = page.getByRole("button", { name: t(key, { n: key.startsWith("Practice") ? 4 : 5 }) }).first();
    if (await part.getAttribute("aria-expanded") === "false") await part.click();
  }
  await look("A guide");
  const wrong = page.locator(".practice-row.choice").getByRole("button", { name: "를", exact: true });
  await button("Hint").click();
  await wrong.click();
  const tiles = page.locator(".practice-row.tiles");
  for (const tile of ["바다를", "주말에"]) await tiles.getByRole("button", { name: tile, exact: true }).click();
  await tiles.getByRole("button", { name: t("Check"), exact: true }).click();
  await button("Tap to Show Answer").click();
  await button("Got It").click();
  await button("Sample Answer").click();
  await look("A guide, Practice answered");
  // A purple form in the notes: what it means, in their own language.
  const purple = page.locator(".note-key", { hasText: "학교에" }).first();
  await purple.scrollIntoViewIfNeeded();
  await scrolled();
  await purple.click();
  const means = await page.locator("#gloss-tip").innerText();
  await look("A word's meaning", false);
  check(means.includes(words["학교"].meanings[0]), `${code} · ${size}: 학교에 means “${words["학교"].meanings[0]}”`);
  await page.keyboard.press("Escape");
  await page.locator("#gloss-tip").waitFor({ state: "detached" });
  // One that isn't in their words, once today's AI translations are used up: it says when there are more.
  const usedUp = t("You've used up today's AI translations. You'll get more in {n} hours.", { n: 5 });
  db.usedUp = 5;
  const unknown = page.locator(".note-key", { hasText: "참외를" }).first();
  await unknown.scrollIntoViewIfNeeded();
  await scrolled();
  await unknown.click();
  await page.locator("#gloss-tip .gloss-translate").click();
  await page.locator("#gloss-tip").getByText(usedUp, { exact: true }).waitFor();
  await look("A word's meaning, used up for today", false);
  await page.keyboard.press("Escape");
  await page.locator("#gloss-tip").waitFor({ state: "detached" });
  db.usedUp = null;
  asked.length = 0;
  // Translate sends their language along, and knows their words.
  const floats = await button("Open Translate").isVisible();
  check(floats || !phone, `${code} · ${size}: Translate opens from its button${phone ? "" : ", or is beside the guide"}`);
  if (floats) await button("Open Translate").click();
  const box = page.locator(".translate-card textarea"), go = page.locator(".translate-card").getByRole("button", { name: t("Translate"), exact: true });
  await box.fill(ask);
  await go.click();
  await page.locator(".translate-card .translate-out").waitFor();
  check(asked.length === 1 && asked[0].from === "en" && asked[0].language === code && asked[0].text === ask,
    `${code} · ${size}: Translate says which language it's from (${JSON.stringify(asked)})`);
  await look("Translate");
  // Not for a Korean speaker, who doesn't learn Korean (what they learn is in learning-*.mjs).
  if (code !== "ko") {
    await box.fill("갔어요");
    await go.click();
    const known = page.locator(".translate-known .translate-text");
    await known.waitFor();
    check(asked.length === 1 && (await known.innerText()).includes(words["가다"].meanings[0]), `${code} · ${size}: 갔어요 is from “${words["가다"].meanings[0]}” without asking`);
    await look("Translate, from your words");
  }
  db.usedUp = 5;
  await box.fill("참외 주스");
  await go.click();
  await page.locator(".translate-card").getByText(usedUp, { exact: true }).waitFor();
  await look("Translate, used up for today");
  db.usedUp = null;
  if (floats) await close();
  await page.locator(".fab").last().click();
  await page.locator(".notes-list").waitFor();
  await look("Notes");
  await button("Add Note").click();
  await page.locator(".note-rich").waitFor();
  await look("New Note");
  await page.keyboard.press("Escape");
  await pick(button("Guide Options"), "Edit Guide");
  await page.getByRole("dialog", { name: t("Edit Guide"), exact: true }).waitFor();
  await look("Edit Guide");
  await close();
  await button("Back to Study Guides").click();
  await page.locator(".nav-row").click();
  await page.locator(".notebook-item").waitFor();
  await look("My Notes");
  await page.getByRole("radio", { name: t("Translations"), exact: true }).click();
  await look("My Notes, translations");

  await tab("Stats");
  await heading("Stats").waitFor();
  await look("Stats");

  // Profile: About, a friend, and every sheet.
  await page.locator(".tabs .profile-tab").click();
  await page.locator(".profile-name").waitFor();
  await look("Profile");
  await peek(site, "Edit Profile", button("Edit Profile"), page.getByRole("dialog"));
  await peek(site, "Feedback", button("Feedback"), page.getByRole("dialog"));
  await peek(site, "Challenge Friends", button("Challenge Friends"), page.getByRole("dialog"));
  await peek(site, "Friend Requests", button("Friend Requests, {n} new", { n: 1 }), page.getByRole("dialog"));
  await peek(site, "Add Friend", button("Add Friend"), page.getByRole("dialog"));
  await peek(site, "Upgrade to Pro", page.locator(".upgrade-button:visible"), page.locator(".upgrade-modal"));
  await button("Sign Out").click();
  await look("Sign Out");
  await page.getByRole("alertdialog").getByRole("button", { name: t("Cancel"), exact: true }).click();
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  await page.locator(".friend-stats").waitFor();
  await look("A friend");
  await page.locator(".page-header .round-button").first().click();

  // Settings: the language changes in place, and is saved to the account.
  await page.getByRole("radio", { name: t("Settings"), exact: true }).click();
  const language = page.locator(".language-row select").first();
  await language.waitFor();
  await look("Settings");
  if (MAX_ON_SALE) await peek(site, "Upgrade to Max", page.locator(".learn-several .upgrade-button"), page.locator(".upgrade-modal"));
  await button("Delete Account").click();
  await page.getByRole("dialog").waitFor();
  await look("Delete Account");
  await close();
  const other = code === "en" ? "it" : "en";
  const save = page.locator(".language-switch button");
  if (code !== "ko") {
    await language.selectOption("ko");
    await page.getByText(t("Pick two different languages."), { exact: true }).waitFor();
    check(await save.isDisabled(), `${code} · ${size}: Korean can be picked, but not saved beside itself`);
    await look("Settings, twice the same");
  }
  await language.selectOption(other);
  await save.click();
  await page.getByText(textsIn(filesOf(other)[0])("Language to Learn"), { exact: true }).waitFor();
  await page.waitForFunction((lang) => document.documentElement.lang === lang, other);
  await page.waitForTimeout(300);
  check(db.profiles[0].language === other, `${code} · ${size}: changing Your Language changes the page in place and saves it`);
  if (code !== "ko") {
    await language.selectOption(code);
    await save.click();
    await page.getByText(t("Language to Learn"), { exact: true }).waitFor();
  }
  await site.context.close();
}

/** The screens the first visit doesn't have: Pro, the connector link, challenges and friends from every side, a word's own quiz,
 *  Past Form cards; then a free account at its limits, one with nothing yet, and a suspended one. */
async function visitMore(code, size, design) {
  const { t, phone, open, peek } = visiting(code, size, "m", design);
  const server = standIn(busyAccount(code)), { db } = server;
  const site = await open(server);
  const { page, look, button, tab, heading, close, toTop, pick } = site;
  const dialog = page.getByRole("dialog"), question = page.getByRole("alertdialog");
  const answerWith = (key, blanks) => question.getByRole("button", { name: t(key, blanks), exact: true }).click();
  const about = () => page.getByRole("radio", { name: t("About"), exact: true }).click();
  const settings = () => page.getByRole("radio", { name: t("Settings"), exact: true }).click();
  const back = () => page.locator(".page-header .round-button").first().click();
  const friend = async (name) => {
    await page.locator(`.friends-scroll .friend[aria-label^="${name}"]`).click();
    await page.locator(".friend-stats").waitFor();
  };

  // Max first, then the same on Pro.
  for (const plan of ["Max", "Pro"]) {
    db.plan.max = plan === "Max";
    await page.goto(`${SITE}?checkout=success${db.plan.max ? "&plan=max" : ""}#profile`);
    await dialog.getByText(t("{plan} works in every Korimal app. Manage or cancel it anytime in Profile.", { plan }), { exact: true }).waitFor();
    await look(`Welcome to ${plan}`);
    await dialog.getByRole("button", { name: t("Done"), exact: true }).click();
    await look(`Profile, ${plan}`);
    // The badge lists all the account has: on Max, Pro's lines too.
    await peek(site, `Badge, ${plan}`, page.locator(phone ? ".plan-card .pro-badge" : ".tabs .pro-badge"), page.locator(".upgrade-modal"));
    await settings();
    await button("Turn Off Connector").waitFor();
    await look(`Settings, ${plan}`);
    await page.locator(".subscription-buttons").getByRole("button", { name: t("Cancel"), exact: true }).click();
    await question.waitFor();
    await look(`Cancel ${plan}`);
    await answerWith("Keep {plan}", { plan });
    await peek(site, `Delete Account, ${plan}`, button("Delete Account"), dialog);
  }
  await button("Turn Off Connector").click();
  await question.waitFor();
  await look("Turn Off the Connector");
  await answerWith("Cancel");
  await peek(site, "Blocked", page.locator(".plain-row"), dialog);

  // Friends: requests both ways, searching, then Minji's page.
  await about();
  await button("Friend Requests, {n} new", { n: 1 }).click();
  await look("Friend Requests, both ways");
  await page.locator(".request-open").first().click();
  await heading("Incoming Friend Request").waitFor();
  await look("A request");
  await back();
  await button("Add Friend").click();
  await dialog.getByRole("textbox").fill("mi");
  await dialog.locator(".search-result").first().waitFor();
  await look("Add Friend, found");
  await close();
  await friend("Minji");
  await look("Minji, challenges");
  await page.locator(".challenge-open").first().click();
  await heading("Duel Review").waitFor();
  await look("Duel Review");
  await back();
  await button("Challenge Friend").click();
  await look("Challenge Friend");
  await peek(site, "Challenge Settings", button("Challenge Settings"), dialog);
  await button("Add Friends").click();
  await dialog.locator(".friend").first().click();
  await look("Add Friends");
  await dialog.getByRole("button", { name: t("Done"), exact: true }).click();
  await look("Challenge Friend, two of them");
  await page.keyboard.press("Escape");
  for (const [item, title] of [["Remove Friend", "Remove {name}?"], ["Block", "Block {name}?"], ["Report", "Report {name}?"]]) {
    if (item === "Report") {
      await toTop();
      await button("{name} Options", { name: "Minji" }).click();
      await look("A friend's menu", false);
      await page.keyboard.press("Escape");
    }
    await pick(button("{name} Options", { name: "Minji" }), item);
    await question.getByRole("heading", { name: t(title, { name: "Minji" }), exact: true }).waitFor();
    await look(item);
    if (item !== "Report") await answerWith("Cancel");
  }
  await question.locator(".report-reasons button").first().click();
  await question.getByRole("heading", { name: t("Thanks"), exact: true }).waitFor();
  await look("Reported");
  await answerWith("Done");
  await friend("Jin");
  await look("Jin, challenges");
  await button("Cancel Duel").first().click();
  await question.waitFor();
  await look("Cancel the Duel");
  await answerWith("Keep");
  await button("Play Duel").click();
  await button("I don't know").waitFor();
  await look("A duel's card");
  await back();
  await question.waitFor();
  await look("Leave the Duel");
  await page.keyboard.press("Escape");
  for (let n = 1; n <= 3; n++) {
    await button("I don't know").click();
    await button(n === 3 ? "Finish round" : "Next card").click();
  }
  await page.getByText(t("Your score is in. You'll see who won once {name} plays.", { name: "Jin" }), { exact: true }).waitFor();
  await look("A duel, done");
  check(await button("Repeat Round").count() === 0 && !await page.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith("korimal.lastRound."))),
    `${code} · ${size}: a duel is played once: it can't be repeated, now or from Flashcards`);
  await back();

  // A guide's word opens its own quiz; Past Form cards; Today out of tries.
  await tab("Guides");
  await page.locator(".guide-card").click();
  await page.locator(".day-card").waitFor();
  const vocabulary = page.getByRole("button", { name: t("Vocabulary · {n}", { n: 5 }) }).first();
  if (await vocabulary.getAttribute("aria-expanded") === "false") await vocabulary.click();
  await page.locator(".word-row").first().click();
  await dialog.waitFor();
  await look("A word");
  await close();
  await button("Past Form").click();
  await button("Submit answer").waitFor();
  await look("Past Form");
  await page.locator(".flashcard input").fill("zzz");
  await button("Submit answer").click();
  await look("Past Form, wrong");
  await back();
  await tab("Today");
  const asks = page.getByRole("textbox", { name: t("Meaning in English|own"), exact: true });
  for (let n = 1; n <= 3; n++) { await asks.fill("zzz"); await button("Check answer").click(); }
  await page.locator(".quiz-result").waitFor();
  await look("Today, out of tries");

  // A free account that's full: 2 guides, 50 words.
  db.plan = null;
  db.study_guides.push({ ...db.study_guides[0], id: uuid(97), start_date: dayOf(new Date(Date.now() + 86400000)) });
  db.custom_words = Array.from({ length: 50 }, (_, i) => ({ ...db.custom_words[i % 2], id: uuid(100 + i) }));
  await page.reload();
  await tab("Guides");
  await page.locator(".guide-limit").waitFor();
  await look("Guides, full");
  await tab("Flashcards");
  await page.locator(".nav-row").click();
  await page.locator(".guide-limit").waitFor();
  await look("My Words, full");

  // Nothing yet.
  for (const table of ["custom_words", "word_progress", "study_days", "study_guides", "guide_sessions", "guide_tasks", "user_notes",
    "saved_translations", "friends", "challenges", "connector_tokens"]) db[table] = [];
  await page.reload();
  await tab("Today");
  await asks.or(page.locator(".quiz-result")).first().waitFor();
  await look("Today, no guide");
  await tab("Flashcards");
  await page.getByRole("radio", { name: t("My Words|a choice"), exact: true }).click();
  await look("Flashcards, no words");
  await page.locator(".nav-row").click();
  await look("My Words, none");
  await tab("Guides");
  await heading("Study Guides").waitFor();
  await look("Guides, none");
  await page.locator(".nav-row").click();
  await look("My Notes, none");
  await tab("Stats");
  await look("Stats, none");
  await page.locator(".tabs .profile-tab").click();
  await page.locator(".profile-name").waitFor();
  await look("Profile, no friends");

  // Suspended: signed out, and the sign-in page says why.
  db.status = "suspended";
  await page.reload();
  await button("Sign in with Apple").waitFor();
  await look("Suspended");
  await site.context.close();
}

/** Someone whose browser is in English picks a language on the sign-in page: the page's address says it, and the account they
 *  sign in to takes it. Not Korean, though, when the account learns it: that one stays as it was. */
async function picking(code) {
  const t = textsIn(filesOf(code)[0]);
  const server = standIn(account(code));
  server.db.profiles[0].language = "en";
  const context = await browser.newContext({ viewport: SIZES.laptop, locale: "en-US" });
  await context.route(SUPABASE, server.answer);
  await context.route(AMPLITUDE, (route) => route.abort());
  const page = await context.newPage();
  await page.goto(`${SITE}login`);
  await page.locator(".site-bar > .language-list summary").click();
  await page.locator(`.site-bar > .language-list a[data-language="${code}"]`).click();
  await page.getByRole("button", { name: t("Sign in with Google"), exact: true }).waitFor();
  await page.reload();
  await page.getByRole("button", { name: t("Sign in with Google"), exact: true }).waitFor();
  await page.evaluate(([key, value]) => localStorage.setItem(key, value), [SESSION_KEY, JSON.stringify(session)]);
  await page.reload();
  const learned = code === "ko", greeting = "Welcome Back, {name}";
  await page.getByRole("heading", { name: learned ? "Welcome Back, Test" : t(greeting, { name: "Test" }), exact: true }).waitFor();
  await page.waitForTimeout(500);
  check(server.db.profiles[0].language === (learned ? "en" : code),
    `${code}: a language picked on the sign-in page stays${learned ? ", but not for an account that learns it" : ", and the account takes it"}`);
  await context.close();
}

/** Changing the language to learn, once there's a second one: the question on Free and Pro, the lock after a change, and My
 *  Words on Max while they carry over, when they can't, and once they have. */
async function visitChange(code, size) {
  const { t, open } = visiting(code, size, "c"), other = otherOf(code);
  const server = standIn(account(code)), { db } = server, free = db.custom_words[0];
  db.custom_words.push({ ...free, id: uuid(12), hangul: "도서관", romanization: "doseogwan", pos: "noun", tenses: null, source: "manual", guide_id: null, day_number: null });
  db.custom_words.forEach((w, i) => Object.assign(w, { shared_id: uuid(70 + i), learning: "ko" }));
  const site = await open(server);
  const { page, look, button } = site, question = page.getByRole("alertdialog");
  const learning = page.locator(".language-row select").nth(1);
  const settings = async () => {
    await page.goto(`${SITE}#profile`);
    await page.reload();
    await page.getByRole("radio", { name: t("Settings"), exact: true }).click();
    await page.locator(".language-row select").first().waitFor();
  };
  /** `both`: Your Language too, as someone who speaks the other one has to. */
  const ask = async (name, both = code === other) => {
    await settings();
    if (both) await page.locator(".language-row select").first().selectOption(code === "en" ? "it" : "en");
    await learning.selectOption(other);
    await page.locator(".language-switch button").click();
    await question.waitFor();
    await look(name);
    await question.getByRole("button", { name: t("Cancel"), exact: true }).click();
  };
  await ask("Change Language, Free");
  await ask("Change Your Languages, Free", true);
  db.plan = { ...busyAccount(code).plan, words_to_carry: 0 };
  await ask("Change Language, Pro");
  db.study_guides = [];
  await ask("Change Language, no guides");
  db.profiles[0].learning_changed_at = stamp;
  await settings();
  await page.waitForFunction(() => document.querySelectorAll(".language-row select")[1]?.disabled);
  await look("Settings, changed lately");

  const toWords = async () => {
    await page.goto(`${SITE}#flashcards`);
    await page.reload();
    await page.locator(".nav-row").click();
  };
  Object.assign(db.plan, { max: true, words_to_carry: 34 });
  db.profiles[0].learning = other;
  db.carry = "slow";
  await toWords();
  await page.locator(".carrying").waitFor();
  await look("My Words, translating");
  db.carry = "down";
  await toWords();
  await page.getByText(t("{n} words are still to be translated to {language}. Korimal tries again later.", { n: 34, language: learningName(code, t) }), { exact: true }).waitFor();
  await look("My Words, still to translate");
  db.plan.words_to_carry = 0;
  db.custom_words.push(...db.custom_words.map((w, i) => ({ ...w, id: uuid(80 + i), learning: other, source: "translated", romanization: "", tenses: null,
    hangul: ["preparar", "equipaje", "biblioteca"][i], examples: [] })));
  await toWords();
  await page.locator(".word-row").nth(2).waitFor();
  await page.locator(".word-row", { hasText: "biblioteca" }).click();
  await page.getByRole("dialog").getByText(t("Translated from {word}, {language}", { word: "도서관", language: code === "en" ? "Korean" : t("Korean").toLowerCase() })).waitFor();
  await look("A translated word");
  await site.close();
  await button("Delete {word}", { word: "biblioteca" }).click();
  await question.getByText(t("It stays in your other languages."), { exact: false }).waitFor();
  await look("Delete a translated word");
  await question.getByRole("button", { name: t("Cancel"), exact: true }).click();
  await button("Select Words").click();
  await button("Select All").click();
  await page.locator(".selection-bar button").click();
  await question.getByText(t("They stay in your other languages."), { exact: false }).waitFor();
  await look("Delete translated words");
  await site.context.close();
}
/** Another language to learn than Korean: Spanish, or Italian for someone who speaks it. */
const otherOf = (code) => (code === "es" ? "it" : "es");
/** What it's called in the middle of a sentence. */
const learningName = (code, t) => { const [, name] = LEARNING.find(([language]) => language === otherOf(code)); return code === "en" ? name : t(name).toLowerCase(); };

/** Each goes through dozens of screens, beside several others: on a busy computer that takes a while. */
export const LONG = { timeout: 300_000 };

/** The tests of a language, all at the same time: each has an account and a server of its own. */
export function everyScreen(code) {
  if (process.env.SHOTS) mkdirSync(PICTURES, { recursive: true });
  describe(`Every screen, ${code}`, { concurrency: true }, () => {
    for (const size of sizesOf(code)) {
      sharedTest(`${code} · ${size}: from signing in to every screen`, LONG, () => visit(code, size));
      sharedTest(`${code} · ${size}: Pro, friends and challenges from every side`, LONG, () => visitMore(code, size));
      sharedTest(`${code} · ${size}: changing the language to learn`, LONG, () => visitChange(code, size));
    }
    // English is what the browser starts in.
    if (code !== "en") sharedTest(`${code}: picking it on the sign-in page`, () => picking(code));
  });
}

/** The same screens for the ui suite: whether they follow the design guide, on these sizes. */
export function everyDesign(sizes) {
  if (process.env.SHOTS) mkdirSync(PICTURES, { recursive: true });
  describe("The look of every screen", { concurrency: true }, () => {
    for (const [size, code = "en"] of sizes) {
      sharedTest(`${size}: from signing in to every screen`, LONG, () => visit(code, size, true));
      sharedTest(`${size}: Pro, friends and challenges from every side`, LONG, () => visitMore(code, size, true));
    }
  });
}
