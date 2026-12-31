// A stand-in for Supabase, for the browser tests: the site's requests are answered here, from memory, so a run needs no
// account and touches no real data. It knows what the site asks for and no more. The database's real rules are tested in
// the iPhone repository (supabase/tests), on a real Postgres.
//
// Each test starts from a made-up account (account.mjs) and changes what it needs: `db` is the account's rows, `server`
// everything else (the plan, friends, what fails) and the calls it got.
import { gunzipSync } from "node:zlib";
import { ACCOUNTS, FRIEND, SPANISH, USER, stamp } from "./account.mjs";

export const SUPABASE = "https://nxlsnpzfbazwlccxtwpt.supabase.co/**";

/** The stand-in database: a list of rows per table. */
export const db = {};

const start = () => ({
  /** The account's plan, as my_plan() returns it (free or pro), and the subscription part of it. */
  plan: "free",
  subscription: {},
  /** my_friends(), my_blocks(), my_challenges() and friend_stats(). */
  friends: [],
  blocked: [],
  challenges: [],
  friendStats: [],
  /** The rows reads answer with besides `db`'s. */
  others: SPANISH,

  /** AI translations by "ko>text" or "ko>*". None: the translate function says it's unavailable. */
  translations: null,
  /** The hours until the account gets more AI translations, once it has used up today's. */
  translateLimit: null,
  /** What carry-words answers instead, by the call's number. */
  carry: null,

  /** The account was deleted on another device: Supabase Auth says the user doesn't exist, and saves fail. */
  userGone: false,
  /** 3 friends reported the account: my_account_status() says it's suspended. */
  suspended: false,
  /** Saves fail as if the account's rows had nowhere to point (a foreign key on user_id). */
  savesFail: false,
  /** Stripe's checkout is refused, with this reason. */
  checkoutError: null,
  /** voice-summary answers "unavailable" instead of the audio's link. */
  voiceFails: false,

  // What the site asked for.
  challengeCalls: [],
  reportCalls: [],
  feedbackCalls: [],
  voiceCalls: [],
  translateCalls: [],
  billingCalls: [],
  deleteCalls: 0,
  carryCalls: 0,
  /** What Amplitude was told: every event, as it was sent. */
  amplitude: [],
});

/** Everything about the server that isn't a table. */
export const server = start();

/** What of the Spanish guide, words and notes showed on a page or was changed, and how many answers, notes and translations
 *  were saved with and without the language they're in. */
export const spanish = { shown: new Set(), changed: new Set(), tagged: 0, untagged: new Set() };

/** Back to the start: the account's own rows, on the free plan. */
export function reset(account = "learner") {
  for (const table of Object.keys(db)) delete db[table];
  Object.assign(db, ACCOUNTS[account]());
  Object.assign(server, start());
  Object.assign(spanish, { shown: new Set(), changed: new Set(), tagged: 0, untagged: new Set() });
  deletedThere.clear();
  carried = 0;
}

const TAGGED = ["word_progress", "study_days", "user_notes", "saved_translations"];
function savedIn(table, item) {
  if (!TAGGED.includes(table)) return;
  if (item.learning === "ko") spanish.tagged++; else spanish.untagged.add(table);
}

