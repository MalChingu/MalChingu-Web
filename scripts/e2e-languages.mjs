// The built site in every language, on the smallest phone, an S24 and a laptop (English only on the phones: e2e.mjs has it on
// wide screens): signing in and up, every screen, typed answers, Translate, and changing the language. Each screen is checked
// for English left over, for anything too wide, cut off or squeezed, and for accessibility (axe-core; the colours are e2e.mjs's
// to check).
//
//   npm run build && npm run e2e:languages     every language, side by side
//   npm run e2e:languages -- it ja             only these
//   SHOTS=1 npm run e2e:languages              also a picture of each screen, in screenshots/languages
//
// As in e2e.mjs, Supabase is a stand-in, so it needs no account and touches no real data. It serves the build on a port of
// its own, so the two can run at the same time. The site's font is loaded from Google Fonts as usual: without it, texts are
// measured in another one.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { servePreview } from "./preview-server.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));

const PORT = 4174;
const SITE = `http://localhost:${PORT}/`;
const SUPABASE = "https://nxlsnpzfbazwlccxtwpt.supabase.co/**";
const SESSION_KEY = "sb-nxlsnpzfbazwlccxtwpt-auth-token";
/** Each language: the locale of a browser in it, and something to translate into Korean. */
const LANGUAGES = {
  en: { locale: "en-US", ask: "Where can I buy a ticket?" },
  it: { locale: "it-IT", ask: "Dove posso comprare un biglietto?" },
  es: { locale: "es-MX", ask: "¿Dónde puedo comprar un boleto?" },
  "zh-Hans": { locale: "zh-CN", ask: "在哪里可以买票？" },
  ja: { locale: "ja-JP", ask: "切符はどこで買えますか？" },
  // Nobody has it while it's the only one to learn: this looks over its texts, with the words' meanings in English.
  ko: { locale: "ko-KR", ask: "Where can I buy a ticket?" },
};
const SIZES = { small: { width: 320, height: 640 }, s24: { width: 360, height: 780 }, laptop: { width: 1280, height: 860 } };
const sizesOf = (code) => Object.keys(SIZES).filter((size) => code !== "en" || size !== "laptop");
const BUILT_IN = read("../src/core/words.json"), HINTS = read("../src/core/hintWords.json");
const GUIDES = read("./fixtures/guide-languages.json");
/** Whether Korimal Max is on sale (src/lib/features.ts). Until then no screen says Max, but for an account that has it. */
const MAX_ON_SALE = /^export const MAX_ON_SALE = true;/m.test(readFileSync(new URL("../src/lib/features.ts", import.meta.url), "utf8"));
/** The languages to learn, [code, name] each (src/lib/language.ts). With a second one, changing to it is looked over too. */
const LEARNING = [...readFileSync(new URL("../src/lib/language.ts", import.meta.url), "utf8").matchAll(/\{ code: "([\w-]+)", name: msg\("(\w+)"\) \}/g)]
  .map(([, code, name]) => [code, name]);

let passed = 0, failed = 0;
const check = (ok, message) => {
  if (ok) passed++; else failed++;
  console.log(`${ok ? "✔" : "✘"} ${message}`);
};

// ---------------------------------------------------------------- the stand-in for Supabase

