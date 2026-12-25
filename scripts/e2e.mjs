// End-to-end check of the built site in a real browser.
//
//   npm run build && npm run e2e
//
// Supabase is replaced by an in-memory stand-in (requests are intercepted in the browser), so the
// run needs no account and touches no real data. It checks the screens and exactly what the app
// sends to the database; the real backend is exercised by signing in with Apple.
import { mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { servePreview } from "./preview-server.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const USER = "44444444-4444-4444-8444-444444444444";
const GUIDE = "55555555-5555-4555-8555-555555555555";
const today = (() => { const d = new Date(); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; })();
const stamp = new Date().toISOString();
/** Whether Korimal Max is on sale (src/lib/features.ts): the checks follow the switch. */
const MAX_ON_SALE = /^export const MAX_ON_SALE = true;/m.test(readFileSync(new URL("../src/lib/features.ts", import.meta.url), "utf8"));
/** The languages to learn, [code, name] each (src/lib/language.ts). With a second one, changing to it is checked too. */
const LEARNING = [...readFileSync(new URL("../src/lib/language.ts", import.meta.url), "utf8").matchAll(/\{ code: "([\w-]+)", name: msg\("(\w+)"\) \}/g)]
  .map(([, code, name]) => [code, name]);
const PRESETS = ["Astro", "Bolt", "Camera", "Chess", "Coffee", "Game", "Rocket"];
/** Friends (my_friends()), people blocked (my_blocks()) and Delete Account calls, for the safety checks. */
const FRIEND = "99999999-9999-4999-8999-999999999991";
let FRIENDS = [];
let BLOCKS = [];
/** my_challenges() and friend_stats(): none unless a test adds some. */
let CHALLENGES = [];
let STATS = [];
/** start_challenge, cancel_duel and submit_duel calls. */
let challengeCalls = [];
let deleteCalls = 0;
let TRANSLATE_AI = null;
// The hours until the account gets more AI translations, once it has used up today's.
let TRANSLATE_LIMIT = null;
const translateCalls = [];
/** The account's plan, as my_plan() returns it: free (2 guides at a time) or pro. */
let PLAN = "free";
/** The subscription part of my_plan() (none, until a test sets one), and the billing function's calls and answer. */
let SUBSCRIPTION = {};
let billingCalls = [];
let CHECKOUT_ERROR = null;
/** The account was deleted on another device: Supabase Auth says the user doesn't exist, and saves fail. */
let USER_GONE = false;
/** 3 friends reported the account: my_account_status() says it's suspended. And the report_user calls. */
let SUSPENDED = false;
let reportCalls = [];
/** send_feedback calls. */
const feedbackCalls = [];
/** voice-summary calls, and whether it answers with the audio's link or "unavailable". */
const voiceCalls = [];
let VOICE_FAILS = false;
/** 30 seconds of silence as a WAV, served as a voice summary's audio. */
function silentWav(seconds = 30, rate = 8000) {
  const data = Buffer.alloc(seconds * rate, 128);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate, 28); header.writeUInt16LE(1, 32); header.writeUInt16LE(8, 34);
  header.write("data", 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}
/** Saves fail as if the account's rows had nowhere to point (a foreign key on user_id). */
let SAVES_FAIL_FK = false;

/** The stand-in database. */
const db = {
  // Every setting is its own column.
  profiles: [{ user_id: USER, name: "Test Learner", display: "both", word_notification: true, word_notification_minutes: 540, updated_at: stamp }],
  custom_words: [
    { id: "77777777-7777-4777-8777-777777777771", user_id: USER, hangul: "바다", romanization: "bada", meanings: ["sea", "ocean"], pos: "noun",
      examples: [{ korean: "바다에 가요.", romanization: "badae gayo.", english: "I go to the sea." }], tenses: null, source: "claude",
      guide_id: GUIDE, day_number: 1, created_at: stamp, updated_at: stamp },
    { id: "77777777-7777-4777-8777-777777777772", user_id: USER, hangul: "역", romanization: "yeok", meanings: ["station"], pos: "noun",
      examples: [], tenses: null, source: "claude", guide_id: GUIDE, day_number: 2, created_at: stamp, updated_at: stamp },
  ],
  word_progress: [],
  study_days: [],
  study_guides: [{ id: GUIDE, user_id: USER, title: "Travel Basics: Greetings, Directions and Asking for Help", overview: "A short test guide for greetings and directions. Day 1 covers hello and goodbye. Day 2 asks for the station.", start_date: today, total_days: 2,
    source_summary: "", created_at: stamp, updated_at: stamp }],
  guide_sessions: [
    { id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, day_number: 1, title: "Greetings", goals: ["Say hello"], grammar_notes: "Use 안녕하세요 with strangers.", vocabulary: ["바다"], updated_at: stamp },
    { id: "66666666-6666-4666-8666-666666666662", guide_id: GUIDE, user_id: USER, day_number: 2, title: "Directions", goals: [], grammar_notes: "", vocabulary: ["역"], updated_at: stamp },
  ],
  guide_tasks: [
    { id: "88888888-8888-4888-8888-888888888881", session_id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, position: 0, text: "Read the greetings list", done: false, updated_at: stamp },
    { id: "88888888-8888-4888-8888-888888888882", session_id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, position: 1, text: "Practice the vocabulary", done: false, updated_at: stamp },
    { id: "88888888-8888-4888-8888-888888888883", session_id: "66666666-6666-4666-8666-666666666662", guide_id: GUIDE, user_id: USER, position: 0, text: "Ask for the station", done: false, updated_at: stamp },
  ],
  connector_tokens: [],
  daily_quiz: [],
  user_notes: [],
  saved_translations: [],
  public_profiles: [],
  practice_attempts: [],
};
/** The account learns Spanish too: a guide, a word, a note, a saved translation and 400 words known well. The site is in
 *  Korean all along, so none of it may show, count or change. Reads answer with it, as the database does. It's kept apart
 *  from `db`, so the checks can count what's in there. */
const SPANISH = (() => {
  const row = { user_id: USER, created_at: stamp, updated_at: stamp };
  const [guide, session] = ["55555555-5555-4555-8555-5555555555e5", "66666666-6666-4666-8666-6666666666e5"];
  return {
    study_guides: [{ ...row, id: guide, title: "Viaje a Madrid", overview: "Un viaje a Madrid.", start_date: today, total_days: 1, source_summary: "", learning: "es" }],
    guide_sessions: [{ ...row, id: session, guide_id: guide, day_number: 1, title: "Saludos en Madrid", goals: ["Llegar a Madrid"], grammar_notes: "Madrid", vocabulary: ["playa"] }],
    guide_tasks: [{ ...row, id: "88888888-8888-4888-8888-8888888888e5", session_id: session, guide_id: guide, position: 0, text: "Leer sobre Madrid", done: true }],
    custom_words: [{ ...row, id: "77777777-7777-4777-8777-7777777777e5", hangul: "playa", romanization: "", meanings: ["beach"], pos: "noun", examples: [],
      tenses: null, source: "claude", guide_id: guide, day_number: 1, learning: "es" }],
    word_progress: Array.from({ length: 400 }, (_, i) => ({ ...row, word_id: i ? `b-es-${i}` : "77777777-7777-4777-8777-7777777777e5", streak: 9, best_streak: 9,
      correct: 9, wrong: 0, dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, learning: "es" })),
    user_notes: [{ ...row, id: "99999999-9999-4999-8999-9999999999e5", guide_id: null, day_number: null, section: null, body: "Preguntar por la playa", learning: "es" }],
    saved_translations: [{ ...row, id: "99999999-9999-4999-8999-9999999999e6", guide_id: null, day_number: null, source: "beach", source_lang: "en", translation: "playa",
      language: "en", learning: "es" }],
  };
})();
/** The rows reads answer with besides `db`'s (none while changing language is checked, with its own). */
let OTHERS = SPANISH;
/** What of it showed on a page or was changed, and how many answers, notes and translations were saved with and without the
 *  language they're in. */
const spanish = { shown: new Set(), changed: new Set(), tagged: 0, untagged: new Set() };
const TAGGED = ["word_progress", "study_days", "user_notes", "saved_translations"];
function savedIn(table, item) {
  if (!TAGGED.includes(table)) return;
  if (item.learning === "ko") spanish.tagged++; else spanish.untagged.add(table);
}
/** carry-words calls (Max), the words it translated, and what it answers instead, by the call's number. */
let carryCalls = 0, carried = 0;
let CARRY = null;
/** Like the real rule: the words that aren't in the language being learned yet, unless they were deleted there. */
function wordsToCarry() {
  const learning = db.profiles[0].learning, here = new Set(db.custom_words.filter((w) => (w.learning ?? "ko") === learning).map((w) => w.shared_id));
  const others = db.custom_words.filter((w) => w.shared_id && !here.has(w.shared_id) && !deletedThere.has(`${w.shared_id} ${learning}`));
  return others.filter((w, i) => others.findIndex((o) => o.shared_id === w.shared_id) === i);
}
const deletedThere = new Set();
/** Like the real triggers: a change of the language to learn is refused within 30 days on Free and Pro, and deletes the old
 *  one's guides and words on Free, and the words no guide lists on Pro. */
function changesLearning(item) {
  const profile = db.profiles[0], from = profile?.learning ?? "ko";
  if (!profile || !item.learning || item.learning === from) return null;
  if (!SUBSCRIPTION.max) {
    if (profile.learning_changed_at && Date.now() - Date.parse(profile.learning_changed_at) < 30 * 86400000) {
      return "You can change the language you learn once a month. Upgrade to Max to change it any time.";
    }
    const old = (row) => (row.learning ?? "ko") === from, listed = new Set(db.guide_sessions.flatMap((s) => s.vocabulary ?? []));
    if (PLAN === "free") {
      const gone = new Set(db.study_guides.filter(old).map((g) => g.id));
      db.study_guides = db.study_guides.filter((g) => !gone.has(g.id));
      for (const table of ["guide_sessions", "guide_tasks"]) db[table] = db[table].filter((r) => !gone.has(r.guide_id));
    }
    db.custom_words = db.custom_words.filter((w) => !old(w) || (PLAN === "pro" && listed.has(w.hangul)));
  }
  profile.learning_changed_at = new Date().toISOString();
  return null;
}
/** The words before the My Words delete test, to put back afterwards. */
let savedWords = [];
const KEYS = { practice_attempts: ["session_id", "item_key"], public_profiles: ["user_id"], profiles: ["user_id"], word_progress: ["user_id", "word_id"], study_days: ["user_id", "day"], daily_quiz: ["user_id", "day"] };

/** Stand-ins for Stripe's checkout and portal pages (the billing function sends the browser there). */
const stripePages = (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Stripe</title><h1>Stripe</h1>" });

/** Just enough of PostgREST for this app: eq filters, upserts, updates, deletes and one RPC. */
/** A page (not a sheet) by its title: a friend's page, a friend request. */
const pageTitled = (page, title) => page.locator(".page", { has: page.getByRole("heading", { name: title, level: 1, exact: true }) });

async function fakeSupabase(route) {
  const request = route.request();
  const url = new URL(request.url());
  const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  if (url.pathname === "/auth/v1/user" && USER_GONE) {
    return json({ code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }, 403);
  }
  if (url.pathname.startsWith("/auth/v1/")) return json({});
  if (SAVES_FAIL_FK && url.pathname.startsWith("/rest/v1/") && ["POST", "PATCH"].includes(request.method())
    && !url.pathname.startsWith("/rest/v1/rpc/")) {
    const table = url.pathname.split("/").pop();
    return json({ code: "23503", message: `insert or update on table "${table}" violates foreign key constraint "${table}_user_id_fkey"` }, 409);
  }
  if (url.pathname === "/rest/v1/rpc/rotate_connector_token") {
    // Like the real function: one link per account, so a second one is refused.
    if (db.connector_tokens.length) return json({ code: "P0001", message: "A connector link is already active. Turn it off first to create a new one." }, 400);
    db.connector_tokens = [{ user_id: USER, token: "kt_e2etestkey" }];
    return json("kt_e2etestkey");
  }
  // Friends: none unless a test adds some.
  if (url.pathname === "/rest/v1/rpc/my_friends") return json(FRIENDS);
  if (url.pathname === "/rest/v1/rpc/my_challenges") return json(CHALLENGES);
  if (url.pathname === "/rest/v1/rpc/friend_stats") return json(STATS);
  if (url.pathname === "/rest/v1/rpc/remove_challenge") {
    const { p_id } = JSON.parse(route.request().postData() ?? "{}");
    CHALLENGES = CHALLENGES.filter((c) => c.id !== p_id);
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/start_challenge") {
    // Like the real function: everyone listed (host first), the host's settings copied on.
    const args = request.postDataJSON();
    challengeCalls.push({ fn: "start_challenge", ...args });
    const profile = db.profiles.find((r) => r.user_id === USER);
    const id = `c-${challengeCalls.length}`;
    const players = [{ user_id: USER, me: true, host: true, name: "Test Learner", username: null, avatar: null, accepted: true, done: false,
      score: null, correct: 0, total: 0 }, ...args.p_friends.map((fid) => {
      const f = FRIENDS.find((x) => x.user_id === fid);
      return { user_id: fid, me: false, host: false, name: f?.name ?? null, username: f?.username ?? null, avatar: f?.avatar ?? null,
        accepted: args.p_kind === "duel", done: false, score: null, correct: 0, total: 0 };
    })];
    const rules = profile?.challenge_settings ?? {};
    const settings = args.p_kind === "duel" ? { v: 1, hints: !!rules.hints, seconds: rules.seconds ?? 0, cards: args.p_words.length }
      : { v: 1, days: rules.days ?? 7 };
    CHALLENGES = [{ id, kind: args.p_kind, status: args.p_kind === "duel" ? "active" : "pending", sent: true, friend_id: args.p_friends[0],
      friend_username: players[1].username, friend_name: players[1].name, friend_avatar: players[1].avatar, words: args.p_words,
      start_day: null, end_day: null, my_score: null, their_score: null, my_done: false, their_done: false, my_correct: 0, my_total: 0,
      their_correct: 0, their_total: 0, created_at: new Date().toISOString(), players, settings }, ...CHALLENGES];
    return json(id);
  }
  if (url.pathname === "/rest/v1/rpc/cancel_duel" || url.pathname === "/rest/v1/rpc/submit_duel") {
    const args = request.postDataJSON();
    challengeCalls.push({ fn: url.pathname.split("/").pop(), ...args });
    if (url.pathname.endsWith("cancel_duel")) CHALLENGES = CHALLENGES.filter((c) => c.id !== args.p_id);
    else CHALLENGES = CHALLENGES.map((c) => c.id === args.p_id ? { ...c, my_done: true, my_score: args.p_score,
      players: c.players?.map((p) => p.me ? { ...p, done: true, score: args.p_score, answers: args.p_answers } : p) } : c);
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/my_blocks") return json(BLOCKS);
  if (url.pathname === "/rest/v1/rpc/block_user") {
    // Like the real function: the friendship goes and they join your blocked list.
    const { p_user } = request.postDataJSON();
    const friend = FRIENDS.find((f) => f.user_id === p_user);
    FRIENDS = FRIENDS.filter((f) => f.user_id !== p_user);
    BLOCKS = [{ user_id: p_user, username: friend?.username ?? null, name: friend?.name ?? null, avatar: friend?.avatar ?? null, created_at: stamp }, ...BLOCKS];
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/my_account_status") return json(SUSPENDED ? "suspended" : "active");
  if (url.pathname === "/rest/v1/rpc/send_feedback") {
    const body = request.postDataJSON();
    if (!String(body.p_body ?? "").trim()) return json({ code: "22023", message: "Write your feedback first." }, 400);
    feedbackCalls.push(body);
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/report_user") {
    // Like the real function: friends only, and reporting also blocks them.
    const { p_user, p_reason } = request.postDataJSON();
    const friend = FRIENDS.find((f) => f.user_id === p_user && f.status === "accepted");
    if (!friend) return json({ code: "P0001", message: "You can only report friends." }, 400);
    reportCalls.push({ p_user, p_reason });
    FRIENDS = FRIENDS.filter((f) => f.user_id !== p_user);
    BLOCKS = [{ user_id: p_user, username: friend.username, name: friend.name, avatar: friend.avatar, created_at: stamp }, ...BLOCKS];
    return json("reported");
  }
  if (url.pathname === "/rest/v1/rpc/accept_friend") {
    const { p_id } = request.postDataJSON();
    FRIENDS = FRIENDS.map((f) => f.id === p_id ? { ...f, status: "accepted" } : f);
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/remove_friend") {
    const { p_id } = request.postDataJSON();
    FRIENDS = FRIENDS.filter((f) => f.id !== p_id);
    return json(null);
  }
  if (url.pathname === "/rest/v1/rpc/unblock_user") {
    const { p_user } = request.postDataJSON();
    BLOCKS = BLOCKS.filter((b) => b.user_id !== p_user);
    return json(null);
  }
  if (url.pathname === "/functions/v1/delete-account") { deleteCalls++; return json({ deleted: true }); }
  if (url.pathname === "/functions/v1/voice-summary") {
    voiceCalls.push(request.postDataJSON() ?? {});
    return VOICE_FAILS ? json({ error: "unavailable" }, 503)
      : json({ url: "https://nxlsnpzfbazwlccxtwpt.supabase.co/storage/v1/object/sign/voice-summaries/day1.wav?token=t" });
  }
  // The signed audio file, answering byte ranges as storage does, so the browser can seek in it.
  if (url.pathname.startsWith("/storage/v1/object/sign/voice-summaries/")) {
    const body = silentWav();
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers().range ?? "");
    if (!range) return route.fulfill({ status: 200, contentType: "audio/wav", headers: { "accept-ranges": "bytes" }, body });
    const from = Number(range[1]); const to = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    return route.fulfill({ status: 206, contentType: "audio/wav", body: body.subarray(from, to + 1),
      headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${body.length}` } });
  }
  // AI translation: off (503, so the browser's translator is used) unless a check sets TRANSLATE_AI, or TRANSLATE_LIMIT.
  if (url.pathname === "/functions/v1/translate") {
    const body = request.postDataJSON() ?? {};
    translateCalls.push(body);
    const answer = TRANSLATE_AI?.[`${body.from}>${body.text}`] ?? TRANSLATE_AI?.[`${body.from}>*`];
    if (answer) return json(answer);
    return TRANSLATE_LIMIT ? json({ error: "limit", hoursLeft: TRANSLATE_LIMIT }, 429) : json({ error: "unavailable" }, 503);
  }
  if (url.pathname === "/rest/v1/rpc/username_available") return json(true);
  if (url.pathname === "/rest/v1/rpc/my_plan") {
    return json({ plan: PLAN, guide_limit: PLAN === "pro" ? null : 2, guides: db.study_guides.length, source: null, status: null,
      interval: null, renews_at: null, trial_end: null, cancel_at_period_end: false, trial_available: true, max: false,
      words_to_carry: SUBSCRIPTION.max ? wordsToCarry().length : 0, ...SUBSCRIPTION });
  }
  // Like the real function: it translates a few of My Words with each call. CARRY can answer instead.
  if (url.pathname === "/functions/v1/carry-words") {
    carryCalls++;
    const said = CARRY?.(carryCalls);
    if (said) return json(said, said.error ? 503 : 200);
    await new Promise((done) => setTimeout(done, 600));
    const next = wordsToCarry().slice(0, 2);
    db.custom_words.push(...next.map((w) => {
      const [hangul, korean, english] = { 바다: ["mar", "Vamos al mar el sábado.", "We're going to the sea on Saturday."],
        역: ["estación", "¿Dónde está la estación?", "Where is the station?"], 도서관: ["biblioteca", "La biblioteca abre a las nueve.", "The library opens at nine."] }[w.hangul];
      return { ...w, id: `${w.id.slice(0, -4)}${String(++carried).padStart(4, "0")}`, learning: db.profiles[0].learning, hangul, romanization: "",
        examples: [{ korean, romanization: "", english }], source: "translated", guide_id: null, day_number: null };
    }));
    return json({ saved: next.length, left: wordsToCarry().length });
  }
  // Korimal Pro: the billing function answers with Stripe's page (a stand-in, see stripePages), or an error.
  if (url.pathname === "/functions/v1/billing/cancel" || url.pathname === "/functions/v1/billing/resume") {
    const route = url.pathname.split("/").pop();
    billingCalls.push({ route, body: request.postDataJSON() ?? {} });
    SUBSCRIPTION = { ...SUBSCRIPTION, cancel_at_period_end: route === "cancel" };
    return json({ status: SUBSCRIPTION.status ?? "active", cancel_at_period_end: route === "cancel" });
  }
  if (url.pathname === "/functions/v1/billing/checkout" || url.pathname === "/functions/v1/billing/portal") {
    const route = url.pathname.split("/").pop();
    billingCalls.push({ route, body: request.postDataJSON() ?? {} });
    if (route === "checkout" && CHECKOUT_ERROR) return json({ error: CHECKOUT_ERROR }, 409);
    return json({ url: route === "checkout" ? "https://checkout.stripe.com/c/pay/cs_test_e2e" : "https://billing.stripe.com/p/session/test_e2e" });
  }
  if (url.pathname === "/rest/v1/rpc/record_daily_quiz") {
    // Like the real function: claim today's quiz and save the count together, or do nothing.
    const { p_day, p_word_id, p_progress, p_study_day } = request.postDataJSON();
    const quiz = db.daily_quiz.find((q) => q.day === p_day && q.word_id === p_word_id && !q.recorded);
    if (!quiz) return json(false);
    quiz.recorded = true;
    const upsert = (rows, item, keys) => {
      const existing = rows.find((r) => keys.every((k) => r[k] === item[k]));
      if (existing) Object.assign(existing, item); else rows.push({ ...item });
    };
    savedIn("word_progress", p_progress);
    savedIn("study_days", p_study_day);
    upsert(db.word_progress, { ...p_progress, user_id: USER }, ["user_id", "word_id"]);
    upsert(db.study_days, { ...p_study_day, user_id: USER }, ["user_id", "day"]);
    return json(true);
  }
  const table = url.pathname.replace("/rest/v1/", "");
  const rows = db[table];
  if (!rows) return json({ message: `unknown table ${table}` }, 404);
  const filters = [...url.searchParams].filter(([k, v]) => v.startsWith("eq.")).map(([k, v]) => [k, v.slice(3)]);
  const lists = [...url.searchParams].filter(([k, v]) => v.startsWith("in.(")).map(([k, v]) => [k, v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, ""))]);
  const matches = (row) => filters.every(([k, v]) => String(row[k]) === v) && lists.every(([k, vs]) => vs.includes(String(row[k])));
  const method = request.method();
  const others = (OTHERS[table] ?? []).filter(matches);
  if (method === "GET") {
    const offset = Number(url.searchParams.get("offset") ?? 0);
    const limit = Number(url.searchParams.get("limit") ?? 1000);
    return json([...rows.filter(matches), ...others].slice(offset, offset + limit));
  }
  if (method !== "POST") others.forEach((r) => spanish.changed.add(`${method} ${table} ${r.id ?? r.word_id}`));
  if (method === "POST") {
    const body = [].concat(request.postDataJSON());
    const refused = table === "profiles" && body.map(changesLearning).find(Boolean);
    if (refused) return json({ code: "P0001", hint: "learning_change", message: refused }, 400);
    for (const item of body) {
      savedIn(table, item);
      const keys = KEYS[table] ?? ["id"];
      const existing = rows.find((r) => keys.every((k) => r[k] === item[k]));
      if (existing) Object.assign(existing, item); else rows.push({ ...item });
    }
    return route.fulfill({ status: 201, body: "" });
  }
  if (method === "PATCH") {
    // Like Postgres: rows are matched and changed in one step, so two claims can't both win.
    const changed = rows.filter(matches);
    changed.forEach((r) => Object.assign(r, request.postDataJSON()));
    if ((request.headers()["prefer"] ?? "").includes("return=representation")) return json(changed);
    return route.fulfill({ status: 204, body: "" });
  }
  if (method === "DELETE") {
    if (table === "custom_words") rows.filter(matches).forEach((w) => deletedThere.add(`${w.shared_id} ${w.learning ?? "ko"}`));
    db[table] = rows.filter((r) => !matches(r));
    return route.fulfill({ status: 204, body: "" });
  }
  return json({ message: "unsupported" }, 405);
}

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
const expires = Math.floor(Date.now() / 1000) + 3600;
const fakeJWT = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: expires, email: "test@example.invalid" })}.sig`;
const session = {
  access_token: fakeJWT, refresh_token: "fake", token_type: "bearer", expires_in: 3600, expires_at: expires,
  user: { id: USER, aud: "authenticated", role: "authenticated", email: "test@example.invalid", app_metadata: {}, user_metadata: {}, created_at: stamp },
};

const server = await servePreview(4173);
mkdirSync("screenshots", { recursive: true });

const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"] });
// Every page of the run watches for anything of the Spanish guide, words and notes (see SPANISH). newPage() opens its page
// through newContext() too.
const newContext = browser.newContext.bind(browser);
browser.newContext = async (options) => {
  const context = await newContext(options);
  await context.exposeFunction("__spanishShown", (text) => { spanish.shown.add(text); });
  await context.addInitScript(() => {
    const look = (text) => { const found = /.{0,30}(Madrid|playa).{0,30}/s.exec(text ?? ""); if (found) window.__spanishShown(found[0]); };
    new MutationObserver((changes) => changes.forEach((c) => {
      if (c.type === "childList") c.addedNodes.forEach((n) => look(n.textContent)); else look(c.target.data ?? c.target.getAttribute(c.attributeName));
    })).observe(document, { subtree: true, childList: true, characterData: true, attributeFilter: ["aria-label", "title", "placeholder"] });
  });
  return context;
};
const failures = [];
const check = (ok, message) => { console.log(`${ok ? "✔" : "✘"} ${message}`); if (!ok) failures.push(message); };

try {
  // Signed out: the sign-in page.
  const signedOut = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await signedOut.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
  await signedOut.goto("http://localhost:4173/");
  await signedOut.getByRole("button", { name: "Sign in with Apple" }).waitFor();
  check(true, "sign-in page renders");
  await signedOut.screenshot({ path: "screenshots/sign-in.png" });
  await signedOut.close();

  for (const [label, viewport] of [["phone", { width: 390, height: 844 }], ["desktop", { width: 1280, height: 860 }]]) {
    const context = await browser.newContext({ viewport, deviceScaleFactor: 1 });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => {
      localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value);
    }, JSON.stringify(session));
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    // Until onboarding shows, the app itself (its tabs, Today) never flashes up first.
    if (label === "phone") {
      await page.addInitScript(() => {
        window.__sawApp = false;
        new MutationObserver(() => {
          if (!document.querySelector('[role="dialog"][aria-label="Set Up Your Profile"]') && document.querySelector(".tabs, .today-head, .page-header")) window.__sawApp = true;
        }).observe(document, { childList: true, subtree: true });
      });
    }
    await page.goto("http://localhost:4173/#today");

    if (label === "phone") {
      // First sign-in: your languages, your name, a username (for good), then a picture; then a tour of the four pages.
      const setup = page.getByRole("dialog", { name: "Set Up Your Profile" });
      await setup.waitFor({ timeout: 15000 });
      check(await page.evaluate(() => window.__sawApp) === false, "a new account goes straight to setting up, without the app showing first");
      // The first page: Your Language is filled in (the page's own), and Language to Learn is Korean, which can't be changed
      // while it's the only one.
      const yours = setup.getByRole("combobox", { name: "Your Language", exact: true });
      const learning = setup.getByRole("combobox", { name: "Language to Learn", exact: true });
      check(await setup.getByRole("heading", { name: "Welcome to Korimal" }).isVisible() && await yours.inputValue() === "en" && await yours.isEnabled()
        && await learning.isDisabled() === !LEARNING[1] && await learning.inputValue() === "ko"
        && (await learning.locator("option").allInnerTexts()).join() === LEARNING.map(([, name]) => name).join(),
        `sign-up starts with Your Language filled in, and Language to Learn on Korean${LEARNING[1] ? "" : ", locked"}`);
      check((await yours.locator("option").allInnerTexts()).join() === "English,Italiano,Español,简体中文,日本語,한국어", "each language is listed by its own name");
      check((await yours.locator("option:disabled").allInnerTexts()).join() === "한국어", "Your Language can't be the one to learn");
      const arrows = await Promise.all([yours, learning].map((el) => el.evaluate((s) => getComputedStyle(s).backgroundImage !== "none")));
      check(arrows[0] && arrows[1] === !!LEARNING[1], `only a select that can be changed has an arrow (${arrows})`);
      check(await setup.getByRole("button", { name: "Sign in with a Different Account" }).isVisible()
        && await setup.getByRole("button", { name: "Back", exact: true }).count() === 0, "Sign in with a Different Account is under Continue on the first page");
      const look = await setup.locator(".onboarding-card").evaluate((el) => [getComputedStyle(el).backgroundColor, el.classList.contains("glass")]);
      check(look[0] === "rgba(0, 0, 0, 0)" && !look[1], `onboarding sits on the page, with no card (${look})`);
      await page.screenshot({ path: "screenshots/onboarding-languages.png" });
      await setup.getByRole("button", { name: "Continue" }).click();
      await setup.getByRole("heading", { name: "Your Name" }).waitFor();
      check(await setup.getByLabel("Your name").inputValue() === "" && await setup.getByRole("button", { name: "Continue" }).isDisabled(),
        "the name starts empty, for you to type");
      check(await setup.getByText("Friends see your name", { exact: false }).count() === 0
        && await setup.getByRole("button", { name: "Sign in with a Different Account" }).count() === 0, "the name step has nothing under the field");
      await setup.getByLabel("Your name").fill("Test Learner");
      await setup.getByRole("button", { name: "Continue" }).click();
      await setup.getByText("Available").waitFor();
      const suggested = await setup.getByLabel("Username").inputValue();
      check(suggested === "testlearner", `onboarding suggests a username from the name (${suggested})`);
      check(await setup.getByText("This cannot be changed later.").isVisible(), "the username step says it can't be changed later");
      await page.screenshot({ path: "screenshots/onboarding-username.png" });
      await setup.getByRole("button", { name: "Continue" }).click();
      await setup.getByRole("heading", { name: "Choose a Picture" }).waitFor();
      check(await setup.getByText("Friends see it next to your name", { exact: false }).count() === 0, "the picture step has nothing under its title");
      const choices = setup.getByRole("radiogroup", { name: "Profile picture" }).getByRole("radio");
      check(await choices.count() === 8 && await setup.getByRole("radio", { name: "Upload your own photo with Pro" }).isVisible(),
        "the picture step offers the seven presets and an upload tile (Pro)");
      check(await setup.locator('[role="radio"][aria-checked="true"]').count() === 1, "one picture is picked for you");
      check(await setup.locator('input[type="file"]').count() === 0, "a free account can't upload a photo");
      await setup.getByRole("radio", { name: "Rocket" }).click();
      check(await setup.getByRole("radio", { name: "Rocket" }).getAttribute("aria-checked") === "true", "tapping a picture picks it");
      check(await setup.getByRole("button", { name: "Shuffle" }).count() === 0, "there's no Shuffle button");
      // Back is the arrow at the card's top left.
      check(await setup.getByRole("button", { name: "Back", exact: true }).count() === 1, "Back is one arrow, not a button beside Continue");
      await setup.getByRole("button", { name: "Back", exact: true }).click();
      await setup.getByRole("heading", { name: "Choose a Username" }).waitFor();
      await setup.getByRole("button", { name: "Continue" }).click();
      await setup.getByRole("heading", { name: "Choose a Picture" }).waitFor();
      check(await setup.getByRole("radio", { name: "Rocket" }).getAttribute("aria-checked") === "true", "going back keeps the chosen picture");
      check(await setup.locator(".onboarding-avatar img").evaluate((img) => img.complete && img.naturalWidth === 128), "the picture loads");
      await page.screenshot({ path: "screenshots/onboarding-picture.png" });
      // A small phone (320px): the pictures shrink together and stay whole circles (none squeezed at a row's end).
      await page.setViewportSize({ width: 320, height: 640 });
      await page.waitForTimeout(150);
      const boxes = await setup.locator(".avatar-choice").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }));
      check(boxes.length === 8 && boxes.every(([w, h]) => Math.abs(w - h) < 0.5) && new Set(boxes.map(([w]) => w)).size === 1,
        `on a 320px phone every picture is a whole circle, all the same size (${boxes.map(([w, h]) => `${w}×${h}`).join(" ")})`);
      await page.screenshot({ path: "screenshots/onboarding-picture-320.png" });
      await page.setViewportSize(viewport);
      await setup.getByRole("button", { name: "Start Learning" }).click();
      await setup.waitFor({ state: "detached" });
      check(db.public_profiles[0]?.username === "testlearner", "the username is saved");
      const saved = db.profiles[0].avatar;
      check(saved === "Rocket", `the picture is saved by its preset key (${saved})`);
      check(db.profiles[0].language === "en" && db.profiles[0].learning === "ko", "sign-up saves both languages");
      const tour = page.getByRole("dialog", { name: /^Tour:/ });
      await tour.waitFor();
      for (const stop of ["Today", "Flashcards", "Guides", "Stats"]) {
        check(await page.getByRole("dialog", { name: `Tour: ${stop}` }).isVisible(), `the tour shows ${stop}`);
        await tour.getByRole("button", { name: stop === "Stats" ? "Done" : "Next" }).click();
      }
      await tour.waitFor({ state: "detached" });
      check(db.profiles[0].tour_done === true, "the tour is shown once");
    }

    await page.getByRole("heading", { name: "Welcome Back, Test" }).waitFor({ timeout: 15000 });
    check(true, `${label}: Today greets by name`);
    await page.getByText(/Travel Basics.* · Day 1 of 2/).waitFor();
    check(true, `${label}: today's guide session shows`);
    // The streak is a star beside the greeting (under it, centred, on a phone); no streak card or stat tiles.
    const star = page.locator(".page-header .streak-star");
    check(await star.isVisible() && /^\d+-day streak$/.test(await star.getAttribute("aria-label")), `${label}: Today shows the streak star`);
    check(await page.locator(".stat-tile").count() === 0 && await page.getByText("Words Practiced").count() === 0,
      `${label}: Today has no streak card or stat tiles`);
    const header = await page.locator(".page-header").boundingBox();
    const titleBox = await page.locator(".page-header h1").boundingBox();
    const starBox = await star.boundingBox();
    if (label === "phone") {
      check(starBox.y >= titleBox.y + titleBox.height - 2 && Math.abs(starBox.x + starBox.width / 2 - (header.x + header.width / 2)) < 3
        && await page.locator(".page-header h1").evaluate((h) => getComputedStyle(h).textAlign) === "center",
        "phone: the star sits under the centred greeting");
    } else {
      check(starBox.x >= titleBox.x + titleBox.width - 2 && starBox.y < titleBox.y + titleBox.height, "desktop: the star sits right of the greeting");
      // Pointed at, a light sweeps along the star and across the number.
      await page.locator(".streak-star").first().hover();
      await page.waitForTimeout(400);
      const sweep = await page.locator(".streak-shine").first().evaluate((el) => getComputedStyle(el).backgroundPositionX);
      check(sweep !== "150%", `desktop: pointing at the streak star sweeps a shine across it (${sweep})`);
      await page.mouse.move(5, 5);
    }
    const [wotd, content, guideCard] = [await page.locator(".wotd").boundingBox(), await page.locator(".page-content").boundingBox(),
      await page.locator(".today-guides .card").first().boundingBox()];
    check(Math.abs(wotd.width - content.width) < 2 && Math.abs(guideCard.width - content.width) < 2,
      `${label}: the word of the day and today's guide run full width`);
    const openGuide = await page.locator(".today-guides .card").first().getByRole("button", { name: "Open Guide" }).boundingBox();
    check(!!openGuide && Math.abs((openGuide.x + openGuide.width / 2) - (guideCard.x + guideCard.width / 2)) < 2,
      `${label}: Open Guide is centred in today's guide card`);

    if (label === "phone") {
      // Word of the day quiz: a wrong guess opens hint 1, X reveals the answer.
      await page.getByLabel("Meaning in English").fill("zzz not it");
      await page.getByRole("button", { name: "Check answer" }).click();
      await page.getByText("Hint 1").waitFor();
      check(await page.getByText("Not quite. 2 tries left.").isVisible(), "wrong guess opens hint 1 and costs a try");
      check(await page.locator(".hint-open .glossed").count() === 1 && await page.locator(".hint-open .glossed-word.target").count() >= 1,
        "beginner: hint 1 shows each word's English, the asked word without");
      await page.getByRole("button", { name: "Tap to Show Hint 3" }).click();
      check(await page.getByText("Hint 3").isVisible(), "tapping a hint opens it");
      await page.screenshot({ path: `screenshots/today-quiz-${label}.png` });
      await page.getByRole("button", { name: "I don't know, show the answer" }).click();
      await page.locator(".quiz-result.unknown").waitFor();
      // Line 1: an outlined ? and Didn't Know (the stats' yellow); line 2: the answer. Nothing says "The answer is".
      const result = await page.evaluate(() => {
        const line = document.querySelector(".quiz-result"); const answer = document.querySelector(".quiz-answer");
        return { text: line.querySelector(".grow").textContent, color: getComputedStyle(line).color,
          below: answer.getBoundingClientRect().top >= line.getBoundingClientRect().bottom, answer: answer.textContent,
          today: document.querySelectorAll(".meaning-line").length };
      });
      check(result.text === "Didn't Know" && result.color === "rgb(161, 98, 7)" && result.below && result.answer.length > 0 && result.today === 1
        && await page.getByText(/The answer is/).count() === 0,
        `I don't know: "Didn't Know" with the answer on the line below (${JSON.stringify(result)})`);
      await page.locator(".quiz-result").locator("..").screenshot({ path: `screenshots/quiz-didnt-know-${label}.png` });
      await page.reload();
      await page.locator(".quiz-result.unknown").waitFor({ timeout: 15000 });
      check(true, "quiz result is kept after a reload");
      // Usage and Tenses opens a sheet of that name, which scrolls without a scrollbar.
      await page.getByRole("button", { name: "Usage and Tenses" }).click();
      const usage = page.getByRole("dialog", { name: "Usage and Tenses" });
      await usage.waitFor();
      const bar = await usage.evaluate((el) => [el.offsetWidth - el.clientWidth, el.scrollHeight > el.clientHeight, getComputedStyle(el).scrollbarWidth]);
      check(bar[0] === 0 && bar[2] === "none", `${label}: Usage and Tenses is the sheet's title, and it shows no scrollbar (${bar})`);
      await usage.getByRole("button", { name: "Close" }).click();
      await usage.waitFor({ state: "detached" });

      // Once the guess is done: a microphone on the right of the result line to practice saying the word, as often
      // as you like, with ✓ or ✗ beside it. (A stand-in recogniser "hears" window.__say.)
      await page.addInitScript(() => {
        class FakeRecognition {
          start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
          stop() { this.onend?.(); }
        }
        window.SpeechRecognition = FakeRecognition;
        window.webkitSpeechRecognition = FakeRecognition;
      });
      await page.reload();
      const mic = page.locator(".quiz-result .say-practice .mic");
      await mic.waitFor({ timeout: 15000 });
      const word = (await mic.getAttribute("aria-label")).replace("Practice Saying ", "");
      const [line, micBox] = [await page.locator(".quiz-result").boundingBox(), await mic.boundingBox()];
      check(micBox.x + micBox.width > line.x + line.width - 40 && micBox.y < line.y + line.height && micBox.y + micBox.height > line.y,
        "after the guess, a microphone sits on the right of the result line");
      await page.evaluate((w) => { window.__say = w; }, word);
      await mic.click();
      await page.locator(".say-mark.right").waitFor({ timeout: 5000 });
      const mark = await page.locator(".say-mark.right").evaluate((el) => [getComputedStyle(el).backgroundColor, el.querySelector("svg")?.getAttribute("width"), el.querySelector("svg path")?.getAttribute("d")?.startsWith("M12 21a9")]);
      check(mark[0] === "rgba(0, 0, 0, 0)" && mark[1] === "20" && mark[2], `the ✓ after a try is an outlined check in a circle, 20px, no disc (${mark})`);
      await page.evaluate(() => { window.__say = "바나나우유"; });
      await mic.click();
      await page.locator(".say-mark.wrong").waitFor({ timeout: 5000 });
      await page.evaluate((w) => { window.__say = w; }, word);
      await mic.click();
      await page.locator(".say-mark.right").waitFor({ timeout: 5000 });
      check(true, `saying ${word} shows ✓, something else ✗, and it can be tried again and again`);
      await page.locator(".quiz-result").screenshot({ path: "screenshots/say-practice.png" });

      // Guide task toggles.
      await page.getByRole("checkbox", { name: "Read the greetings list" }).click();
      check(await page.getByRole("checkbox", { name: "Read the greetings list" }).getAttribute("aria-checked") === "true", "guide task ticks");

      // Flashcards: a three-card round.
      await page.getByRole("button", { name: "Flashcards" }).click();
      await page.getByRole("button", { name: "Fewer cards" }).click();
      await page.getByRole("button", { name: "Start", exact: true }).click();
      await page.getByRole("heading", { name: /1 \/ \d+/ }).waitFor();
      await page.screenshot({ path: `screenshots/flashcard-${label}.png` });
      const total = Number((await page.getByRole("heading", { name: /1 \/ \d+/ }).textContent()).split("/")[1]);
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
          if (i === 0) await page.screenshot({ path: `screenshots/flashcard-moving-${label}.png` });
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
      await page.screenshot({ path: `screenshots/round-complete-${label}.png` });
    }

    for (const tab of ["Guides", "Stats", "Profile"]) {
      await page.getByRole("button", { name: tab, exact: true }).click();
      await page.waitForTimeout(400);
      if (tab === "Profile") check(await page.getByRole("dialog", { name: "Set Up Your Profile" }).count() === 0, `${label}: set-up is only once`);
      await page.screenshot({ path: `screenshots/${tab.toLowerCase()}-${label}.png`, fullPage: label === "desktop" });
    }
    await page.getByRole("button", { name: "Guides", exact: true }).click();
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.getByText("Vocabulary · 1").first().waitFor();
    check(await page.locator(".guide-main .card h3").count() === 1, `${label}: guide shows one day at a time`);
    const titleFit = await page.locator("h1.fit-title").evaluate((h1) => ({
      lines: h1.scrollHeight / parseFloat(getComputedStyle(h1).lineHeight), cut: h1.scrollWidth > h1.clientWidth,
      size: parseFloat(getComputedStyle(h1).fontSize) }));
    check(titleFit.lines <= 2.1 && !titleFit.cut, `${label}: long guide title fits in two lines, not cut off (${JSON.stringify(titleFit)})`);
    check(await page.locator(".points li").count() === 3, `${label}: overview shows as points`);
    await page.getByRole("button", { name: "Next day" }).click();
    check(await page.getByRole("heading", { name: "Directions", exact: true }).isVisible(), `${label}: next-day button switches day`);
    await page.locator(".day-item").first().click();
    check(await page.getByRole("heading", { name: "Greetings", exact: true }).isVisible(), `${label}: day list switches day`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    const menuItems = await page.getByRole("menuitem").allInnerTexts();
    check(JSON.stringify(menuItems.map((t) => t.trim())) === JSON.stringify(["Edit Guide", "Delete Guide"]),
      `${label}: the ⋯ menu is Edit Guide and Delete Guide (${JSON.stringify(menuItems)})`);
    // Edit Guide: the title and the start date in one sheet, with no explanation; the length stays.
    await page.getByRole("menuitem", { name: "Edit Guide" }).click();
    const editSheet = page.getByRole("dialog", { name: "Edit Guide" });
    await editSheet.waitFor();
    const originalTitle = db.study_guides[0].title;
    const nextWeek = new Date(Date.parse(today + "T12:00:00Z") + 7 * 86_400_000).toISOString().slice(0, 10);
    check(await editSheet.getByLabel("Guide title").inputValue() === originalTitle && await editSheet.getByLabel("Start date").inputValue() === today,
      `${label}: Edit Guide starts with the guide's title and start date`);
    check(await editSheet.getByRole("button", { name: "Save" }).isDisabled(), `${label}: Save waits for a change`);
    check(!/stays|move with it|–/.test(await editSheet.innerText()), `${label}: Edit Guide has no explanation text`);
    await editSheet.getByLabel("Guide title").fill("Travel Basics Edited");
    await editSheet.getByLabel("Start date").fill(nextWeek);
    await editSheet.getByRole("button", { name: "Save" }).click();
    await editSheet.waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    check(db.study_guides[0].title === "Travel Basics Edited" && db.study_guides[0].start_date === nextWeek && db.study_guides[0].total_days === 2
      && await page.getByRole("heading", { name: "Travel Basics Edited" }).isVisible(),
      `${label}: Save changes the title and the start together, and the guide stays 2 days (${db.study_guides[0].title}, ${db.study_guides[0].start_date}, ${db.study_guides[0].total_days})`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    await page.getByRole("menuitem", { name: "Edit Guide" }).click();
    await editSheet.waitFor();
    await editSheet.getByLabel("Guide title").fill(originalTitle);
    await editSheet.getByLabel("Start date").fill(today);
    await editSheet.getByRole("button", { name: "Save" }).click();
    await editSheet.waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    check(db.study_guides[0].title === originalTitle && db.study_guides[0].start_date === today, `${label}: and back again`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    await page.getByRole("menuitem", { name: "Delete Guide" }).click();
    check(await page.getByRole("alertdialog", { name: "Delete This Guide?" }).isVisible(), `${label}: deleting a guide asks first`);
    await page.getByRole("button", { name: "Cancel" }).click();
    check(await page.getByRole("alertdialog").count() === 0 && db.study_guides.length === 1, `${label}: cancel keeps the guide`);
    // Remove Task: the trash at the end of a task (on hover with a mouse, faint on a touch screen) asks, then removes
    // just that task.
    const practiceRow = page.locator(".guide-main .task", { hasText: "Practice the vocabulary" });
    const trash = practiceRow.getByRole("button", { name: "Remove task: Practice the vocabulary" });
    const touchScreen = await page.evaluate(() => matchMedia("(hover: none)").matches);
    if (touchScreen) {
      check(Number(await trash.evaluate((el) => getComputedStyle(el).opacity)) > 0.3, `${label}: a task's trash shows on a touch screen`);
    } else {
      check(await trash.evaluate((el) => getComputedStyle(el).opacity) === "0", `${label}: a task's trash is hidden until hover`);
      await practiceRow.hover();
      await page.waitForTimeout(250);
      check(await trash.evaluate((el) => getComputedStyle(el).opacity) === "1", `${label}: hovering a task shows its trash`);
    }
    if (label === "desktop") {
      await trash.click();
      const ask = page.getByRole("alertdialog", { name: "Remove This Task?" });
      check(await ask.getByText("“Practice the vocabulary” is removed from this day", { exact: false }).isVisible(), "removing a task asks first, naming it");
      await ask.getByRole("button", { name: "Cancel" }).click();
      check(await practiceRow.count() === 1 && db.guide_tasks.length === 3, "cancel keeps the task");
      await trash.click();
      await ask.getByRole("button", { name: "Remove" }).click();
      await practiceRow.waitFor({ state: "detached" });
      await page.waitForTimeout(300);
      check(db.guide_tasks.length === 2 && !db.guide_tasks.some((t) => t.text === "Practice the vocabulary")
        && await page.getByRole("checkbox", { name: "Read the greetings list" }).count() > 0,
        `Remove takes the task off the day and the server, and keeps the others (${db.guide_tasks.map((t) => t.text)})`);
    }
    await page.screenshot({ path: `screenshots/guide-${label}.png`, fullPage: true });

    if (label === "desktop") {
      // The side column (Days, Translate) stays beside the page while it scrolls, whatever its height.
      const aside = page.locator(".guide-side");
      check(await aside.evaluate((el) => getComputedStyle(el).position) === "sticky", "desktop: the side column is sticky");
      check(await aside.evaluate((el) => getComputedStyle(el).overflowY) === "visible", "desktop: it doesn't cut off its cards' shadows");
      // Translate on top, then Days; the column always ends 32px above the window's bottom (at rest under the title,
      // and stuck at the top once scrolled), doesn't scroll itself, and Days fills it to the bottom.
      const column = () => aside.evaluate((el) => {
        const days = el.querySelector(".day-list").getBoundingClientRect(), box = el.getBoundingClientRect();
        return { first: el.firstElementChild?.className ?? "", top: Math.round(box.top), bottom: Math.round(box.bottom),
          window: window.innerHeight, scrolls: el.scrollHeight > el.clientHeight + 1, gap: Math.round(box.bottom - days.bottom) };
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      const resting = await column();
      check(resting.first.includes("translate-card") && Math.abs(resting.bottom - (resting.window - 32)) <= 2 && !resting.scrolls
        && resting.gap <= 1, `desktop: Translate on top; at rest the column ends 32px above the window's bottom, Days fills it (${JSON.stringify(resting)})`);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);
      const restingTop = (await aside.boundingBox()).y;
      await page.evaluate(() => window.scrollBy(0, 600));
      await page.waitForTimeout(200);
      const scrolled = await page.evaluate(() => window.scrollY);
      const asideTop = (await aside.boundingBox()).y;
      // Scrolled less than the column's distance to its sticky top, it simply moves up with the page.
      const expectedTop = Math.max(32, restingTop - scrolled);
      check(scrolled === 0 || (asideTop >= 0 && asideTop <= 40) || Math.abs(asideTop - expectedTop) <= 2,
        `desktop: scrolled ${scrolled}px, the side column stays in view (top ${Math.round(asideTop)})`);
      await page.waitForTimeout(150);
      const stuck = await column();
      check(Math.abs(stuck.bottom - (stuck.window - 32)) <= 2 && !stuck.scrolls,
        `desktop: scrolled, the column still ends 32px above the window's bottom (${JSON.stringify(stuck)})`);
      // In a short window the page scrolls far enough for the column to stick: then it runs from 32px under the
      // window's top to 32px above its bottom, and Days still fills it.
      const size = page.viewportSize();
      await page.setViewportSize({ width: size.width, height: 560 });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
      await page.waitForTimeout(250);
      const short = { ...(await column()), scrolled: await page.evaluate(() => window.scrollY) };
      check(short.scrolled > 0 && Math.abs(short.top - 32) <= 2 && Math.abs(short.bottom - (short.window - 32)) <= 2
        && !short.scrolls && short.gap <= 1,
        `desktop, a short window scrolled down: the column sticks 32px from the top and ends 32px above the bottom (${JSON.stringify(short)})`);
      await page.setViewportSize(size);
      await page.evaluate(() => window.scrollTo(0, 0));

      // Translate: a form's own meaning comes first (했어요 is 하다's past: "to do"), and romanized Korean ("gayo") is read
      // as the Korean it spells, with its English. Plain English, and one syllable ("son"), stay English.
      const card = page.locator(".guide-side .translate-card");
      const field = card.locator("textarea");
      const translate = async (text) => {
        await field.fill(text);
        await card.getByRole("button", { name: "Translate", exact: true }).click();
        await card.locator(".translate-results").waitFor();
        await page.waitForTimeout(150);
      };
      const direction = () => card.locator(".translate-direction span").first().innerText();
      await translate("했어요");
      const known = () => card.locator(".translate-known").innerText();
      check((await known()).includes("Past of 하다") && (await known()).includes("to do"), `Translate 했어요: Past of 하다 and to do (${await known()})`);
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
      await card.screenshot({ path: "screenshots/translate-opens-word.png" });
      check(await opens(card.locator(".translate-open"), "마시다"), "Translate, Korean → English: tapping Past of 마시다 opens its Usage and Tenses");
      await translate("to drink");
      check(await opens(card.locator(".word-row", { hasText: "마시다" }), "마시다"), "Translate, English → Korean: tapping 마시다 opens it too");
      await translate("은/는");
      check((await known()).includes("Topic marker") && await card.locator(".translate-open").count() === 0,
        "Translate 은/는: a particle's note has no word to open");
      await field.fill("");
      await translate("gayo");
      check(await direction() === "Korean" && await card.locator(".translate-read strong").innerText() === "가요"
        && await card.locator(".translate-read .muted").innerText() === "gayo" && (await known()).includes("to go"),
        `Translate gayo: read as 가요 (Korean → English), with "to go" (${await known()})`);
      await card.screenshot({ path: "screenshots/translate-romanized.png" });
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
      await field.fill("");
      // With a translator (a stand-in for Chrome's): romanized Korean it turns into Korean ("gom" → 곰) is shown as Korean
      // with its English, translated back; real English ("zebra") still translates to Korean.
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
      await page.evaluate(() => { delete window.Translator; });

      // AI translation (the translate function) comes before the browser's translator, here with none at all (Safari,
      // Firefox): the translation, then the dictionary form, the note and the "AI translation" label.
      TRANSLATE_AI = {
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
      await card.screenshot({ path: "screenshots/translate-ai.png" });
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
      TRANSLATE_AI = null;
      // Once today's AI translations are used up, it says that instead, and when there are more, unless the browser can
      // translate.
      const usedUp = card.getByText("You've used up today's AI translations.", { exact: false });
      const says = async () => (await card.locator(".translate-results").innerText()).replace(/\s+/g, " ");
      for (const [hours, when] of [[5, "in 5 hours."], [1, "in 1 hour."]]) {
        TRANSLATE_LIMIT = hours;
        await translate("참외");
        await usedUp.waitFor({ timeout: 5000 });
        check((await says()).endsWith(`You've used up today's AI translations. You'll get more ${when}`), `today's AI translations are used up: it says so, and when there are more (${await says()})`);
        if (hours === 5) await card.screenshot({ path: "screenshots/translate-used-up.png" });
      }
      await page.evaluate(() => { window.Translator = { availability: async () => "available", create: async () => ({ translate: async () => "Korean melon" }) }; });
      await translate("참외");
      await card.locator(".translate-out", { hasText: "Korean melon" }).waitFor({ timeout: 5000 });
      check(await usedUp.count() === 0, "today's AI translations are used up, but the browser can translate: it shows that, and no message");
      await page.evaluate(() => { delete window.Translator; });
      TRANSLATE_LIMIT = null;
      await field.fill("");
    }

    await page.getByRole("button", { name: "Profile", exact: true }).click();
    check(await page.locator(".profile-name").innerText() === "Test Learner", `${label}: profile shows the name`);
    check(await page.getByText("@testlearner").isVisible(), `${label}: profile shows the username`);
    if (label === "phone") {
      // Edit Profile: the pencil (or the picture) opens one sheet for the name and the picture.
      await page.getByRole("button", { name: "Change profile picture" }).click();
      const sheet = page.getByRole("dialog", { name: "Edit Profile" });
      check(await sheet.getByText(/@testlearner/).count() === 0 && await sheet.getByRole("textbox").count() === 1,
        "Edit Profile has the name and picture only, not the username");
      check(await sheet.getByRole("radio").count() === 8, "Edit Profile offers the seven presets and the upload tile");
      let chooser = false;
      page.once("filechooser", () => { chooser = true; });
      await sheet.getByRole("radio", { name: "Upload your own photo with Pro" }).click();
      await page.waitForTimeout(300);
      check(!chooser && await sheet.locator('input[type="file"]').count() === 0 && await page.getByRole("dialog", { name: "Upgrade to Pro" }).isVisible(),
        "free: the upload tile opens Upgrade to Pro instead of a file");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "Upgrade to Pro" }).waitFor({ state: "detached" });
      check(await sheet.isVisible(), "Esc closes Upgrade to Pro and leaves Edit Profile open");
      await sheet.getByRole("radio", { name: "Coffee" }).click();
      await page.screenshot({ path: "screenshots/edit-profile-phone.png" });
      await sheet.getByRole("button", { name: "Save" }).click();
      await sheet.waitFor({ state: "detached" });
      for (let i = 0; i < 50 && db.profiles[0].avatar !== "Coffee"; i++) await page.waitForTimeout(100);
      check(db.profiles[0].avatar === "Coffee", "Edit Profile saves the new picture");
      check((await page.locator(".profile-card img.avatar").getAttribute("src")) === "/profile/Coffee.png", "the profile card shows the new picture");
      await page.getByRole("button", { name: "Edit Profile" }).click();
      const editor = page.getByRole("dialog", { name: "Edit Profile" });
      check(await editor.getByRole("button", { name: "Cancel" }).count() === 0 && await editor.getByRole("button", { name: "Save" }).isDisabled(),
        "Edit Profile has no Cancel, and Save waits for a change");
      await editor.getByLabel("Your name").fill("Test Learner!");
      check(await editor.getByRole("button", { name: "Save" }).isEnabled(), "a change turns Save on");
      await page.keyboard.press("Escape");
      await editor.waitFor({ state: "detached" });
      check(await page.getByText("Take the Tour").count() === 0, "Profile has no Take the Tour");
      // Phones have no sidebar: the plan shows in Profile.
      check(await page.locator(".plan-profile").getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "phone: Upgrade to Pro shows in Profile");
      check(await page.locator(".plan-profile").getByText("1 of 2 guides").isVisible(), "phone: Profile shows the guide count");
      const [text, upgradeBox] = [await page.locator(".plan-profile .plan-card-text").boundingBox(), await page.locator(".plan-profile .button").boundingBox()];
      const card = await page.locator(".plan-profile").boundingBox();
      check(upgradeBox.y >= text.y + text.height && upgradeBox.width > card.width - 60, "phone: Upgrade to Pro sits under the note, as wide as the card");
    } else {
      // Wide screens: Upgrade to Pro at the bottom of the sidebar, above Text Size; not in Profile.
      const upgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
      const above = (await upgrade.boundingBox()).y < (await page.locator(".tab.text-size").boundingBox()).y;
      check(await upgrade.isVisible() && above, "desktop: Upgrade to Pro sits above Text Size in the sidebar");
      check(!(await page.locator(".plan-profile").isVisible()), "desktop: Profile leaves the plan to the sidebar");
    }
    // Feedback: at the bottom of the sidebar on wide screens; a round button at the top right of Profile without one.
    const headerFeedback = page.locator(".page-header").getByRole("button", { name: "Feedback" });
    if (label === "phone") {
      const headerBox = await page.locator(".page-header").boundingBox();
      const fbBox = await headerFeedback.boundingBox();
      check(!!fbBox && !!headerBox && fbBox.x > headerBox.x + headerBox.width / 2, "phone: Feedback is a round button at the top right of Profile");
      await headerFeedback.click();
    } else {
      check(await headerFeedback.count() === 0, "desktop: Profile has no Feedback button (it's in the sidebar)");
      const fbTab = page.locator(".tabs").getByRole("button", { name: "Feedback" });
      const [fbTabBox, sizeBox] = [await fbTab.boundingBox(), await page.locator(".tab.text-size").boundingBox()];
      check(!!fbTabBox && !!sizeBox && fbTabBox.y < sizeBox.y && sizeBox.y - (fbTabBox.y + fbTabBox.height) < 12,
        "desktop: Feedback sits at the bottom of the sidebar, just above Text Size");
      await fbTab.click();
    }
    const fbSheet = page.getByRole("dialog", { name: "Feedback" });
    const fbSend = fbSheet.getByRole("button", { name: "Send Feedback" });
    const [fbText, fbSendBox] = [await fbSheet.getByLabel("Feedback").boundingBox(), await fbSend.boundingBox()];
    check(await fbSend.isDisabled() && !!fbText && !!fbSendBox && fbSendBox.y > fbText.y + fbText.height,
      `${label}: Feedback has a text box with Send Feedback under it, off until something's written`);
    await fbSheet.getByLabel("Feedback").fill(`Love the duels (${label})`);
    await fbSend.click();
    await fbSheet.getByText("Thanks for your feedback!").waitFor();
    const lastFeedback = feedbackCalls.at(-1);
    check(lastFeedback?.p_body === `Love the duels (${label})` && lastFeedback?.p_platform === "web" && !!lastFeedback?.p_version,
      `${label}: Send Feedback saves it with the platform and version, then thanks you`);
    await fbSheet.getByRole("button", { name: "Done" }).click();
    await fbSheet.waitFor({ state: "detached" });
    check(await page.getByText("Beginner").isVisible(), `${label}: profile shows the level`);
    const borders = await page.evaluate(() => ({
      card: getComputedStyle(document.querySelector(".profile-card")).borderTopColor,
      badge: getComputedStyle(document.querySelector(".level-tag .level-icon")).color }));
    check(borders.card === borders.badge, `${label}: profile card border matches the level badge (${JSON.stringify(borders)})`);
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await page.getByText("Connector", { exact: true }).waitFor();
    check(await page.locator(".connector-steps li").count() === 2 && await page.getByText("No authentication", { exact: false }).isVisible(),
      "Profile's Connector explains both Claude and ChatGPT");
    check(await page.getByRole("button", { name: "Create a New Link" }).count() === 0, `${label}: no way to replace an active link`);
    // Word of the Day: no note under it, and Show Word In is a select on a phone ("Romanization" doesn't fit a third of
    // the card) and the segmented control on a wide screen.
    check(await page.getByText("Everyone gets the same built-in word each day.").count() === 0, `${label}: Word of the Day has no note under it`);
    if (label === "phone") {
      const showIn = page.getByLabel("Show Word In");
      check(await showIn.evaluate((el) => el.tagName) === "SELECT" && await page.getByRole("radiogroup", { name: "Show Word In" }).count() === 0,
        "phone: Show Word In is a select");
      await showIn.selectOption("romanization");
      for (let i = 0; i < 30 && db.profiles[0]?.display !== "romanization"; i++) await page.waitForTimeout(100);
      check(db.profiles[0]?.display === "romanization" && await showIn.inputValue() === "romanization", `phone: choosing Romanization saves it (${db.profiles[0]?.display})`);
      await showIn.selectOption("both");
      for (let i = 0; i < 30 && db.profiles[0]?.display !== "both"; i++) await page.waitForTimeout(100);
      // A 320px phone: the label stays on one line, with the select beside it or, if there isn't room, under it.
      await page.setViewportSize({ width: 320, height: 640 });
      await showIn.selectOption("romanization");
      // The chosen text plus the select's padding (its arrow sits in the right padding) fits in the select's width.
      const fits = await showIn.evaluate((el) => {
        const st = getComputedStyle(el);
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        const need = ctx.measureText(el.selectedOptions[0].text).width + parseFloat(st.paddingLeft) + parseFloat(st.paddingRight);
        return el.clientWidth + 0.5 >= need && el.getBoundingClientRect().right <= window.innerWidth
          && el.previousElementSibling.getBoundingClientRect().height < 30;
      });
      check(fits, "phone: on a 320px phone Show Word In stays on one line and the select fits");
      await page.locator(".show-word-in").screenshot({ path: "screenshots/show-word-in-320.png" });
      await showIn.selectOption("both");
      await page.setViewportSize(viewport);
      await page.locator(".show-word-in").screenshot({ path: "screenshots/show-word-in-390.png" });
    } else {
      check(await page.getByRole("radiogroup", { name: "Show Word In" }).getByRole("radio", { name: "Romanization" }).isVisible()
        && await page.getByRole("combobox", { name: "Show Word In" }).count() === 0, "desktop: Show Word In is the segmented control");
    }
    check(errors.length === 0, `${label}: no page errors${errors.length ? ": " + errors.join("; ") : ""}`);
    await page.waitForLoadState("networkidle");   // let the last saves finish before closing
    await context.close();
  }

  // No dark mode: a dark device (or an old saved Dark choice) still gets the light look, and there's no Appearance setting.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => {
      localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value);
      localStorage.setItem("malchingu.theme", "dark");
    }, JSON.stringify(session));
    const page = await context.newPage();
    const look = () => page.evaluate(() => ({ base: getComputedStyle(document.documentElement).getPropertyValue("--base").trim(),
      scheme: getComputedStyle(document.documentElement).colorScheme, body: getComputedStyle(document.body).backgroundColor }));
    await page.goto("http://localhost:4173/#today");
    await page.getByRole("heading", { name: "Welcome Back, Test" }).waitFor({ timeout: 15000 });
    const today = await look();
    check(today.base === "#f4f3fb" && today.scheme === "light" && today.body === "rgb(244, 243, 251)",
      `a dark device still gets the light look (${JSON.stringify(today)})`);
    await page.screenshot({ path: "screenshots/today-on-dark-device.png" });
    await page.goto("http://localhost:4173/#profile");
    const about = page.locator(".card", { has: page.getByText("About the App", { exact: true }) });
    await about.waitFor({ timeout: 15000 });
    const aboutText = await about.innerText();
    check(aboutText.includes("Korimal") && !aboutText.includes("Built-In Words") && !aboutText.includes("My Words"),
      `About the App shows no word counts (${JSON.stringify(aboutText)})`);
    // The version and "© year RezPoint Inc." (a link to RezPoint's site) end the card; there's no Credits card.
    const year = new Date().getFullYear();
    const rezpoint = about.getByRole("link", { name: "RezPoint Inc." });
    check(aboutText.includes(`© ${year} RezPoint Inc.`) && await rezpoint.getAttribute("href") === "https://rezpoint.xyz/"
      && await page.getByText("Credits", { exact: true }).count() === 0 && await page.getByText("Design & Development").count() === 0,
      `About the App ends with © ${year} RezPoint Inc., linked, and there's no Credits card`);
    const meta = async () => about.evaluate((card) => {
      const [version, copyright] = [...card.querySelectorAll(".about-meta > span")].map((e) => e.getBoundingClientRect());
      const box = card.getBoundingClientRect();
      const row = card.querySelector(".about-meta").getBoundingClientRect();
      const centre = (r) => Math.round(r.left + r.width / 2 - (box.left + box.width / 2));
      return { below: copyright.top >= version.bottom, sameLine: Math.abs(version.top - copyright.top) < 2,
        offsets: [centre(version), centre(copyright)],
        gaps: [version.left - row.left, copyright.left - version.right, row.right - copyright.right].map(Math.round) };
    });
    // RezPoint Inc. is a link in the same muted text as the version, not the accent colour or bold.
    const linkLook = await about.evaluate((card) => {
      const [link, text] = [card.querySelector(".about-meta a"), card.querySelector(".about-meta > span")].map(getComputedStyle);
      return { same: link.color === text.color && link.fontWeight === text.fontWeight, underline: link.textDecorationLine };
    });
    check(linkLook.same && linkLook.underline === "none", `RezPoint Inc. isn't highlighted (${JSON.stringify(linkLook)})`);
    const phone = await meta();
    check(phone.below && phone.offsets.every((o) => Math.abs(o) <= 2), `phone: the copyright sits under the version, both centred (${JSON.stringify(phone)})`);
    await about.screenshot({ path: "screenshots/about-phone.png" });
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.waitForTimeout(300);
    const wide = await meta();
    check(wide.below && wide.offsets.every((o) => Math.abs(o) <= 2),
      `wide: the copyright is on its own line under the version too, both centred (${JSON.stringify(wide)})`);
    await about.screenshot({ path: "screenshots/about-wide.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("radio", { name: "Settings", exact: true }).click({ timeout: 15000 });
    await page.getByText("Word of the Day", { exact: true }).waitFor();
    check(await page.getByText("Appearance", { exact: true }).count() === 0, "Profile → Settings has no Appearance setting");
    await page.waitForLoadState("networkidle");
    await context.close();
  }

  // Every screen and dialog: text contrast (axe-core), the chosen tab's colours,
  // equal content widths across pages, and nothing spilling sideways on a phone.
  const expectedTab = { light: ["rgb(21, 19, 43)", "rgb(244, 243, 251)"] };
  for (const scheme of ["light"]) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: scheme });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const audit = async (where, shot) => {
      await page.waitForTimeout(350);   // let sheets and dialogs finish animating in
      await page.addScriptTag({ content: AXE });
      const result = await page.evaluate(async () =>
        (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.flatMap((v) =>
          v.nodes.map((n) => `${n.target.join(" ")}: ${n.any.map((a) => a.message).join(" ")}`)));
      check(result.length === 0, `${scheme} · ${where}: text contrast${result.length ? "\n    " + result.slice(0, 6).join("\n    ") : ""}`);
      if (shot) await page.screenshot({ path: `screenshots/theme-${scheme}-${shot}.png` });
    };
    const tab = (name) => page.getByRole("button", { name, exact: true }).click();
    const widths = {};
    const width = async (name) => { widths[name] = Math.round((await page.locator(".page-content").first().boundingBox()).width); };

    await page.goto("http://localhost:4173/#today");
    await page.getByRole("heading", { name: /Welcome Back/ }).waitFor({ timeout: 15000 });
    await audit("Today", "today"); await width("Today");

    await tab("Flashcards");
    await audit("Flashcards", "flashcards"); await width("Flashcards");
    const chosen = await page.locator('.segmented [aria-checked="true"]').first().evaluate((el) => {
      const st = getComputedStyle(el);
      return [st.backgroundColor, st.color];
    });
    check(chosen[0] === expectedTab[scheme][0] && chosen[1] === expectedTab[scheme][1],
      `${scheme}: chosen tab is dark with light text (${chosen})`);
    await page.getByRole("button", { name: "Start", exact: true }).click();
    await audit("Flashcard card", "flashcard");
    await page.getByRole("button", { name: "I don't know" }).click();
    await audit("Flashcard answer");
    await page.getByRole("button", { name: "Close" }).click();
    await page.getByRole("button", { name: /My Words/ }).click();
    await audit("My Words", "my-words");
    await page.getByRole("button", { name: "How to Add Words" }).click();
    await audit("How to Add Words sheet", "help");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Select Words" }).click();
    await page.getByRole("checkbox", { name: "Select 바다" }).click();
    check(await page.getByRole("heading", { name: "1 Selected" }).isVisible(), `${scheme}: selecting a word counts it`);
    await audit("My Words selecting", "my-words-select");
    await page.getByRole("button", { name: "Done Selecting" }).click();

    await tab("Guides");
    await audit("Guides", "guides"); await width("Guides");
    await page.getByRole("button", { name: "Create Guide" }).click();
    await audit("Create Guide sheet", "create-guide");
    {
      const first = page.getByText("Connect AI First");
      if (await first.count()) {
        const setUp = page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: "Set Up" });
        const [fb, sb] = [await first.boundingBox(), await setUp.boundingBox()];
        check(!!fb && !!sb && Math.abs((fb.y + fb.height / 2) - (sb.y + sb.height / 2)) < 4 && sb.x > fb.x,
          `${scheme}: Connect AI First has its Set Up button on the same line`);
        check(!(await page.getByRole("dialog", { name: "Create Guide" }).textContent()).includes("Set it up once"),
          `${scheme}: Create Guide no longer says "Set it up once in Profile"`);
      }
    }
    {
      const claude = page.getByRole("button", { name: "Continue in Claude" });
      const gpt = page.getByRole("button", { name: /^Continue in ChatGPT/ });
      const row = page.locator(".continue-in").first();
      const copy = row.getByRole("button", { name: "Copy Request" });
      const card = () => row.evaluate((el) => el.closest(".card").getBoundingClientRect().toJSON());
      const shape = async () => {
        const [cb, gb, c, label, or, cp] = [await claude.boundingBox(), await gpt.boundingBox(), await card(),
          await row.getByText("Continue with", { exact: true }).boundingBox(), await row.getByText("or", { exact: true }).boundingBox(), await copy.boundingBox()];
        const mid = (b) => b.y + b.height / 2;
        return {
          same: Math.abs(cb.width - gb.width) <= 1 && Math.abs(cp.width - gb.width) <= 1,
          actionsLine: Math.abs(mid(cb) - mid(gb)) < 2 && Math.abs(mid(gb) - mid(or)) < 4 && Math.abs(mid(gb) - mid(cp)) < 2,
          order: cb.x < gb.x && gb.x + gb.width <= or.x && or.x + or.width <= cp.x,
          labelLeft: Math.abs(label.x - (c.left + 18)) <= 2, copyRight: Math.abs(cp.x + cp.width - (c.right - 18)) <= 2,
          labelBeside: Math.abs(mid(label) - mid(gb)) < 2,
        };
      };
      check(await claude.locator("svg.assistant-logo").count() === 1 && await gpt.locator("svg.assistant-logo").count() === 1
        && !(await claude.textContent()).trim() && !(await gpt.textContent()).trim() && !(await copy.textContent()).trim(),
        `${scheme}: the buttons are the app logos and a copy icon, without text`);
      check(!(await row.textContent()).replace(/Only with Plus Plans|Copy Request|Copied/g, "").includes("*")
        && await page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: /Copy Request/ }).count() === 1,
        `${scheme}: no *, and Copy Request only in the row`);
      check(await row.locator("[title]").count() === 0, `${scheme}: no browser tooltips (title) in the row, only our own`);
      let sh = await shape();
      check(sh.same && sh.actionsLine && sh.order && sh.labelLeft && sh.copyRight,
        `${scheme}: "Continue with" on the left; logos, "or" and the copy icon on one line on the right (${JSON.stringify(sh)})`);
      if ((page.viewportSize()?.width ?? 0) > 600) {
        check(sh.labelBeside, `${scheme}: on a wide screen "Continue with" is centred with the buttons`);
        for (const [btn, text] of [[gpt, "Only with Plus Plans"], [copy, "Copy Request"]]) {
          await btn.hover();
          await page.waitForTimeout(200);
          const tip = btn.locator("xpath=..").getByRole("tooltip");
          const [tb, c, dialog] = [await tip.boundingBox(), await card(),
            await page.getByRole("dialog", { name: "Create Guide" }).evaluate((el) => el.getBoundingClientRect().toJSON())];
          check(await tip.textContent() === text && await tip.evaluate((el) => getComputedStyle(el).opacity === "1")
            && tb.x >= c.left && tb.x + tb.width <= c.right && tb.y >= dialog.top,
            `${scheme}: hovering shows "${text}", fully inside the card`);
          await page.mouse.move(0, 0);
        }
      }
      if (process.env.SHOTS) {
        await gpt.hover(); await page.waitForTimeout(200);
        await row.locator("xpath=..").screenshot({ path: `${process.env.SHOTS}/continue-${scheme}-wide.png` });
        await page.mouse.move(0, 0);
      }
      const before = page.viewportSize();
      await page.setViewportSize({ width: 360, height: 780 });
      sh = await shape();
      {
        const [label, cb, c] = [await row.getByText("Continue with", { exact: true }).boundingBox(), await claude.boundingBox(), await card()];
        check(sh.same && sh.actionsLine && sh.order && sh.labelLeft && cb.y >= label.y + label.height - 1 && Math.abs(cb.x - (c.left + 18)) <= 2
          && (await copy.boundingBox()).x + 64 <= c.right - 18 + 1,
          `${scheme}: on a small phone the buttons are on their own line, left-aligned under "Continue with" (${JSON.stringify(sh)})`);
      }
      if (process.env.SHOTS) await row.screenshot({ path: `${process.env.SHOTS}/continue-${scheme}-narrow.png` });
      if (before) await page.setViewportSize(before);
      await copy.click();
      check(await row.getByRole("button", { name: "Copied" }).isVisible(), `${scheme}: the copy icon copies and reads "Copied"`);
    }
    check(await page.locator("textarea[aria-label='Focus']").getAttribute("rows") === "3", `${scheme}: focus box is three lines`);
    if (await page.getByText("Connect AI First").count()) {
      await page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: "Set Up" }).click();
      await page.waitForTimeout(400);
      const connector = page.locator("#connector");
      check(await page.getByRole("radio", { name: "Settings" }).getAttribute("aria-checked") === "true" && await connector.isVisible()
        && await connector.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }),
        `${scheme}: Set Up opens Profile on Settings, at Connector`);
      await tab("Guides");
    }
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await audit("Guide detail", "guide"); await width("Guide detail");
    await page.getByRole("button", { name: "Guide Options" }).click();
    check(await page.getByRole("menuitem", { name: "Edit Guide" }).isVisible(), `${scheme}: the ⋯ menu offers Edit Guide`);
    await page.getByRole("menuitem", { name: "Delete Guide" }).click();
    await audit("Delete confirmation", "confirm");
    await page.getByRole("button", { name: "Cancel" }).click();
    // A day's vocabulary is a section that starts closed.
    await page.getByRole("button", { name: "Vocabulary · 1" }).click();
    await page.locator(".guide-main .word-row").first().click();
    await audit("Word page", "word");
    await page.keyboard.press("Escape");

    await tab("Stats");
    await audit("Stats", "stats"); await width("Stats");
    const tiles = await page.locator(".tiles > *").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    check(new Set(tiles).size === 2 && tiles.filter((t) => t === tiles[0]).length === 3, `${scheme}: stats tiles are two even rows of three`);
    await page.locator(".bar-column").last().hover();
    await page.waitForTimeout(250);
    check(await page.locator(".bar-column").last().locator(".bar-tip").evaluate((e) => getComputedStyle(e).opacity) === "1",
      `${scheme}: hovering a bar shows its count`);
    const tones = await page.locator(".stat-tile").evaluateAll((els) => Object.fromEntries(els.map((e) =>
      [e.querySelector(".muted").textContent, getComputedStyle(e.querySelector("svg")).color])));
    const v = await page.evaluate(() => Object.fromEntries(["--orange", "--red", "--accent", "--green", "--yellow", "--text"].map((n) => {
      const probe = document.createElement("span"); probe.style.color = `var(${n})`; document.body.append(probe);
      const c = getComputedStyle(probe).color; probe.remove(); return [n, c];
    })));
    const wanted = { "Longest Day Streak": "--orange", "Days Studied": "--red", "Words Practiced": "--accent", "Words Mastered": "--green",
      "Accuracy": "--yellow", "Answers": "--text" };
    const wrong = Object.entries(wanted).filter(([name, token]) => tones[name] !== v[token]);
    check(wrong.length === 0, `${scheme}: stat icons are coloured${wrong.length ? " (" + wrong.map(([n]) => `${n}: ${tones[n]}`).join(", ") + ")" : ""}`);

    await tab("Profile");
    await audit("Profile", "profile"); await width("Profile");
    const selectsOnAbout = await page.locator("select").count();
    await page.getByRole("button", { name: "Sign Out" }).click();
    await audit("Sign-out confirmation");
    await page.getByRole("button", { name: "Cancel" }).click();
    // Profile → Settings: appearance, username, word of the day, voice and the connector.
    const settingsPart = () => page.getByRole("radio", { name: "Settings", exact: true }).click();
    await settingsPart();
    await audit("Profile settings", "profile-settings");
    check(selectsOnAbout === 0 && await page.locator("select").count() === 2 && await page.locator(".language-row select").count() === 2,
      `${scheme}: the only selects are the two languages, in Settings`);
    check(await page.getByRole("combobox", { name: "Your Language", exact: true }).inputValue() === "en"
      && await page.getByRole("combobox", { name: "Language to Learn", exact: true }).isDisabled() === !LEARNING[1]
      && await page.locator(".card").first().getByText("Languages", { exact: true }).isVisible(),
      `${scheme}: Settings starts with Languages: Your Language, and Language to Learn${LEARNING[1] ? "" : " locked"}`);
    check((await page.getByRole("combobox", { name: "Your Language", exact: true }).locator("option:disabled").allInnerTexts()).join() === "한국어",
      `${scheme}: in Settings, Your Language can't be the one they learn`);

    // Connector: one link per account. Creating shows it; the only way to a new one is to turn it off first.
    db.connector_tokens = [];
    await page.reload();
    await settingsPart();
    await page.getByRole("button", { name: "Create Connector Link" }).click();
    await page.getByRole("button", { name: "Copy Connector Link" }).waitFor();
    const link = page.locator(".connector-link");
    check((await link.innerText()).trim().endsWith("?key=kt_************") && !(await page.locator("#connector").innerHTML()).includes("e2etestkey")
      && await page.getByRole("button", { name: /Create/ }).count() === 0, `${scheme}: an active link shows with its key hidden, and no button to make another`);
    const [linkBox, copyBox] = [await link.boundingBox(), await link.getByRole("button", { name: "Copy Connector Link" }).boundingBox()];
    check(linkBox.x + linkBox.width - copyBox.x - copyBox.width <= 8, `${scheme}: the link is copied with the icon at the right of its box`);
    // Without the clipboard's permission, what's copied goes through here.
    await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copiedText = text; }; });
    await link.getByRole("button", { name: "Copy Connector Link" }).click();
    await link.getByRole("button", { name: "Copied" }).waitFor();
    check(await page.evaluate(() => window.copiedText) === "https://www.korimal.com/mcp?key=kt_e2etestkey", `${scheme}: the icon copies the whole link`);
    const outlines = await page.getByRole("button", { name: /^(Turn Off Connector|Delete Account)$/ }).evaluateAll((all) =>
      all.map((b) => { const s = getComputedStyle(b); return [s.color, s.borderTopWidth, s.borderTopColor, s.backgroundColor, b.offsetHeight].join(" "); }));
    check(outlines.length === 2 && outlines[0] === outlines[1] && !outlines[0].includes(" 0px "), `${scheme}: Turn Off Connector looks like Delete Account (${outlines.join(" | ")})`);
    await audit("Profile with a connector link");
    await page.getByRole("button", { name: "Turn Off Connector" }).click();
    check(await page.getByRole("alertdialog", { name: "Turn Off the Connector?" }).isVisible(), `${scheme}: turning off the link asks first`);
    await page.getByRole("button", { name: "Turn Off", exact: true }).click();
    await page.getByRole("button", { name: "Create Connector Link" }).waitFor();
    check(db.connector_tokens.length === 0, `${scheme}: turning off removes the link`);
    // A link made on another device shows here too.
    db.connector_tokens = [{ user_id: USER, token: "kt_otherdevice" }];
    await page.reload();
    await settingsPart();
    await page.locator(".connector-link").waitFor({ timeout: 10000 });
    check(!(await page.locator("#connector").innerHTML()).includes("otherdevice"), `${scheme}: a link made on another device shows here, its key hidden too`);
    db.connector_tokens = [];

    // The Profile tab uses the learner's picture when there is one; an old default picture shows the default preset.
    db.profiles[0].avatar = "Rocket";
    await page.reload();
    await page.locator("img.tab-avatar").first().waitFor({ timeout: 10000 });
    check(await page.locator("img.tab-avatar").first().evaluate((img) => img.complete && img.naturalWidth > 0), `${scheme}: profile tab shows the picture`);
    // The picture is the other tabs' icon size, so it isn't bigger and its label lines up with theirs.
    const tabSizes = await page.evaluate(() => [document.querySelector("img.tab-avatar").getBoundingClientRect().height,
      document.querySelector(".tabs .tab:not(.profile-tab) .tab-icon svg").getBoundingClientRect().height]);
    check(tabSizes[0] === tabSizes[1], `${scheme}: the profile tab's picture is the icons' size (${tabSizes})`);
    db.profiles[0].avatar = "default:3";
    await page.reload();
    await page.locator("img.tab-avatar").first().waitFor({ timeout: 10000 });
    check((await page.locator("img.tab-avatar").first().getAttribute("src")) === "/profile/Astro.png", `${scheme}: an old default picture shows the default preset`);
    delete db.profiles[0].avatar;
    await page.reload();
    await page.getByRole("heading", { name: "Profile" }).waitFor();

    check(new Set(Object.values(widths)).size === 1, `${scheme}: every page has the same content width (${JSON.stringify(widths)})`);

    // Phone: nothing should spill off the side of any page.
    await page.setViewportSize({ width: 375, height: 812 });
    for (const name of ["Today", "Flashcards", "Guides", "Stats", "Profile"]) {
      await tab(name);
      await page.waitForTimeout(200);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check(overflow <= 0, `${scheme} · phone ${name}: no sideways scrolling${overflow > 0 ? ` (${overflow}px too wide)` : ""}`);
    }
    await page.waitForLoadState("networkidle");
    await context.close();
  }
  for (const scheme of ["light", "dark"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, colorScheme: scheme });
    await page.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await page.goto("http://localhost:4173/");
    await page.getByRole("button", { name: "Sign in with Apple" }).waitFor();
    await page.addScriptTag({ content: AXE });
    const bad = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.length);
    check(bad === 0, `${scheme} · sign-in page: text contrast`);
    await page.close();
  }


  // Loading: while the data is on its way, pages show a spinner instead of half-loaded content.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    let slow = true;
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", async (route) => {
      if (slow && route.request().url().includes("/rest/v1/")) await new Promise((r) => setTimeout(r, 1500));
      return fakeSupabase(route);
    });
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    await page.locator(".loading-spinner").waitFor({ timeout: 5000 });
    check(await page.getByRole("status", { name: "Loading" }).isVisible() && await page.getByText("Word of the Day").count() === 0,
      "Today shows a spinner, not the word, until the data arrives");
    const spin = await page.locator(".loading-spinner span").evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).borderRadius]);
    check(spin[0] === "spin" && spin[1] === "50%", `loading is a turning circular spinner (${spin})`);
    await page.getByText("Word of the Day").waitFor({ timeout: 10000 });
    check(await page.locator(".loading-spinner").count() === 0, "the spinner goes once the word of the day has loaded");
    slow = false;
    for (const name of ["Flashcards", "Guides", "Stats", "Profile"]) {
      await page.getByRole("button", { name, exact: true }).click();
      check(await page.locator(".loading-spinner").count() === 0, `${name}: no spinner once loaded`);
    }
    slow = true;
    await page.reload();
    await page.locator(".loading-spinner").waitFor({ timeout: 5000 });
    check(await page.locator(".loading-spinner").isVisible() && await page.locator(".profile-name").count() === 0,
      "Profile also waits with a spinner while loading");
    await page.locator(".profile-name").waitFor({ timeout: 10000 });
    await context.close();
  }

  // The account was deleted on another device. Opening the app here (its sign-in still saved, no username on the
  // server any more) goes to the sign-in page, not onboarding, with no error; so does a save refused because the
  // account is gone.
  {
    const savedProfiles = db.public_profiles;
    db.public_profiles = [];
    USER_GONE = true;
    let context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1");
      localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value); } }, JSON.stringify(session));
    let page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 15000 });
    check(await page.getByText("Welcome to Korimal").count() === 0 && await page.locator(".toast").count() === 0
      && await page.getByText(/violates|foreign key|Sync failed/i).count() === 0,
      "deleted on another device: opening the app goes to sign-in, not onboarding, with no error");
    check(await page.evaluate(() => localStorage.getItem("sb-nxlsnpzfbazwlccxtwpt-auth-token")) === null,
      "deleted on another device: this browser's saved sign-in is cleared");
    await context.close();
    USER_GONE = false;
    db.public_profiles = savedProfiles;

    // Signed in and set up; then the account is deleted elsewhere and the next save is refused.
    context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1");
      localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value); } }, JSON.stringify(session));
    page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    await page.getByRole("checkbox", { name: "Read the greetings list" }).waitFor({ timeout: 15000 });
    USER_GONE = true;
    SAVES_FAIL_FK = true;
    await page.getByRole("checkbox", { name: "Read the greetings list" }).click();
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 8000 });
    check(await page.locator(".toast").count() === 0 && await page.getByText(/violates|foreign key|Couldn't/i).count() === 0,
      "a save refused because the account is gone: sign-in, with no error");
    USER_GONE = false;
    SAVES_FAIL_FK = false;
    await context.close();
  }

  // Coming back to the tab fires visibilitychange and focus together, in either order: everything loads once, not twice.
  // Either one alone (focus, when the window regains it with the tab already showing) still loads everything. A load the
  // app asks for itself isn't held back by a return just before it, and coming back signs out an account deleted on
  // another device meanwhile.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    let asked = [];   // what the page asks Supabase for: tables, rpc/ functions, and user (the account check)
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", (route) => {
      asked.push(new URL(route.request().url()).pathname.replace(/^\/(rest|auth)\/v1\//, ""));
      return fakeSupabase(route);
    });
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#profile");
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Create Connector Link" }).waitFor({ timeout: 15000 });
    // Over a second, so the next return isn't taken for this one, and until nothing more goes out.
    const settle = async () => {
      await page.waitForTimeout(1200);
      for (let seen = 0; seen !== asked.length;) { seen = asked.length; await page.waitForTimeout(200); }
    };
    /** Fires the events in one go (then presses a button straight away, if given) and lists what the page asks for. */
    const comeBack = async (events, button) => {
      asked = [];
      await page.evaluate(([names, label]) => {
        for (const name of names) (name === "focus" ? window : document).dispatchEvent(new Event(name, { bubbles: true }));
        if (label) [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label).click();
      }, [events, button]);
      await settle();
      return [...asked].sort();
    };
    await settle();
    const focus = await comeBack(["focus"]);
    const shown = await comeBack(["visibilitychange"]);
    const everything = (paths) => new Set(paths).size === paths.length
      && ["profiles", "guide_tasks", "practice_attempts", "rpc/my_friends", "user", "rpc/my_account_status"].every((p) => paths.includes(p));
    check(everything(focus) && everything(shown), `focus or visibilitychange alone loads everything, once (${focus.length} and ${shown.length} requests)`);
    for (const events of [["visibilitychange", "focus"], ["focus", "visibilitychange"]]) {
      const both = await comeBack(events);
      check(everything(both) && both.join() === focus.join(),
        `${events.join(" and ")} together load everything once, not twice (${both.length} requests, ${new Set(both).size} different)`);
    }
    // Create Connector Link, refused because another device just made one, loads again to show it.
    db.connector_tokens = [{ user_id: USER, token: "kt_otherdevice" }];
    const refused = await comeBack(["visibilitychange", "focus"], "Create Connector Link");
    check(refused.filter((p) => p === "guide_tasks").length === 2 && await page.locator(".connector-link").isVisible(),
      "a load the app asks for itself still runs right after coming back to the tab");
    db.connector_tokens = [];
    USER_GONE = true;
    await comeBack(["visibilitychange", "focus"]);
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 8000 });
    check(await page.evaluate(() => localStorage.getItem("sb-nxlsnpzfbazwlccxtwpt-auth-token")) === null && await page.locator(".toast").count() === 0,
      "deleted on another device: coming back to the tab signs out, with no error");
    USER_GONE = false;
    await context.close();
  }

  // My Words: select several words and delete them together.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#flashcards");
    await page.getByRole("button", { name: /My Words/ }).click();
    await page.getByRole("button", { name: "Select Words" }).click();
    check(await page.getByRole("button", { name: "Delete", exact: true }).isDisabled(), "delete is off until a word is selected");
    await page.getByRole("button", { name: "Select All" }).click();
    check(await page.getByRole("heading", { name: "2 Selected" }).isVisible(), "Select All picks every word");
    await page.getByRole("button", { name: "Delete 2 Words" }).click();
    check(await page.getByRole("alertdialog", { name: "Delete 2 Words?" }).isVisible(), "deleting several words asks first");
    await page.getByRole("button", { name: "Cancel" }).click();
    savedWords = db.custom_words.map((w) => ({ ...w }));
    check(db.custom_words.length === 2, "cancel keeps the words");
    await page.getByRole("checkbox", { name: "Select 역" }).click();   // untick one
    await page.getByRole("button", { name: "Delete 1 Word" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await page.getByRole("heading", { name: "My Words" }).waitFor();
    // The list updates at once; wait for the delete itself to reach the (fake) server.
    for (let i = 0; i < 50 && db.custom_words.length === 2; i++) await page.waitForTimeout(100);
    const gone = savedWords.filter((w) => !db.custom_words.some((k) => k.id === w.id)).map((w) => w.hangul);
    check(gone.length === 1 && gone[0] === "바다", `only the selected word is deleted (${gone})`);
    check(await page.getByText("역").first().isVisible() && await page.getByRole("checkbox").count() === 0,
      "the rest stay, and selecting ends");
    await page.screenshot({ path: "screenshots/my-words-after-delete.png" });
    await context.close();
  }

  // Plans: a free account holds 2 guides at a time and sees the count with Upgrade to Pro; Pro sees a badge and no limit.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const limit = page.locator(".guide-limit");
    await page.goto("http://localhost:4173/#guides");
    await page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" }).waitFor({ timeout: 15000 });
    await page.getByRole("heading", { name: "Study Guides" }).waitFor();
    check(await limit.count() === 0, "free, 1 guide: no limit note until both guides are used");
    check(await page.getByRole("button", { name: "Open Translate" }).count() === 0, "free: Study Guides has no Translate button");
    check(await page.locator(".page-header").getByRole("button", { name: "Upgrade to Pro" }).count() === 0,
      "free: no Upgrade to Pro in the page header on the web (the sidebar has it)");
    // The sidebar's Upgrade to Pro: pointed at, what Pro adds shows; a click opens it to stay, with checkout.
    const sideUpgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
    const look = await sideUpgrade.evaluate((el) => [getComputedStyle(el).opacity, el.getAttribute("aria-disabled")]);
    check(look[0] === "1" && look[1] === null, `free: the sidebar's Upgrade to Pro is a normal button now that checkout is set up (${look})`);
    // The size of Start Free Trial: compact and centred, not the sidebar's width.
    const [upgradeBox, planBox] = [await sideUpgrade.boundingBox(), await page.locator(".tabs-plan").boundingBox()];
    check(Math.round(upgradeBox.height) === 36 && upgradeBox.width < planBox.width * 0.9
      && Math.abs(upgradeBox.x + upgradeBox.width / 2 - (planBox.x + planBox.width / 2)) < 2,
      `the sidebar's Upgrade to Pro is Start Free Trial's size, centred (${Math.round(upgradeBox.width)}×${Math.round(upgradeBox.height)} in ${Math.round(planBox.width)})`);
    await sideUpgrade.hover();
    await page.getByRole("dialog", { name: "Upgrade to Pro" }).waitFor();
    await sideUpgrade.click();
    await page.mouse.move(700, 600);
    await page.waitForTimeout(300);
    const kept = page.getByRole("dialog", { name: "Upgrade to Pro" });
    check(await kept.count() === 1 && await kept.getByRole("radiogroup", { name: "Billing" }).count() === 1
      && await kept.getByRole("button", { name: "Start Free Trial" }).count() === 1,
      "clicking the sidebar's Upgrade to Pro keeps it open, with Monthly/Yearly and Start Free Trial");
    await page.keyboard.press("Escape");
    await kept.waitFor({ state: "detached" });
    // No floating Notes button on the Study Guides list.
    check(await page.locator(".fab").count() === 0, "Study Guides has no floating Notes button");
    const second = { ...db.study_guides[0], id: "55555555-5555-4555-8555-555555555556", title: "Second Guide", created_at: stamp };
    db.study_guides.push(second);
    await page.reload();
    await limit.getByText("2 of 2 guides").waitFor({ timeout: 15000 });
    check(await limit.getByText("You've maxed out your guides. Upgrade to Pro for Unlimited Guides").isVisible(),
      "free, 2 guides: Guides says the guides are maxed out");
    const [note, button] = [await limit.locator(".guide-limit-text").boundingBox(), await limit.getByRole("button").boundingBox()];
    check(button.x > note.x + note.width - 1 && button.y < note.y + note.height && note.y < button.y + button.height,
      "free, 2 guides: Upgrade to Pro sits to the right of the note, in line with it");
    await page.screenshot({ path: "screenshots/guides-limit-reached.png" });
    // The sidebar's Upgrade to Pro, pointed at: what Pro adds floats up inside the sidebar (a ✓ and the feature per
    // line, then both prices and the free trial centred at the bottom), with no button, and goes when the pointer leaves.
    const fromButton = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
    await fromButton.hover();
    const upgrade = page.getByRole("dialog", { name: "Upgrade to Pro" });
    await upgrade.waitFor();
    await page.waitForTimeout(350);
    const [modalBox, buttonBox] = [await upgrade.boundingBox(), await fromButton.boundingBox()];
    const order = await upgrade.evaluate((el) => {
      const list = el.querySelector(".upgrade-benefits").getBoundingClientRect(); const price = el.querySelector(".upgrade-price-block");
      const box = price.getBoundingClientRect(); const card = el.getBoundingClientRect();
      return { below: box.top >= list.bottom, centred: Math.abs((box.left + box.right) / 2 - (card.left + card.right) / 2) < 2, last: el.lastElementChild === price };
    });
    const priceText = (await upgrade.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
    check(priceText === "$5.99/mo or $59.99/yr" && (await upgrade.locator(".upgrade-trial").innerText()).trim() === "7-day free trial"
      && await upgrade.getByText("Coming Soon").count() === 0
      && await upgrade.locator(".upgrade-benefits li").count() === 5 && await upgrade.getByRole("button").count() === 0
      && order.below && order.centred && order.last,
      `Upgrade to Pro on hover: five things Pro adds, then both prices and the trial centred at the bottom, no button (${priceText}, ${JSON.stringify(order)})`);
    check(modalBox.y + modalBox.height <= buttonBox.y + 1, "Upgrade to Pro floats up above the button that opened it");
    const sideBox = await page.locator(".tabs").boundingBox();
    const lines = await upgrade.locator(".upgrade-benefits li").allInnerTexts();
    check(modalBox.x >= sideBox.x && modalBox.x + modalBox.width <= sideBox.x + sideBox.width
      && await upgrade.locator(".upgrade-check").count() === 5 && await upgrade.getByText("Free:").count() === 0
      && JSON.stringify(lines) === JSON.stringify(["Unlimited Study Guides", "Unlimited Guide Timeframes", "Unlimited “My Words”",
        "Offline Mode in Apps", "Custom Profile Photo"])
      && await upgrade.locator(".pro-badge").count() === 0 && await upgrade.getByText("Korimal Pro").count() === 0,
      `Upgrade to Pro fits inside the sidebar: a ✓ and the feature per line, then the price, no badge or Korimal Pro title (${lines.join(" | ")})`);
    const unselectable = await page.evaluate(() => ["upgrade-modal", "tabs"].map((c) => getComputedStyle(document.querySelector(`.${c}`)).userSelect));
    check(unselectable.every((v) => v === "none"), `the modal and the sidebar can't be selected (${unselectable})`);
    await page.screenshot({ path: "screenshots/upgrade-modal.png" });
    await page.mouse.move(900, 500);
    await upgrade.waitFor({ state: "detached" });
    check(true, "the sidebar's Upgrade to Pro hides what Pro adds when the pointer leaves");
    await page.getByRole("button", { name: "Create Guide" }).click();
    const sheet = page.getByRole("dialog", { name: "Create Guide" });
    check(await sheet.getByText(/maxed out/).count() === 0 && await sheet.getByRole("button", { name: "Upgrade to Pro" }).count() === 0,
      "Create Guide has no limit note or button");
    // Free accounts: guides of up to a week. A longer length opens Upgrade to Pro instead.
    const modal = page.getByRole("dialog", { name: "Upgrade to Pro" });
    await sheet.getByRole("radio", { name: "2 weeks" }).click();
    await modal.waitFor();
    check(await sheet.getByRole("radio", { name: "1 week" }).getAttribute("aria-checked") === "true",
      "free: 2 weeks opens Upgrade to Pro and keeps 1 week");
    // Opened with a click: the same list, then Monthly/Yearly, the price, the small Start Free Trial and what it means.
    const cta = modal.getByRole("button", { name: "Start Free Trial" });
    await page.waitForTimeout(350);   // it has finished growing in
    const ctaLook = await cta.evaluate((b) => {
      const st = getComputedStyle(b); const card = b.closest(".upgrade-modal").getBoundingClientRect(); const r = b.getBoundingClientRect();
      const price = b.closest(".upgrade-modal").querySelector(".upgrade-price").getBoundingClientRect();
      return { opacity: st.opacity, disabled: b.disabled, height: Math.round(r.height), below: r.top >= price.bottom,
        centred: Math.abs((r.left + r.right) / 2 - (card.left + card.right) / 2) < 2, narrow: r.width < card.width * 0.8 };
    });
    check(ctaLook.opacity === "1" && !ctaLook.disabled && ctaLook.height === 36 && ctaLook.below && ctaLook.centred && ctaLook.narrow,
      `clicked open: the small Start Free Trial, centred under the price (${JSON.stringify(ctaLook)})`);
    const billing = modal.getByRole("radiogroup", { name: "Billing" });
    const priceNow = async () => (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
    const terms = () => modal.locator(".upgrade-terms").innerText();
    const saving = modal.locator(".upgrade-saving");
    // Top to bottom: what Pro adds, "Free for 7 days, then", the price, the saving's line, "Cancel anytime.", Start Free
    // Trial, then Monthly / Yearly at the bottom.
    const cardOrder = await modal.evaluate((m) => [".upgrade-benefits", ".upgrade-lead", ".upgrade-price", ".upgrade-saving",
      ".upgrade-terms", ".upgrade-cta", "[role=radiogroup]"].map((sel) => m.querySelector(sel)?.getBoundingClientRect().top ?? -1));
    check(cardOrder.every((top, i) => top >= 0 && (i === 0 || top > cardOrder[i - 1])),
      `clicked open: features, Free for 7 days, the price, the saving, Cancel anytime, Start Free Trial, then the tabs (${cardOrder.map(Math.round)})`);
    const monthlyHeight = (await modal.boundingBox()).height;
    check(await billing.getByRole("radio", { name: "Monthly" }).getAttribute("aria-checked") === "true" && await priceNow() === "$5.99/month"
      && await modal.locator(".upgrade-lead").innerText() === "Free for 7 days, then" && await terms() === "Cancel anytime."
      && !(await saving.isVisible()),
      `clicked open: Monthly first, "Free for 7 days, then" $5.99/month "Cancel anytime.", no saving (${await priceNow()})`);
    await billing.getByRole("radio", { name: "Yearly" }).click();
    const yearlyHeight = (await modal.boundingBox()).height;
    const [priceBox, savingBox] = [await modal.locator(".upgrade-price").boundingBox(), await saving.boundingBox()];
    check(await priceNow() === "$59.99/year" && await saving.isVisible() && await saving.innerText() === "2 months free"
      && savingBox.y >= priceBox.y + priceBox.height - 1 && Math.abs(savingBox.x + savingBox.width / 2 - (priceBox.x + priceBox.width / 2)) < 2,
      `Yearly: $59.99/year, with 2 months free centred on the line under it (${await priceNow()})`);
    check(Math.abs(yearlyHeight - monthlyHeight) < 1, `switching Monthly/Yearly keeps the card's height (${monthlyHeight} / ${yearlyHeight})`);
    await page.screenshot({ path: "screenshots/upgrade-yearly.png" });
    await billing.getByRole("radio", { name: "Monthly" }).click();
    await page.screenshot({ path: "screenshots/upgrade-from-length.png" });
    // No ✕: a click outside closes it.
    check(await modal.getByRole("button", { name: "Close" }).count() === 0, "Upgrade to Pro has no ✕ (a click outside or Esc closes it)");
    await page.mouse.click(5, 5);
    await modal.waitFor({ state: "detached" });
    await sheet.getByRole("button", { name: "More days" }).click();
    await modal.waitFor();
    check(await sheet.getByText("7 days").isVisible(), "free: + past 7 days opens Upgrade to Pro");
    await page.keyboard.press("Escape");
    await modal.waitFor({ state: "detached" });
    await page.keyboard.press("Escape");
    // On a phone too, the button stays to the right of the note.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(200);
    const [noteP, buttonP] = [await limit.locator(".guide-limit-text").boundingBox(), await limit.getByRole("button").boundingBox()];
    check(buttonP.y >= noteP.y + noteP.height - 1 && Math.abs(buttonP.width - noteP.width) < 2,
      "phone, 2 guides: Upgrade to Pro sits under the note, full width");
    await page.screenshot({ path: "screenshots/guides-limit-phone.png" });
    await page.setViewportSize({ width: 1280, height: 860 });
    PLAN = "pro";
    await page.reload();
    const badge = page.locator(".tabs .pro-badge");
    await badge.waitFor({ timeout: 15000 });
    check((await badge.boundingBox()).y < (await page.locator(".tab.text-size").boundingBox()).y, "pro: the sidebar shows a Pro badge above Text Size");
    check(await limit.count() === 0 && await page.getByRole("button", { name: "Upgrade to Pro" }).count() === 0, "pro: no limit note or Upgrade button (header included)");
    // Translate is beside + here, for Pro (and Max); a free account has it in a guide only.
    const headerButtons = await page.locator(".page-actions button").evaluateAll((all) => all.map((b) => b.ariaLabel));
    check(headerButtons.join(", ") === "Open Translate, Create Guide", `pro: Study Guides has Translate beside + (${headerButtons.join(", ")})`);
    await page.getByRole("button", { name: "Open Translate" }).click();
    await page.getByRole("dialog", { name: "Translate" }).locator("textarea").waitFor();
    await page.screenshot({ path: "screenshots/guides-translate.png" });
    await page.getByRole("dialog", { name: "Translate" }).getByRole("button", { name: "Close" }).click();
    await page.getByRole("dialog", { name: "Translate" }).waitFor({ state: "detached" });
    await page.screenshot({ path: "screenshots/guides-pro.png" });
    // The Pro badge shines when pointed at and opens what Pro adds, without the price or a button.
    await badge.hover();
    await page.waitForTimeout(400);
    const shine = await badge.evaluate((el) => getComputedStyle(el, "::after").transform);
    check(shine !== "none" && !shine.includes("-"), `pro: pointing at the badge sweeps a shine across it (${shine})`);
    check(await badge.locator(".sparks").count() === 0, "pro: the badge has no sparks, which are Max's");
    // Pointing at the badge shows what Pro adds (inside the sidebar, a ✓ and the feature on each line, no price, no
    // buttons); it goes when the pointer leaves.
    const features = page.getByRole("dialog", { name: "Korimal Pro" });
    await features.waitFor();
    await page.waitForTimeout(350);
    const [side, card] = [await page.locator(".tabs").boundingBox(), await features.boundingBox()];
    check(await features.locator(".upgrade-benefits li").count() === 5 && await features.locator(".upgrade-check").count() === 5
      && await features.locator(".upgrade-price-block, .upgrade-checkout, .upgrade-price").count() === 0
      && await features.getByRole("button").count() === 0 && await features.getByText("Free:").count() === 0
      && await features.locator(".pro-badge").count() === 0 && await features.getByText("Korimal Pro").count() === 0,
      "pro: hovering the badge shows what Pro adds: a ✓ and the feature per line, no price, no buttons, no ✕");
    check(card.x >= side.x && card.x + card.width <= side.x + side.width, "pro: what Pro adds fits inside the sidebar");
    await page.screenshot({ path: "screenshots/pro-features.png" });
    await page.mouse.move(700, 400);
    await features.waitFor({ state: "detached" });
    check(true, "pro: it goes when the pointer leaves the badge");
    // Sidebar buttons: a 2px border like the profile card's, and the label centred against the icon.
    const tab = page.locator(".tab.on").first();
    const [tabBox, labelBox, border] = await tab.evaluate((el) => {
      const label = [...el.children].find((c) => !c.classList.contains("tab-icon"));
      const r = el.getBoundingClientRect(); const l = label.getBoundingClientRect();
      return [{ y: r.y, h: r.height }, { y: l.y, h: l.height }, getComputedStyle(el).borderTopWidth];
    });
    const off = Math.abs((labelBox.y + labelBox.h / 2) - (tabBox.y + tabBox.h / 2));
    check(border === "2px" && off < 1, `sidebar: 2px border and the label centred (border ${border}, ${off.toFixed(2)}px off centre)`);
    // Pro: upload your own photo in Edit Profile; it's saved as a small JPEG.
    const before = db.profiles[0].avatar;
    await page.getByRole("button", { name: "Profile", exact: true }).click();
    await page.getByRole("button", { name: "Change profile picture" }).click();
    const editor = page.getByRole("dialog", { name: "Edit Profile" });
    const [picker] = await Promise.all([page.waitForEvent("filechooser"), editor.getByRole("radio", { name: "Upload your own photo" }).click()]);
    await picker.setFiles("public/profile/Chess.png");
    await editor.locator(".onboarding-avatar img[src^='data:image/jpeg']").waitFor();
    check(await editor.getByRole("radio", { name: "Your photo. Choose another" }).getAttribute("aria-checked") === "true"
      && await editor.locator('[role="radio"][aria-checked="true"]').count() === 1, "pro: the upload tile shows the photo, chosen instead of a preset");
    await page.screenshot({ path: "screenshots/edit-profile-pro.png" });
    await editor.getByRole("button", { name: "Save" }).click();
    // Wait for the save itself to reach the (fake) server, not just for the network to go quiet.
    for (let i = 0; i < 50 && db.profiles[0].avatar === before; i++) await page.waitForTimeout(100);
    const photo = db.profiles[0].avatar ?? "";
    check(photo.startsWith("/9j/") && photo.length < 24000, `pro: the photo is saved as a small JPEG (${photo.length} characters)`);
    check((await page.locator(".profile-card img.avatar").getAttribute("src")).startsWith("data:image/jpeg"), "pro: the profile card shows the photo");
    db.profiles[0].avatar = before;
    PLAN = "free";
    db.study_guides = db.study_guides.filter((g) => g.id !== second.id);
    await context.close();
  }

  // Korimal Pro through Stripe: Start Free Trial goes to Stripe's checkout (monthly or yearly); the way back shows Welcome
  // to Korimal Pro once the plan says Pro; Profile shows the subscription with Manage Subscription (Stripe's portal).
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, stripePages);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    billingCalls = [];
    await page.goto("http://localhost:4173/#today");
    const sideUpgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
    await sideUpgrade.waitFor({ timeout: 15000 });
    await sideUpgrade.click();
    const modal = page.getByRole("dialog", { name: "Upgrade to Pro" });
    await modal.getByRole("radio", { name: "Yearly" }).click();
    // Refused (already Pro, say): the reason shows under the button, which works again.
    CHECKOUT_ERROR = "You already have Pro. Manage it in Profile.";
    await modal.getByRole("button", { name: "Start Free Trial" }).click();
    await modal.getByRole("alert").waitFor();
    check(await modal.getByRole("alert").innerText() === CHECKOUT_ERROR && await modal.getByRole("button", { name: "Start Free Trial" }).isEnabled()
      && page.url().startsWith("http://localhost:4173"), "checkout refused: the reason shows in the popup and Start Free Trial works again");
    await page.screenshot({ path: "screenshots/upgrade-checkout-error.png" });
    CHECKOUT_ERROR = null;
    await Promise.all([page.waitForURL(/checkout\.stripe\.com/), modal.getByRole("button", { name: "Start Free Trial" }).click()]);
    check(billingCalls.length === 2 && billingCalls.every((c) => c.route === "checkout" && c.body.interval === "year"),
      `Start Free Trial asks the billing function for a yearly checkout and goes to Stripe's page (${JSON.stringify(billingCalls)})`);

    // Back from Stripe before its webhook has made the account Pro: Setting up Pro…, then the welcome once it has.
    PLAN = "free";
    await page.goto("http://localhost:4173/?checkout=success#profile");
    const welcome = page.getByRole("dialog", { name: "Welcome to Korimal Pro" });
    await welcome.getByText("Setting up Pro…").waitFor({ timeout: 15000 });
    check(!page.url().includes("checkout=") && page.url().endsWith("#profile"), `the way back takes ?checkout= out of the address (${page.url()})`);
    await page.screenshot({ path: "screenshots/checkout-waiting.png" });
    PLAN = "pro";
    SUBSCRIPTION = { source: "stripe", status: "trialing", interval: "year", renews_at: "2026-12-04T12:00:00Z", trial_end: "2026-12-04T12:00:00Z",
      trial_available: false };
    await welcome.getByText("Your 7-day free trial has started. It ends Dec 4, then $59.99/year.").waitFor({ timeout: 8000 });
    check(await welcome.locator(".upgrade-benefits li").count() === 5 && await welcome.getByText("Setting up Pro…").count() === 0,
      "once the plan says Pro: the welcome gives the trial's end and the price, then what Pro adds");
    await page.screenshot({ path: "screenshots/checkout-welcome.png" });
    await welcome.getByRole("button", { name: "Done" }).click();
    await welcome.waitFor({ state: "detached" });

    // Profile → About on a wide screen: no Pro card (the sidebar has the Pro badge, Settings the subscription).
    const card = page.locator(".plan-profile");
    check(!(await card.isVisible()) && await page.locator(".tabs .pro-badge").isVisible(),
      "pro through Stripe, wide screen: About has no Pro card, and the sidebar has the Pro badge");

    // Settings → Account: Blocked, then the subscription (Manage and Cancel Subscription), then Delete Account.
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    const settings = page.locator(".subscription-settings");
    await settings.waitFor();
    const subLine = settings.locator(".subscription-line");
    const [blockedBox, subBox, deleteBox] = [await page.getByRole("button", { name: /Blocked/ }).boundingBox(), await settings.boundingBox(),
      await page.getByRole("button", { name: "Delete Account" }).boundingBox()];
    check(blockedBox.y < subBox.y && subBox.y + subBox.height <= deleteBox.y && await subLine.innerText() === "Free trial until Dec 4, then $59.99/year.",
      `Settings → Account: the subscription sits between Blocked and Delete Account, with where it stands (${await subLine.innerText()})`);
    // The renewing icon, the title with its line lined up under the title's text, and Manage and Cancel on the right.
    const subLayout = await settings.evaluate((el) => {
      const box = (q) => el.querySelector(q).getBoundingClientRect();
      const [title, line, buttons, row] = [box(".subscription-title"), box(".subscription-line"), box(".subscription-buttons"), el.getBoundingClientRect()];
      return { aligned: Math.abs(title.left - line.left) < 1, right: Math.abs(buttons.right - row.right) < 2 && buttons.left > title.right,
        beside: buttons.top < line.bottom && buttons.bottom > title.top,
        icon: el.querySelector(".subscription-icon path")?.getAttribute("d")?.startsWith("M20 11a8") ?? false };
    });
    check(subLayout.aligned && subLayout.right && subLayout.beside && subLayout.icon,
      `wide screen: the line sits under the title's text, Manage and Cancel are on the right beside them, and the icon renews (${JSON.stringify(subLayout)})`);
    check(JSON.stringify(await settings.getByRole("button").allInnerTexts()) === JSON.stringify(["Manage", "Cancel"]),
      "the buttons say Manage and Cancel, without \"Subscription\"");
    await settings.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "screenshots/settings-subscription.png" });
    // Cancel asks first: Keep Pro changes nothing.
    await settings.getByRole("button", { name: "Cancel", exact: true }).click();
    const confirm = page.getByRole("alertdialog", { name: "Cancel Korimal Pro?" });
    await confirm.waitFor();
    check(await confirm.getByText("Your free trial ends Dec 4 and you won't be charged.").isVisible()
      && await confirm.getByRole("button", { name: "Keep Pro" }).isVisible(),
      "Cancel asks first: the trial ends without a charge, with Keep Pro");
    await page.waitForTimeout(250);   // it has finished rising in
    const oneLine = await confirm.evaluate((el) => [...el.querySelectorAll(".confirm-buttons .button")].every((b) => b.getBoundingClientRect().height <= 48));
    check(oneLine, "the dialog's Keep Pro and Cancel Pro each fit on one line");
    await page.screenshot({ path: "screenshots/cancel-subscription.png" });
    await confirm.getByRole("button", { name: "Keep Pro" }).click();
    await confirm.waitFor({ state: "detached" });
    check(!billingCalls.some((c) => c.route === "cancel"), "Keep Pro cancels nothing");
    await settings.getByRole("button", { name: "Cancel", exact: true }).click();
    await confirm.getByRole("button", { name: "Cancel Pro" }).click();
    await settings.getByRole("button", { name: "Resume" }).waitFor({ timeout: 8000 });
    check(billingCalls.at(-1).route === "cancel" && await subLine.innerText() === "Free trial, ends Dec 4. It won't renew.",
      `cancelled: billing/cancel, then the line says it won't renew and Resume shows (${await subLine.innerText()})`);
    await settings.getByRole("button", { name: "Resume" }).click();
    await settings.getByRole("button", { name: "Cancel", exact: true }).waitFor({ timeout: 8000 });
    check(billingCalls.at(-1).route === "resume" && await subLine.innerText() === "Free trial until Dec 4, then $59.99/year.",
      "Resume: billing/resume, and it renews again");
    // Delete Account says a website subscription goes with the account.
    await page.getByRole("button", { name: "Delete Account" }).click();
    const deleting = page.getByRole("dialog", { name: "Delete Your Account?" });
    await deleting.waitFor();
    check(await deleting.getByText("Your Korimal Pro subscription is cancelled straight away, and you won't be charged again.").isVisible(),
      "Delete Account: a website subscription is cancelled straight away, and it says so");
    await page.keyboard.press("Escape");
    await deleting.waitFor({ state: "detached" });
    // Manage (card, invoices, monthly or yearly) is Stripe's portal.
    await Promise.all([page.waitForURL(/billing\.stripe\.com/), settings.getByRole("button", { name: "Manage" }).click()]);
    check(billingCalls.at(-1).route === "portal", "Manage opens Stripe's portal through the billing function");

    // A cancelled checkout shows nothing. Pro given by hand has no subscription to show (wide screens leave it to the sidebar).
    await page.goto("http://localhost:4173/?checkout=cancel#profile");
    await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
    await page.waitForTimeout(300);
    check(await page.getByRole("dialog").count() === 0 && !page.url().includes("checkout="), "a cancelled checkout: no popup, and the address is tidied up");
    SUBSCRIPTION = {};
    await page.reload();
    await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Delete Account" }).waitFor();
    check(!(await card.isVisible()) && await page.locator(".subscription-settings").count() === 0,
      "Pro given by hand: no Subscription in Settings, and Profile leaves the plan to the sidebar");

    // Bought in the iPhone/iPad app (the App Store): About still has no card on a wide screen. Settings has the
    // renewal (no price: the App Store charges each country its own) and where to cancel it (only Apple can), and
    // Delete Account warns that it keeps billing.
    const appleSteps = "Manage through Apple Account";
    SUBSCRIPTION = { source: "apple", status: "active", interval: "year", renews_at: "2027-11-28T12:00:00Z", trial_available: false };
    await page.reload();
    await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
    check(!(await card.isVisible()), "pro through the App Store, wide screen: About has no Pro card");
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await settings.waitFor();
    check(await subLine.innerText() === "Renews Nov 28." && await settings.getByText(appleSteps).isVisible() && await settings.getByRole("button").count() === 0,
      `Settings, App Store subscription: the renewal, where to cancel it in Apple's settings, and no buttons (${await subLine.innerText()})`);
    await settings.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "screenshots/settings-subscription-apple.png" });
    await page.getByRole("button", { name: "Delete Account" }).click();
    await deleting.waitFor();
    check(await deleting.getByText("Deleting your account doesn't cancel your App Store subscription or free trial. Apple keeps billing until you cancel it.").isVisible()
      && await deleting.getByText(appleSteps).isVisible() && await deleting.getByRole("button", { name: "Delete Account" }).isDisabled(),
      "Delete Account, App Store subscription: it warns that Apple keeps billing and says where to cancel (deleting still works)");
    await page.waitForTimeout(350);
    await page.screenshot({ path: "screenshots/delete-apple-subscription.png" });
    await page.keyboard.press("Escape");
    await deleting.waitFor({ state: "detached" });
    // Cancelled in Apple's settings (it won't renew): still managed (or resumed) in the Apple Account, so the line stays.
    SUBSCRIPTION = { ...SUBSCRIPTION, cancel_at_period_end: true };
    await page.reload();
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await settings.waitFor();
    check(await subLine.innerText() === "Ends Nov 28. It won't renew." && await settings.getByText(appleSteps).isVisible(),
      `Settings, App Store subscription set to end: "Manage through Apple Account" still shows (${await subLine.innerText()})`);

    // A phone (no sidebar): the card in Profile, with the renewal date once the trial is over; Settings has the controls.
    SUBSCRIPTION = { source: "stripe", status: "active", interval: "month", renews_at: "2026-12-27T12:00:00Z", trial_available: false };
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await card.waitFor({ timeout: 15000 });
    const line = card.locator(".plan-card-text .small").first();
    check(await line.innerText() === "$5.99/month, renews Dec 27.", `phone, pro through Stripe: the renewal line (${await line.innerText()})`);
    await card.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "screenshots/profile-subscription-phone.png" });
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await settings.waitFor();
    const phoneLayout = await settings.evaluate((el) => {
      const row = el.getBoundingClientRect();
      const buttons = el.querySelector(".subscription-buttons").getBoundingClientRect();
      const text = el.querySelector(".subscription-text").getBoundingClientRect();
      return { fit: [...el.querySelectorAll("button")].every((b) => b.getBoundingClientRect().right <= row.right + 1),
        under: buttons.top >= text.bottom - 1,
        centred: Math.abs((buttons.left + buttons.right) / 2 - (row.left + row.right) / 2) < 3 };
    });
    check(phoneLayout.fit && phoneLayout.under && phoneLayout.centred && await settings.getByRole("button", { name: "Cancel", exact: true }).isVisible(),
      `phone, Settings: Manage and Cancel are centred under the text and fit inside the card (${JSON.stringify(phoneLayout)})`);
    await settings.scrollIntoViewIfNeeded();
    await page.screenshot({ path: "screenshots/settings-subscription-phone.png" });
    PLAN = "free";
    SUBSCRIPTION = {};
    billingCalls = [];
    await context.close();
  }

  // Korimal Max: Pro, and learning several languages. Until it's on sale nothing says Max to anyone who hasn't got it. Then
  // Settings → Languages has Upgrade to Max, with a popup like Pro's.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, stripePages);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const proMonthly = { source: "stripe", status: "active", interval: "month", renews_at: "2026-12-27T12:00:00Z", trial_available: false };
    const toSettings = async () => {
      await page.getByRole("radio", { name: "Settings", exact: true }).click();
      await page.getByRole("button", { name: "Delete Account" }).waitFor({ timeout: 15000 });
    };
    const row = page.locator(".learn-several");
    const says = async () => (await page.locator("body").innerText()).split("\n").filter((line) => /\bMax\b/.test(line));
    const modal = page.getByRole("dialog", { name: "Upgrade to Max" });
    for (const [who, plan, subscription] of [["free", "free", {}], ["pro", "pro", proMonthly]]) {
      [PLAN, SUBSCRIPTION] = [plan, subscription];
      await page.setViewportSize({ width: 1280, height: 860 });
      await page.goto("http://localhost:4173/#profile");
      await page.reload();
      await toSettings();
      if (!MAX_ON_SALE) {
        check(await row.count() === 0 && (await says()).length === 0, `${who}: Settings says nothing of Korimal Max until it's on sale (${await says()})`);
        continue;
      }
      // Beside its text on a wide screen, under it and as wide as the card on a phone.
      const button = row.getByRole("button", { name: "Upgrade to Max" });
      const boxes = () => row.evaluate((el) => [el, ...el.children].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
      const [wideRow, wideText, wideButton] = await boxes();
      check(await row.getByText("Learn several languages").isVisible() && wideButton.left > wideText.right && wideButton.top < wideText.bottom
        && Math.abs(wideButton.right - wideRow.right) < 1, `${who}: Settings → Languages has Upgrade to Max beside its text`);
      await button.hover();
      await modal.waitFor();
      const both = (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
      check(both === "$9.99/mo or $99.99/yr" && await modal.getByRole("button").count() === 0, `${who}: pointed at, it shows Max's prices (${both})`);
      await page.mouse.move(5, 5);
      await modal.waitFor({ state: "detached" });
      for (const width of [360, 390]) {
        await page.setViewportSize({ width, height: 780 });
        const [card, text, under] = await boxes();
        check(under.top >= text.bottom && Math.abs(under.left - card.left) < 1 && Math.abs(under.right - card.right) < 1, `${who}, ${width}px: Upgrade to Max sits under its text, as wide as the card`);
      }
      await button.click();
      await modal.waitFor();
      check(JSON.stringify(await modal.locator(".upgrade-benefits li").allInnerTexts()) === JSON.stringify(["Learn Several Languages", "My Words in Every Language", "Everything in Pro"]),
        `${who}: the popup says what Max adds`);
      const price = async () => (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, "");
      check(await price() === "$9.99/month" && await modal.locator(".upgrade-terms").innerText() === (who === "free" ? "Cancel anytime." : "Renews automatically. Cancel anytime."),
        `${who}: Max's price a month, and its terms (${await price()})`);
      await modal.getByRole("radio", { name: "Yearly" }).click();
      check(await price() === "$99.99/year" && await modal.getByText("2 months free").isVisible(), `${who}: Max's price a year, with 2 months free (${await price()})`);
      await page.screenshot({ path: `screenshots/upgrade-max-${who}.png` });
      billingCalls = [];
      await Promise.all([page.waitForURL(/checkout\.stripe\.com/), modal.getByRole("button", { name: who === "free" ? "Start Free Trial" : "Upgrade to Max" }).click()]);
      check(JSON.stringify(billingCalls) === JSON.stringify([{ route: "checkout", body: { interval: "year", plan: "max" } }]), `${who}: it asks the billing function for Max, yearly (${JSON.stringify(billingCalls)})`);
    }
    for (const document of ["terms", "privacy"]) {
      await page.goto(`http://localhost:4173/${document}`);
      await page.locator(".legal-card h1").waitFor();
      check((await says()).length > 0 === MAX_ON_SALE, `${document}: ${MAX_ON_SALE ? "has" : "says nothing of"} Korimal Max`);
    }

    // Someone on Pro changed to Max: "Setting up Max…" until the account says Max, not just Pro, then the welcome.
    await page.setViewportSize({ width: 1280, height: 860 });
    [PLAN, SUBSCRIPTION] = ["pro", proMonthly];
    await page.goto("http://localhost:4173/?checkout=success&plan=max#profile");
    const welcome = page.getByRole("dialog", { name: "Welcome to Korimal Max" });
    await welcome.getByText("Setting up Max…").waitFor({ timeout: 15000 });
    await page.waitForTimeout(2500);   // it has asked again meanwhile
    check(await welcome.getByText("Setting up Max…").isVisible() && new URL(page.url()).search === "", `Pro isn't Max yet: it waits, and the address is tidied up (${page.url()})`);
    SUBSCRIPTION = { ...proMonthly, max: true };
    await welcome.getByText("You're on Korimal Max. Thank you!").waitFor({ timeout: 8000 });
    check(await welcome.locator(".upgrade-benefits li").count() === 3 && await welcome.getByText("Max works in every Korimal app.", { exact: false }).isVisible(),
      "once the account says Max: the welcome, and what Max adds");
    await page.screenshot({ path: "screenshots/checkout-welcome-max.png" });
    await welcome.getByRole("button", { name: "Done" }).click();
    await welcome.waitFor({ state: "detached" });

    // The badge and the subscription go by Max, and there's no Upgrade to Max any more.
    const badge = page.locator(".tabs .pro-badge");
    check((await badge.innerText()).trim() === "Max", "max: the sidebar's badge says Max");
    // Sparks rise behind it all the time, but for someone who has reduced motion on.
    const rising = () => badge.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.animationName === "spark-rise" && a.playState === "running").length);
    check(await rising() === 30, `max: sparks rise behind the badge's label (${await rising()})`);
    // From the bottom up, and each goes a new way every time (moved on to its next round here, not to wait for it).
    const ways = () => badge.locator(".sparks i").evaluateAll((all) => all.map((i) => i.getAttribute("style")));
    const [height, tops] = await badge.evaluate((el) => [el.clientHeight, [...el.querySelectorAll(".sparks i")].map((i) => Math.round(parseFloat(getComputedStyle(i).top)))]);
    check(tops.every((top) => Math.abs(top - height) <= 1), `max: every spark starts at the badge's bottom edge (${height}: ${[...new Set(tops)]})`);
    const before = await ways();
    await badge.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => { if (a.animationName === "spark-rise") a.currentTime += a.effect.getComputedTiming().duration; }));
    await page.waitForTimeout(200);
    const after = await ways();
    check(new Set(before).size === 30 && after.every((way, i) => way !== before[i]), "max: the sparks' ways up are random, and new every time");
    await page.emulateMedia({ reducedMotion: "reduce" });
    check(await rising() === 0 && await badge.locator(".sparks i").evaluateAll((all) => all.every((i) => Number(getComputedStyle(i).opacity) > 0.9)), "max, reduced motion: the sparks rest behind the badge");
    await page.emulateMedia({ reducedMotion: null });
    // Like behind a window: under the label, and cut off at the badge's edges.
    check(await badge.evaluate((el) => getComputedStyle(el).overflow === "hidden" && getComputedStyle(el.querySelector(".sparks")).zIndex === "-1"), "max: the sparks are behind the label and cut off at the badge's edges");
    await badge.hover();
    const adds = page.getByRole("dialog", { name: "Korimal Max" });
    await adds.waitFor();
    const listed = await adds.locator(".upgrade-benefits li").allInnerTexts();
    check(JSON.stringify(listed) === JSON.stringify(["Learn Several Languages", "My Words in Every Language", "Unlimited Study Guides", "Unlimited Guide Timeframes",
      "Unlimited “My Words”", "Offline Mode in Apps", "Custom Profile Photo"]) && await adds.locator(".upgrade-price").count() === 0,
      `max: pointed at, the badge lists what Max adds and each of Pro's features, without a price (${listed.join(" | ")})`);
    await page.waitForTimeout(350);
    const [sidebar, list] = [await page.locator(".tabs").boundingBox(), await adds.boundingBox()];
    check(list.x >= sidebar.x && list.x + list.width <= sidebar.x + sidebar.width && list.y >= 0, "max: the whole list fits inside the sidebar");
    await page.screenshot({ path: "screenshots/max-features.png" });
    await page.mouse.move(640, 5);
    await adds.waitFor({ state: "detached" });
    await toSettings();
    const settings = page.locator(".subscription-settings");
    check(await row.count() === 0 && await settings.locator(".subscription-line").innerText() === "$9.99/month, renews Dec 27.",
      `max: Settings has Max's price and renewal, and no Upgrade to Max (${await settings.locator(".subscription-line").innerText()})`);
    await settings.getByRole("button", { name: "Cancel", exact: true }).click();
    const confirm = page.getByRole("alertdialog", { name: "Cancel Korimal Max?" });
    await confirm.waitFor();
    check(await confirm.getByText("You keep Max until Dec 27, then your account goes back to free. You won't be charged again.").isVisible()
      && JSON.stringify(await confirm.getByRole("button").allInnerTexts()) === JSON.stringify(["Keep Max", "Cancel Max"]), "max: Cancel says when Max ends, with Keep Max and Cancel Max");
    await confirm.getByRole("button", { name: "Keep Max" }).click();
    await page.getByRole("button", { name: "Delete Account" }).click();
    await page.getByRole("dialog").getByText("Your Korimal Max subscription is cancelled straight away, and you won't be charged again.").waitFor();
    check(true, "max: Delete Account says Max is cancelled with the account");

    // Max has ended: free again, and Resume is for the plan they had.
    [PLAN, SUBSCRIPTION] = ["free", { ...proMonthly, status: "canceled", renews_at: "2026-12-04T12:00:00Z", max: true }];
    billingCalls = [];
    await page.reload();
    await toSettings();
    check(await settings.locator(".subscription-line").innerText() === "Ended Dec 4." && await badge.count() === 0
      && await page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "max, ended: a free account, and the subscription says when it ended");
    await Promise.all([page.waitForURL(/checkout\.stripe\.com/), settings.getByRole("button", { name: "Resume" }).click()]);
    check(JSON.stringify(billingCalls) === JSON.stringify([{ route: "checkout", body: { interval: "month", plan: "max" } }]),
      `max, ended: Resume asks for Max again (${JSON.stringify(billingCalls)})`);
    [PLAN, SUBSCRIPTION, billingCalls] = ["free", {}, []];
    await context.close();
  }

  // Changing the language to learn, once there's a second one: what Free and Pro are told and lose, and My Words carrying
  // over on Max. On an S24, with a guide, its two words and one they added.
  if (LEARNING[1]) {
    const [code, name] = LEARNING[1];
    const before = structuredClone(db);
    OTHERS = {};
    const context = await newContext({ viewport: { width: 360, height: 780 }, isMobile: true, hasTouch: true });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const learning = page.getByRole("combobox", { name: "Language to Learn", exact: true });
    const ask = page.getByRole("alertdialog", { name: `Change to ${name}?` }), said = () => ask.locator("#confirm-message").innerText();
    const words = () => db.custom_words.map((w) => `${w.hangul} ${w.learning}`).join();
    const until = async (done) => { for (let i = 0; i < 100 && !await done(); i++) await page.waitForTimeout(100); };
    const start = async (plan, subscription, rest = {}) => {
      Object.assign(db, structuredClone(before));
      const word = (n, hangul, more) => ({ ...before.custom_words[0], id: `77777777-7777-4777-8777-7777777${n}0000`, shared_id: `77777777-7777-4777-8777-7777777${n}1111`,
        hangul, learning: "ko", created_at: stamp, ...more });
      db.custom_words = [word(1, "바다"), word(2, "역", { romanization: "yeok", meanings: ["station"] }),
        word(3, "도서관", { romanization: "doseogwan", meanings: ["library"], guide_id: null, day_number: null, source: "manual" })];
      Object.assign(db.profiles[0], { learning: "ko", learning_changed_at: null }, rest);
      [PLAN, SUBSCRIPTION, CARRY, carryCalls] = [plan, subscription, null, 0];
      deletedThere.clear();
      await page.goto("http://localhost:4173/#profile");
      await page.reload();
      await page.getByRole("radio", { name: "Settings", exact: true }).click();
      await page.waitForFunction(() => document.querySelectorAll(".language-row select")[1]?.disabled === false);
    };
    const inThirtyDays = new Date(Date.now() + 30 * 86400000).toLocaleDateString("en", { month: "short", day: "numeric" });

    await start("free", {});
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
    await page.screenshot({ path: "screenshots/change-language-free.png" });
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
    await page.screenshot({ path: "screenshots/change-language-locked.png" });
    await page.goto("http://localhost:4173/#flashcards");
    await page.getByRole("button", { name: /My Words/ }).click();
    await page.getByText("No Words Yet").waitFor();
    check(carryCalls === 0, "free: My Words starts empty, and nothing is translated");

    // Changed on another device a moment ago: the server refuses.
    await start("free", {});
    db.profiles[0].learning_changed_at = stamp;
    await learning.selectOption(code);
    await ask.getByRole("button", { name: "Change Language" }).click();
    await page.getByText("You can change the language you learn once a month. Upgrade to Max to change it any time.").waitFor();
    check(await learning.inputValue() === "ko" && db.profiles[0].learning === "ko" && db.study_guides.length === 1, "too soon: it says so, and stays on Korean");

    await start("pro", { source: "stripe", status: "active", interval: "month", renews_at: "2027-01-27T12:00:00Z", trial_available: false });
    await learning.selectOption(code);
    await ask.waitFor();
    check(await said() === "The word you added to My Words will be deleted. Your Korean guides come back if you change back. You can change again in 30 days.", `pro: only the word they added goes (${await said()})`);
    await ask.getByRole("button", { name: "Change Language" }).click();
    await page.getByText(`You can change it again on ${inThirtyDays}.`).waitFor();
    check(words() === "바다 ko,역 ko" && db.study_guides.length === 1, `pro: the guide stays with its words (${words()})`);
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("heading", { name: "Study Guides", exact: true }).waitFor();
    check(await page.locator(".guide-card").count() === 0, "pro: put away while learning the other language");

    // Max: no question. The words come over a few at a time, and each says what it was.
    await start("pro", { source: "stripe", status: "active", interval: "month", renews_at: "2027-01-27T12:00:00Z", trial_available: false, max: true });
    await learning.selectOption(code);
    await until(() => db.profiles[0].learning === code);
    check(await ask.count() === 0, "max: it changes without asking");
    await page.goto("http://localhost:4173/#flashcards");
    await page.getByRole("button", { name: /My Words/ }).click();
    await page.getByText(new RegExp(`^Translating \\d words? to ${name}…$`)).waitFor();
    await page.screenshot({ path: "screenshots/my-words-carrying.png" });
    await page.getByRole("button", { name: "Delete biblioteca" }).waitFor();
    await page.locator(".carrying").waitFor({ state: "detached" });
    check(await page.locator(".row .word-row").count() === 3 && carryCalls >= 2 && words() === `바다 ko,역 ko,도서관 ko,mar ${code},estación ${code},biblioteca ${code}`,
      `max: My Words has all three in ${name} (${words()})`);
    const inList = (await page.locator(".row .word-row-left").allInnerTexts()).sort().join();
    check(inList === "biblioteca,estación,mar", `max: a word that's written as it's read shows once, with no reading under it (${JSON.stringify(inList)})`);
    await page.locator(".word-row", { hasText: "biblioteca" }).click();
    const card = page.getByRole("dialog");
    await card.getByText("Translated from 도서관, Korean").waitFor();
    check(await card.getByText("biblioteca", { exact: true }).count() === 1 && await card.getByText("La biblioteca abre a las nueve.", { exact: true }).count() === 1,
      "max: on its page too, with its sentence");
    await page.waitForTimeout(400);
    await page.screenshot({ path: "screenshots/word-translated.png" });
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Delete biblioteca" }).click();
    const gone = page.getByRole("alertdialog", { name: "Delete biblioteca?" });
    check((await gone.locator("#confirm-message").innerText()).endsWith("It stays in your other languages."), "max: deleting it says that it stays in the others");
    await gone.getByRole("button", { name: "Delete" }).click();
    await until(() => !words().includes("biblioteca"));
    const calls = carryCalls;
    await page.reload();
    await page.getByRole("button", { name: /My Words/ }).click();
    await page.getByRole("button", { name: "Delete mar" }).waitFor();
    await page.waitForTimeout(1500);
    check(words() === `바다 ko,역 ko,도서관 ko,mar ${code},estación ${code}` && carryCalls === calls && await page.locator(".carrying").count() === 0,
      `max: it's gone in ${name} only, and doesn't come back (${words()})`);
    await page.goto("http://localhost:4173/#profile");
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    check(await learning.isEnabled() && await page.getByText("You can change it again on").count() === 0, "max: the language can be changed again right away");
    await learning.selectOption("ko");
    await until(() => db.profiles[0].learning === "ko");
    await page.goto("http://localhost:4173/#guides");
    await page.locator(".guide-card").waitFor();
    check(db.study_guides.length === 1, "max: changing back brings the guides back");

    // Busy first, then translated; and when it can't be done now, My Words says so.
    await start("pro", { max: true });
    CARRY = (call) => (call === 1 ? { saved: 0, left: 3, wait: 1 } : null);
    await learning.selectOption(code);
    await until(() => words().includes("biblioteca"));
    check(carryCalls === 3, `max: a busy translator is asked again (${carryCalls} calls)`);
    await start("pro", { max: true });
    CARRY = () => ({ error: "unavailable" });
    await learning.selectOption(code);
    await until(() => carryCalls > 0);
    await page.goto("http://localhost:4173/#flashcards");
    await page.getByRole("button", { name: /My Words/ }).click();
    await page.getByText(`3 words are still to be translated to ${name}. Korimal tries again later.`).waitFor();
    check(await page.getByText("No Words Yet").count() === 0, "max: when it can't be done now, My Words says how many are still to come");
    await context.close();
    Object.assign(db, before);
    [PLAN, SUBSCRIPTION, CARRY, OTHERS] = ["free", {}, null, SPANISH];
  }

  // My Words at the free limit, My Notes (empty states and the edit modal), the sidebar, and hints for an advanced
  // learner.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();

    // 50 words: My Words shows the limit note above the search.
    const words = db.custom_words;
    db.custom_words = Array.from({ length: 50 }, (_, i) => ({ ...words[0], id: `77777777-7777-4777-8777-${String(900000000000 + i)}`,
      hangul: `단어${i}`, guide_id: null, day_number: null }));
    await page.goto("http://localhost:4173/#flashcards");
    await page.getByRole("button", { name: /My Words/ }).click();
    const note = page.locator(".guide-limit");
    await note.waitFor({ timeout: 15000 });
    check(await note.getByText("50 of 50 words").isVisible() && await note.getByText("You've maxed out your words. Upgrade to Pro for Unlimited Words").isVisible()
      && await note.getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "free, 50 words: My Words shows the limit note");
    check((await note.boundingBox()).y < (await page.locator(".search-field").boundingBox()).y, "the word limit note sits above the search");
    await page.screenshot({ path: "screenshots/my-words-limit.png" });
    db.custom_words = words;

    // My Notes: empty states for All, This Week and Today.
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /My Notes/ }).click();
    await page.getByText("No notes yet").waitFor({ timeout: 15000 });
    await page.getByRole("radio", { name: "This Week" }).click();
    check(await page.getByText("No notes this week").isVisible(), "My Notes: No notes this week");
    await page.getByRole("radio", { name: "Today" }).click();
    check(await page.getByText("No notes today").isVisible(), "My Notes: No notes today");
    await page.getByRole("radio", { name: "All", exact: true }).click();

    // Editing a note from My Notes: a modal with no ←, ✓ waits for a change, a click outside or Esc closes it.
    db.user_notes = [{ id: "99999999-9999-4999-8999-999999999991", user_id: USER, guide_id: null, day_number: null, section: null,
      body: "Ask about 에서", created_at: stamp, updated_at: stamp }];
    await page.reload();
    await page.getByRole("button", { name: /My Notes/ }).click();
    await page.getByRole("button", { name: "Edit Note" }).click();
    const editor = page.getByRole("dialog", { name: "Edit Note" });
    await editor.waitFor();
    check(await editor.getByRole("button", { name: "Back to Notes" }).count() === 0, "editing from My Notes has no Back button");
    check(await editor.getByRole("button", { name: "Save Note" }).isDisabled(), "✓ waits for a change");
    await editor.getByRole("textbox", { name: "Note" }).click();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(" and 에");
    check(await editor.getByRole("button", { name: "Save Note" }).isEnabled(), "a change turns ✓ on");
    await page.screenshot({ path: "screenshots/my-notes-edit.png" });
    await page.mouse.click(40, 840);
    await editor.waitFor({ state: "detached" });
    check(db.user_notes[0].body === "Ask about 에서", "a click outside closes it without saving");
    check(await page.getByRole("button", { name: "Open Unsaved Note" }).isVisible(), "the Notes button shows while a note is unsaved");
    await page.getByRole("button", { name: "Edit Note" }).click();
    await editor.waitFor();
    check((await editor.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Ask about 에서 and 에", "Edit opens it again with what was typed");
    await editor.getByRole("button", { name: "Discard Changes" }).click();
    await page.getByRole("alertdialog", { name: "Discard Unsaved Note?" }).getByRole("button", { name: "Discard", exact: true }).click();
    await editor.waitFor({ state: "detached" });
    check(await page.getByRole("button", { name: "Open Unsaved Note" }).count() === 0, "Discard Changes asks, then drops them and the Notes button goes");
    await page.getByRole("button", { name: "Edit Note" }).click();
    await editor.waitFor();
    check((await editor.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Ask about 에서", "Edit then starts from the saved note");
    await page.keyboard.press("Escape");
    await editor.waitFor({ state: "detached" });
    check(true, "Esc closes it too");
    db.user_notes = [];

    // The sidebar: capsules, a tint on hover, the chosen page outlined (Profile in the level's colour).
    const flashTab = page.locator(".tabs").getByRole("button", { name: "Flashcards", exact: true });
    await flashTab.hover();
    await page.waitForTimeout(250);
    check(await flashTab.evaluate((b) => getComputedStyle(b).backgroundColor) !== "rgba(0, 0, 0, 0)", "a sidebar button tints on hover");
    await page.locator(".tabs").getByRole("button", { name: "Profile", exact: true }).click();
    await page.mouse.move(900, 500);
    await page.waitForTimeout(250);
    const profileTab = await page.locator(".tabs .profile-tab").evaluate((b) => ({ border: getComputedStyle(b).borderTopColor,
      radius: getComputedStyle(b).borderTopLeftRadius, level: getComputedStyle(document.querySelector(".level-tag .level-icon")).color }));
    check(profileTab.border === profileTab.level && parseFloat(profileTab.radius) > 20, `the Profile button is a capsule outlined in the level's colour (${JSON.stringify(profileTab)})`);
    await page.locator(".tabs").getByRole("button", { name: "Stats", exact: true }).click();
    await page.mouse.move(900, 500);
    await page.waitForTimeout(300);
    const statsTab = await page.locator(".tabs .tab.on").evaluate((b) => getComputedStyle(b).borderTopColor);
    const accent = await page.evaluate(() => { const p = document.createElement("span"); p.style.color = "var(--accent)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
    check(statsTab === accent, "the chosen page is outlined in purple");
    await page.screenshot({ path: "screenshots/sidebar.png", clip: { x: 0, y: 0, width: 320, height: 860 } });

    // Hints for an advanced learner: no English under the words.
    const progressBefore = db.word_progress;
    db.word_progress = Array.from({ length: 400 }, (_, i) => ({ user_id: USER, word_id: `b-known${i}`, streak: 3, best_streak: 3, correct: 3, wrong: 0,
      dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, updated_at: stamp }));
    await page.goto("http://localhost:4173/#flashcards");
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
    await page.locator(".flashcard-bottom").screenshot({ path: "screenshots/flashcard-hint-white.png" });
    await page.screenshot({ path: "screenshots/flashcard-hint-glossed.png" });
    await context.close();
  }

  // Flashcards and the keyboard: with a mouse and keyboard the answer box is ready to type in; on a touch phone it
  // waits for a tap, so the on-screen keyboard doesn't jump up over the card.
  for (const touch of [true, false]) {
    const context = await browser.newContext(touch ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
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
    await page.goto("http://localhost:4173/#flashcards");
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

  // Friend requests: the row holds friends only; Friend Requests (beside +) counts requests to you and lists them with
  // the ones you sent, each with ✓ (accept) or ✕ (cancel) beside its arrow; the rest of a row opens its page
  // ("Incoming Friend Request" / "Sent Friend Request", with no name in the title and no extra line). Friends are
  // added by username only.
  {
    const person = (n, id, direction, status, username, name, avatar) => ({ id: `99999999-9999-4999-8999-99999999998${n}`, user_id: id,
      direction, status, username, name, avatar, level: "beginner", email: null, created_at: stamp });
    const requestsFixture = [
      person(0, FRIEND, "outgoing", "accepted", "minji", "Minji", "Rocket"),
      person(1, "99999999-9999-4999-8999-999999999992", "incoming", "pending", "lightspeed", "LightSpeed", "Bolt"),
      person(2, "99999999-9999-4999-8999-999999999994", "incoming", "pending", "sora", "Sora", "Astro"),
      person(3, "99999999-9999-4999-8999-999999999993", "outgoing", "pending", "hana", "Hana", "Coffee"),
      person(4, "99999999-9999-4999-8999-999999999995", "outgoing", "pending", "jun", "Jun", "Game"),
      person(5, "99999999-9999-4999-8999-999999999996", "incoming", "pending", "dami", "Dami", "Chess"),
    ];
    for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 860 }]) {
      FRIENDS = requestsFixture.map((f) => ({ ...f }));
      const phone = viewport.width < 900;
      const context = await browser.newContext({ viewport });
      await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      const page = await context.newPage();
      await page.goto("http://localhost:4173/#profile");
      const requestsButton = page.getByRole("button", { name: /^Friend Requests/ });
      await requestsButton.waitFor({ timeout: 15000 });
      await page.locator(".friends-scroll .friend").first().waitFor();
      const size = phone ? "phone" : "desktop";
      const row = await page.locator(".friends-scroll .friend").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
      check(row.length === 1 && row[0] === "Minji", `${size}: the friends row holds friends only (${row.join(", ")})`);
      const [requestsBox, addBox] = [await requestsButton.boundingBox(), await page.getByRole("button", { name: "Add Friend" }).boundingBox()];
      check(await requestsButton.getAttribute("aria-label") === "Friend Requests, 3 new" && (await requestsButton.innerText()).trim() === "3"
        && Math.abs(requestsBox.y - addBox.y) < 1 && requestsBox.x < addBox.x && addBox.x - (requestsBox.x + requestsBox.width) < 20,
        `${size}: Friend Requests sits just left of +, with 3 for the requests to you`);
      await page.locator(".friends-row").screenshot({ path: `screenshots/friends-row-${size}.png` });
      if (!phone) { await context.close(); continue; }
      await requestsButton.click();
      const list = page.getByRole("dialog", { name: "Friend Requests" });
      await list.waitFor();
      const names = (group) => list.getByRole("region", { name: group }).locator(".request-open").allInnerTexts();
      const [incoming, sent] = [await names("Incoming"), await names("Sent")];
      check(incoming.length === 3 && incoming[0].includes("LightSpeed") && sent.length === 2 && sent[0].includes("Hana"),
        `Friend Requests lists the requests to you, then the ones you sent (${incoming} | ${sent})`);
      check(await list.getByRole("button", { name: "Accept LightSpeed" }).isVisible() && await list.getByRole("button", { name: "Decline LightSpeed" }).isVisible()
        && await list.getByRole("button", { name: "Cancel Request to Hana" }).isVisible()
        && await list.getByRole("button", { name: /^Cancel Request to LightSpeed|^Accept Hana|^Decline Hana/ }).count() === 0,
        "each request to you has ✓ (accept) and ✕ (decline) beside its arrow, each one you sent has ✕ (cancel)");
      // Outlined marks in green and red, not filled circles.
      const marks = await list.locator(".request-row", { hasText: "LightSpeed" }).locator(".quick-button").evaluateAll((els) => els.map((el) => {
        const st = getComputedStyle(el); return [el.getAttribute("aria-label"), st.backgroundColor, st.color, el.querySelector("svg")?.getAttribute("fill")];
      }));
      check(marks.length === 2 && marks[0][0] === "Accept LightSpeed" && marks[1][0] === "Decline LightSpeed"
        && marks.every((m) => m[1] === "rgba(0, 0, 0, 0)" && m[3] === "none") && marks[0][2] === "rgb(21, 128, 61)" && marks[1][2] === "rgb(198, 40, 40)",
        `✓ then ✕, outlined in green and red with no fill (${JSON.stringify(marks)})`);
      await page.waitForTimeout(450);   // the sheet has finished sliding up
      const [quick, arrow, cancel] = [await list.getByRole("button", { name: "Decline LightSpeed" }).boundingBox(),
        await list.locator(".request-row", { hasText: "LightSpeed" }).locator("svg").last().boundingBox(),
        await list.getByRole("button", { name: "Cancel Request to Hana" }).boundingBox()];
      check(quick.x + quick.width <= arrow.x && arrow.x - (quick.x + quick.width) < 24 && Math.abs((quick.y + quick.height / 2) - (arrow.y + arrow.height / 2)) < 2,
        `✕ sits just left of the arrow (${JSON.stringify([quick, arrow])})`);
      check(Math.abs(quick.x - cancel.x) < 1, `an incoming ✕ lines up with a sent ✕ (${quick.x} vs ${cancel.x})`);
      await page.screenshot({ path: "screenshots/friend-requests.png" });
      // ✓ accepts and ✕ cancels straight from the list, which stays open.
      await list.getByRole("button", { name: "Accept Sora" }).click();
      await list.locator(".request-open", { hasText: "Sora" }).waitFor({ state: "detached" });
      check(FRIENDS.find((f) => f.username === "sora")?.status === "accepted" && await list.isVisible()
        && await page.getByRole("dialog", { name: "Incoming Friend Request" }).count() === 0, "✓ accepts right there, without opening the request");
      await list.getByRole("button", { name: "Decline Dami" }).click();
      await list.locator(".request-open", { hasText: "Dami" }).waitFor({ state: "detached" });
      check(!FRIENDS.some((f) => f.username === "dami") && await list.isVisible(), "✕ declines a request to you right there");
      await list.getByRole("button", { name: "Cancel Request to Jun" }).click();
      await list.locator(".request-open", { hasText: "Jun" }).waitFor({ state: "detached" });
      check(!FRIENDS.some((f) => f.username === "jun") && await list.isVisible(), "✕ cancels a request you sent right there");
      // The rest of the row (here its arrow) opens the request.
      await list.locator(".request-row", { hasText: "LightSpeed" }).locator("svg").last().click();
      const request = pageTitled(page, "Incoming Friend Request");
      await request.waitFor();
      check(await list.count() === 0, "tapping the row (its arrow) opens the request (a page of its own) and closes the list");
      check(await request.getByText("LightSpeed", { exact: true }).isVisible() && await request.getByText("@lightspeed").isVisible()
        && await request.getByText(/wants to be your friend/).count() === 0
        && await request.getByRole("heading", { name: "LightSpeed" }).count() === 0,
        "the request's page is titled Incoming Friend Request: the name under the picture, no 'wants to be your friend'");
      await page.waitForTimeout(450);
      await page.screenshot({ path: "screenshots/incoming-friend-request.png" });
      await request.getByRole("button", { name: "Accept", exact: true }).click();
      await pageTitled(page, "LightSpeed").waitFor();
      check(FRIENDS.find((f) => f.username === "lightspeed")?.status === "accepted", "Accept makes them a friend (the page becomes theirs)");
      await page.getByRole("button", { name: "Back to Profile" }).click();
      await page.locator(".friends-scroll .friend").nth(2).waitFor();
      check(await requestsButton.getAttribute("aria-label") === "Friend Requests" && await page.locator(".friend-count").count() === 0,
        "with no requests to you, Friend Requests has no count");
      await requestsButton.click();
      await page.getByRole("dialog", { name: "Friend Requests" }).locator(".request-open", { hasText: "Hana" }).click();
      const sentCard = pageTitled(page, "Sent Friend Request");
      await sentCard.waitFor();
      check(await sentCard.getByText(/Request sent/).count() === 0 && await sentCard.getByRole("button", { name: "Cancel Request" }).isVisible(),
        "a request you sent opens as Sent Friend Request: no 'Request sent' line, just Cancel Request");
      await page.waitForTimeout(450);
      await page.screenshot({ path: "screenshots/sent-friend-request.png" });
      await page.getByRole("button", { name: "Back to Profile" }).click();
      await sentCard.waitFor({ state: "detached" });
      // Add Friend: usernames only.
      await page.getByRole("button", { name: "Add Friend" }).click();
      const add = page.getByRole("dialog", { name: "Add Friend" });
      const field = add.getByRole("textbox", { name: "Username" });
      await field.fill("pal@example.com");
      check(await field.getAttribute("placeholder") === "Username" && await add.getByText("Add friends by their username.").isVisible()
        && await add.getByRole("button", { name: /Send Request/ }).count() === 0, "Add Friend takes a username only: an email gets a note, no Send Request");
      await context.close();
    }
  }

  // A friend's page: your record together, the latest duel (tapping it opens its review: each word with both
  // answers), on a small phone.
  {
    FRIENDS = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
      name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
    { id: "99999999-9999-4999-8999-999999999988", user_id: "99999999-9999-4999-8999-999999999987", direction: "incoming", status: "accepted",
      username: "jin", name: "Jin", avatar: "Chess", level: "beginner", email: null, created_at: stamp }];
    const words = ["b-가다", "b-오다", "b-먹다"];
    CHALLENGES = [{ id: "c1", kind: "duel", status: "active", sent: true, friend_id: FRIEND, friend_username: "minji", friend_name: "Minji",
      friend_avatar: "Rocket", words, start_day: null, end_day: null, my_score: 2, their_score: 1, my_done: true, their_done: true,
      my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, created_at: stamp,
      my_answers: [{ word_id: "b-가다", answer: "to go", correct: true }, { word_id: "b-오다", answer: "to come", correct: true }, { word_id: "b-먹다", answer: "", correct: false }],
      their_answers: [{ word_id: "b-가다", answer: "go", correct: true }, { word_id: "b-오다", answer: "to leave", correct: false }, { word_id: "b-먹다", answer: "drink", correct: false }] }];
    STATS = [{ friend_id: FRIEND, duel_wins: 4, duel_losses: 2, duel_ties: 1, week_wins: 1, week_losses: 0, week_ties: 0 }];
    const context = await browser.newContext({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#profile");
    await page.locator('.friends-scroll .friend[aria-label="Minji"]').click();
    const friendPage = pageTitled(page, "Minji");
    await friendPage.waitFor();
    check(await friendPage.getByText("4W · 2L · 1T").isVisible() && await friendPage.getByText("1W · 0L", { exact: true }).isVisible(),
      "a friend's page shows your duel and challenge record");
    await page.screenshot({ path: "screenshots/friend-page-phone.png" });
    await friendPage.getByRole("button", { name: /^Review Duel/ }).click();
    const review = pageTitled(page, "Duel Review");
    await review.waitFor();
    check(await review.locator(".duel-review-row").count() === 3 && await review.getByText("to leave").isVisible()
      && await review.getByText("I don't know").isVisible() && await review.getByText("You win!").isVisible(),
      "tapping the duel opens its review: each word with both answers");
    await page.screenshot({ path: "screenshots/duel-review-phone.png", fullPage: true });
    await page.getByRole("button", { name: "Back to Minji" }).click();
    await friendPage.waitFor();
    check(await friendPage.getByRole("button", { name: "Clear" }).count() === 0, "a finished duel has no Clear link");
    await friendPage.getByRole("button", { name: "Delete Duel" }).click();
    await friendPage.getByRole("button", { name: /^Review Duel/ }).waitFor({ state: "detached" });
    check(CHALLENGES.length === 0, "🗑 deletes the finished duel from your page");
    // The friends row at the top: the friend shown is outlined; tapping another shows theirs on the same page.
    const switcher = friendPage.getByRole("navigation", { name: "Friends" });
    check(await switcher.getByRole("button").count() === 2 &&
      await switcher.getByRole("button", { name: "Minji" }).getAttribute("aria-current") === "page", "a friend's page has the friends row, with them marked");
    await page.screenshot({ path: "screenshots/friend-switcher-phone.png" });
    await switcher.getByRole("button", { name: "Jin" }).click();
    const jinPage = pageTitled(page, "Jin");
    await jinPage.waitFor();
    check(await jinPage.getByText("@jin").isVisible() &&
      await jinPage.getByRole("navigation", { name: "Friends" }).getByRole("button", { name: "Jin" }).getAttribute("aria-current") === "page",
      "tapping another friend in the row shows their page");
    await jinPage.getByRole("button", { name: /^Back/ }).first().click();
    await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor();
    check(true, "Back from the switched page goes back to Profile");
    FRIENDS = [];
    CHALLENGES = [];
    STATS = [];
    await context.close();
  }

  // Challenge Friend: ⚙ beside Cancel opens Challenge Settings (saved with the account, not the flashcard settings);
  // + Add Friends makes it a group; a group duel's standings; Cancel Duel; a duel by newer rules asks for an update.
  {
    const JIN = "99999999-9999-4999-8999-999999999987";
    FRIENDS = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
      name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
    { id: "99999999-9999-4999-8999-999999999988", user_id: JIN, direction: "incoming", status: "accepted",
      username: "jin", name: "Jin", avatar: "Chess", level: "beginner", email: null, created_at: stamp },
    { id: "99999999-9999-4999-8999-999999999986", user_id: "99999999-9999-4999-8999-999999999985", direction: "incoming", status: "accepted",
      username: "lightspeed", name: "LightSpeedKR", avatar: "Chess", level: "beginner", email: null, created_at: stamp }];
    const player = (user_id, name, extra) => ({ user_id, me: user_id === USER, host: false, name, username: name?.toLowerCase() ?? null,
      avatar: null, accepted: true, done: true, score: null, correct: 0, total: 0, ...extra });
    const base = { status: "active", friend_username: "minji", friend_name: "Minji", friend_avatar: "Rocket", friend_id: FRIEND, start_day: null,
      end_day: null, my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, words: ["b-가다", "b-오다", "b-먹다"] };
    CHALLENGES = [
      { ...base, id: "g1", kind: "duel", sent: false, my_score: 2, their_score: 3, my_done: true, their_done: true, created_at: "2026-12-01T00:00:00Z",
        players: [player(FRIEND, "Minji", { host: true, score: 3 }), player(USER, "Test Learner", { score: 2 }), player(JIN, "Jin", { score: 3 })],
        settings: { v: 1, cards: 3 } },
      { ...base, id: "u1", kind: "duel", sent: false, my_score: null, their_score: null, my_done: false, their_done: true, created_at: "2026-12-02T00:00:00Z",
        players: [player(FRIEND, "Minji", { host: true }), player(USER, "Test Learner", { done: false })], settings: { v: 1, cards: 3 } },
      { ...base, id: "n1", kind: "duel", sent: false, my_score: null, their_score: null, my_done: false, their_done: false, created_at: "2026-12-03T00:00:00Z",
        players: [player(FRIEND, "Minji", { host: true, done: false }), player(USER, "Test Learner", { done: false }), player(JIN, "Jin", { done: false })],
        settings: { v: 2, cards: 3, sudden_death: true } },
    ];
    challengeCalls = [];
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#profile");
    await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
    const friendPage = pageTitled(page, "Minji");
    await friendPage.waitFor();
    const group = friendPage.locator(".challenge-line", { hasText: "Minji 3 · Jin 3 · You 2" });
    check(await group.getByText("With Minji and Jin").isVisible() && await group.getByText(/Minji and Jin tie for first/).isVisible(),
      "a group duel shows who's in it and everyone's score, best first, ties sharing first");
    const newer = friendPage.locator(".challenge-line", { hasText: "Update Korimal to play this duel." });
    check(await newer.count() === 1 && await newer.getByRole("button", { name: "Play Duel" }).count() === 0,
      "a duel by rules this app doesn't know asks for an update instead of Play Duel");
    await page.screenshot({ path: "screenshots/group-challenges-phone.png", fullPage: true });
    // The newer-rules duel goes from the server, so the next reload drops it (and its group can start a new duel).
    CHALLENGES = CHALLENGES.filter((c) => c.id !== "n1");
    const open = friendPage.locator(".challenge-line", { hasText: "Minji challenged you. 3 words" });
    await open.getByRole("button", { name: "Cancel Duel" }).click();
    const confirm = page.getByRole("alertdialog", { name: "Cancel the Duel?" });
    await confirm.getByRole("button", { name: "Cancel Duel" }).click();
    await open.waitFor({ state: "detached" });
    check(challengeCalls.some((c) => c.fn === "cancel_duel" && c.p_id === "u1") && !CHALLENGES.some((c) => c.id === "u1"),
      "Cancel Duel (after confirming) cancels a duel not everyone has played");
    await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
    // No ✕ on the panel; Esc closes it without starting anything.
    check(await friendPage.getByRole("button", { name: "Close Challenge Friend" }).count() === 0, "Challenge Friend has no ✕");
    await page.keyboard.press("Escape");
    await friendPage.getByRole("group", { name: "With" }).waitFor({ state: "detached" });
    check(!challengeCalls.some((c) => c.fn === "start_challenge"), "Esc closes Challenge Friend without starting anything");
    await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
    const gear = friendPage.getByRole("button", { name: "Challenge Settings" });
    const startButton = friendPage.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Start", exact: true });
    const panelBox = await friendPage.getByRole("group", { name: "Challenge Friend" }).boundingBox();
    const gearBox = await gear.boundingBox();
    const startBox = await startButton.boundingBox();
    check(!!gearBox && !!panelBox && !!startBox && gearBox.x + gearBox.width >= panelBox.x + panelBox.width - 2 && gearBox.y < startBox.y
      && Math.abs(startBox.width - panelBox.width) < 2
      && await friendPage.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Cancel" }).count() === 0,
      "⚙ sits at the top right of Challenge Friend; Start fills the bottom, with no Cancel");
    check(await startButton.isDisabled(), "Start is faded until a kind is picked");
    // A 12-character name fits its caption whole (smaller text), in the friends row at the top.
    const longCaption = page.locator('.friend-switcher .friend[aria-label^="LightSpeedKR"] .friend-caption');
    check(await longCaption.textContent() === "LightSpeedKR"
      && await longCaption.evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5),
      "a 12-character name fits its caption, whole, with smaller text");
    const phoneSwitch = await page.locator(".friend-switcher").boundingBox();
    const phonePicture = await page.locator(".friend-page").boundingBox();
    check(!!phoneSwitch && !!phonePicture && phoneSwitch.width > phoneSwitch.height && phoneSwitch.y + phoneSwitch.height <= phonePicture.y + 1,
      "phone: the friends stay a row across the top of a friend's page");
    const withRow = friendPage.getByRole("group", { name: "With" });
    const withTops = await withRow.locator(".section-title, .with-person, .round-button").evaluateAll((els) =>
      els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }));
    check(withTops.length === 4 && Math.max(...withTops) - Math.min(...withTops) < 3
      && await withRow.getByRole("img", { name: "Minji" }).count() === 1,
      "With is one line: the label, Minji's picture, + and ⚙ at the right");
    await gear.click();
    const sheet = page.getByRole("dialog", { name: "Challenge Settings" });
    const sheetBox = await sheet.boundingBox();
    const doneBox = await sheet.getByRole("button", { name: "Done" }).boundingBox();
    check(!!sheetBox && !!doneBox && doneBox.x + doneBox.width <= sheetBox.x + sheetBox.width - 8,
      "Challenge Settings' Done sits fully inside the sheet");
    check(await sheet.getByRole("button", { name: "Done" }).evaluate((el) => el.classList.contains("accent")),
      "Challenge Settings' ✓ is purple (accent)");
    check(!(await sheet.textContent()).includes("played by these") && await sheet.getByText("Flashcard Duel", { exact: true }).count() === 0
      && await sheet.getByText("Day Challenge", { exact: true }).count() === 0, "Challenge Settings has no explanation or old headings");
    check(await sheet.getByText("Duel Settings", { exact: true }).isVisible()
      && await sheet.locator(".section-title", { hasText: "Endurance Settings" }).isVisible(),
      "Challenge Settings has two titles: Duel Settings and Endurance Settings");
    await sheet.getByRole("switch", { name: /Hints/ }).check();
    await sheet.getByRole("radiogroup", { name: "Time per Card" }).getByRole("radio", { name: "20 s" }).click();
    await sheet.getByRole("radiogroup", { name: "Cards per Duel" }).getByRole("radio", { name: "5", exact: true }).click();
    await sheet.getByRole("radiogroup", { name: "Challenge Length" }).getByRole("radio", { name: "3 Days" }).click();
    await page.waitForTimeout(400);
    const saved = db.profiles.find((r) => r.user_id === USER)?.challenge_settings;
    check(JSON.stringify(saved) === JSON.stringify({ hints: true, seconds: 20, cards: 5, days: 3 })
      && db.profiles.find((r) => r.user_id === USER)?.flashcard_seconds === undefined,
      "Challenge Settings save to the account, apart from the flashcard settings");
    await page.screenshot({ path: "screenshots/challenge-settings-phone.png" });
    await sheet.getByRole("button", { name: "Done" }).click();
    // Remembered with the account: after a reload, ⚙ shows the same choices.
    await page.reload();
    await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
    await friendPage.waitFor();
    await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
    await friendPage.getByRole("button", { name: "Challenge Settings" }).click();
    check(await sheet.getByRole("radiogroup", { name: "Cards per Duel" }).getByRole("radio", { name: "5", exact: true }).getAttribute("aria-checked") === "true",
      "Challenge Settings are remembered after a reload");
    await sheet.getByRole("button", { name: "Done" }).click();
    check(await friendPage.getByText(/^5 words, the same for both of you.*20 seconds a card, hints on\./).isVisible()
      && await friendPage.getByText("3-Day Endurance Challenge").isVisible(), "the options follow the settings: 5 words, 20 s, hints, a 3-Day Endurance Challenge");
    await withRow.getByRole("button", { name: "Add Friends" }).click();
    const picker = page.getByRole("dialog", { name: "Add Friends" });
    check(await picker.getByRole("checkbox").count() === 0 && await picker.locator(".friend-pick-row .friend").count() === 2,
      "Add Friends is a row of pictures, not a checklist");
    await picker.getByRole("button", { name: "Jin", exact: true }).click();
    check(await picker.getByRole("button", { name: "Jin", exact: true }).getAttribute("aria-pressed") === "true", "tapping a picture picks it");
    await page.screenshot({ path: "screenshots/add-friends-picker-phone.png" });
    check((await picker.getByRole("button", { name: "Done" }).innerText()).trim() === "", "Add Friends' Done is a ✓, not the word");
    await picker.getByRole("button", { name: "Done" }).click();
    check(await withRow.getByRole("button", { name: "Remove Jin" }).isVisible() && await friendPage.getByText(/the same for everyone/).isVisible(),
      "+ adds Jin's picture to With: the duel is now for everyone");
    await page.screenshot({ path: "screenshots/challenge-friend-group-phone.png" });
    const pickDuel = friendPage.getByRole("button", { name: /^Flashcard Duel/ });
    await pickDuel.click();
    check(await pickDuel.getAttribute("aria-pressed") === "true" && await page.locator(".duel-screen").count() === 0
      && !challengeCalls.some((c) => c.fn === "start_challenge"), "tapping a kind picks it (✓) without starting it");
    await page.screenshot({ path: "screenshots/challenge-friend-picked-phone.png" });
    await startButton.click();
    await page.locator(".duel-screen").waitFor();
    const start = challengeCalls.find((c) => c.fn === "start_challenge");
    check(start?.p_kind === "duel" && JSON.stringify(start.p_friends) === JSON.stringify([FRIEND, JIN]) && start.p_words.length === 5,
      "the duel starts with both friends and 5 words");
    check(await page.locator(".duel-screen [aria-label$='seconds left']").count() === 1 && await page.locator(".duel-screen .hint-button").count() === 1,
      "the duel is played by the settings: a 20-second timer and a hint");
    await page.getByRole("button", { name: "Leave Duel" }).click();
    await page.getByRole("alertdialog", { name: "Leave the Duel?" }).getByRole("button", { name: "Leave" }).click();
    await page.locator(".duel-screen").waitFor({ state: "detached" });
    check(challengeCalls.some((c) => c.fn === "submit_duel"), "leaving sends the score");
    // ⚡ Challenge Friends in the Friends row (before Friend Requests and +): pick friends, then a duel or challenge.
    await page.goto("http://localhost:4173/#profile");
    await page.reload();
    await page.getByRole("button", { name: "Challenge Friends" }).waitFor();
    const row = page.locator(".friends-actions > .friend");
    const rowLabels = await row.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check(rowLabels[0] === "Challenge Friends" && /^Friend Requests/.test(rowLabels[1] ?? "") && rowLabels[2] === "Add Friend",
      "⚡ Challenge Friends sits before Friend Requests and +");
    const actionsBox = await page.locator(".friends-actions").boundingBox();
    const friendsBox = await page.locator(".friends-row > .friends-scroll").boundingBox();
    const cardBox = await page.locator(".friends-row").boundingBox();
    check(!!actionsBox && !!friendsBox && !!cardBox && actionsBox.y + actionsBox.height <= friendsBox.y + 1
      && Math.abs((actionsBox.x + actionsBox.width / 2) - (cardBox.x + cardBox.width / 2)) < 2
      && Math.abs(friendsBox.width - cardBox.width) < 2,
      "phone: ⚡, 👥 and + sit on their own centred line above the friends, which get the full width");
    await page.screenshot({ path: "screenshots/friends-row-phone.png" });
    // A 14" laptop: on a friend's page the friends become a column on the left, so the page fits without scrolling.
    await page.setViewportSize({ width: 1512, height: 982 });
    await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
    const wideSwitcher = page.locator(".friend-switcher");
    await wideSwitcher.waitFor();
    const switchBox = await wideSwitcher.boundingBox();
    const bigPicture = await page.locator(".friend-page").boundingBox();
    check(!!switchBox && !!bigPicture && switchBox.x + switchBox.width <= bigPicture.x && switchBox.height > switchBox.width
      && await wideSwitcher.evaluate((el) => getComputedStyle(el).overflowY === "auto"),
      "laptop: the friends are a column on the left of the friend's page, scrolling on its own");
    const backBox = await page.getByRole("button", { name: "Back to Profile" }).boundingBox();
    check(!!backBox && !!switchBox && Math.abs(switchBox.x - backBox.x) < 8 && switchBox.y >= backBox.y + backBox.height,
      `laptop: the friends column is at the far left, under Back (${Math.round(switchBox?.x ?? 0)} vs ${Math.round(backBox?.x ?? 0)})`);
    const captionColour = await page.locator('.friend-switcher .friend:not(.current) .friend-caption').first().evaluate((el) => getComputedStyle(el).color);
    const textColour = await page.evaluate(() => getComputedStyle(document.body).color);
    check(captionColour === textColour, `friends' names are in the text colour, not grey (${captionColour})`);
    await page.getByRole("button", { name: "Challenge Friend" }).click();
    const wideStart = await page.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Start", exact: true }).boundingBox();
    check(!!wideStart && wideStart.y + wideStart.height <= 982, `laptop: Challenge Friend's Start is on screen without scrolling (${Math.round(wideStart?.y ?? 0)})`);
    await page.screenshot({ path: "screenshots/friend-page-laptop.png" });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("http://localhost:4173/#profile");
    await page.reload();
    await page.getByRole("button", { name: "Challenge Friends" }).waitFor();
    await page.getByRole("button", { name: "Challenge Friends" }).click();
    const pickSheet = page.getByRole("dialog", { name: "Challenge Friends" });
    // Measured once the sheet has finished sliding in.
    await pickSheet.waitFor();
    await pickSheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
    const pickBox = await pickSheet.boundingBox();
    const pickGear = await pickSheet.getByRole("button", { name: "Challenge Settings" }).boundingBox();
    const pickClose = await pickSheet.getByRole("button", { name: "Close" }).first().boundingBox();
    check(!!pickBox && !!pickGear && !!pickClose && pickGear.x > pickBox.x + pickBox.width / 2 && Math.abs(pickGear.y - pickClose.y) < 4,
      `Challenge Friends: ⚙ at the top right, across from ✕ (${JSON.stringify({ sheet: pickBox, gear: pickGear, close: pickClose })})`);
    const duelChoice = pickSheet.getByRole("button", { name: /^Flashcard Duel/ });
    check(await duelChoice.isDisabled() && await pickSheet.getByRole("button", { name: /^3-Day Endurance Challenge/ }).isDisabled(),
      "the choices stay faded until a friend is picked");
    check(await pickSheet.getByText(/Pick up to/).count() === 0 && await pickSheet.getByRole("checkbox").count() === 0,
      "Challenge Friends has a picture row, no checklist and no 'Pick up to' line");
    const sheetHeight = async () => (await pickSheet.boundingBox())?.height ?? 0;
    const heights = [await sheetHeight()];
    await pickSheet.getByRole("button", { name: "Minji", exact: true }).click();
    heights.push(await sheetHeight());
    await pickSheet.getByRole("button", { name: "Jin", exact: true }).click();
    heights.push(await sheetHeight());
    check(await duelChoice.isDisabled() && await pickSheet.getByText("Finish your current duel with them first.").isVisible(),
      "the same group's open duel blocks a new one");
    await page.screenshot({ path: "screenshots/challenge-friends-sheet-phone.png" });
    await pickSheet.getByRole("button", { name: "Jin", exact: true }).click();
    heights.push(await sheetHeight());
    check(heights.every((h) => Math.abs(h - heights[0]) <= 1),
      `the sheet keeps its size while friends are picked (${heights.map(Math.round).join(", ")})`);
    await duelChoice.click();
    await pickSheet.getByRole("button", { name: "Start", exact: true }).click();
    await page.locator(".duel-screen").waitFor();
    const quick = challengeCalls.filter((c) => c.fn === "start_challenge").at(-1);
    check(quick?.p_kind === "duel" && JSON.stringify(quick.p_friends) === JSON.stringify([FRIEND]),
      "Challenge Friends: pick a duel, then Start starts it with the friends picked");
    await page.getByRole("button", { name: "Leave Duel" }).click();
    await page.getByRole("alertdialog", { name: "Leave the Duel?" }).getByRole("button", { name: "Leave" }).click();
    await page.locator(".duel-screen").waitFor({ state: "detached" });
    FRIENDS = [];
    CHALLENGES = [];
    db.profiles = db.profiles.map((r) => { const { challenge_settings: _, ...rest } = r; return rest; });
    await context.close();
  }

  // Report: only a friend can be reported (a request has Block, not Report). It asks why (four reasons), then thanks
  // you; reporting also blocks them.
  {
    FRIENDS = [
      { id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
        name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
      { id: "99999999-9999-4999-8999-999999999989", user_id: "99999999-9999-4999-8999-999999999992", direction: "incoming", status: "pending",
        username: "jin", name: "Jin", avatar: "Bolt", level: "beginner", email: null, created_at: stamp },
    ];
    BLOCKS = [];
    reportCalls = [];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#profile");
    await page.getByRole("button", { name: /^Friend Requests/ }).click();
    await page.getByRole("dialog", { name: "Friend Requests" }).locator(".request-open", { hasText: "Jin" }).click();
    const request = pageTitled(page, "Incoming Friend Request");
    await request.waitFor();
    await request.getByRole("button", { name: "Jin Options" }).click();
    let menu = page.getByRole("menu", { name: "Jin Options" });
    check(await menu.getByRole("menuitem", { name: "Block" }).isVisible() && await menu.getByRole("menuitem", { name: "Report" }).count() === 0,
      "a friend request's ⋯ menu has Block but not Report (only friends can be reported)");
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Back to Profile" }).click();
    await request.waitFor({ state: "detached" });
    await page.locator('.friends-scroll .friend[aria-label="Minji"]').click();
    const friendPage = pageTitled(page, "Minji");
    await friendPage.waitFor();
    check(await friendPage.getByRole("button", { name: /^(Remove Friend|Block|Report)$/ }).count() === 0
      && await friendPage.getByText("Duels", { exact: true }).isVisible() && await friendPage.getByText("Challenges", { exact: true }).isVisible(),
      "a friend's page shows your record (Duels, Challenges), with no red buttons on the page");
    await page.screenshot({ path: "screenshots/friend-page.png" });
    await friendPage.getByRole("button", { name: "Minji Options" }).click();
    menu = page.getByRole("menu", { name: "Minji Options" });
    const items = await menu.getByRole("menuitem").allInnerTexts();
    check(JSON.stringify(items.map((t) => t.trim())) === JSON.stringify(["Remove Friend", "Block", "Report"]),
      `the ⋯ menu holds Remove Friend, Block and Report (${JSON.stringify(items)})`);
    await page.screenshot({ path: "screenshots/friend-menu.png" });
    await menu.getByRole("menuitem", { name: "Report" }).click();
    const ask = page.getByRole("alertdialog", { name: "Report Minji?" });
    await ask.waitFor();
    const reasons = await ask.getByRole("group", { name: "Reason" }).getByRole("button").allInnerTexts();
    check(JSON.stringify(reasons) === JSON.stringify(["Inappropriate name or username", "Inappropriate picture", "Harassment or spam", "Something else"])
      && await ask.getByText("We'll review it. They're blocked too, and aren't told.").isVisible(),
      `Report asks why, with four reasons (${JSON.stringify(reasons)})`);
    await page.waitForTimeout(300);   // it has finished fading in
    await page.screenshot({ path: "screenshots/report-friend.png" });
    await ask.getByRole("button", { name: "Inappropriate picture" }).click();
    const thanks = page.getByRole("alertdialog", { name: "Thanks" });
    await thanks.waitFor();
    check(reportCalls.length === 1 && reportCalls[0].p_user === FRIEND && reportCalls[0].p_reason === "picture"
      && await thanks.getByText("We'll look into it. Minji is blocked, and isn't told.").isVisible(),
      `reporting sends the reason and thanks you (${JSON.stringify(reportCalls)})`);
    await thanks.getByRole("button", { name: "Done" }).click();
    await thanks.waitFor({ state: "detached" });
    check(await page.getByRole("heading", { name: "Profile", level: 1 }).isVisible(), "Done goes back to Profile");
    check(BLOCKS.length === 1 && BLOCKS[0].user_id === FRIEND && !FRIENDS.some((f) => f.user_id === FRIEND)
      && await page.locator('.friends-scroll .friend[aria-label="Minji"]').count() === 0,
      "Done closes Thanks; they're blocked and gone from your friends");
    FRIENDS = [];
    BLOCKS = [];
    await context.close();
  }

  // Suspended (3 different friends reported the account): opening the app signs out, and the sign-in page says why.
  // A sign-in that Supabase refused because the account is banned comes back with the same message.
  {
    SUSPENDED = true;
    let context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => { if (!sessionStorage.getItem("seeded")) { sessionStorage.setItem("seeded", "1");
      localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value); } }, JSON.stringify(session));
    let page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 15000 });
    check(await page.getByText("Your account is suspended while we review reports about it.").isVisible()
      && await page.evaluate(() => localStorage.getItem("sb-nxlsnpzfbazwlccxtwpt-auth-token")) === null,
      "suspended: signed out, and the sign-in page says the account is suspended while reports are reviewed");
    await page.screenshot({ path: "screenshots/suspended.png" });
    await context.close();
    SUSPENDED = false;
    context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    page = await context.newPage();
    await page.goto("http://localhost:4173/?error=access_denied&error_code=user_banned&error_description=User+is+banned");
    await page.getByText("Your account is suspended while we review reports about it.").waitFor({ timeout: 15000 });
    check(!page.url().includes("error"), `a sign-in refused because the account is banned: the same message, and the address is tidied (${page.url()})`);
    await context.close();
  }

  // Voice summaries are off for now (lib/features.ts): a day with a summary shows neither the player nor the locked
  // Listen button, on Pro or on free, and nothing asks the voice-summary function for audio.
  {
    const day = db.guide_sessions[0];
    day.voice_summary = "Today we learn 안녕하세요, which means hello. Say it out loud: hello. [pause] 안녕하세요.";
    const calls = voiceCalls.length;
    for (const plan of ["pro", "free"]) {
      PLAN = plan;
      const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
      await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      const page = await context.newPage();
      await page.goto("http://localhost:4173/#guides");
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      await page.locator(".day-card").first().waitFor({ timeout: 10000 });
      await page.waitForTimeout(300);
      check(await page.locator(".voice-summary, .voice-locked").count() === 0,
        `voice summaries are off: a ${plan} account's guide day with a summary shows no player and no Listen button`);
      await context.close();
    }
    check(voiceCalls.length === calls, "voice summaries are off: nothing asks the voice-summary function for audio");
    PLAN = "free";
    delete day.voice_summary;
  }

  // Tables and Practice on a phone (380 px), light and dark: Homework 16 (the connector's fixture, the same file) with
  // its ㅣ + 어 = ㅕ chart and its six parts, plus a seventh with a spoken item and an older typed one. A wide table
  // scrolls inside its box, never the page. Nothing needs typing: a pick is checked and locks, tiles are tapped in
  // order, a spoken answer is checked with spaces ignored, a revealed answer is marked ✓ or ✗, open writing can be
  // said and goes to Translate, and the scores add up.
  {
    const hw = JSON.parse(readFileSync(new URL("./fixtures/homework16-day13.json", import.meta.url), "utf8")).day;
    const day = db.guide_sessions[0];
    const saved = { notes: day.grammar_notes, title: day.title };
    day.grammar_notes = hw.grammar_notes + "\n\n| Form | Meaning | Example | Romanization | Note | Dropped |\n|---|---|---|---|---|---|\n" +
      "| 마셔서 | because (I) drank | 커피를 너무 많이 마셔서 잠을 못 잤어요. | keopireul neomu mani masyeoseo jameul mot jasseoyo. | a long cell that keeps going so the table is wide | x |";
    day.practice = [...hw.practice, { title: "Part 7: Say it", items: [
      { prompt: "Because a friend came, I was busy.", mode: "speak", answers: ["친구가 와서 바빴어요."] },
      { prompt: "그래서 (so)", mode: "type", answers: ["그래서"] },
    ] }];
    day.notes_format = 2;
    db.practice_attempts = [];
    const attempt = (key) => db.practice_attempts.find((x) => x.item_key === key);
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({ viewport: { width: 380, height: 800 }, colorScheme: scheme });
      await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      // A stand-in recogniser that "hears" window.__say, and no microphone to record from (the recogniser alone).
      await context.addInitScript(() => {
        class FakeRecognition {
          start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
          stop() { this.onend?.(); }
        }
        window.SpeechRecognition = FakeRecognition;
        window.webkitSpeechRecognition = FakeRecognition;
        navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("none", "NotFoundError"); };
      });
      const page = await context.newPage();
      await page.goto("http://localhost:4173/#guides");
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      const card = page.locator(".day-card").first();
      await card.waitFor({ timeout: 10000 });
      await card.locator(".section-toggle", { hasText: "Notes" }).click();
      const tables = card.locator(".note-table");
      await tables.first().waitFor({ timeout: 5000 });
      await page.waitForTimeout(350);
      const chart = await tables.first().evaluate((t) => ({
        head: [...t.querySelectorAll("thead th")].map((c) => c.textContent.trim()),
        rows: t.querySelectorAll("tbody tr").length,
        cell: t.querySelector("tbody tr td:nth-child(2) .note-cell")?.firstChild?.textContent ?? "",
        under: t.querySelectorAll("tbody u").length,
        roman: t.querySelector("tbody tr td:nth-child(2) .note-roman")?.textContent ?? null,
      }));
      check(JSON.stringify(chart.head) === JSON.stringify(["Verb", "Present", "Past", "-서"]) && chart.rows === 3 && chart.under === 9
        && chart.roman === "masyeoyo", `${scheme}: the ㅣ + 어 = ㅕ chart is a table, 4 columns × 3 rows, underlined syllables, romanization under each form (${JSON.stringify(chart)})`);
      const wide = await tables.nth(1).evaluate((t) => {
        const wrap = t.parentElement;
        return { cols: t.querySelectorAll("thead th").length, inner: wrap.scrollWidth > wrap.clientWidth + 4,
          page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      check(wide.cols === 5 && wide.inner && wide.page <= 0,
        `${scheme}: a 6-column table shows 5 columns and scrolls sideways inside its box; the page doesn't (${JSON.stringify(wide)})`);
      await tables.first().screenshot({ path: `screenshots/notes-table-${scheme}.png` });

      // Practice: right after Notes, the day's only exercise section, 37 items in 7 parts.
      const order = await card.locator(".section-label").allInnerTexts();
      check(order.indexOf("Practice · 37") === order.indexOf("Notes") + 1 && !order.some((x) => x.includes("Check Yourself")),
        `${scheme}: Practice · 37 follows Notes, with no Check Yourself (${order})`);
      await card.locator(".section-toggle", { hasText: "Practice" }).click();
      const parts = card.locator(".practice-part");
      await parts.first().waitFor();
      await page.waitForTimeout(350);
      const score = (i) => parts.nth(i).locator(".practice-head .practice-score").innerText();
      const before = await score(0);
      const firstScheme = scheme === "light";
      check(await parts.count() === 7 && before === (firstScheme ? "0 / 10 correct" : "1 / 10 correct"),
        `${scheme}: 7 parts; Part 1 starts at ${before}${firstScheme ? "" : " (saved from the light run)"}`);
      const practice = card.locator(".practice");
      check(await practice.locator("input").count() === 0 && await practice.locator("textarea").count() === 3,
        `${scheme}: nothing in Practice needs typing: no text fields but the 3 open-writing boxes`);
      const row = (p, i) => parts.nth(p).locator(".practice-row").nth(i);
      const chip = (p, i, text) => row(p, i).locator(".practice-chips .practice-chip", { hasText: new RegExp(`^${text}$`) });
      if (firstScheme) {
        // Choice: the options in the same order every visit; a right pick, then a wrong one (the right one outlined).
        const options = await row(0, 1).locator(".practice-chips .practice-chip").allInnerTexts();
        check(JSON.stringify([...options].sort()) === JSON.stringify(["보서", "봐서", "봤어서"].sort()), `choice: the 3 options as chips (${options})`);
        await chip(0, 1, "봐서").click();
        await row(0, 1).locator(".practice-chip.right").waitFor({ timeout: 3000 });
        await chip(0, 2, "없었어서").click();
        await row(0, 2).locator(".practice-chip.wrong").waitFor({ timeout: 3000 });
        const after = await row(0, 2).evaluate((r) => ({
          answer: r.querySelector(".practice-chip.answer")?.dataset.menuText, enabled: [...r.querySelectorAll(".practice-chip")].filter((b) => !b.disabled).length,
        }));
        check(after.answer === "없어서" && after.enabled === 0, `a wrong pick outlines the right chip (없어서) and locks the item (${JSON.stringify(after)})`);
        await page.waitForTimeout(300);
        check(attempt("1.2")?.answer === "봐서" && attempt("1.2")?.correct === true && attempt("1.3")?.correct === false
          && db.practice_attempts.every((x) => x.session_id === day.id && x.tries === 1 && !("user_id" in x)),
          `picks are saved per item, without user_id (the server fills it in) (${JSON.stringify(db.practice_attempts.map((x) => [x.item_key, x.answer, x.correct, x.tries]))})`);
        check(await score(0) === "1 / 10 correct", `Part 1's score counts the right pick (${await score(0)})`);
        db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "1.3");

        // Right-click, as in the day's other sections: Copy and Translate what's selected, or the whole chip under the
        // pointer (a button's text can't be selected), answered or not. The writing box keeps the browser's own menu.
        const menu = page.locator(".note-menu");
        const menuItem = (name) => menu.getByRole("menuitem", { name });
        const words = row(0, 4).locator(".check-text");
        // Waits first: scrolling to it, or a sheet still closing, would close the menu.
        // Translate opens, then its box is filled in a moment later.
        const filled = async (box, text) => {
          await box.waitFor({ timeout: 5000 });
          for (let i = 0; i < 40 && await box.inputValue() !== text; i++) await page.waitForTimeout(50);
          return await box.inputValue() === text;
        };
        const rightClick = async (target, options = {}) => {
          // Clear of the phone's tab bar, which covers the bottom of the page.
          await target.evaluate((e) => e.scrollIntoView({ block: "center" }));
          await page.waitForTimeout(250);
          await target.click({ button: "right", force: true, ...options });
        };
        await rightClick(words);
        check(await menuItem("Add Note to Practice").count() === 1 && await menuItem("Translate").isDisabled(),
          "right-click in Practice opens the menu; with nothing selected, Translate waits");
        await page.keyboard.press("Escape");
        await words.dblclick({ position: { x: 8, y: 8 } });
        const picked = await page.evaluate(() => window.getSelection().toString().trim());
        await rightClick(words, { position: { x: 8, y: 8 } });
        check(picked.length > 0 && await menuItem("Translate").isEnabled(), `a prompt's words can be selected and translated (${picked})`);
        await page.keyboard.press("Escape");
        await page.evaluate(() => window.getSelection().removeAllRanges());
        for (const [name, target] of [["an unanswered chip", row(0, 4).locator(".practice-chip").first()],
          ["an answered chip", row(0, 1).locator(".practice-chip.right")], ["a tile", row(2, 0).locator(".practice-chip").first()]]) {
          const text = await target.getAttribute("data-menu-text");
          await rightClick(target);
          await menuItem("Translate").click({ timeout: 3000 });
          const box = page.locator(".translate-card textarea");
          check(await filled(box, text), `right-click → Translate on ${name} translates it (${await box.inputValue()})`);
          await page.keyboard.press("Escape");
          await box.waitFor({ state: "detached" });
        }
        check(!attempt("1.5") && !attempt("3.1"), "right-clicking a chip doesn't answer the item");
        check(await page.evaluate(() => {
          const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
          document.querySelector(".practice-free").dispatchEvent(e);
          return !e.defaultPrevented;
        }) && await menu.count() === 0, "the writing box keeps the browser's own menu (Paste, spelling)");
        // Add Note to Practice: a new note tagged with the day and Practice.
        await rightClick(words);
        await menuItem("Add Note to Practice").click();
        const note = page.getByRole("dialog", { name: "New Note" });
        await note.waitFor({ timeout: 5000 });
        await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
        await page.keyboard.type("봐서 comes from 보다");
        await note.getByRole("button", { name: "Save Note" }).click();
        const list = page.getByRole("dialog", { name: "Notes" });
        await list.locator(".note-row").waitFor({ timeout: 5000 });
        const tagged = await list.locator(".note-row").innerText();
        await page.waitForTimeout(300);
        check(db.user_notes.at(-1)?.section === "practice" && db.user_notes.at(-1)?.day_number === 1 && tagged.includes("Day 1 · Practice"),
          `Add Note to Practice saves a note for the day's Practice (${JSON.stringify(tagged)})`);
        await page.keyboard.press("Escape");
        await list.waitFor({ state: "detached" });
        db.user_notes = [];

        // Tiles: ✓ is faded until a tile is placed; tapping a placed tile puts it back; the right order is right even
        // with the trap left over.
        const tiles = (p, i, words) => words.reduce((done, w) => done.then(() => chip(p, i, w).click()), Promise.resolve());
        const check3 = row(2, 0).getByRole("button", { name: "Check" });
        check(await check3.isDisabled(), "tiles: ✓ (Check) waits for a tile");
        await tiles(2, 0, ["냉장고에"]);
        await row(2, 0).locator(".practice-line .practice-chip.placed").click();
        check(await row(2, 0).locator(".practice-line .practice-chip.placed").count() === 0, "tapping a placed tile puts it back");
        await tiles(2, 0, ["냉장고에", "음식이", "없어서", "장을", "봤어요"]);
        await check3.click();
        await row(2, 0).locator(".practice-line.right").waitFor({ timeout: 3000 });
        await page.waitForTimeout(200);
        check(attempt("3.1")?.answer === "냉장고에 음식이 없어서 장을 봤어요" && attempt("3.1")?.correct === true,
          `tiles in the right order are right, the trap (없었어서) left over (${JSON.stringify(attempt("3.1"))})`);
        // A trap placed is wrong: the answer shows, and Try Again clears the line for a second try.
        await tiles(2, 1, ["파스타가", "맛있었어서", "많이", "먹었어요"]);
        await row(2, 1).getByRole("button", { name: "Check" }).click();
        await row(2, 1).locator(".practice-line.wrong").waitFor({ timeout: 3000 });
        check((await row(2, 1).locator(".check-a").innerText()).includes("파스타가 맛있어서 많이 먹었어요"), "a wrong order shows the answer");
        await row(2, 1).getByRole("button", { name: "Try Again" }).click();
        await tiles(2, 1, ["파스타가", "맛있어서", "많이", "먹었어요"]);
        await row(2, 1).getByRole("button", { name: "Check" }).click();
        await row(2, 1).locator(".practice-line.right").waitFor({ timeout: 3000 });
        await page.waitForTimeout(200);
        check(attempt("3.2")?.correct === true && attempt("3.2")?.tries === 2 && await score(2) === "2 / 5 correct",
          `Try Again replaces the attempt and counts the try (${JSON.stringify(attempt("3.2"))}); Part 3 is ${await score(2)}`);
        db.practice_attempts = db.practice_attempts.filter((x) => !x.item_key.startsWith("3."));

        // Reveal: Tap to Show Answer, then the round ✓ (Got It); either mark can be changed.
        await row(4, 0).getByRole("button", { name: "Tap to Show Answer" }).click();
        const marks = await row(4, 0).locator(".practice-marks .round-button").evaluateAll((b) => b.map((x) => getComputedStyle(x).opacity));
        check(marks.length === 2 && marks.every((o) => Number(o) < 0.5), `reveal: ✓ and ✗ are faded until one is chosen (${marks})`);
        await row(4, 0).getByRole("button", { name: "Got It" }).click();
        await page.waitForTimeout(200);
        check(attempt("5.1")?.correct === true && await score(4) === "1 / 4 correct"
          && await row(4, 0).getByRole("button", { name: "Got It" }).getAttribute("aria-pressed") === "true",
          `a revealed answer marked ✓ is saved and counted (${await score(4)})`);
        await row(4, 0).getByRole("button", { name: "Missed" }).click();
        await page.waitForTimeout(200);
        check(attempt("5.1")?.correct === false && await score(4) === "0 / 4 correct", "the mark can be changed to ✗");
        db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "5.1");

        // Say it: what's heard is compared with spaces and punctuation ignored; an older typed item is said too.
        await page.evaluate(() => { window.__say = "친구가와서 바빴어요"; });
        await row(6, 0).getByRole("button", { name: "Say It" }).click();
        await row(6, 0).locator(".practice-say.right").waitFor({ timeout: 5000 });
        check((await row(6, 0).innerText()).includes("You said: 친구가와서 바빴어요") && attempt("7.1")?.correct === true,
          "speak: 친구가와서 바빴어요 (spacing off, no full stop) is right, and saved");
        await page.evaluate(() => { window.__say = "친구가 왔어서 바빴어요"; });
        await row(6, 0).getByRole("button", { name: "Say It" }).click();
        await row(6, 0).locator(".practice-say.wrong").waitFor({ timeout: 5000 });
        check((await row(6, 0).locator(".check-a").innerText()).includes("친구가 와서 바빴어요") && attempt("7.1")?.correct === false
          && attempt("7.1")?.tries === 2, "a wrong spoken answer shows the answer; saying it again is a second try");
        check(await row(6, 1).getByRole("button", { name: "Say It" }).count() === 1, "an older typed item (mode type) is said instead");
        db.practice_attempts = db.practice_attempts.filter((x) => !x.item_key.startsWith("7."));

        // Free writing: no score; the microphone fills the box; Check in Translate opens Translate with the text and
        // marks it Checked.
        check(await parts.nth(5).locator(".practice-head .practice-score").count() === 0, "Part 6 (free writing) has no score");
        await page.evaluate(() => { window.__say = "네, 요리가 재미있어서 자주 해요."; });
        await row(5, 0).getByRole("button", { name: "Say Your Answer" }).click();
        await page.waitForFunction(() => document.querySelectorAll(".practice-free")[0]?.value.length > 0, null, { timeout: 5000 });
        check(await row(5, 0).locator("textarea").inputValue() === "네, 요리가 재미있어서 자주 해요.", "free: the microphone fills the box");
        await row(5, 0).getByRole("button", { name: "Check in Translate" }).click();
        const sheet = page.locator(".translate-card textarea");
        const opened = await filled(sheet, "네, 요리가 재미있어서 자주 해요.");
        for (let i = 0; i < 40 && !attempt("6.1"); i++) await page.waitForTimeout(50);   // until it's saved
        check(opened && await row(5, 0).locator(".practice-checked").count() === 1
          && attempt("6.1")?.correct === null,
          "Check in Translate opens Translate with the answer, marks it Checked and saves it unscored");
        await page.keyboard.press("Escape");
        db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "6.1");
      } else {
        const saved = await row(0, 1).evaluate((r) => ({
          right: r.querySelector(".practice-chip.right")?.dataset.menuText, enabled: [...r.querySelectorAll(".practice-chip")].filter((b) => !b.disabled).length,
        }));
        check(saved.right === "봐서" && saved.enabled === 0, `dark: the saved pick shows where the learner left off (${JSON.stringify(saved)})`);
      }
      // The longest answer line, filled, still fits the phone.
      await ["날씨가", "추워서", "러닝을", "안", "했어요", "춥어서"].reduce((done, w) => done.then(() => chip(2, 2, w).click()), Promise.resolve());
      await row(4, 2).getByRole("button", { name: "Tap to Show Answer" }).click();
      await page.waitForTimeout(100);
      const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      check(width <= 0, `${scheme}: Practice fits the phone's width (${width})`);
      await parts.first().screenshot({ path: `screenshots/practice-${scheme}.png` });
      await parts.nth(2).screenshot({ path: `screenshots/practice-tiles-${scheme}.png` });
      await parts.nth(4).screenshot({ path: `screenshots/practice-reveal-${scheme}.png` });
      await parts.nth(6).screenshot({ path: `screenshots/practice-speak-${scheme}.png` });
      await context.close();
    }
    // Tiles' ✓ is the accent colour; with Show Romanization off, prompts drop their romanization; and where the
    // browser can't listen, a spoken item works like a revealed one (and open writing has no microphone).
    {
      const guide = db.study_guides[0];
      const context = await browser.newContext({ viewport: { width: 380, height: 800 } });
      await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; delete window.MediaRecorder; });
      const page = await context.newPage();
      const first = async () => {
        await page.goto("about:blank");
        await page.goto("http://localhost:4173/#guides");
        await page.getByRole("button", { name: /Travel Basics/ }).click();
        const card = page.locator(".day-card").first();
        await card.waitFor({ timeout: 10000 });
        await card.locator(".section-toggle", { hasText: "Practice" }).click();
        const parts = card.locator(".practice-part");
        await parts.first().locator(".practice-row").first().waitFor();
        return (p, i) => parts.nth(p).locator(".practice-row").nth(i);
      };
      let row = await first();
      check((await row(0, 0).innerText()).includes("많다 (manta)") && await row(2, 0).locator(".round-button.accent").count() === 1
        && await row(2, 0).locator(".round-button.green").count() === 0, "Practice: the prompt shows its romanization, and tiles' ✓ is the accent colour");
      check(await row(6, 0).getByRole("button", { name: "Tap to Show Answer" }).count() === 1 && await row(6, 0).getByRole("button", { name: "Say It" }).count() === 0
        && await row(5, 0).getByRole("button", { name: "Say Your Answer" }).count() === 0,
        "without speech, a spoken item shows Tap to Show Answer, and open writing has no microphone");
      guide.show_romanization = false;
      row = await first();
      const prompt = await row(0, 0).innerText();
      const hint = day.practice[0].items[0].hint;
      day.practice[0].items[0].hint = "많다 (manta), 적다 (to be few)";
      row = await first();
      await row(0, 0).getByRole("button", { name: "Hint" }).click();
      const shown = (await row(0, 0).locator(".practice-hint").innerText()).trim();
      day.practice[0].items[0].hint = hint;
      check(prompt.includes("많다") && !prompt.includes("manta") && shown === "많다, 적다 (to be few)",
        `Show Romanization off: Practice prompts and hints drop their romanization and keep a meaning in brackets (${JSON.stringify([prompt, shown])})`);
      delete guide.show_romanization;
      await context.close();
    }
    // An older day (no practice) shows no Practice section.
    check(!db.guide_sessions[1].practice, "the second day has no practice (it shows none)");
    day.grammar_notes = saved.notes;
    delete day.practice;
    delete day.notes_format;
    db.practice_attempts = [];
  }

  // Newer guide days (notes_format 2) on a phone: a lesson day with its tutor and minutes, a line teaching two sentences
  // split one example at a time with Listen, a dialogue as bubbles, the three callouts, and Show Romanization off in
  // Edit Guide. The same notes on an older day keep the older layout; long notes fold into their sections.
  {
    const day = db.guide_sessions[0];
    const guide = db.study_guides[0];
    const saved = { notes: day.grammar_notes };
    day.grammar_notes = [
      "## Two sentences",
      "- 버스가 안 왔어요. (beoseuga an wasseoyo.) 그래서 늦었어요. (geuraeseo neujeosseoyo.) — The bus didn't come, so I was late.",
      ":::dialogue",
      "A: 어제 뭐 했어요? (eoje mwo haesseoyo?) — What did you do yesterday?",
      "지호: 영화를 봤어요. (yeonghwareul bwasseoyo.) — I watched a movie.",
      ":::",
      "> [!tip] Remember",
      "> - 가요 (gayo) — I go.",
      "> [!mistake]",
      "> 카페에서 가요 is wrong: use **에** with 가다.",
      "> [!irregular] ㅂ verbs",
      "> | Verb | -어요 |",
      "> |---|---|",
      "> | 덥다 (deopda) | 더워요 (deowoyo) |",
      "> | 춥다 (to be cold) | 추워요 (chuwoyo) |",
    ].join("\n");
    day.notes_format = 2;
    day.day_type = "lesson";
    day.minutes = 60;
    guide.tutor = "Jihoo";
    const context = await browser.newContext({ viewport: { width: 380, height: 800 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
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
    const open = async () => {
      await page.goto("about:blank");
      await page.goto("http://localhost:4173/#guides");
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      const card = page.locator(".day-card").first();
      await card.waitFor({ timeout: 10000 });
      await card.locator(".section-toggle", { hasText: "Notes" }).click();
      await page.waitForTimeout(350);
      return card;
    };
    let card = await open();
    const top = await card.evaluate((c) => ({
      tag: c.querySelector(".day-tag")?.textContent ?? null, minutes: c.querySelector("h3 .day-minutes")?.textContent ?? null,
      lesson: c.querySelector(".lesson-card")?.textContent.replace(/\s+/g, " ").trim() ?? null,
    }));
    check(top.tag === "LESSON" && top.minutes === " · 60 min" && top.lesson === "Lesson with Jihoo · 60 min",
      `a lesson day shows LESSON, its minutes after the title and "Lesson with Jihoo" (${JSON.stringify(top)})`);
    const two = await card.locator(".notes-panel li").first().evaluate((li) => [...li.querySelectorAll(".note-example")].map((e) => ({
      korean: e.querySelector(".note-korean")?.textContent.trim(), listen: e.querySelectorAll(".note-korean button[aria-label='Listen']").length,
      roman: e.querySelector(".note-roman")?.textContent ?? null, english: e.querySelector(".note-english")?.textContent ?? null,
    })));
    check(two.length === 2 && two[0].korean === "버스가 안 왔어요." && two[0].roman === "beoseuga an wasseoyo." && two[0].english === null
      && two[1].korean === "그래서 늦었어요." && two[1].english === "The bus didn't come, so I was late." && two.every((e) => e.listen === 1),
      `a line teaching two sentences shows two examples, each Korean with Listen, its romanization and English (${JSON.stringify(two)})`);
    await card.locator(".note-example").first().getByRole("button", { name: "Listen" }).click();
    const spoken = await page.evaluate(() => window.__spoken);
    check(spoken.length === 1 && spoken[0].startsWith("버스가 안 왔어요"), `Listen says that example's Korean (${JSON.stringify(spoken)})`);
    const talk = await card.locator(".note-dialogue").evaluate((d) => ({
      turns: [...d.querySelectorAll(".note-turn")].map((t) => ({ side: t.classList.contains("right") ? "right" : "left",
        speaker: t.querySelector(".note-speaker")?.textContent, korean: t.querySelector(".note-korean")?.textContent.trim(),
        wide: t.querySelector(".note-bubble").getBoundingClientRect().width / d.getBoundingClientRect().width })),
    }));
    check(talk.turns.length === 2 && talk.turns[0].side === "left" && talk.turns[1].side === "right" && talk.turns[0].speaker === "A"
      && talk.turns[1].speaker === "지호" && talk.turns[1].korean === "영화를 봤어요." && talk.turns.every((t) => t.wide <= 0.81),
      `a dialogue is bubbles: A on the left, 지호 on the right, each at most 80% wide (${JSON.stringify(talk)})`);
    const callouts = await card.locator(".note-callout").evaluateAll((list) => list.map((c) => ({
      tone: [...c.classList].find((x) => x !== "note-callout"), title: c.querySelector(".note-callout-title")?.textContent.trim(),
      table: !!c.querySelector(".note-table"), color: getComputedStyle(c.querySelector(".note-callout-title svg")).color,
    })));
    check(callouts.length === 3 && callouts[0].tone === "tip" && callouts[0].title === "Remember" && callouts[1].tone === "mistake"
      && callouts[1].title === "Common Mistake" && callouts[2].tone === "irregular" && callouts[2].table
      && new Set(callouts.map((c) => c.color)).size === 3,
      `the tip, mistake and irregular callouts show with their titles and three colours (${JSON.stringify(callouts)})`);
    check(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0,
      "newer notes: the page doesn't scroll sideways at 380 px");
    await card.locator(".notes-panel").screenshot({ path: "screenshots/notes-newer.png" });
    // Show Romanization off in Edit Guide: saved on the guide, and the notes' romanization goes. (Back at the top first,
    // so the menu doesn't close as the page scrolls to its button.)
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: "Guide Options" }).click();
    await page.getByRole("menuitem", { name: "Edit Guide" }).click();
    const editSheet = page.getByRole("dialog", { name: "Edit Guide" });
    await editSheet.waitFor();
    const toggle = editSheet.getByRole("switch", { name: "Show Romanization" });
    check(await toggle.isChecked(), "Edit Guide: Show Romanization starts on");
    await toggle.uncheck();
    await editSheet.getByRole("button", { name: "Save" }).click();
    await editSheet.waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    const hidden = await card.locator(".notes-panel").evaluate((p) => ({
      roman: p.querySelectorAll(".note-roman").length, text: p.textContent.includes("deopda") || p.textContent.includes("gayo"),
      meanings: [...p.querySelectorAll(".note-cell")].filter((c) => c.querySelector(".note-meaning")).map((c) => c.innerText.replace(/\s+/g, " ").trim()),
    }));
    check(guide.show_romanization === false && hidden.roman === 0 && !hidden.text && hidden.meanings.join() === "춥다 to be cold",
      `Show Romanization off is saved and hides the notes' romanization, tables and callouts included, and keeps a meaning in brackets (${guide.show_romanization}, ${JSON.stringify(hidden)})`);
    await card.locator(".note-callout.irregular").screenshot({ path: "screenshots/notes-romanization-off.png" });
    guide.show_romanization = true;
    // The same notes on an older day: the older layout, no Listen on example lines.
    day.notes_format = null;
    card = await open();
    check(await card.locator(".notes-panel li").first().locator(".note-example").count() === 0,
      "an older day keeps the older layout for the same line (no split, no Listen)");
    // Long notes on a newer day fold into their sections; on an older day they don't.
    const long = Array.from({ length: 6 }, (_, i) => `## Part ${i + 1}\n` +
      Array.from({ length: 8 }, () => "- 학교에 가요. (hakgyoe gayo.) — I go to school every day with my friends.").join("\n")).join("\n");
    day.grammar_notes = "This day's notes are long.\n" + long;
    day.notes_format = 2;
    card = await open();
    const folds = await card.locator(".note-fold").count();
    const openBodies = await card.locator(".note-fold-body").count();
    await card.locator(".note-fold-head button").first().click();
    const afterClick = await card.locator(".note-fold-body").count();
    check(folds === 6 && openBodies === 0 && afterClick === 1 && await card.locator(".notes-panel > .note-p").count() === 1,
      `long notes fold into their 6 sections, the lead stays open, and a heading opens its section (${folds}, ${openBodies}, ${afterClick})`);
    day.notes_format = null;
    card = await open();
    check(await card.locator(".note-fold").count() === 0, "an older day's long notes don't fold");
    await context.close();
    day.grammar_notes = saved.notes;
    delete day.notes_format;
    delete day.day_type;
    delete day.minutes;
    delete guide.tutor;
    delete guide.show_romanization;
  }

  // A note example after a lead-in ("하고 works after any noun: …") and one with a particle in brackets (게임(을)) split
  // like any other: the lead-in on its own line, then the Korean, its romanization and the English.
  {
    const day = db.guide_sessions[0];
    const notes = day.grammar_notes;
    day.grammar_notes = "- **하고** works after any noun: 동생**하고** 식당에 갔어요. (dongsaenghago sikdange gasseoyo.) — I went to a restaurant with my younger sibling.\n- 저는 집**에서** 게임(을) 했어요. — I played games at home.";
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
    const items = page.locator(".day-card").first().locator("li").filter({ has: page.locator(".note-korean") });
    await items.first().waitFor({ timeout: 5000 });
    const parts = await items.evaluateAll((lis) => lis.map((li) => [".note-lead", ".note-korean", ".note-roman", ".note-english"]
      .map((c) => li.querySelector(c)?.textContent?.trim() ?? null)));
    const tops = await items.first().evaluate((li) => [".note-lead", ".note-korean", ".note-roman", ".note-english"]
      .map((c) => li.querySelector(c).getBoundingClientRect().top));
    check(JSON.stringify(parts) === JSON.stringify([
      ["하고 works after any noun:", "동생하고 식당에 갔어요.", "dongsaenghago sikdange gasseoyo.", "I went to a restaurant with my younger sibling."],
      [null, "저는 집에서 게임(을) 했어요.", "jeoneun jibeseo geim(eul) haesseoyo.", "I played games at home."]])
      && tops.every((t, i) => i === 0 || t > tops[i - 1]),
      `notes: a lead-in sits on its own line above the Korean, romanization and English, and 게임(을) splits too (${JSON.stringify(parts)})`);
    await items.first().screenshot({ path: "screenshots/note-lead-line.png" });
    day.grammar_notes = notes;
    await context.close();
  }

  // A 2K screen (2560 wide) has room beside the content: the Notes button sits just beside it (20px from its right
  // edge, level with the side column's bottom), not over the Days card, which then only scrolls when its days don't
  // fit, with no scrollbar. A narrower window (1440) puts it back under the guide's ⋯ button.
  {
    const context = await browser.newContext({ viewport: { width: 2560, height: 1440 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".day-card").first().waitFor({ timeout: 10000 });
    const boxes = async () => [await page.getByRole("button", { name: "Guide Options" }).boundingBox(),
      await page.getByRole("button", { name: "Open Notes" }).boundingBox(), await page.locator(".guide-side").boundingBox()];
    let [menu, fab, side] = await boxes();
    const days = await page.locator(".guide-side .day-list").evaluate((el) => {
      const style = getComputedStyle(el);
      return { padding: style.paddingBottom, bar: style.scrollbarWidth, scrolls: el.scrollHeight > el.clientHeight + 1 };
    });
    check(Math.abs(fab.x - (menu.x + menu.width + 20)) <= 1.5 && Math.abs(fab.y + fab.height - (side.y + side.height)) <= 1.5
      && fab.x >= side.x + side.width && Math.abs(fab.width - 48) < 1,
      `2K screen: the Notes button (48px) sits beside the content, 20px from its edge and level with the side column's bottom (⋯ right ${Math.round(menu.x + menu.width)}, Notes ${Math.round(fab.x)}–${Math.round(fab.y + fab.height)}, column bottom ${Math.round(side.y + side.height)})`);
    check(days.padding === "14px" && days.bar === "none" && !days.scrolls,
      `2K screen: the Days card keeps no room for the button, shows no scrollbar and doesn't scroll when its days fit (${JSON.stringify(days)})`);
    await page.screenshot({ path: "screenshots/wide-2k-fab.png" });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    [menu, fab] = await boxes();
    const mid = (b) => Math.round(b.x + b.width / 2);
    check(Math.abs(mid(menu) - mid(fab)) <= 1 && await page.locator(":root[data-beside]").count() === 0,
      `1440 window (no room beside the content): the Notes button sits right under the ⋯ button (⋯ ${mid(menu)}, Notes ${mid(fab)})`);
    await context.close();
  }

  // Zoomed in on a laptop (Text Size 150% on 1512×982): no sidebar, so a Text Size button (a magnifying glass with +) sits at
  // the bottom left. The floating buttons are a little bigger than the page's back button (48px against 40px, zoomed) and sit in the middle of the space
  // between the content and the window's edge. Notes and Translate open and close their panels, a click elsewhere
  // closes them (a note with unsaved text is kept, and the Notes button opens it again), and Saved Translations opens the
  // Notes panel on Translations.
  {
    const context = await browser.newContext({ viewport: { width: 1512, height: 982 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    await context.addInitScript(() => localStorage.setItem("malchingu.zoom", "1.5"));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".day-card").first().waitFor({ timeout: 10000 });
    const zoomFab = page.locator(".fab-zoom");
    const notesFab = page.getByRole("button", { name: "Open Notes" });
    const translateFab = page.getByRole("button", { name: "Open Translate" });
    const gone = (locator) => locator.waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
    /** The buttons' sizes, and their centres against the middle of the space beside the content (the column's box
     *  less its 28px padding, zoomed). */
    const placed = async (zoom) => {
      const app = await page.locator(".app").boundingBox();
      const back = await page.getByRole("button", { name: "Back to Study Guides" }).first().boundingBox();
      const [z, t, n] = [await zoomFab.boundingBox(), await translateFab.boundingBox(), await notesFab.boundingBox()];
      const right = (app.x + app.width - 28 * zoom + 1512) / 2;
      const left = (app.x + 28 * zoom) / 2;
      const middle = (b) => Math.round(b.x + b.width / 2);
      return {
        sized: [z, t, n].every((b) => Math.abs(b.width - back.width * 1.2) < 1 && Math.abs(b.height - 48 * zoom) < 1 && Math.abs(b.width - 48 * zoom) < 1),
        centred: Math.abs(middle(t) - right) <= 2 && Math.abs(middle(n) - right) <= 2 && Math.abs(middle(z) - left) <= 2,
        at: { right: Math.round(right), left: Math.round(left), translate: middle(t), notes: middle(n), zoom: middle(z), size: Math.round(n.width) },
      };
    };
    let at = await placed(1.5);
    check(at.sized && at.centred, `zoomed laptop at 150%: the buttons are 72×72 (the back button is 60) and centred in the space beside the content (${JSON.stringify(at.at)})`);
    const glass = await zoomFab.evaluate((b) => {
      const r = b.getBoundingClientRect(), i = b.querySelector("svg")?.getBoundingClientRect();
      return { text: b.innerText.trim(), off: i ? Math.max(Math.abs(i.x + i.width / 2 - r.x - r.width / 2), Math.abs(i.y + i.height / 2 - r.y - r.height / 2)) : 99 };
    });
    check(glass.text === "" && glass.off < 1 && (await zoomFab.getAttribute("aria-label")).includes("150%"),
      `the Text Size button shows only its magnifying glass with +, centred (${JSON.stringify(glass)})`);
    await page.screenshot({ path: "screenshots/zoomed-laptop-fabs.png" });

    const notes = page.getByRole("dialog", { name: "Notes" });
    const translate = page.getByRole("dialog", { name: "Translate" });
    const heading = page.getByRole("heading", { name: "Greetings", exact: true });
    await notesFab.click();
    await notes.waitFor({ timeout: 5000 });
    await notesFab.click();
    check(await gone(notes), "the Notes button closes its open panel");
    await notesFab.click();
    await notes.waitFor();
    await heading.click();
    check(await gone(notes), "a click on the page closes the Notes panel");
    await notesFab.click();
    await notes.getByRole("button", { name: "Add Note" }).click();
    const newNote = page.getByRole("dialog", { name: "New Note" });
    await newNote.waitFor();
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
    await page.keyboard.type("Half a thought");
    // The top edge follows the pointer at any Text Size (in a taller window: in this one the note already fills it).
    await page.setViewportSize({ width: 1512, height: 1400 });
    const edge = await newNote.getByRole("separator", { name: "Height" }).boundingBox();
    const tallAt = (await newNote.boundingBox()).height;
    await page.mouse.move(edge.x + edge.width / 2, edge.y + 4);
    await page.mouse.down();
    await page.mouse.move(edge.x + edge.width / 2, edge.y - 56, { steps: 4 });
    await page.mouse.up();
    const grown = (await newNote.boundingBox()).height - tallAt;
    check(Math.abs(grown - 60) <= 2, `at 150%: dragging a note's top edge up 60px makes it 60px taller (${Math.round(grown)})`);
    await page.evaluate(() => localStorage.removeItem("korimal.noteHeight"));
    await page.setViewportSize({ width: 1512, height: 982 });
    await heading.click();
    check(await gone(newNote), "a click on the page closes a new note with unsaved text");
    await page.getByRole("button", { name: "Open Unsaved Note" }).click();
    await newNote.waitFor({ timeout: 5000 });
    check((await newNote.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Half a thought", "and the Notes button opens it again, text and all");
    await newNote.getByRole("button", { name: "Back to Notes" }).click();
    await page.getByRole("alertdialog", { name: "Discard Unsaved Note?" }).getByRole("button", { name: "Discard", exact: true }).click();
    await notes.waitFor({ timeout: 5000 });
    await notesFab.click();
    check(await gone(notes), "← asks, then goes back to the list, and the Notes button closes it");
    await translateFab.click();
    await translate.waitFor();
    await translateFab.click();
    check(await gone(translate), "the Translate button closes its open panel");
    await translateFab.click();
    await translate.waitFor();
    await heading.click();
    check(await gone(translate), "a click on the page closes Translate");
    await translateFab.click();
    await translate.getByRole("button", { name: "Saved Translations" }).click();
    await notes.waitFor({ timeout: 5000 });
    check(await gone(translate) && await notes.getByRole("radio", { name: "Translations" }).getAttribute("aria-checked") === "true",
      "Saved Translations closes Translate and opens the Notes panel on Translations");
    await notesFab.click();
    await gone(notes);

    await zoomFab.click();
    await page.waitForFunction(() => document.documentElement.style.zoom === "2");
    at = await placed(2);
    check(at.sized && at.centred && (await zoomFab.getAttribute("aria-label")).includes("200%"),
      `at 200%: 96×96 (the back button is 80), and centred beside the content (${JSON.stringify(at.at)})`);
    await page.screenshot({ path: "screenshots/zoomed-laptop-fabs-200.png" });
    await zoomFab.click();
    await page.waitForFunction(() => !document.documentElement.style.zoom);
    check(await page.locator(".fab-zoom").count() === 0 && await page.locator(".tab.text-size").isVisible()
      && (await page.locator(".tab.text-size").innerText()).includes("100%"),
      "back at 100%: the sidebar returns with Text Size at 100%, and the button goes");
    await context.close();
  }

  // A guide's Overview folds: open on the guide's first day, closed after it, with the progress and the flashcards button
  // always there. Closing a section leaves no empty page below, however many Practice answers and days there are.
  {
    const guide = db.study_guides[0];
    const day = db.guide_sessions[0];
    const [guideBefore, sessionsBefore] = [{ ...guide }, db.guide_sessions];
    const shift = (days) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + days); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
    day.practice = [{ title: "Choose", items: Array.from({ length: 12 }, (_, i) => ({ prompt: `집__ 가요. (${i + 1})`, mode: "choice", options: ["에", "에서"], answer: "에" })) }];
    db.practice_attempts = day.practice[0].items.map((_, i) => ({ user_id: USER, session_id: day.id, item_key: `1.${i + 1}`,
      answer: i % 2 ? "에서" : "에", correct: i % 2 === 0, tries: 1, updated_at: stamp }));
    const context = await browser.newContext({ viewport: { width: 1512, height: 827 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const open = async () => {
      await page.goto("http://localhost:4173/#guides");
      await page.reload();
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      await page.locator(".day-card").first().waitFor({ timeout: 10000 });
    };
    const overview = page.getByRole("button", { name: "Overview", exact: true });
    const height = () => page.locator(".points").evaluate((ul) => Math.round(ul.closest(".collapsible").getBoundingClientRect().height));
    for (const [name, start, expanded] of [["before it starts", shift(3), true], ["on its first day", today, true], ["on Day 2", shift(-1), false]]) {
      guide.start_date = start;
      await open();
      check(await overview.getAttribute("aria-expanded") === String(expanded) && (await height() > 40) === expanded,
        `a guide's Overview is ${expanded ? "open" : "closed"} ${name}`);
      check(await page.locator(".guide-main progress").first().isVisible() && await page.getByText(/^\d+ of \d+ tasks · \d+ words?$/).isVisible()
        && await page.getByRole("button", { name: "All Vocabulary Flashcards" }).isVisible(), `the progress and the flashcards button show ${name}`);
    }
    await overview.click();
    await page.waitForFunction(() => document.querySelector(".points").closest(".collapsible").getBoundingClientRect().height > 40);
    check(await overview.getAttribute("aria-expanded") === "true", "a click opens it");
    /** How far the page scrolls past its content, in pixels. */
    const past = () => page.evaluate(() => Math.round(document.documentElement.scrollHeight
      - Math.max(window.innerHeight, document.querySelector(".app").getBoundingClientRect().bottom + window.scrollY)));
    guide.start_date = today;
    for (const days of [2, 28]) {
      guide.total_days = days;
      db.guide_sessions = [...sessionsBefore, ...Array.from({ length: days - 2 }, (_, i) => ({ ...sessionsBefore[1],
        id: `66666666-6666-4666-8666-${String(700000000000 + i)}`, day_number: i + 3, title: `Day ${i + 3}` }))];
      await open();
      const closed = await past();
      const practice = page.getByRole("button", { name: /^Practice · 12/ });
      await practice.click();
      await page.waitForTimeout(400);
      const opened = await past();
      await practice.click();
      await page.waitForTimeout(400);
      check(closed <= 1 && opened <= 1 && await past() <= 1,
        `a ${days}-day guide with 12 saved answers has no empty page below it (closed ${closed}, open ${opened}, closed again ${await past()})`);
    }
    await context.close();
    Object.assign(guide, guideBefore);
    db.guide_sessions = sessionsBefore;
    delete day.practice;
    db.practice_attempts = [];
  }

  // A note with unsaved text is never lost: closing it any way tucks it away, a red dot on the Notes button says one is
  // waiting, and the button opens it again, also from another page or after a reload. Its top edge drags to make it taller.
  {
    const notesBefore = db.user_notes;
    db.user_notes = [{ id: "99999999-9999-4999-8999-999999999992", user_id: USER, guide_id: GUIDE, day_number: 1, section: "notes",
      body: "An older note", created_at: stamp, updated_at: stamp }];
    const context = await browser.newContext({ viewport: { width: 1512, height: 827 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const guideCard = page.getByRole("button", { name: /Travel Basics/ });
    const fab = page.getByRole("button", { name: "Open Notes" });
    const waiting = page.getByRole("button", { name: "Open Unsaved Note" });
    const list = page.getByRole("dialog", { name: "Notes" });
    const note = page.getByRole("dialog", { name: "New Note" });
    const edited = page.getByRole("dialog", { name: "Edit Note" });
    const ask = page.getByRole("alertdialog", { name: "Discard Unsaved Note?" });
    const heading = page.getByRole("heading", { name: "Greetings", exact: true });
    const text = async (dialog) => (await dialog.getByRole("textbox", { name: "Note" }).innerText()).trim();
    const gone = (locator) => locator.waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
    const typing = () => page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
    await page.goto("http://localhost:4173/#guides");
    await guideCard.click();
    await fab.click();
    await list.getByRole("button", { name: "Add Note" }).click();
    await typing();
    check(await page.locator(".note-tool").first().evaluate((b) => getComputedStyle(b).borderTopWidth) === "0px", "the note's toolbar buttons have no raised border");
    await heading.click();
    check(await gone(note) && await fab.isVisible(), "an empty note just closes");
    await fab.click();
    await list.getByRole("button", { name: "Add Note" }).click();
    await typing();
    await page.keyboard.type("Ask the tutor about 에서");

    // Taller, by its top edge or the text box's own corner.
    const box = () => note.locator(".note-rich").evaluate((b) => Math.round(b.getBoundingClientRect().height));
    const grip = note.getByRole("separator", { name: "Height" });
    const drag = async (by) => {
      const at = await grip.boundingBox();
      await page.mouse.move(at.x + at.width / 2, at.y + 4);
      await page.mouse.down();
      await page.mouse.move(at.x + at.width / 2, at.y + 4 - by, { steps: 5 });
      await page.mouse.up();
      return box();
    };
    const [boxBefore, bottom] = [await box(), (await note.boundingBox()).y + (await note.boundingBox()).height];
    const boxAfter = await drag(150);
    const panel = await note.boundingBox();
    check(boxAfter - boxBefore === 150 && Math.abs(panel.y + panel.height - bottom) <= 1,
      `dragging a note's top edge up 150px gives its text box 150px more, and the panel's bottom stays (${boxBefore} → ${boxAfter})`);
    await page.screenshot({ path: "screenshots/note-stretched.png" });
    const tallest = await drag(2000);
    check(Math.abs((await note.boundingBox()).y - 16) <= 1, `it stops 16px from the window's top (${tallest}px of text box, panel at ${Math.round((await note.boundingBox()).y)})`);
    const corner = await note.locator(".note-rich").boundingBox();
    await page.mouse.move(corner.x + corner.width - 5, corner.y + corner.height - 5);
    await page.mouse.down();
    await page.mouse.move(corner.x + corner.width - 5, corner.y + corner.height + 180, { steps: 5 });
    await page.mouse.up();
    check(await box() > 827 / 2 + 50, `its corner takes the text box past half the window (${await box()}px of 827)`);
    await page.screenshot({ path: "screenshots/note-corner.png" });
    const smallest = await drag(-2000);
    check(smallest === 120, `and goes back to its smallest (${smallest}px)`);
    await grip.press("ArrowUp");
    check(await box() === 160, `↑ on the edge adds 40px (${await box()})`);

    await heading.click();
    check(await gone(note), "a click on the page closes a note with unsaved text");
    check(await waiting.locator(".fab-dot").isVisible(), "the Notes button gets a red dot");
    await page.screenshot({ path: "screenshots/note-waiting.png" });
    await waiting.click();
    await note.waitFor({ timeout: 5000 });
    check(await text(note) === "Ask the tutor about 에서" && await box() === 160, "and opens the note again, as tall as it was");
    await page.keyboard.press("Escape");
    check(await gone(note) && await waiting.isVisible(), "Esc tucks it away too");
    await page.getByRole("button", { name: "Back to Study Guides" }).first().click();
    await guideCard.waitFor();
    check(await waiting.isVisible(), "the button shows on the Guides page while a note waits");
    await page.getByRole("button", { name: "Stats" }).first().click();
    await page.getByRole("button", { name: "Guides" }).first().click();
    await page.reload();
    await guideCard.click();
    await waiting.click();
    await note.waitFor({ timeout: 5000 });
    check(await text(note) === "Ask the tutor about 에서" && await note.locator("select").nth(1).inputValue() === "1",
      "after another page and a reload it's still there, with its day");
    await note.getByRole("button", { name: "Back to Notes" }).click();
    await ask.getByRole("button", { name: "Keep Editing" }).click();
    check(await gone(ask) && await text(note) === "Ask the tutor about 에서", "← asks first, and Keep Editing stays in the note");

    // Couldn't be saved: the text stays, instead of going with the failed save.
    const refuse = (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: '{"message":"down"}' }) : route.fallback());
    await context.route("**/rest/v1/user_notes*", refuse);
    await note.getByRole("button", { name: "Save Note" }).click();
    await page.getByText("Couldn't save the note. Please try again.").waitFor({ timeout: 10000 });
    check(db.user_notes.length === 1 && await list.locator(".note-row").count() === 1 && await waiting.isVisible(),
      "a note that couldn't be saved stays unsaved, not lost, and isn't in the list");
    await context.unroute("**/rest/v1/user_notes*", refuse);
    await waiting.click();
    await note.waitFor({ timeout: 5000 });
    await note.getByRole("button", { name: "Save Note" }).click();
    await list.getByText("Ask the tutor about 에서").waitFor({ timeout: 5000 });
    check(db.user_notes.length === 2 && await page.locator(".fab-dot").count() === 0, "saved, it's in the list and the dot goes");

    // Another note while one waits: asks, and either answer opens a note.
    await list.getByRole("button", { name: /Edit note: An older note/ }).click();
    await edited.waitFor();
    await typing();
    await page.keyboard.press("ControlOrMeta+End");
    await page.keyboard.type(", changed");
    await heading.click();
    await gone(edited);
    await page.keyboard.press("Alt+KeyN");
    await ask.getByRole("button", { name: "Keep Editing" }).click();
    await edited.waitFor({ timeout: 5000 });
    check(await text(edited) === "An older note, changed", "a new note while one waits asks first, and Keep Editing opens the one that waits");
    await heading.click();
    await gone(edited);
    await page.keyboard.press("Alt+KeyN");
    await ask.getByRole("button", { name: "Discard", exact: true }).click();
    await note.waitFor({ timeout: 5000 });
    check(await text(note) === "" && db.user_notes.some((n) => n.body === "An older note"), "Discard opens the new one, and the saved note is as it was");

    // The guide it's for is deleted while the note is tucked away: it's saved without one.
    await typing();
    await page.keyboard.type("For a guide that's gone");
    await heading.click();
    await gone(note);
    const rows = [db.study_guides, db.guide_sessions, db.guide_tasks];
    [db.study_guides, db.guide_sessions, db.guide_tasks] = [[], [], []];
    await page.goto("http://localhost:4173/#guides");
    await page.reload();
    await waiting.click();
    await Promise.all([page.waitForResponse((r) => r.url().includes("/user_notes") && r.request().method() === "POST"),
      note.getByRole("button", { name: "Save Note" }).click()]);
    await list.getByText("For a guide that's gone").waitFor({ timeout: 5000 });
    const orphan = db.user_notes.find((n) => n.body === "For a guide that's gone");
    check(orphan?.guide_id === null && orphan.day_number === null && orphan.section === null && await waiting.count() === 0,
      "a note for a guide that's been deleted since is saved without one");
    [db.study_guides, db.guide_sessions, db.guide_tasks] = rows;
    await page.reload();
    await guideCard.click();
    await heading.waitFor({ timeout: 5000 });
    await page.keyboard.press("Alt+KeyN");
    await note.waitFor({ timeout: 5000 });
    await typing();
    await page.keyboard.type("Gone at sign-out");
    await page.evaluate((id) => localStorage.setItem(`malchingu.connectorKey.${id}`, "kt_e2etestkey"), USER);
    await heading.click();
    await gone(note);
    await page.getByRole("button", { name: /Profile/ }).first().click();
    await page.getByRole("button", { name: "Sign Out" }).click();
    const leaving = page.getByRole("alertdialog", { name: "Sign Out?" });
    check((await leaving.innerText()).includes("The note you haven't saved is deleted."), "Sign Out says an unsaved note goes");
    await leaving.getByRole("button", { name: "Sign Out" }).click();
    await page.getByRole("button", { name: "Sign in with Apple" }).waitFor({ timeout: 10000 });
    check(await page.evaluate(() => Object.keys(localStorage).every((k) => !/keptNote|connectorKey/.test(k))),
      "and it does, along with the connector link this browser kept");
    await context.close();
    db.user_notes = notesBefore;
  }

  // A flashcard answer on a shaky connection: when the word's saved progress can't be read, nothing is saved over it.
  {
    const day = db.guide_sessions[0];
    const [vocabulary, progressBefore, daysBefore] = [day.vocabulary, db.word_progress, db.study_days];
    day.vocabulary = ["바다"];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const saves = [];
    page.on("request", (r) => { if (r.method() === "POST" && /rest\/v1\/(word_progress|study_days)/.test(r.url())) saves.push(r.url()); });
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.getByRole("button", { name: "Meaning", exact: true }).click();
    await page.locator(".flashcard-input").waitFor({ timeout: 10000 });
    await context.route(/rest\/v1\/word_progress\?.*word_id=eq/, (route) => route.fulfill({ status: 400, contentType: "application/json", body: '{"message":"no answer"}' }));
    await page.locator(".flashcard-input").fill("sea");
    await page.keyboard.press("Enter");
    await page.getByText("Couldn't save your answer. Please try again.").waitFor({ timeout: 10000 });
    check(saves.length === 0, `an answer whose saved progress can't be read is reported, and nothing is saved over it (${saves.length} saves)`);
    await context.close();
    day.vocabulary = vocabulary;
    [db.word_progress, db.study_days] = [progressBefore, daysBefore];
  }

  // The word pop-up on a whole example sentence shows the English its line already gives ("From the notes"), with no
  // Translate and nothing sent to the AI; one word of a sentence still offers Translate.
  {
    const day = db.guide_sessions[0];
    const notes = day.grammar_notes;
    day.grammar_notes = "- **아무것도 안 했어요.** — I didn't do anything.\n- 저는 **주차장에서** 우유를 꺼냈어요. — I took out the milk in the parking lot.";
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
    const before = translateCalls.length;
    await page.locator(".note-key", { hasText: "아무것도" }).first().hover();
    await page.locator("#gloss-tip").waitFor({ timeout: 5000 });
    await page.locator(".note-key", { hasText: "아무것도" }).first().click();
    const tipText = await page.locator("#gloss-tip").innerText();
    check(tipText.includes("I didn't do anything.") && tipText.includes("From the notes")
      && await page.locator("#gloss-tip .gloss-translate").count() === 0 && translateCalls.length === before,
      `word pop-up: a whole example sentence shows its line's English, from the notes, without Translate (${tipText.replace(/\s+/g, " ")})`);
    await page.screenshot({ path: "screenshots/gloss-tip-from-notes.png", clip: (await page.locator("#gloss-tip").boundingBox()) ?? undefined });
    await page.keyboard.press("Escape");
    await page.locator(".note-key", { hasText: "주차장에서" }).first().hover();
    await page.locator("#gloss-tip .gloss-translate").waitFor({ timeout: 5000 });
    check(!(await page.locator("#gloss-tip").innerText()).includes("From the notes"), "word pop-up: one word of a sentence still offers Translate");
    day.grammar_notes = notes;
    await context.close();
  }

  // The word pop-up in the notes: Translate asks the AI with the note line as context, and shows the AI label.
  {
    const day = db.guide_sessions[0];
    const notes = day.grammar_notes;
    day.grammar_notes = "- **주차장에서** 우유를 꺼냈어요.\n- 시장에서 **참외를** 샀어요.";
    TRANSLATE_AI = { "ko>주차장에서": { translation: "from the parking lot", korean: null, dictionaryForm: "주차장", dictionaryMeaning: "parking lot", note: null } };
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
    // Hovering shows the pop-up; a click keeps it open.
    await page.locator(".note-key", { hasText: "주차장에서" }).first().hover();
    await page.locator("#gloss-tip").waitFor({ timeout: 5000 });
    await page.locator(".note-key", { hasText: "주차장에서" }).first().click();
    const before = translateCalls.length;
    await page.locator("#gloss-tip .gloss-translate").click();
    await page.locator("#gloss-tip .ai-label").waitFor({ timeout: 5000 });
    await page.screenshot({ path: "screenshots/gloss-tip-ai.png" });
    const sent = translateCalls[before];
    check(sent?.text === "주차장에서" && sent?.context === "주차장에서 우유를 꺼냈어요."
      && (await page.locator("#gloss-tip").innerText()).includes("from the parking lot"),
      `word pop-up: Translate asks the AI with the note line as context (${JSON.stringify(sent)}), and shows the AI label`);
    TRANSLATE_AI = null;
    // Once today's AI translations are used up, the pop-up says so too, and when there are more. (Without Chrome's own
    // translator: this one has it, but would wait for its languages to download.)
    TRANSLATE_LIMIT = 5;
    await page.evaluate(() => { delete window.Translator; });
    await page.keyboard.press("Escape");
    await page.locator(".note-key", { hasText: "참외를" }).first().click();
    await page.locator("#gloss-tip .gloss-translate").click();
    await page.locator("#gloss-tip").getByText("You've used up today's AI translations. You'll get more in 5 hours.", { exact: true }).waitFor({ timeout: 5000 });
    check(!(await page.locator("#gloss-tip").innerText()).includes("Couldn't translate"), "word pop-up: today's AI translations are used up, and it says when there are more");
    await page.screenshot({ path: "screenshots/gloss-tip-used-up.png" });
    TRANSLATE_LIMIT = null;
    day.grammar_notes = notes;
    await context.close();
  }

  // Quick picks (a past guide's Check Yourself, now its Practice): short options are chips; sentences and options with
  // romanization are rows across the card, the romanization on a line of its own. A wrong pick marks the right row green
  // with Listen at its end, and Try Again opens the item for another pick, which replaces the saved one. With Show
  // Romanization off the romanization goes, and options short enough become chips. A note filed under Check Yourself by
  // an older app shows as Practice's.
  {
    const day = db.guide_sessions[0];
    const guide = db.study_guides.find((g) => g.id === day.guide_id);
    day.practice = [{ title: "Quick Pick", items: [
      { prompt: "지금 집__ 있어요.", mode: "choice", options: ["에", "에서"], answer: "에" },
      { prompt: "Translate: I rested at home.", mode: "choice", answer: "집에서 쉬었어요.\n(jibeseo swieosseoyo.)",
        options: ["집에서 쉬었어요.\n(jibeseo swieosseoyo.)", "집에 쉬었어요.\n(jibe swieosseoyo.)"] },
      { prompt: "Join them: 친구를 만나다 + 영화를 보다", mode: "choice", answer: "친구를 만나고 영화를 봤어요.",
        options: ["친구를 만나고 영화를 봤어요.", "친구를 만났고 영화를 봤어요."] },
      { prompt: "재미 + 없어요", mode: "reveal", answer: "재미없어요" },
    ] }];
    db.practice_attempts = [];
    const notesBefore = db.user_notes;
    db.user_notes = [{ id: "77777777-7777-4777-8777-777777777777", body: "Ask about 에 and 에서", guide_id: guide.id, day_number: day.day_number,
      section: "check", created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z" }];
    const attempt = (key) => db.practice_attempts.find((x) => x.item_key === key);
    for (const [name, viewport] of [["wide", { width: 1280, height: 860 }], ["phone", { width: 360, height: 780 }]]) {
      const context = await browser.newContext({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
      await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      // A Korean voice (the test browser has none), so Listen shows.
      await context.addInitScript(() => {
        const voice = { lang: "ko-KR", name: "Test Korean", localService: true, default: false, voiceURI: "test-ko" };
        window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
        Object.defineProperty(window, "speechSynthesis", { value: {
          getVoices: () => [voice], cancel() {}, speak() {}, addEventListener() {}, removeEventListener() {},
        } });
      });
      const page = await context.newPage();
      const open = async () => {
        await page.goto("http://localhost:4173/#guides");
        await page.reload();
        await page.getByRole("button", { name: /Travel Basics/ }).click();
        await page.locator(".section-toggle", { hasText: "Practice · 4" }).click();
        await page.locator(".practice-row").first().waitFor({ timeout: 5000 });
        await page.waitForTimeout(350);
      };
      await open();
      const row = (i) => page.locator(".practice-row").nth(i);
      const pick = (i, text) => row(i).locator(".practice-pick", { hasText: text });
      const look = (i) => row(i).evaluate((r) => ({
        chips: [...r.querySelectorAll(".practice-chip")].map((c) => c.textContent),
        rows: [...r.querySelectorAll(".practice-choice")].map((c) => ({
          state: c.className.replace("practice-choice", "").trim(), text: c.querySelector("[lang=ko]").textContent.replace(c.querySelector(".practice-roman")?.textContent ?? "", ""),
          roman: c.querySelector(".practice-roman")?.textContent ?? null, listen: c.querySelectorAll("button").length - 1,
          free: !c.querySelector(".practice-pick").disabled,
          // How far the row reaches across the card, and whether the romanization is under the Korean.
          left: Math.round(c.getBoundingClientRect().left - r.getBoundingClientRect().left), right: Math.round(r.getBoundingClientRect().right - c.getBoundingClientRect().right),
          under: c.querySelector(".practice-roman") ? c.querySelector(".practice-roman").getBoundingClientRect().top > c.querySelector("[lang=ko]").getBoundingClientRect().top + 12 : null,
        })),
      }));
      const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      const first = name === "wide";
      if (first) {
        const [blank, translated, joined] = [await look(0), await look(1), await look(2)];
        check(JSON.stringify([...blank.chips].sort()) === JSON.stringify(["에", "에서"]) && blank.rows.length === 0
          && translated.chips.length === 0 && translated.rows.length === 2 && translated.rows.every((r) => r.roman && r.under && r.listen === 0)
          && translated.rows.map((r) => r.roman).sort().join() === "jibe swieosseoyo.,jibeseo swieosseoyo."
          && joined.rows.length === 2 && joined.rows.every((r) => r.roman === null),
          `quick picks: short options are chips, sentences and options with romanization are rows, the romanization under the Korean (${JSON.stringify([blank, translated, joined])})`);
        // A wrong pick, then Try Again.
        await pick(1, "집에 쉬었어요.").click();
        await row(1).locator(".practice-choice.wrong").waitFor({ timeout: 3000 });
        const wrong = await look(1);
        const listenRight = await row(1).locator(".practice-choice.answer").evaluate((c) => Math.round(c.getBoundingClientRect().right - c.lastElementChild.getBoundingClientRect().right));
        check(wrong.rows.map((r) => [r.text, r.state, r.listen].join()).sort().join(" ") === "집에 쉬었어요.,wrong,0 집에서 쉬었어요.,answer,1"
          && wrong.rows.every((r) => !r.free) && listenRight < 16,
          `a wrong pick turns red, the right row green with Listen at its right end, and the item locks (${JSON.stringify(wrong.rows)}, ${listenRight}px)`);
        await row(1).screenshot({ path: "screenshots/quick-pick-wrong.png" });
        await page.waitForTimeout(250);
        check(attempt("1.2")?.correct === false && attempt("1.2")?.tries === 1, `the wrong pick is saved (${JSON.stringify(attempt("1.2"))})`);
        await row(1).getByRole("button", { name: "Try Again" }).click();
        check((await look(1)).rows.every((r) => r.state === "" && r.free) && await row(1).getByRole("button", { name: "Try Again" }).count() === 0
          && attempt("1.2")?.correct === false, "Try Again opens the item for another pick; the saved one stays until then");
        await pick(1, "집에서 쉬었어요.").click();
        await row(1).locator(".practice-choice.right").waitFor({ timeout: 3000 });
        await page.waitForTimeout(250);
        const right = await look(1);
        check(attempt("1.2")?.correct === true && attempt("1.2")?.tries === 2 && attempt("1.2")?.answer === "집에서 쉬었어요.\n(jibeseo swieosseoyo.)"
          && right.rows.map((r) => r.state).sort().join() === "faded,right" && await row(1).getByRole("button", { name: "Try Again" }).count() === 0,
          `the right pick replaces it, counts the try and stays (${JSON.stringify(attempt("1.2"))})`);
        // A blank's wrong chip: Try Again empties the blank.
        await row(0).locator(".practice-chip", { hasText: /^에서$/ }).click();
        await row(0).locator(".practice-chip.wrong").waitFor({ timeout: 3000 });
        const filled = await row(0).locator(".practice-blank").innerText();
        await row(0).getByRole("button", { name: "Try Again" }).click();
        check(filled === "에서" && (await row(0).locator(".practice-blank").innerText()).trim() === "" && await row(0).locator(".practice-chip:disabled").count() === 0,
          `a wrong chip fills the blank, and Try Again empties it (${filled})`);
        await row(0).locator(".practice-chip", { hasText: /^에$/ }).click();
        await page.waitForTimeout(250);
        check((await page.locator(".practice-head .practice-score").innerText()) === "2 / 4 correct", "the part's score counts both");
        // Right-click a row: Copy takes its Korean.
        await pick(2, "친구를 만나고").click({ button: "right" });
        await page.getByRole("menuitem", { name: "Copy" }).or(page.getByRole("button", { name: "Copy", exact: true })).first().click();
        const copied = await page.evaluate(() => navigator.clipboard.readText());
        check(copied === "친구를 만나고 영화를 봤어요.", `right-click on a row copies its Korean (${JSON.stringify(copied)})`);
      } else {
        const saved = await look(1);
        check(saved.rows.map((r) => r.state).sort().join() === "faded,right" && saved.rows.every((r) => r.left <= 14 && r.right <= 14) && await sideways() <= 0,
          `phone: the saved pick is back, and rows use the card's whole width with no sideways scrolling (${JSON.stringify(saved.rows.map((r) => [r.left, r.right]))})`);
        await page.locator(".practice-part").first().screenshot({ path: "screenshots/quick-pick-phone.png" });
        guide.show_romanization = false;
        await open();
        const off = await look(1);
        check(off.rows.length === 0 && [...off.chips].sort().join() === "집에 쉬었어요.,집에서 쉬었어요., the right answer" && await page.locator(".practice-roman").count() === 0
          && (await look(2)).rows.length === 2, `Show Romanization off: options lose their romanization, and short ones become chips (${JSON.stringify(off.chips)})`);
        delete guide.show_romanization;
        // An older app's note under Check Yourself is Practice's now.
        await page.goto("http://localhost:4173/#guides");
        await page.reload();
        await page.getByRole("button", { name: /My Notes/ }).click({ timeout: 15000 });
        const note = await page.locator(".notebook-item").first().innerText();
        check(note.includes("Ask about 에 and 에서") && note.includes("Practice") && !note.includes("Check Yourself"),
          `a note filed under Check Yourself shows as Practice's (${JSON.stringify(note)})`);
      }
      await context.close();
    }
    delete day.practice;
    db.practice_attempts = [];
    db.user_notes = notesBefore;
  }

  // Past Form cards by voice: the microphone is told the answer to expect; a recogniser that refuses that ("phrases-not-
  // supported", ending at once) listens again without it, and later taps don't send it.
  {
    const day = db.guide_sessions[0];
    const vocabulary = day.vocabulary;
    day.vocabulary = ["가다"];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    await context.addInitScript(() => {
      window.__starts = [];
      window.SpeechRecognitionPhrase = class { constructor(phrase, boost) { this.phrase = phrase; this.boost = boost; } };
      class FakeRecognition {
        phrases = [];
        start() {
          const refused = this.phrases.length > 0;
          window.__starts.push(refused ? "phrases" : "plain");
          setTimeout(() => {
            if (refused) this.onerror?.({ error: "phrases-not-supported" });
            else this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] });
            this.onend?.();
          }, 50);
        }
        stop() { this.onend?.(); }
      }
      window.SpeechRecognition = FakeRecognition;
      window.webkitSpeechRecognition = FakeRecognition;
      // No microphone to record from: the recogniser alone.
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("none", "NotFoundError"); };
    });
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.getByRole("button", { name: "Past Form", exact: true }).click();
    const box = page.locator(".flashcard-input");
    await box.waitFor({ timeout: 10000 });
    await page.evaluate(() => { window.__say = "갔어요"; });
    await page.getByRole("button", { name: "Say the Past Form" }).click();
    await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 5000 });
    await box.fill("");
    await page.getByRole("button", { name: "Say the Past Form" }).click();
    await page.waitForFunction(() => window.__starts.length === 3);
    const starts = await page.evaluate(() => window.__starts);
    check(JSON.stringify(starts) === JSON.stringify(["phrases", "plain", "plain"]),
      `a recogniser that refuses expected answers listens again without them, and isn't sent them again (${starts})`);
    await context.close();
    day.vocabulary = vocabulary;
  }

  // Past Form cards and Whisper: the answer is recorded too (a fake microphone: a tone, then quiet) and sent to the
  // transcribe function with the answer to expect; its text is checked first, ahead of the browser's guess. When
  // Whisper can't be used, the browser's guess is used, and a browser without a recogniser still gets a microphone.
  {
    const day = db.guide_sessions[0];
    const vocabulary = day.vocabulary;
    day.vocabulary = ["가다"];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    await context.addInitScript(() => {
      class FakeRecognition {
        start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
        stop() { this.onend?.(); }
      }
      window.SpeechRecognition = FakeRecognition;
      window.webkitSpeechRecognition = FakeRecognition;
      navigator.mediaDevices.getUserMedia = async () => {
        const audio = new AudioContext();
        const tone = audio.createOscillator();
        const level = audio.createGain();
        level.gain.value = 0.5;
        const out = audio.createMediaStreamDestination();
        tone.connect(level).connect(out);
        tone.start();
        setTimeout(() => { level.gain.value = 0; }, 700);
        return out.stream;
      };
    });
    let sent = null;
    let whisperSays = ["갔어요"];
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/functions/v1/transcribe", async (route) => {
      sent = route.request().postDataJSON();
      if (whisperSays === null) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) });
      await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ said: whisperSays }) });
    });
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.getByRole("button", { name: "Past Form", exact: true }).click();
    const box = page.locator(".flashcard-input");
    await box.waitFor({ timeout: 10000 });
    // The browser hears 가요 (wrong); Whisper hears 갔어요, which goes in the box.
    await page.evaluate(() => { window.__say = "가요"; });
    await page.getByRole("button", { name: "Say the Past Form" }).click();
    await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 15000 });
    check(sent && sent.audio.length > 100 && /^audio\//.test(sent.mime) && sent.expected.includes("갔어요"),
      `Past Form: the recording goes to Whisper with the answer to expect, and its text is used first (${sent && sent.mime}, ${sent && JSON.stringify(sent.expected)})`);
    whisperSays = null;
    await box.fill("");
    await page.evaluate(() => { window.__say = "갔어요"; });
    await page.getByRole("button", { name: "Say the Past Form" }).click();
    await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 15000 });
    check(true, "Past Form: when Whisper can't be used, the browser's own guess is used");
    {
      // A browser without a speech recogniser (Firefox): Past Form cards still get a microphone, through Whisper.
      const plain = await browser.newContext({ viewport: { width: 1280, height: 860 } });
      await plain.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
      await plain.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
      await plain.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
      const p2 = await plain.newPage();
      await p2.goto("http://localhost:4173/#guides");
      await p2.getByRole("button", { name: /Travel Basics/ }).click();
      await p2.getByRole("button", { name: "Past Form", exact: true }).click();
      await p2.locator(".flashcard-input").waitFor({ timeout: 10000 });
      check(await p2.getByRole("button", { name: "Say the Past Form" }).isVisible(), "without a speech recogniser, Past Form cards still have a microphone (Whisper)");
      await plain.close();
    }
    day.vocabulary = vocabulary;
    await context.close();
  }

  // Safety: Block from a friend's page, the Blocked list and Unblock in Settings, the name filter, the pictures, and
  // Delete Account (typing "delete my account" first), which signs out.
  {
    FRIENDS = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
      name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp }];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#profile");
    await page.locator(".friend").first().click();
    const friendPage = pageTitled(page, "Minji");
    await friendPage.getByRole("button", { name: "Minji Options" }).click();
    await page.getByRole("menu", { name: "Minji Options" }).getByRole("menuitem", { name: "Block" }).click();
    const ask = page.getByRole("alertdialog", { name: "Block Minji?" });
    check(await ask.getByText(/They aren't told/).isVisible(), "Block asks first and says they aren't told");
    await ask.getByRole("button", { name: "Block" }).click();
    await friendPage.waitFor({ state: "detached" });
    check(FRIENDS.length === 0 && BLOCKS.length === 1 && BLOCKS[0].user_id === FRIEND, "blocking ends the friendship and lists them as blocked");
    await page.getByRole("radio", { name: "Settings" }).click();
    const blockedRow = page.getByRole("button", { name: /Blocked/ });
    check((await blockedRow.innerText()).includes("1"), "Settings → Account shows Blocked with a count of 1");
    await blockedRow.click();
    const blocked = page.getByRole("dialog", { name: "Blocked" });
    check(await blocked.getByText("Minji", { exact: true }).isVisible() && await blocked.getByText("@minji", { exact: true }).isVisible(), "Blocked lists the person");
    await page.screenshot({ path: "screenshots/blocked.png" });
    await blocked.getByRole("button", { name: "Unblock" }).click();
    await blocked.getByText("You haven't blocked anyone.").waitFor();
    check(BLOCKS.length === 0, "Unblock removes them from the list");
    await page.keyboard.press("Escape");
    await blocked.waitFor({ state: "detached" });

    // The name filter and the pictures (Camera in, Car out).
    await page.getByRole("radio", { name: "About" }).click();
    await page.getByRole("button", { name: "Edit Profile" }).click();
    const edit = page.getByRole("dialog", { name: "Edit Profile" });
    check(await edit.getByRole("radio", { name: "Camera" }).count() === 1 && await edit.getByRole("radio", { name: "Car" }).count() === 0,
      "the pictures include Camera and not Car");
    const [first, second] = [await edit.getByRole("radio").nth(0).boundingBox(), await edit.getByRole("radio").nth(1).boundingBox()];
    check(second.x - first.x < 80, `the pictures sit close together on a wide screen (${Math.round(second.x - first.x)}px apart)`);
    await edit.getByRole("textbox", { name: "Your name" }).fill("Big Bitch");
    check(await edit.getByText("Choose a different name.").isVisible() && await edit.getByRole("button", { name: "Save" }).isDisabled(),
      "an offensive name is refused: a message, and Save stays off");
    await edit.getByRole("textbox", { name: "Your name" }).fill("Kshitij");
    check(await edit.getByText("Choose a different name.").count() === 0 && await edit.getByRole("button", { name: "Save" }).isEnabled(),
      "a name that only contains a word's letters (Kshitij) is fine");
    await page.keyboard.press("Escape");
    await edit.waitFor({ state: "detached" });

    // Delete Account and Sign Out: the same height as the Connector buttons.
    const signOutHeight = (await page.getByRole("button", { name: "Sign Out" }).boundingBox()).height;
    await page.getByRole("radio", { name: "Settings" }).click();
    const deleteHeight = (await page.getByRole("button", { name: "Delete Account" }).boundingBox()).height;
    const connectorHeight = (await page.getByRole("button", { name: /^(Create Connector Link|Turn Off Connector)$/ }).first().boundingBox()).height;
    check(Math.abs(signOutHeight - connectorHeight) < 0.5 && Math.abs(deleteHeight - connectorHeight) < 0.5,
      `Sign Out and Delete Account are as tall as the Connector buttons (${signOutHeight}, ${deleteHeight}, ${connectorHeight})`);
    await page.getByRole("button", { name: "Delete Account" }).scrollIntoViewIfNeeded();
    await page.screenshot({ path: "screenshots/profile-settings-buttons.png" });
    await page.getByRole("button", { name: "Delete Account" }).click();
    const sure = page.getByRole("dialog", { name: "Delete Your Account?" });
    const confirm = sure.getByRole("button", { name: "Delete Account" });
    check(await confirm.isDisabled(), "Delete Account stays off until the phrase is typed");
    await sure.getByRole("textbox").fill("delete my account");
    check(await confirm.isEnabled(), "typing delete my account turns it on");
    await page.screenshot({ path: "screenshots/delete-account.png" });
    await confirm.click();
    await page.getByRole("button", { name: "Sign in with Apple" }).waitFor({ timeout: 10000 });
    check(deleteCalls === 1, "Delete Account calls the delete-account function once and signs out");
    await context.close();
  }

  // Onboarding's first step: Sign in with a Different Account signs out, back to the sign-in page.
  {
    const kept = db.public_profiles;
    db.public_profiles = [];   // an account that hasn't chosen a username yet
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => { if (!sessionStorage.getItem("seeded")) { localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value); sessionStorage.setItem("seeded", "1"); } }, JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    const setup = page.getByRole("dialog", { name: "Set Up Your Profile" });
    await setup.waitFor({ timeout: 15000 });
    await setup.getByRole("button", { name: "Sign in with a Different Account" }).click();
    await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 10000 });
    check(await setup.count() === 0, "Sign in with a Different Account signs out to the sign-in page");
    await context.close();
    db.public_profiles = kept;
  }

  // korimal.com: the sitemap, robots.txt and canonical address; and /delete-account, the page Google Play links to.
  {
    const sitemap = await (await fetch("http://localhost:4173/sitemap.xml")).text();
    const robots = await (await fetch("http://localhost:4173/robots.txt")).text();
    const html = await (await fetch("http://localhost:4173/")).text();
    check(!sitemap.includes("vercel.app") && sitemap.includes("<loc>https://www.korimal.com/</loc>")
      && sitemap.includes("<loc>https://www.korimal.com/delete-account</loc>"), "the sitemap uses www.korimal.com and lists /delete-account");
    check(robots.includes("Sitemap: https://www.korimal.com/sitemap.xml") && !robots.includes("vercel.app"), "robots.txt points to korimal.com's sitemap");
    check(html.includes('rel="canonical" href="https://www.korimal.com/"') && !html.includes("vercel.app"), "the page's canonical address is www.korimal.com");

    // /app-return.html: where Stripe sends the Android app's browser tab back to; it opens the app again. Only success,
    // cancel and portal go to the app; anything else is treated as portal (just "Back to Korimal").
    const back = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const pr = await back.newPage();
    const appReturn = async (status) => {
      // It goes straight on to the app (malchingu://), which a test browser never finishes: wait for its content.
      await pr.goto(`http://localhost:4173/app-return.html?status=${encodeURIComponent(status)}`, { waitUntil: "commit" });
      await pr.locator("#back").waitFor();
      return { title: await pr.locator("h1").innerText(), href: await pr.locator("#back").getAttribute("href") };
    };
    const success = await appReturn("success");
    check(success.title === "Welcome to Korimal Pro" && success.href === "malchingu://checkout?status=success",
      `app-return after checkout: the welcome, and Back to Korimal opens the app (${success.title}, ${success.href})`);
    await pr.screenshot({ path: "screenshots/app-return.png" });
    const cancelled = await appReturn("cancel");
    check(cancelled.title === "Checkout Cancelled" && cancelled.href === "malchingu://checkout?status=cancel", "app-return after a cancelled checkout");
    const odd = await appReturn("javascript:alert(1)");
    check(odd.title === "All Done" && odd.href === "malchingu://checkout?status=portal", `app-return with anything else: just back to the app (${odd.href})`);
    await back.close();

    // Signed out: the steps, what's deleted, the email for anyone who can't sign in, and sign-in to delete here.
    const out = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await out.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    const p1 = await out.newPage();
    await p1.goto("http://localhost:4173/delete-account");
    await p1.getByRole("heading", { name: "Delete Your Korimal Account" }).waitFor({ timeout: 15000 });
    check(await p1.getByText("Korimal (코리말), the Korean study app made by RezPoint Inc.", { exact: false }).isVisible()
      && await p1.getByRole("heading", { name: "In the App" }).isVisible() && await p1.getByRole("heading", { name: "What's Deleted" }).isVisible()
      && await p1.getByRole("link", { name: /@rezpoint\.xyz/ }).isVisible()
      && await p1.getByRole("button", { name: "Sign in with Apple" }).isVisible() && await p1.getByRole("button", { name: "Sign in with Google" }).isVisible(),
      "/delete-account opens signed out: the app, the steps, what's deleted, an email, and sign-in to delete here");
    await p1.screenshot({ path: "screenshots/delete-account-page.png", fullPage: true });
    // On a wider screen, Sign in with Apple and with Google sit side by side on one line.
    await p1.setViewportSize({ width: 1280, height: 860 });
    await p1.waitForTimeout(150);
    const [apple, google] = [await p1.getByRole("button", { name: "Sign in with Apple" }).boundingBox(), await p1.getByRole("button", { name: "Sign in with Google" }).boundingBox()];
    check(Math.abs(apple.y - google.y) < 1 && google.x > apple.x + apple.width, "Delete Account: the two sign-in buttons are on one line");
    await p1.locator(".provider-row").screenshot({ path: "screenshots/delete-account-buttons.png" });
    await p1.setViewportSize({ width: 390, height: 844 });
    for (const page of ["privacy", "terms"]) {
      await p1.goto(`http://localhost:4173/${page}`);
      const top = p1.locator(".legal-bar").getByRole("link", { name: "Delete Account" });
      check(await top.isVisible() && await top.getAttribute("href") === "/delete-account" && (await top.boundingBox()).y < 120,
        `the ${page} page has Delete Account at the top`);
      await p1.locator(".legal-bar").screenshot({ path: `screenshots/legal-bar-${page}.png` });
    }
    await p1.goto("http://localhost:4173/privacy");
    check(await p1.locator('.legal-body a[href="/delete-account"]').count() >= 1, "the privacy policy also links to it where it covers deletion");
    const policy = await p1.locator(".legal-body").innerText();
    check(!/invite|add someone by email|email address with no/i.test(policy) && policy.includes("Friends are added by username only."),
      "the privacy policy no longer mentions email invites");
    // What the app does: the link is kept with the account, and Practice saves the words it heard.
    check(!/one-way hash|or what you said/.test(policy) && policy.includes("kept with your account") && policy.includes("in Practice they are saved as your answer"),
      "the privacy policy says how the connector link and spoken answers are kept");
    await p1.goto("http://localhost:4173/terms");
    const terms = await p1.locator(".legal-card").innerText();
    check(terms.includes("What Changed:") && terms.includes("Your 2 newest study guides and the 50 newest words in My Words stay."),
      "the terms say what changed, and what goes when Pro ends");
    await out.close();

    // Signed in: the typed confirmation, then the delete-account function, once.
    const before = deleteCalls;
    const inside = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await inside.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await inside.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const p2 = await inside.newPage();
    await p2.goto("http://localhost:4173/delete-account");
    const go = p2.getByRole("button", { name: "Delete My Account" });
    await go.waitFor({ timeout: 15000 });
    check(await go.isDisabled(), "signed in: Delete My Account waits for the phrase");
    await p2.getByRole("textbox", { name: "Type delete my account" }).fill("delete my account");
    await go.click();
    await p2.getByText("Your Korimal account and all of its data have been deleted.").waitFor({ timeout: 10000 });
    check(deleteCalls === before + 1, "signed in: it deletes the account with the delete-account function, once");
    await inside.close();
  }

  // Translate on a phone: no card at the bottom of a guide page; its button opens it as a sheet.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.locator(".guide-card").first().click({ timeout: 15000 });
    await page.getByRole("heading", { name: "Greetings", exact: true }).waitFor();
    check(await page.locator(".translate-card").count() === 0, "a phone's guide page has no Translate card at the bottom");
    await page.getByRole("button", { name: "Open Translate" }).click();
    const sheet = page.getByRole("dialog", { name: "Translate" });
    await sheet.waitFor({ timeout: 5000 });
    check(await sheet.locator(".translate-card").count() === 1 && await sheet.evaluate((d) => !d.classList.contains("floating-panel")),
      "the Translate button opens the full Translate card in a sheet");
    await page.screenshot({ path: "screenshots/translate-phone.png" });
    await context.close();
  }

  // My Notes on a phone: a note's buttons (copy, edit, delete) and a translation's (listen, copy, delete) sit on
  // their own centred line under the date, as round 40px buttons.
  {
    db.user_notes = [{ id: "99999999-9999-4999-8999-999999999991", user_id: USER, guide_id: GUIDE, day_number: 1, section: null,
      body: "에서 marks where something happens.", created_at: stamp, updated_at: stamp }];
    db.saved_translations = [{ id: "99999999-9999-4999-8999-999999999992", user_id: USER, source: "station", source_lang: "en",
      translation: "역", guide_id: GUIDE, day_number: 2, created_at: stamp, updated_at: stamp }];
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#guides");
    await page.getByRole("button", { name: /My Notes/ }).click({ timeout: 15000 });
    const line = async (what) => {
      const item = page.locator(".notebook-item").first();
      await item.waitFor({ timeout: 5000 });
      return item.evaluate((card) => {
        const date = card.querySelector(".notebook-foot .grow").getBoundingClientRect();
        const box = card.getBoundingClientRect();
        const buttons = [...card.querySelectorAll(".notebook-actions button")].map((b) => b.getBoundingClientRect());
        const [first, last] = [buttons[0], buttons[buttons.length - 1]];
        return { below: first.top >= date.bottom, off: Math.round(Math.abs((first.left + last.right) / 2 - (box.left + box.width / 2))),
          sizes: buttons.map((b) => `${Math.round(b.width)}×${Math.round(b.height)}`), count: buttons.length };
      }).then((r) => ({ what, ...r }));
    };
    const note = await line("note");
    check(note.below && note.off <= 2 && note.count === 3 && note.sizes.every((s) => s === "40×40"),
      `a phone: a note's copy, edit and delete sit on their own centred line (${JSON.stringify(note)})`);
    await page.screenshot({ path: "screenshots/notes-phone.png" });
    await page.getByRole("radio", { name: "Translations" }).click();
    await page.getByText("station", { exact: true }).waitFor({ timeout: 5000 });
    const translation = await line("translation");
    // Listen shows only with a Korean voice, which the test browser doesn't have: copy and delete here.
    const voice = await page.evaluate(() => speechSynthesis.getVoices().some((v) => v.lang.startsWith("ko")));
    check(translation.below && translation.off <= 2 && translation.count === (voice ? 3 : 2) && translation.sizes.every((s) => s === "40×40"),
      `a phone: a translation's listen, copy and delete sit on their own centred line (${JSON.stringify(translation)})`);
    await page.screenshot({ path: "screenshots/translations-phone.png" });
    await context.close();
    db.user_notes = [];
    db.saved_translations = [];
  }

  // Alt+N: a new note from anywhere (inside a guide, for that guide). My Notes never turns the notes panel into a
  // centre modal. Selects: the arrow sits as far in from the right as the text from the left.
  {
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#today");
    await page.getByRole("heading", { name: /Welcome/ }).waitFor({ timeout: 15000 });
    await page.keyboard.press("Alt+KeyN");
    const newNote = page.getByRole("dialog", { name: "New Note" });
    await newNote.waitFor({ timeout: 5000 });
    check(new URL(page.url()).hash === "#guides", "Alt+N on Today goes to Guides and opens a new note");
    // The cursor goes into the note a moment after it shows; Escape closes it from there.
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
    await page.keyboard.press("Escape");
    await newNote.waitFor({ state: "detached" });
    await page.locator(".guide-card").first().click();
    await page.getByRole("heading", { name: "Greetings", exact: true }).waitFor();
    await page.keyboard.press("Alt+KeyN");
    await newNote.waitFor();
    check(await newNote.locator("select").first().inputValue() === GUIDE, "Alt+N inside a guide starts a note for that guide");
    // The editor shows formatting, not markers: a title, a bullet typed as "- ", Tab for a level, Enter on an empty
    // item to come back out, Backspace to end the list, and "1. " for a numbered list that Enter carries on.
    const box = newNote.getByRole("textbox", { name: "Note" });
    // A new note puts the cursor in the editor; type once it has.
    await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
    await page.keyboard.type("Particles");
    await newNote.getByRole("button", { name: "Title" }).click();
    check(await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed") === "true", "Title shows it's on");
    await page.keyboard.press("Control+Alt+Digit1");
    const titleOff = await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed");
    await page.keyboard.press("Control+Alt+Digit1");
    check(titleOff === "false" && await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed") === "true", "Ctrl+Alt+1 turns Title off and on");
    const tips = await newNote.locator(".note-tool").evaluateAll((tools) => tools.map((b) => b.title));
    check(tips.join(" ") === "Ctrl+Alt+1 Ctrl+B Ctrl+U Ctrl+Shift+8 Ctrl+Shift+7 Shift+Tab Tab", `pointing at a button shows its shortcut (${tips.join(" ")})`);
    await page.keyboard.press("Enter");
    await page.keyboard.type("- 에서 for places");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Tab");
    await page.keyboard.type("집에서 at home");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Enter");
    await page.keyboard.press("Backspace");
    await page.keyboard.type("1. first");
    await page.keyboard.press("Enter");
    await page.keyboard.type("second");
    const shown = await box.locator(".ne-line").evaluateAll((lines) => lines.map((l) =>
      [l.dataset.style, l.dataset.level ?? "", l.dataset.n ?? "", l.textContent, getComputedStyle(l, "::before").content].join("|")));
    check(JSON.stringify(shown) === JSON.stringify(["title|||Particles|none", 'bullet|1||에서 for places|"•"', 'bullet|2||집에서 at home|"◦"',
      'numbered|1|1|first|"1."', 'numbered|1|2|second|"2."']), `the editor shows a title, bullets by level and numbers (${JSON.stringify(shown)})`);
    await page.keyboard.type(" ");
    await page.keyboard.press("Control+b");
    check(await newNote.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed") === "true", "Ctrl+B turns Bold on");
    await page.keyboard.type("big");
    await page.keyboard.press("Control+b");
    await page.keyboard.type(" ");
    await newNote.getByRole("button", { name: "Underline" }).click();
    check(await newNote.getByRole("button", { name: "Underline" }).getAttribute("aria-pressed") === "true", "the Underline button turns it on");
    await page.keyboard.type("me");
    const inline = await box.locator(".ne-line").last().evaluate((l) => ({
      b: [...l.querySelectorAll(".ne-b")].map((e) => e.textContent).join(""),
      u: [...l.querySelectorAll(".ne-u")].map((e) => e.textContent).join(""),
      shown: l.innerText, bold: l.querySelector(".ne-b") && getComputedStyle(l.querySelector(".ne-b")).fontWeight,
      line: l.querySelector(".ne-u") && getComputedStyle(l.querySelector(".ne-u")).textDecorationLine }));
    check(inline.b === "big" && inline.u === "me" && inline.shown === "second big me" && inline.bold === "700" && inline.line === "underline",
      `bold and underline show styled, with their markers hidden (${JSON.stringify(inline)})`);
    // Enter keeps underline going until it's turned off, as in a word processor, and never shows a marker.
    await page.keyboard.press("Enter");
    await page.keyboard.type("more");
    check(await newNote.getByRole("button", { name: "Underline" }).getAttribute("aria-pressed") === "true"
      && await box.locator(".ne-line").last().locator(".ne-u").textContent() === "more", "Enter in underlined text goes on underlined");
    await page.keyboard.press("Control+u");
    await page.keyboard.press("Enter");
    await page.keyboard.type("last words");
    await page.keyboard.press("Control+z");
    check(await box.locator(".ne-line").last().innerText() === "last " && await box.locator(".ne-line").last().locator(".ne-u").count() === 0,
      "Ctrl+U ends it, and Ctrl+Z takes back the last word");
    check(!/[*<>]/.test(await box.innerText()), "no marker shows in the note");
    const numbers = await box.locator(".ne-line[data-level]").first().evaluate((l) => [getComputedStyle(l, "::before").color, getComputedStyle(l).color]);
    check(numbers[0] === numbers[1], `bullets and numbers are the text's colour (${numbers.join(", ")})`);
    await newNote.screenshot({ path: "screenshots/note-editor.png" });
    const before = db.user_notes.length;
    await newNote.getByRole("button", { name: "Save Note" }).click();
    await page.waitForTimeout(500);
    const saved = db.user_notes[before]?.body;
    check(saved === "## Particles\n- 에서 for places\n  - 집에서 at home\n1. first\n2. second **big** <u>me</u>\n3. <u>more</u>\n4. last", `the note is saved as the shared plain text (${JSON.stringify(saved)})`);
    db.user_notes = [];
    await page.keyboard.press("Escape");
    await newNote.waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Open Notes" }).click();
    await page.getByRole("dialog", { name: "Notes" }).waitFor();
    await page.getByRole("dialog", { name: "Notes" }).getByRole("button", { name: "All Notes and Translations" }).click();
    await page.getByRole("heading", { name: "My Notes" }).waitFor();
    await page.waitForTimeout(300);
    check(await page.locator(".fab").count() === 0, "My Notes has no floating Add Note button");
    check(await page.locator('[aria-modal="true"]').count() === 0 && await page.getByRole("dialog").count() === 0,
      "going to My Notes with the notes panel open closes it (no centre modal)");
    const inset = await page.locator(".pick-rows select").first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return { left: cs.paddingLeft, x: cs.backgroundPositionX };
    });
    check(inset.x.includes(inset.left) && inset.left === "12px", `the select arrow's right inset matches the text's left inset (${JSON.stringify(inset)})`);
    const guideBox = await page.locator(".pick-rows").evaluate((rows) => {
      const [select, card] = [rows.querySelector("select").getBoundingClientRect(), rows.getBoundingClientRect()];
      return { width: Math.round(select.width), right: Math.round(card.right - select.right) };
    });
    check(guideBox.width < 180 && guideBox.right === 0, `My Notes: on a wide screen the Guide select is only as wide as "All Guides" (${JSON.stringify(guideBox)})`);
    await page.locator(".pick-rows select").first().screenshot({ path: "screenshots/select.png" });
    await context.close();
  }

  // What the app wrote to the database.
  const progress = db.word_progress;
  const days = db.study_days;
  check(progress.length >= 2 && progress.every((p) => p.user_id === USER), `word_progress rows saved for the user (${progress.length})`);
  check(days.length === 1 && days[0].day === today && days[0].quiz_answers === 1 && days[0].flashcard_answers >= 2,
    `study_days counts quiz and flashcard answers (${JSON.stringify(days[0] ?? {})})`);
  check(progress.some((p) => p.dont_know > 0 && p.hints_used > 0), "don't-knows and hints recorded");
  check(db.guide_tasks.filter((t) => t.done).length === 1, "ticked task saved");
  check(db.profiles[0].word_notification === true && db.profiles[0].word_notification_minutes === 540,
    "app-only settings kept intact");
  check(!("settings" in db.profiles[0]), "settings are saved as columns, not a JSON object");
  // The numbers are of the language they're learning; the days are of every language.
  {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    await page.goto("http://localhost:4173/#stats");
    await page.locator(".stat-tile").first().waitFor();
    await page.waitForTimeout(500);
    const tiles = await page.locator(".stat-tile").evaluateAll((els) => Object.fromEntries(els.map((e) =>
      [e.querySelector(".muted").textContent, e.textContent.replace(e.querySelector(".muted").textContent, "").trim()])));
    const answers = progress.reduce((n, p) => n + p.correct + p.wrong, 0);
    check(Number(tiles["Words Practiced"]) === progress.length && Number(tiles.Answers) === answers && tiles["Words Mastered"] === "0"
      && tiles["Days Studied"] === "1", `Stats counts Korean's words and answers, not Spanish's (${JSON.stringify(tiles)}, ${progress.length} words, ${answers} answers)`);
    await context.close();
  }
  const quiz = db.daily_quiz[0];
  check(db.daily_quiz.length === 1 && quiz.day === today && quiz.state === "failed" && quiz.recorded === true
    && quiz.revealed_hints.includes(2), `today's quiz saved to the shared table (${JSON.stringify(quiz ?? {})})`);

  // A finished quiz is counted once, even with the site open in two tabs (or reloaded mid-save).
  {
    quiz.recorded = false;
    // Deleting a word above changed the word pool (and so today's word); put it back.
    db.custom_words = savedWords.map((w) => ({ ...w }));
    const before = db.study_days[0].quiz_answers;
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const [a, b] = await Promise.all([context.newPage(), context.newPage()]);
    await Promise.all([a.goto("http://localhost:4173/#today"), b.goto("http://localhost:4173/#today")]);
    await Promise.all([a.locator(".quiz-result").waitFor(), b.locator(".quiz-result").waitFor()]);
    await a.waitForTimeout(1500);
    check(db.study_days[0].quiz_answers === before + 1 && quiz.recorded === true,
      `two open tabs count the finished quiz once (${before} → ${db.study_days[0].quiz_answers})`);
    await context.close();
  }

  // Word levels: Today's word comes from the words of the learner's level (a Beginner gets a Beginner word; an
  // Advanced learner one from Advanced, or Intermediate, the level it borrows from), a quiz already saved today keeps
  // its word, and flashcards can be limited by Word Level, saved with the account.
  {
    const builtIn = JSON.parse(readFileSync(new URL("../src/core/words.json", import.meta.url), "utf8"));
    const levelOf = new Map(builtIn.map((w) => [w.hangul, w.level]));
    const [quizBefore, progressBefore] = [db.daily_quiz, db.word_progress];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 } });
    await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/**", fakeSupabase);
    await context.addInitScript((value) => localStorage.setItem("sb-nxlsnpzfbazwlccxtwpt-auth-token", value), JSON.stringify(session));
    const page = await context.newPage();
    const todaysWord = async () => {
      // A fresh load each time (going to the same #today address again wouldn't reload the data).
      await page.goto("about:blank");
      await page.goto("http://localhost:4173/#today");
      const word = page.locator(".wotd .headline-hangul").first();
      await word.waitFor({ timeout: 15000 });
      return word.innerText();
    };
    db.daily_quiz = [];
    db.word_progress = [];
    const beginner = await todaysWord();
    check(levelOf.get(beginner) === "beginner", `a Beginner's word of the day is a Beginner word (${beginner}: ${levelOf.get(beginner)})`);
    // 400 known words make an Advanced learner (and no quiz saved yet today, which would keep its word).
    db.daily_quiz = [];
    db.word_progress = builtIn.slice(0, 400).map((w) => ({ user_id: USER, word_id: w.id, streak: 3, best_streak: 3, correct: 3, wrong: 0,
      dont_know: 0, hints_used: 0, last_reviewed: stamp, first_reviewed: stamp, updated_at: stamp }));
    const advanced = await todaysWord();
    check(["advanced", "intermediate"].includes(levelOf.get(advanced)),
      `an Advanced learner's word of the day is Advanced or Intermediate (${advanced}: ${levelOf.get(advanced)})`);
    // A quiz saved today keeps its word, whatever the level.
    db.daily_quiz = [{ user_id: USER, day: today, word_id: `b-${beginner}`, mistakes: 1, state: "playing", revealed_hints: [],
      recorded: false, updated_at: stamp }];
    check(await todaysWord() === beginner, "a quiz already saved today keeps its word after moving up a level");
    db.daily_quiz = quizBefore;
    db.word_progress = progressBefore;

    await page.goto("http://localhost:4173/#flashcards");
    const levels = page.getByRole("group", { name: "Word Level" });
    await levels.waitFor({ timeout: 15000 });
    const labels = await levels.getByRole("button").allInnerTexts();
    check(JSON.stringify(labels) === JSON.stringify(["All", "Beginner", "Upper Beginner", "Intermediate", "Advanced"]),
      `Flashcards has Word Level chips (${labels.join(", ")})`);
    const typesBox = await page.getByText("Word Types", { exact: true }).boundingBox();
    const levelBox = await page.getByText("Word Level", { exact: true }).boundingBox();
    const formsBox = await page.getByText("Forms", { exact: true }).boundingBox();
    check(typesBox.y < levelBox.y && levelBox.y < formsBox.y, "Word Level sits under Word Types, above Forms");
    await levels.getByRole("button", { name: "Advanced" }).click();
    await page.waitForTimeout(400);
    check(await levels.getByRole("button", { name: "Advanced" }).getAttribute("aria-pressed") === "true"
      && JSON.stringify(db.profiles[0].flashcard_levels) === JSON.stringify(["advanced"]),
      `picking Advanced saves it to the account (${JSON.stringify(db.profiles[0].flashcard_levels)})`);
    await page.screenshot({ path: "screenshots/flashcards-word-level.png" });
    // My Words added before levels have none, so they don't match a level.
    await page.getByRole("radio", { name: "My Words" }).click();
    check(await page.getByText("No words match these filters.").isVisible(), "My Words without a level don't show under Advanced");
    await page.getByRole("radio", { name: "Built-in" }).click();
    await page.getByRole("button", { name: "Start", exact: true }).click();
    const card = page.locator(".headline-hangul").first();
    await card.waitFor({ timeout: 10000 });
    const first = await card.innerText();
    check(levelOf.get(first) === "advanced", `an Advanced round deals Advanced words (${first}: ${levelOf.get(first)})`);
    db.profiles[0].flashcard_levels = [];
    await context.close();
  }

  // Learning Korean all along, with Spanish in the same account (see SPANISH).
  check(spanish.shown.size === 0, `nothing in Spanish shows while learning Korean${spanish.shown.size ? ` (${[...spanish.shown].slice(0, 5).join(" | ")})` : ""}`);
  check(spanish.changed.size === 0, `and nothing of it is changed or deleted${spanish.changed.size ? ` (${[...spanish.changed].slice(0, 5).join(" | ")})` : ""}`);
  check(spanish.tagged > 10 && spanish.untagged.size === 0, `every answer, note and translation is saved as Korean (${spanish.tagged}${spanish.untagged.size
    ? `, but not in ${[...spanish.untagged].join(", ")}` : ""})`);
} finally {
  await browser.close();
  await server.close();
}
if (failures.length) { console.error(`${failures.length} check(s) failed`); process.exit(1); }
console.log("All end-to-end checks passed");