/** 30 seconds of silence as a WAV, served as a voice summary's audio. */
export function silentWav(seconds = 30, rate = 8000) {
  const data = Buffer.alloc(seconds * rate, 128);
  const header = Buffer.alloc(44);
  header.write("RIFF", 0); header.writeUInt32LE(36 + data.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate, 28); header.writeUInt16LE(1, 32); header.writeUInt16LE(8, 34);
  header.write("data", 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

// ---------------------------------------------------------------- changing the language to learn

/** The words carry-words translated, and the ones deleted in a language ("id language"). */
let carried = 0;
const deletedThere = new Set();
/** Like the real rule: the words that aren't in the language being learned yet, unless they were deleted there. */
function wordsToCarry() {
  const learning = db.profiles[0].learning, here = new Set(db.custom_words.filter((w) => (w.learning ?? "ko") === learning).map((w) => w.shared_id));
  const others = db.custom_words.filter((w) => w.shared_id && !here.has(w.shared_id) && !deletedThere.has(`${w.shared_id} ${learning}`));
  return others.filter((w, i) => others.findIndex((o) => o.shared_id === w.shared_id) === i);
}
/** Like the real triggers: a change of the language to learn is refused within 30 days on Free and Pro, and deletes the old
 *  one's guides and words on Free, and the words no guide lists on Pro. */
function changesLearning(item) {
  const profile = db.profiles[0], from = profile?.learning ?? "ko";
  if (!profile || !item.learning || item.learning === from) return null;
  if (!server.subscription.max) {
    if (profile.learning_changed_at && Date.now() - Date.parse(profile.learning_changed_at) < 30 * 86400000) {
      return "You can change the language you learn once a month. Upgrade to Max to change it any time.";
    }
    const old = (row) => (row.learning ?? "ko") === from, listed = new Set(db.guide_sessions.flatMap((s) => s.vocabulary ?? []));
    if (server.plan === "free") {
      const gone = new Set(db.study_guides.filter(old).map((g) => g.id));
      db.study_guides = db.study_guides.filter((g) => !gone.has(g.id));
      for (const table of ["guide_sessions", "guide_tasks"]) db[table] = db[table].filter((r) => !gone.has(r.guide_id));
    }
    db.custom_words = db.custom_words.filter((w) => !old(w) || (server.plan === "pro" && listed.has(w.hangul)));
  }
  profile.learning_changed_at = new Date().toISOString();
  return null;
}

// ---------------------------------------------------------------- answering

const KEYS = { practice_attempts: ["session_id", "item_key"], public_profiles: ["user_id"], profiles: ["user_id"], word_progress: ["user_id", "word_id"],
  study_days: ["user_id", "day"], daily_quiz: ["user_id", "day"], daily_quiz_languages: ["user_id", "day", "learning"] };

/** Database functions (/rest/v1/rpc/…), by name: each answers with what it returns, or `[body, status]` when it refuses. */
const RPC = {
  my_friends: () => server.friends,
  my_challenges: () => server.challenges,
  friend_stats: () => server.friendStats,
  my_blocks: () => server.blocked,
  my_account_status: () => (server.suspended ? "suspended" : "active"),
  username_available: () => true,
  // Like the real function: one link per account, so a second one is refused.
  rotate_connector_token() {
    if (db.connector_tokens.length) return refuse("A connector link is already active. Turn it off first to create a new one.");
    db.connector_tokens = [{ user_id: USER, token: "kt_e2etestkey" }];
    return "kt_e2etestkey";
  },
  my_plan: () => ({ plan: server.plan, guide_limit: server.plan === "pro" ? null : 2, guides: db.study_guides.length, source: null, status: null,
    interval: null, renews_at: null, trial_end: null, cancel_at_period_end: false, trial_available: true, max: false,
    words_to_carry: server.subscription.max ? wordsToCarry().length : 0, ...server.subscription }),
  remove_challenge({ p_id }) { server.challenges = server.challenges.filter((c) => c.id !== p_id); return null; },
  // Like the real function: everyone listed (host first), the host's settings copied on.
  start_challenge(args) {
    server.challengeCalls.push({ fn: "start_challenge", ...args });
    const profile = db.profiles.find((r) => r.user_id === USER);
    const id = `c-${server.challengeCalls.length}`;
    const players = [{ user_id: USER, me: true, host: true, name: "Test Learner", username: null, avatar: null, accepted: true, done: false,
      score: null, correct: 0, total: 0, learning: profile?.learning ?? "ko" }, ...args.p_friends.map((fid) => {
      const f = server.friends.find((x) => x.user_id === fid);
      return { user_id: fid, me: false, host: false, name: f?.name ?? null, username: f?.username ?? null, avatar: f?.avatar ?? null,
        accepted: args.p_kind === "duel", done: false, score: null, correct: 0, total: 0, learning: f?.learning ?? "ko" };
    })];
    const rules = profile?.challenge_settings ?? {};
    const settings = args.p_kind === "duel" ? { v: 1, hints: !!rules.hints, seconds: rules.seconds ?? 0, cards: args.p_words.length }
      : { v: 1, days: rules.days ?? 7 };
    server.challenges = [{ id, kind: args.p_kind, status: args.p_kind === "duel" ? "active" : "pending", sent: true, friend_id: args.p_friends[0],
      friend_username: players[1].username, friend_name: players[1].name, friend_avatar: players[1].avatar, words: args.p_words,
      start_day: null, end_day: null, my_score: null, their_score: null, my_done: false, their_done: false, my_correct: 0, my_total: 0,
      their_correct: 0, their_total: 0, created_at: new Date().toISOString(), players, settings }, ...server.challenges];
    return id;
  },
  cancel_duel(args) {
    server.challengeCalls.push({ fn: "cancel_duel", ...args });
    server.challenges = server.challenges.filter((c) => c.id !== args.p_id);
    return null;
  },
  submit_duel(args) {
    server.challengeCalls.push({ fn: "submit_duel", ...args });
    server.challenges = server.challenges.map((c) => c.id === args.p_id ? { ...c, my_done: true, my_score: args.p_score,
      players: c.players?.map((p) => p.me ? { ...p, done: true, score: args.p_score, answers: args.p_answers, learning: db.profiles.find((r) => r.user_id === USER)?.learning ?? "ko" } : p) } : c);
    return null;
  },
  // Like the real function: the friendship goes and they join your blocked list.
  block_user({ p_user }) {
    const friend = server.friends.find((f) => f.user_id === p_user);
    server.friends = server.friends.filter((f) => f.user_id !== p_user);
    server.blocked = [{ user_id: p_user, username: friend?.username ?? null, name: friend?.name ?? null, avatar: friend?.avatar ?? null, created_at: stamp }, ...server.blocked];
    return null;
  },
  unblock_user({ p_user }) { server.blocked = server.blocked.filter((b) => b.user_id !== p_user); return null; },
  // Like the real function: friends only, and reporting also blocks them.
  report_user({ p_user, p_reason }) {
    const friend = server.friends.find((f) => f.user_id === p_user && f.status === "accepted");
    if (!friend) return refuse("You can only report friends.");
    server.reportCalls.push({ p_user, p_reason });
    server.friends = server.friends.filter((f) => f.user_id !== p_user);
    server.blocked = [{ user_id: p_user, username: friend.username, name: friend.name, avatar: friend.avatar, created_at: stamp }, ...server.blocked];
    return "reported";
  },
  accept_friend({ p_id }) { server.friends = server.friends.map((f) => f.id === p_id ? { ...f, status: "accepted" } : f); return null; },
  remove_friend({ p_id }) { server.friends = server.friends.filter((f) => f.id !== p_id); return null; },
  send_feedback(body) {
    if (!String(body.p_body ?? "").trim()) return refuse("Write your feedback first.", "22023");
    server.feedbackCalls.push(body);
    return null;
  },
  // Like the real function: claim today's quiz and save the count together, or do nothing.
  record_daily_quiz({ p_day, p_word_id, p_progress, p_study_day }) {
    const other = (p_progress.learning ?? "ko") !== "ko";
    const quiz = (other ? db.daily_quiz_languages : db.daily_quiz).find((q) => q.day === p_day && q.word_id === p_word_id && !q.recorded && (!other || q.learning === p_progress.learning));
    if (!quiz) return false;
    quiz.recorded = true;
    const upsert = (rows, item, keys) => {
      const existing = rows.find((r) => keys.every((k) => r[k] === item[k]));
      if (existing) Object.assign(existing, item); else rows.push({ ...item });
    };
    savedIn("word_progress", p_progress);
    savedIn("study_days", p_study_day);
    upsert(db.word_progress, { ...p_progress, user_id: USER }, ["user_id", "word_id"]);
    upsert(db.study_days, { ...p_study_day, user_id: USER }, ["user_id", "day"]);
    return true;
  },
};
class Refused { constructor(body, status) { this.body = body; this.status = status; } }
const refuse = (message, code = "P0001", status = 400) => new Refused({ code, message }, status);

/** Server functions (/functions/v1/…), by name. */
const FUNCTIONS = {
  "delete-account": () => { server.deleteCalls++; return { deleted: true }; },
  "voice-summary": (body) => {
    server.voiceCalls.push(body);
    return server.voiceFails ? new Refused({ error: "unavailable" }, 503)
      : { url: "https://nxlsnpzfbazwlccxtwpt.supabase.co/storage/v1/object/sign/voice-summaries/day1.wav?token=t" };
  },
  // AI translation: off (503, so the browser's translator is used) unless a test sets server.translations or .translateLimit.
  translate: (body) => {
    server.translateCalls.push(body);
    const answer = server.translations?.[`${body.from}>${body.text}`] ?? server.translations?.[`${body.from}>*`];
    if (answer) return answer;
    return server.translateLimit ? new Refused({ error: "limit", hoursLeft: server.translateLimit }, 429) : new Refused({ error: "unavailable" }, 503);
  },
  // Like the real function: it translates a few of My Words with each call. server.carry can answer instead.
  "carry-words": async () => {
    server.carryCalls++;
    const said = server.carry?.(server.carryCalls);
    if (said) return said.error ? new Refused(said, 503) : said;
    await new Promise((done) => setTimeout(done, 600));
    const next = wordsToCarry().slice(0, 2);
    db.custom_words.push(...next.map((w) => {
      const [hangul, korean, english] = { 바다: ["mar", "Vamos al mar el sábado.", "We're going to the sea on Saturday."],
        역: ["estación", "¿Dónde está la estación?", "Where is the station?"], 도서관: ["biblioteca", "La biblioteca abre a las nueve.", "The library opens at nine."] }[w.hangul];
      return { ...w, id: `${w.id.slice(0, -4)}${String(++carried).padStart(4, "0")}`, learning: db.profiles[0].learning, hangul, romanization: "",
        examples: [{ korean, romanization: "", english }], source: "translated", guide_id: null, day_number: null };
    }));
    return { saved: next.length, left: wordsToCarry().length };
  },
  // Korimal Pro and Max: the billing function answers with Stripe's page (a stand-in, see stripePages), or an error.
  "billing/cancel": (body) => setToEnd("cancel", body),
  "billing/resume": (body) => setToEnd("resume", body),
  "billing/checkout": (body) => {
    server.billingCalls.push({ route: "checkout", body });
    return server.checkoutError ? new Refused({ error: server.checkoutError }, 409) : { url: "https://checkout.stripe.com/c/pay/cs_test_e2e" };
  },
  "billing/portal": (body) => { server.billingCalls.push({ route: "portal", body }); return { url: "https://billing.stripe.com/p/session/test_e2e" }; },
};
function setToEnd(route, body) {
  server.billingCalls.push({ route, body });
  server.subscription = { ...server.subscription, cancel_at_period_end: route === "cancel" };
  return { status: server.subscription.status ?? "active", cancel_at_period_end: route === "cancel" };
}

/** Stand-ins for Stripe's checkout and portal pages (the billing function sends the browser there). */
export const STRIPE = /^https:\/\/(checkout|billing)\.stripe\.com\//;
export const stripePages = (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Stripe</title><h1>Stripe</h1>" });

/** Amplitude (src/main.tsx), which counts the exercises answered on the sample guide. A stand-in takes its events, for a test to look at in
 *  `server.amplitude`. Nothing else of it should be asked for, and nothing else answers. */
export const AMPLITUDE = /^https:\/\/([\w-]+\.)+amplitude\.com\//, AMPLITUDE_EVENTS = "https://api2.amplitude.com/2/httpapi";
export function amplitude(route) {
  const request = route.request(), body = request.postDataBuffer();
  if (request.url() !== AMPLITUDE_EVENTS || !body) return route.abort();
  // Packed (gzip) from 2 KB on.
  server.amplitude.push(...JSON.parse(body[0] === 0x1f ? gunzipSync(body) : body).events);
  return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ code: 200 }) });
}