const USER = "44444444-4444-4444-8444-444444444444";
const [MINJI, JIN, SORA] = ["1", "2", "3"].map((n) => `99999999-9999-4999-8999-99999999999${n}`);
const GUIDE = "55555555-5555-4555-8555-555555555555";
const uuid = (n) => `66666666-6666-4666-8666-${String(n).padStart(12, "0")}`;
const stamp = new Date().toISOString();
const dayString = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const today = dayString(new Date());

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const expires = Math.floor(Date.now() / 1000) + 3600;
const session = {
  access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: expires, email: "test@example.invalid" })}.sig`,
  refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: expires,
  user: { id: USER, aud: "authenticated", role: "authenticated", email: "test@example.invalid", app_metadata: {}, user_metadata: {}, created_at: stamp },
};

/** One account's data: a guide with notes and practice, two words, a note, a saved translation, two friends with a duel
 *  to play and one that's over, and a request. `isNew`: an account that hasn't signed up yet. */
function account(code, { isNew = false } = {}) {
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
    // The last two have some of the longest meanings.
    word_progress: [progress("먹다", 4, 6), progress("오다", 2, 3), progress("하다", 0, 2), progress("처음 뵙겠습니다", 1, 1), progress("떡볶이", 1, 1)],
    study_days: [{ ...row, day: today, quiz_answers: 1, quiz_correct: 1, flash_answers: 9, flash_correct: 7, dont_know: 1 }],
    study_guides: [{ ...row, id: GUIDE, title: guide.title, overview: guide.overview, start_date: today, total_days: 2, source_summary: "" }],
    guide_sessions: [day(1), day(2)],
    guide_tasks: guide.tasks.map((text, position) => ({ ...row, id: uuid(30 + position), session_id: uuid(1), guide_id: GUIDE, position, text, done: position === 0 })),
    user_notes: [{ ...row, id: uuid(40), guide_id: GUIDE, day_number: 1, section: "notes", body: guide.note }],
    saved_translations: [{ ...row, id: uuid(50), guide_id: GUIDE, day_number: 1, source: "버스 정류장이 어디에 있어요?", source_lang: "ko",
      translation: guide.saved, language: code }],
    connector_tokens: [], daily_quiz: [], practice_attempts: [],
    friends: [friend(1, MINJI, "Minji", "Rocket", "accepted", "outgoing"), friend(2, JIN, "Jin", "Chess", "accepted", "incoming"),
      friend(3, SORA, "Sora", "Coffee", "pending", "incoming")],
    challenges: [duel("d1", null, null), duel("d2", 2, 1)],
    stats: [{ friend_id: MINJI, duel_wins: 4, duel_losses: 2, duel_ties: 1, week_wins: 1, week_losses: 0, week_ties: 0 }],
  };
}

/** The same account on Pro, with a connector link, every kind of challenge, a request sent and someone blocked. */
function busyAccount(code) {
  const db = account(code);
  const day = (n) => dayString(new Date(Date.now() + n * 86400000));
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

/** Answers the site's requests from `db` (a small part of what e2e.mjs has). What Translate asked for is in `asked`. */
function standIn(db) {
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
      return json({ translation: "표를 어디에서 살 수 있어요?", korean: "표를 어디에서 살 수 있어요?" });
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

// ---------------------------------------------------------------- what's wrong with a screen

/** In the page: everything it shows or says, by screen reader too. What's marked as English is meant to be, and each
 *  language in a list goes by its own name. */
function textsShown() {
  const out = new Set(), skip = "script, style, main[lang=en], option[lang]";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (!node.parentElement.closest(skip)) out.add(node.data.trim());
  for (const el of document.querySelectorAll("*")) {
    if (el.closest(skip)) continue;
    for (const name of ["aria-label", "placeholder", "title", "alt", "data-placeholder"]) if (el.hasAttribute(name)) out.add(el.getAttribute(name).trim());
  }
  out.add(document.title);
  return [...out].filter(Boolean);
}

/** In the page: what's wider than the window, text that's cut off or sticks out of its button, words broken across lines, tabs,
 *  segments and tags on more than one line, and (but on the smallest phone) short text that wraps because what's beside it takes
 *  the room. `title`: the guide's, which ends in "…" where it's too long. */
function layoutProblems(title) {
  const out = new Set(), root = document.documentElement;
  for (const el of [root, ...document.querySelectorAll(".onboarding, .sheet, .sheet-body, .floating-panel, .upgrade-modal, .confirm")]) {
    if (el.scrollWidth > el.clientWidth) out.add(`${el.className || "the page"} is ${el.scrollWidth - el.clientWidth}px too wide`);
  }
  const ink = document.createElement("canvas").getContext("2d");
  const width = (el, text, part) => { const s = getComputedStyle(el, part); ink.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return ink.measureText(text).width; };
  const inside = (el) => { const s = getComputedStyle(el); return el.offsetWidth - ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"]
    .reduce((sum, side) => sum + parseFloat(s[side]), 0); };
  for (const el of document.querySelectorAll("select, input[placeholder]")) {
    const chosen = el.matches("select"), text = chosen ? el.selectedOptions[0]?.textContent ?? "" : el.placeholder;
    const wide = Math.round(width(el, text, chosen ? null : "::placeholder")), room = Math.round(inside(el));
    if (text !== title && el.offsetWidth && wide > room + 1) out.add(`“${text}” doesn't fit its box (${wide}px in ${room}px)`);
  }
  for (const el of document.querySelectorAll(".segmented, .tabs, .button, .form-row, .chips, .page-header, .sheet-header")) {
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible") {
      out.add(`something sticks out of “${el.innerText.slice(0, 50).replace(/\s+/g, " ")}” (${el.className})`);
    }
  }
  // The chosen segment is bolder, so wider: they have to stay on one line whichever is chosen (four: in two pairs).
  for (const track of document.querySelectorAll(".segmented")) {
    const buttons = [...track.querySelectorAll("button")], chosen = buttons.find((b) => b.classList.contains("on"));
    for (const button of buttons) {
      chosen?.classList.remove("on");
      button.classList.add("on");
      const lines = new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size;
      if (lines > (buttons.length === 4 ? 2 : 1)) out.add(`“${track.innerText.replace(/\s+/g, " ")}” takes ${lines} lines with “${button.innerText}” chosen`);
      button.classList.remove("on");
    }
    chosen?.classList.add("on");
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement, text = node.data.trim();
    if (!text || el.closest("script, style, option, .sr-only, .typed, [aria-hidden=true]") || getComputedStyle(el).visibility === "hidden") continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!lines.length) continue;
    if (el.closest(".tab, .segmented button, .chip, .pos-tag, .day-tag, .level-tag, .form-tag, .today-badge")
      && lines.some((r) => r.top > lines[0].bottom - 2)) out.add(`“${text}” takes two lines`);
    let block = el;   // the paragraph, title or label it's in
    while (getComputedStyle(block).display === "inline") block = block.parentElement;
    const whole = block.innerText.trim(), rows = new Set(lines.map((r) => Math.round(r.top))).size;
    // Chinese and Japanese wrap anywhere, so what has no room gets a line for each character.
    if (/[\u3040-\u30ff\u4e00-\u9fff]{2}/.test(text) && whole.length < 2 * rows) out.add(`“${text}” is squeezed`);
    for (const word of lines.length > 1 ? node.data.matchAll(/[\p{Script=Latin}\p{Script=Hangul}]{2,}/gu) : []) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.add(`“${word[0]}” breaks in the middle`);
    }
    if (innerWidth >= 360 && rows > 1 && !el.closest("h1, h2, .practice-row") && whole.length <= (/[\u3040-\u30ff\u4e00-\u9fff]/.test(whole) ? 12 : 24)) {
      for (let part = block, n = 0; part.parentElement && n < 3; part = part.parentElement, n++) {
        const row = getComputedStyle(part.parentElement), at = part.getBoundingClientRect();
        if (row.display.endsWith("flex") && row.flexDirection === "row" && [...part.parentElement.children].some((c) => {
          const box = c.getBoundingClientRect();
          return c !== part && box.top < at.bottom && box.bottom > at.top && (c.matches("button, select, input, .stepper") || c.querySelector("button, select, input"));
        })) out.add(`“${whole}” wraps beside a button`);
      }
    }
    const left = Math.min(...lines.map((r) => r.left)), right = Math.max(...lines.map((r) => r.right));
    const top = Math.min(...lines.map((r) => r.top)), bottom = Math.max(...lines.map((r) => r.bottom));
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up), box = up.getBoundingClientRect();
      if (/auto|scroll/.test(style.overflowX + style.overflowY) || style.textOverflow === "ellipsis" || box.height < 1) break;   // (0: folded away)
      const holds = up.matches("button, .button, .chip, .pos-tag, .day-tag, .level-tag, .today-badge") || /hidden|clip/.test(style.overflowX);
      if (holds && (right > box.right + 1 || left < box.left - 1 || bottom > box.bottom + 2 || top < box.top - 2)) {
        out.add(`“${text.slice(0, 50)}” doesn't fit in ${up.className || up.tagName}`);
        break;
      }
    }
  }
  return [...out];
}

const RULES = ["label", "select-name", "button-name", "link-name", "document-title", "html-has-lang", "html-lang-valid",
  "valid-lang", "aria-valid-attr-value", "aria-required-children", "aria-required-parent"];

/** The texts in a language, by their English: t("Hint {n}", { n: 1 }) is "Indizio 1". */
function textsIn(texts) {
  return (key, blanks = {}) => {
    const found = texts[key];
    if (found === undefined) throw new Error(`no text "${key}"`);
    const text = typeof found === "string" ? found : blanks.n === 1 ? found.one : found.other;
    return text.replace(/\{(\w+)\}/g, (_, name) => blanks[name]);
  };
}

const INTERFACE = Object.keys(read("../src/core/languages/it.json"));
/** A language's files: its texts, and its words' meanings and forms. English is in the code and words.json. */
const filesOf = (code) => [code === "en" ? Object.fromEntries(INTERFACE.map((key) => [key, key.split("|")[0]])) : read(`../src/core/languages/${code}.json`),
  code === "en" || code === "ko" ? { words: Object.fromEntries(BUILT_IN.map((w) => [w.hangul, { ...w, examples: w.examples.map((e) => e.english) }])),
    hints: Object.fromEntries(Object.entries(HINTS).map(([form, [meaning]]) => [form, meaning])) } : read(`../src/core/languages/${code}.words.json`)];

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