/** Answers one of the site's requests, with just enough of PostgREST: eq and in filters, upserts, updates and deletes. */
export async function answer(route) {
  const request = route.request();
  const url = new URL(request.url());
  const json = (body, status = 200) => route.fulfill({ status, contentType: "application/json", body: JSON.stringify(body) });
  const reply = (said) => (said instanceof Refused ? json(said.body, said.status) : json(said));

  if (url.pathname === "/auth/v1/user" && server.userGone) {
    return json({ code: 403, error_code: "user_not_found", msg: "User from sub claim in JWT does not exist" }, 403);
  }
  if (url.pathname.startsWith("/auth/v1/")) return json({});
  if (server.savesFail && url.pathname.startsWith("/rest/v1/") && ["POST", "PATCH"].includes(request.method()) && !url.pathname.startsWith("/rest/v1/rpc/")) {
    const table = url.pathname.split("/").pop();
    return json({ code: "23503", message: `insert or update on table "${table}" violates foreign key constraint "${table}_user_id_fkey"` }, 409);
  }
  // A database function without arguments is asked for with an empty body, or none.
  const [, rpc] = /^\/rest\/v1\/rpc\/(.+)$/.exec(url.pathname) ?? [];
  if (rpc && RPC[rpc]) return reply(await RPC[rpc](JSON.parse(request.postData() || "{}")));
  const [, name] = /^\/functions\/v1\/(.+)$/.exec(url.pathname) ?? [];
  if (name && FUNCTIONS[name]) return reply(await FUNCTIONS[name](request.postDataJSON() ?? {}));
  // The signed audio file, answering byte ranges as storage does, so the browser can seek in it.
  if (url.pathname.startsWith("/storage/v1/object/sign/voice-summaries/")) {
    const body = silentWav();
    const range = /bytes=(\d+)-(\d*)/.exec(request.headers().range ?? "");
    if (!range) return route.fulfill({ status: 200, contentType: "audio/wav", headers: { "accept-ranges": "bytes" }, body });
    const from = Number(range[1]); const to = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
    return route.fulfill({ status: 206, contentType: "audio/wav", body: body.subarray(from, to + 1),
      headers: { "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${body.length}` } });
  }

  const table = url.pathname.replace("/rest/v1/", "");
  const rows = db[table];
  if (!rows) return json({ message: `unknown table ${table}` }, 404);
  const filters = [...url.searchParams].filter(([, v]) => v.startsWith("eq.")).map(([k, v]) => [k, v.slice(3)]);
  const lists = [...url.searchParams].filter(([, v]) => v.startsWith("in.(")).map(([k, v]) => [k, v.slice(4, -1).split(",").map((x) => x.replace(/^"|"$/g, ""))]);
  const matches = (row) => filters.every(([k, v]) => String(row[k]) === v) && lists.every(([k, vs]) => vs.includes(String(row[k])));
  const method = request.method();
  const others = (server.others[table] ?? []).filter(matches);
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

// ---------------------------------------------------------------- the sign-in

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
// Good for two days (Supabase's are for an hour), so a test can move the clock. Renewing one: sync-server.mjs.
const expires = Math.floor(Date.now() / 1000) + 172_800;
/** The sign-in Supabase's client keeps in the browser. The key in it signs nothing. */
export const session = {
  access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: USER, role: "authenticated", exp: expires, email: "test@example.invalid" })}.sig`,
  refresh_token: "fake", token_type: "bearer", expires_in: 172_800, expires_at: expires,
  user: { id: USER, aud: "authenticated", role: "authenticated", email: "test@example.invalid", app_metadata: {}, user_metadata: {}, created_at: stamp },
};
export const SESSION_KEY = "sb-nxlsnpzfbazwlccxtwpt-auth-token";

reset();
export { FRIEND };