const browser = await chromium.launch();

/** What a visit works with: the language's texts and words, and a window of this size to look over, screen by screen. */
function visiting(code, size, part = "") {
  const { locale } = LANGUAGES[code];
  const [texts, theirs] = filesOf(code), { words } = theirs;
  const t = textsIn(texts), englishIn = code === "en" ? () => [] : englishFinder(texts, theirs);
  const phone = size !== "laptop";
  let shots = 0;

  /** A window of this size: signed out, or signed in to an account of its own. */
  const open = async (server, { signedIn = true, browserLocale = locale } = {}) => {
    const context = await browser.newContext({ viewport: SIZES[size], locale: browserLocale, reducedMotion: "reduce", hasTouch: phone, isMobile: phone });
    context.setDefaultTimeout(15000);
    await context.route(SUPABASE, server.answer);
    await context.route(/_vercel/, (route) => route.abort());
    // This Chrome has its own translator, but would wait for its languages to download.
    await context.addInitScript(() => { delete window.Translator; });
    if (signedIn) await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [SESSION_KEY, JSON.stringify(session)]);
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
      const [shown, layout, access] = await Promise.all([page.evaluate(textsShown), page.evaluate(layoutProblems, GUIDES[code].title),
        page.evaluate(async (rules) => (await window.axe.run(document, { runOnly: rules })).violations.flatMap((v) =>
          v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`)), RULES)]);
      const max = MAX_ON_SALE || server.db.plan?.max ? [] : shown.filter((text) => /\bMax\b/.test(text));
      const problems = [...englishIn(shown).map((text) => `English: “${text}”`), ...max.map((text) => `Max isn't on sale: “${text}”`), ...layout, ...access];
      check(problems.length === 0, `${code} · ${size} · ${name}${problems.length ? `\n    ${problems.slice(0, 12).join("\n    ")}` : ""}`);
      if (process.env.SHOTS) {
        await page.screenshot({ path: `screenshots/languages/${code}-${size}-${part}${String(++shots).padStart(2, "0")}-${name.replace(/\W+/g, "-")}.png`,
          fullPage: whole });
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
    };
    return { context, page, look, button, tab, heading, close, scrolled, toTop };
  };

  /** Opens something, looks it over and closes it. */
  const peek = async (site, name, opener, ready) => {
    await opener.click();
    await ready.waitFor();
    await site.look(name);
    await site.close();
  };
  return { t, words, phone, open, peek };
}

/** Everything a new account sees, from the sign-in page on. */
async function visit(code, size) {
  const { t, words, phone, open, peek } = visiting(code, size), { ask } = LANGUAGES[code];

  // Signed out: the page opens in the browser's language.
  {
    const site = await open(standIn(account(code)), { signedIn: false });
    const { page, look, button } = site;
    await page.goto(SITE);
    await button("Sign in with Apple").waitFor();
    const select = page.getByRole("combobox", { name: t("Your Language"), exact: true });
    check(await select.inputValue() === code && await page.evaluate(() => document.documentElement.lang) === code,
      `${code} · ${size}: the sign-in page opens in the browser's language`);
    check(await select.locator("option[value=ko]").innerText() === "한국어" && await select.locator("option:disabled").count() === (LEARNING[1] ? 0 : 1),
      `${code} · ${size}: 한국어 is listed${LEARNING[1] ? "" : ", but can't be picked while Korean is the only one to learn"}`);
    await look("Sign-In");
    for (const [name, path] of [["Privacy Policy", "privacy"], ["Delete Account page", "delete-account"]]) {
      await page.goto(SITE + path);
      await page.locator(".legal-card h1").waitFor();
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
  const { page, look, button, tab, heading, close, scrolled, toTop } = site;
  await page.goto(SITE);
  if (phone) {
    const next = button("Continue");
    await heading("Welcome to Korimal").waitFor();
    check(await page.getByRole("combobox", { name: t("Your Language"), exact: true }).inputValue() === code
      && await page.getByRole("combobox", { name: t("Language to Learn"), exact: true }).isDisabled() === !LEARNING[1],
      `${code}: sign-up starts with Your Language filled in${LEARNING[1] ? "" : ", and Language to Learn locked"}`);
    await look("Sign-Up 1 Languages");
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
    const learns = LEARNING.find(([other]) => other !== code)?.[0] ?? "ko";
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
      if (!phone) await peek(site, "Keyboard Shortcuts", button("Keyboard Shortcuts"), page.getByRole("dialog"));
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
  if (phone) await button("Open Translate").click();
  const box = page.locator(".translate-card textarea"), go = page.locator(".translate-card").getByRole("button", { name: t("Translate"), exact: true });
  await box.fill(ask);
  await go.click();
  await page.locator(".translate-card .translate-out").waitFor();
  check(asked.length === 1 && asked[0].from === "en" && asked[0].language === code && asked[0].text === ask,
    `${code} · ${size}: Translate says which language it's from (${JSON.stringify(asked)})`);
  await look("Translate");
  await box.fill("갔어요");
  await go.click();
  const known = page.locator(".translate-known .translate-text");
  await known.waitFor();
  check(asked.length === 1 && (await known.innerText()).includes(words["가다"].meanings[0]), `${code} · ${size}: 갔어요 is from “${words["가다"].meanings[0]}” without asking`);
  await look("Translate, from your words");
  db.usedUp = 5;
  await box.fill("참외 주스");
  await go.click();
  await page.locator(".translate-card").getByText(usedUp, { exact: true }).waitFor();
  await look("Translate, used up for today");
  db.usedUp = null;
  if (phone) await close();
  await page.locator(".fab").last().click();
  await page.locator(".notes-list").waitFor();
  await look("Notes");
  await button("Add Note").click();
  await page.locator(".note-rich").waitFor();
  await look("New Note");
  await page.keyboard.press("Escape");
  await toTop();
  await button("Guide Options").click();
  await page.getByRole("menuitem", { name: t("Edit Guide"), exact: true }).click();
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
  check(await language.locator("option[value=ko]:disabled").count() === 1 && await language.locator("option:disabled").count() === 1,
    `${code} · ${size}: Your Language can't be the one they learn`);
  await language.selectOption(other);
  await page.getByText(textsIn(filesOf(other)[0])("Language to Learn"), { exact: true }).waitFor();
  await page.waitForFunction((lang) => document.documentElement.lang === lang, other);
  await page.waitForTimeout(300);
  check(db.profiles[0].language === other, `${code} · ${size}: changing Your Language changes the page in place and saves it`);
  if (code !== "ko") {
    await language.selectOption(code);
    await page.getByText(t("Language to Learn"), { exact: true }).waitFor();
  }
  await site.context.close();
}

/** The screens the first visit doesn't have: Pro, the connector link, challenges and friends from every side, a word's own quiz,
 *  Past Form cards; then a free account at its limits, one with nothing yet, and a suspended one. */
async function visitMore(code, size) {
  const { t, phone, open, peek } = visiting(code, size, "m");
  const server = standIn(busyAccount(code)), { db } = server;
  const site = await open(server);
  const { page, look, button, tab, heading, close, toTop } = site;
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
  for (const [item, title, cancel] of [["Remove Friend", "Remove {name}?"], ["Block", "Block {name}?"], ["Report", "Report {name}?"]]) {
    await toTop();
    await button("{name} Options", { name: "Minji" }).click();
    if (item === "Report") await look("A friend's menu", false);
    await page.getByRole("menuitem", { name: t(item), exact: true }).click();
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
  db.study_guides.push({ ...db.study_guides[0], id: uuid(97), start_date: dayString(new Date(Date.now() + 86400000)) });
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

/** Someone whose browser is in English picks a language on the sign-in page: it stays after a reload, and the account they
 *  sign in to takes it. Not Korean, though, when the account learns it: that one stays as it was. */
async function picking(code) {
  const t = textsIn(filesOf(code)[0]);
  const server = standIn(account(code));
  server.db.profiles[0].language = "en";
  const context = await browser.newContext({ viewport: SIZES.laptop, locale: "en-US" });
  await context.route(SUPABASE, server.answer);
  const page = await context.newPage();
  await page.goto(SITE);
  await page.getByRole("combobox", { name: "Your Language", exact: true }).selectOption(code);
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
  const { t, open } = visiting(code, size, "c"), [other] = LEARNING[1];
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
  const ask = async (name) => {
    await settings();
    await learning.selectOption(other);
    await question.waitFor();
    await look(name);
    await question.getByRole("button", { name: t("Cancel"), exact: true }).click();
  };
  await ask("Change Language, Free");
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
/** The other language to learn, as it's said in the middle of a sentence. */
const learningName = (code, t) => (code === "en" ? LEARNING[1][1] : t(LEARNING[1][1]).toLowerCase());

const chosen = process.argv.slice(2);
const codes = chosen.length ? chosen : Object.keys(LANGUAGES);
const server = await servePreview(PORT);
if (process.env.SHOTS) mkdirSync("screenshots/languages", { recursive: true });
try {
  const runs = codes.flatMap((code) => [...sizesOf(code).flatMap((size) => [[`${code} · ${size}`, visit(code, size)], [`${code} · ${size}, more`, visitMore(code, size)],
    ...(LEARNING[1] ? [[`${code} · ${size}, changing`, visitChange(code, size)]] : [])]),
    ...(code === "en" || (code === "ko" && !LEARNING[1]) ? [] : [[`${code} · picking`, picking(code)]])]);
  await Promise.all(runs.map(([name, run]) => run.catch((e) => check(false, `${name}: stopped: ${e.message.split("\n").slice(0, 3).join(" ")}`))));
} finally {
  await browser.close();
  await server.close();
}
if (failed) { console.error(`${failed} check(s) failed, ${passed} passed`); process.exit(1); }
console.log(`All ${passed} language checks passed`);
