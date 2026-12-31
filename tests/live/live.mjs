// Suites: live
// The real server, before a release: three test accounts (Free, Pro and Max) sign in, save, delete and read back, use the connector
// and one AI translation, and open the site as it's published. Everything they make is deleted again, and nobody else's is
// ever read or changed.
//
//   KORIMAL_LIVE_PASSWORD=… npm run suite live
//
// The accounts are suite_free, suite_pro and suite_max @example.com, which no one can write to. Their password is set anew for each
// run and taken away afterwards (supabase/tests/live/accounts.sql in the iPhone repository), so there's none to keep or to lose.
// KORIMAL_LIVE_SITE is another address of the site, for a computer that can't reach korimal.com.
import { createClient } from "@supabase/supabase-js";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AMPLITUDE, SESSION_KEY, browser, check, sharedTest } from "../browser/lib/korimal.mjs";
import { ROOT } from "../browser/lib/site.mjs";

const PASSWORD = process.env.KORIMAL_LIVE_PASSWORD, SITE = (process.env.KORIMAL_LIVE_SITE ?? "https://www.korimal.com").replace(/\/$/, "");
const [, SERVER] = /(https:\/\/\w+\.supabase\.co)/.exec(readFileSync(resolve(ROOT, "src/lib/supabase.ts"), "utf8")), [, KEY] = /"(sb_publishable_[\w-]+)"/.exec(readFileSync(resolve(ROOT, "src/lib/supabase.ts"), "utf8"));
const PLANS = ["free", "pro", "max"], email = (plan) => `suite_${plan}@example.com`;
const test = (name, run) => sharedTest(name, { timeout: 180_000, skip: !PASSWORD && "KORIMAL_LIVE_PASSWORD isn't set" }, run);
const today = () => { const d = new Date(), two = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`; };
const now = () => new Date().toISOString();

const client = () => createClient(SERVER, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const people = {};
/** One of the three, signed in, with nothing left from an earlier run. */
async function person(plan) {
  if (people[plan]) return people[plan];
  const db = client(), { data, error } = await db.auth.signInWithPassword({ email: email(plan), password: PASSWORD });
  if (error) throw new Error(`${email(plan)} couldn't sign in: ${error.message}`);
  const who = people[plan] = { plan, db, id: data.user.id, session: data.session };
  await clear(who);
  // Without a username the site would show them the sign-up pages.
  await db.from("public_profiles").upsert({ user_id: who.id, username: `suite_${plan}` }, { onConflict: "user_id" });
  return who;
}
const TABLES = { user_notes: "id", saved_translations: "id", custom_words: "id", daily_quiz: "day", connector_tokens: "user_id" };
/** Answers can't be deleted, by anyone, until the account is: these stay from run to run. */
const ANSWERS = ["word_progress", "study_days"];
/** Deletes everything this account has made: only its own rows, by its own sign-in. Its connector link goes too, so the next one is new. */
async function clear(who) {
  const { db, id } = who;
  who.claude = null;
  const { data: guides } = await db.from("study_guides").select("id").eq("user_id", id);
  for (const guide of guides ?? []) await db.rpc("delete_guide", { p_id: guide.id });
  for (const [table, column] of Object.entries(TABLES)) await db.from(table).delete().eq("user_id", id).not(column, "is", null);
}
/** What an answer refused with, or null. */
const refusal = ({ error }) => error?.message ?? null;

/** The connector with someone's own link, through korimal.com's address as Claude uses it. */
const connect = (who) => (who.claude ??= link(who));
async function link({ db }) {
  const { data: key, error } = await db.rpc("rotate_connector_token");
  if (error) throw new Error(`no connector link: ${error.message}`);
  const send = async (method, params, address = `${SITE}/mcp`) => (await fetch(`${address}?key=${key}`, { method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) })).json();
  const use = async (name, args = {}) => {
    const { result, error: wrong } = await send("tools/call", { name, arguments: args });
    if (wrong) throw new Error(wrong.message);
    return result.isError ? { refused: result.content[0].text } : JSON.parse(result.content[0].text);
  };
  return { send, use };
}
const DAY = { day: 1, title: "Greetings", goals: ["Say hello"], tasks: ["Read the notes (5 min)"], grammar_notes: "안녕하세요 (annyeonghaseyo) — Hello.",
  practice: [{ title: "Choose", items: [{ prompt: "Hello", mode: "choice", options: ["안녕하세요", "감사합니다"], answer: "안녕하세요" }] }],
  vocabulary: [{ korean: "시험용낱말", romanization: "siheomyongnatmal", meanings: ["test word"], part_of_speech: "noun", level: "beginner" }] };

test("Signing in, on each plan", async () => {
  for (const plan of PLANS) {
    const who = await person(plan), { data } = await who.db.rpc("my_plan");
    check(data?.plan === (plan === "free" ? "free" : "pro") && !!data.max === (plan === "max"), `${plan}: signed in, and the server says ${plan} (${data?.plan}${data?.max ? ", max" : ""})`);
    check((await who.db.rpc("my_account_status")).data === "active", `${plan}: the account is active`);
  }
  const { error } = await client().auth.signInWithPassword({ email: email("free"), password: "not the password" });
  check(!!error, `a wrong password is refused (${error?.message})`);
});

test("What's saved comes back, and what's deleted is gone", async () => {
  for (const plan of PLANS) {
    const { db, id } = await person(plan), day = today(), stamp = now(), note = crypto.randomUUID();
    const saves = {
      user_notes: { id: note, body: "**Bold** and 한국어" }, saved_translations: { source: "안녕하세요", translation: "Hello", source_lang: "ko" },
      word_progress: { word_id: "b-가다", correct: 1, updated_at: stamp },
      daily_quiz: { day, word_id: "b-가다", state: "solved", updated_at: stamp },
    };
    for (const [table, row] of Object.entries(saves)) {
      const said = refusal(await db.from(table).upsert({ ...row, user_id: id })), { data } = await db.from(table).select("*").eq("user_id", id);
      check(!said && data?.length === 1, `${plan}: ${table} is saved and read back${said ? ` (${said})` : ""}`);
    }
    // Today's quiz counts once, whichever device sends it first.
    const progress = { word_id: "b-가다", streak: 1, best_streak: 1, correct: 2, wrong: 0, dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, updated_at: stamp };
    const record = () => db.rpc("record_daily_quiz", { p_day: day, p_word_id: "b-가다", p_progress: progress, p_study_day: { day, reviews: 1, correct: 1, quiz_answers: 1, flashcard_answers: 0, dont_know: 0, hints_used: 0, updated_at: stamp } });
    const both = [(await record()).data, (await record()).data];
    check(both[0] === true && both[1] === false, `${plan}: today's quiz is counted once (${both})`);
    await db.from("user_notes").delete().eq("id", note);
    check((await db.from("user_notes").select("id")).data?.length === 0, `${plan}: a deleted note is gone`);
  }
});

test("Each plan's limits", async () => {
  const free = await person("free"), pro = await person("pro"), week = { overview: "- A test", start_date: today() };
  // Guides and words only come from the connector: an account can't write its own past the limits.
  for (const [table, row] of [["study_guides", { title: "x", total_days: 7, start_date: today() }], ["custom_words", { hangul: "시험", romanization: "siheom", meanings: ["test"], pos: "noun" }]])
    check(/permission denied/.test(refusal(await pro.db.from(table).insert({ ...row, user_id: pro.id })) ?? ""), `nobody can write ${table} themselves`);
  const mine = await connect(free), theirs = await connect(pro), save = (claude, title, days) => claude.use("save_study_guide", { ...week, title, total_days: days, days: [DAY] });
  check(/at most 7 days/.test((await save(mine, "Too long", 14)).refused ?? ""), "Free: a guide of two weeks is refused");
  const said = [];
  for (const title of ["One", "Two", "Three"]) said.push((await save(mine, title, 7)).refused);
  check(!said[0] && !said[1] && /2 study guides/.test(said[2] ?? "") && (await free.db.from("study_guides").select("id")).data.length === 2, `Free: a third guide is refused (${(said[2] ?? "it isn't").slice(0, 60)}…)`);
  for (const title of ["One", "Two", "Three"]) check(!!(await save(theirs, title, 28)).guide_id, `Pro: guide ${title}, four weeks long`);
});

test("Nobody sees what's someone else's", async () => {
  const free = await person("free"), pro = await person("pro");
  await free.db.from("user_notes").insert({ user_id: free.id, body: "only mine" });
  for (const table of ["profiles", "study_guides", ...Object.keys(TABLES), ...ANSWERS, "entitlements", "billing_customers"]) {
    const { data } = await pro.db.from(table).select("*").neq("user_id", pro.id).limit(1);
    check(!data?.length, `Pro's account reads nothing of anyone else's in ${table}`);
    const { data: nobody } = await client().from(table).select("*").limit(1);
    check(!nobody?.length, `and without signing in there's nothing in ${table}`);
  }
  await pro.db.from("user_notes").update({ body: "changed" }).eq("user_id", free.id);
  check((await free.db.from("user_notes").select("body")).data?.some((n) => n.body === "only mine"), "nor can it change anything");
});

test("The connector, as Claude uses it", async () => {
  const code = resolve(process.env.KORIMAL_IPHONE || resolve(ROOT, "../malchingu-swift"), "supabase/functions/mcp/index.ts");
  for (const plan of ["free", "pro"]) {
    const who = await person(plan), claude = await connect(who);
    const { result } = await claude.send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "korimal-suite", version: "1" } });
    if (existsSync(code)) {
      const [, version] = /version: "([\d.]+)"/.exec(readFileSync(code, "utf8")) ?? [];
      check(result.serverInfo.version === version, `${plan}: the connector on the server is the code's (${result.serverInfo.version}, the code's is ${version})`);
    }
    await clearGuides(who);
    const progress = await claude.use("get_progress");
    check(progress.plan === plan || progress.account?.plan === plan || JSON.stringify(progress).includes(`"plan":"${plan}"`), `${plan}: get_progress says which plan it is`);
    const saved = await claude.use("save_study_guide", { title: "Live test", overview: "- One day", total_days: 1, start_date: today(), days: [DAY] });
    check(!!saved.guide_id, `${plan}: a guide is saved (${saved.refused ?? "yes"})`);
    const read = await claude.use("get_study_guide", { guide_id: saved.guide_id });
    check(JSON.stringify(read).includes("시험용낱말"), `${plan}: and read back with its words`);
    const added = await claude.use("add_words", { words: [{ korean: "더시험낱말", romanization: "deosiheomnatmal", meanings: ["another"], part_of_speech: "noun", level: "beginner" }] });
    check(added.added === 1, `${plan}: a word is added`);
  }
  const { error, result } = await (await fetch(`${SITE}/mcp?key=kt_wrong`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }) })).json();
  check(!!error && !result, "a wrong key opens nothing");
});
const clearGuides = async ({ db, id }) => { for (const { id: guide } of (await db.from("study_guides").select("id").eq("user_id", id)).data ?? []) await db.rpc("delete_guide", { p_id: guide }); };

test("One AI translation, and what needs signing in", async () => {
  const { session } = await person("pro"), ask = (path, body, token) => fetch(`${SERVER}/functions/v1/${path}`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
  const said = await (await ask("translate", { text: "I am a student", from: "en", language: "en" }, session.access_token)).json();
  check(/학생/.test(said.translation ?? ""), `“I am a student” in Korean (${said.translation ?? said.error})`);
  for (const path of ["translate", "transcribe", "delete-account", "billing/checkout", "billing/cancel", "voice-summary"]) {
    const { status } = await ask(path, {});
    check([400, 401, 403, 503].includes(status), `${path} does nothing for someone who isn't signed in (${status})`);
  }
  check([401, 403].includes((await ask("send-push", {}, session.access_token)).status), "and nobody can send notifications");
});

test("Max: Spanish, and back to Korean", async () => {
  const who = await person("max"), { db, id } = who, learn = async (learning) => refusal(await db.from("profiles").update({ learning }).eq("user_id", id));
  const guides = async () => (await claude.use("list_study_guides")).guides?.map((g) => g.title) ?? [];
  await learn("ko");
  await clear(who);
  const claude = await connect(who);
  await claude.use("save_study_guide", { title: "In Korean", overview: "- One day", total_days: 1, start_date: today(), days: [DAY] });
  check(await learn("es") === null, "the account learns Spanish now");
  const progress = await claude.use("get_progress");
  check(progress.learning === "Spanish" && !(await guides()).includes("In Korean"), `the connector says so, and the Korean guide is put away (${progress.learning})`);
  const day = { day: 1, title: "Voy al parque", goals: ["Say where you're going"], tasks: ["Read the notes (5 min)"], grammar_notes: "- **Voy <u>al parque</u>.** — I'm going to the park.",
    practice: [{ title: "Choose", items: [{ prompt: "__ al parque. (I'm going to the park.)", mode: "choice", options: ["Voy", "Vamos"], answer: "Voy" }] }],
    vocabulary: [{ word: "zarzuela", reading: "la zarzuela", meanings: ["Spanish operetta"], part_of_speech: "noun", level: "advanced", examples: [{ sentence: "Vimos una zarzuela en Madrid.", meaning: "We saw a zarzuela in Madrid.", words: ["Vimos = we saw", "una = a", "zarzuela = zarzuela", "en = in", "Madrid = Madrid"] }] }] };
  const saved = await claude.use("save_study_guide", { title: "In Spanish", overview: "- One day", total_days: 1, start_date: today(), days: [day] });
  check(!!saved.guide_id && (await guides()).join() === "In Spanish", `a guide in Spanish is saved (${saved.refused ?? "yes"})`);
  const { data: words } = await db.from("custom_words").select("hangul, romanization, learning").eq("learning", "es");
  check(words?.some((w) => w.hangul === "zarzuela" && w.romanization === "la zarzuela"), "with its word");
  const said = await (await fetch(`${SERVER}/functions/v1/translate`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json", authorization: `Bearer ${who.session.access_token}` },
    body: JSON.stringify({ text: "Where is the library?", from: "en", language: "en", learning: "es" }) })).json();
  check(/biblioteca/i.test(said.translation ?? ""), `Translate speaks Spanish (${said.translation ?? said.error})`);
  check(await learn("es") === null && await learn("en") !== null, "but nobody learns the language they speak");
  check(await learn("ko") === null && (await guides()).join() === "In Korean", "back in Korean, the Korean guide is there again, and only that one");
});

test("The published site", async () => {
  const proxy = process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY } : undefined, version = JSON.parse(readFileSync(resolve(ROOT, "package.json"), "utf8")).version;
  const answer = await fetch(`${SITE}/`);
  check(answer.ok && answer.headers.get("x-frame-options") === "DENY", `it's there, and no other site can show it inside its own (${answer.status}, ${answer.headers.get("x-frame-options")})`);
  for (const page of ["privacy", "terms", "delete-account", "sitemap.xml", "robots.txt", "app-return.html"]) check((await fetch(`${SITE}/${page}`)).ok, `/${page}`);
  const who = await person("max"), errors = [];
  await clear(who);
  await who.db.from("profiles").upsert({ user_id: who.id, name: "Suite Max", language: "en", learning: "ko", tour_done: true, updated_at: now() }, { onConflict: "user_id" });
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, proxy, storageState: { cookies: [], origins: [{ origin: SITE, localStorage: [{ name: SESSION_KEY, value: JSON.stringify(who.session) }] }] } });
  await context.route(AMPLITUDE, (route) => route.abort());   // a test account isn't someone to count
  try {
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(`${SITE}/#today`);
    await page.getByRole("heading", { name: "Welcome Back, Suite" }).waitFor({ timeout: 30_000 });
    check(true, "Today opens with a real sign-in");
    await page.getByLabel("Meaning in English").fill("not this");
    await page.getByRole("button", { name: "Check answer" }).click();
    await page.getByText("Hint 1").first().waitFor();
    await page.waitForTimeout(1500);
    const { data: quiz } = await who.db.from("daily_quiz").select("mistakes").eq("day", today()).maybeSingle();
    check(quiz?.mistakes === 1, "a guess on the site is on the server a moment later");
    // The same site for someone who learns Spanish: a word of the day in it.
    await who.db.from("profiles").update({ learning: "es" }).eq("user_id", who.id);
    await page.evaluate(() => localStorage.removeItem("korimal.learning"));
    await page.goto(`${SITE}/#profile`);
    await page.goto(`${SITE}/#today`);
    await page.reload();
    const word = page.locator('.headline-hangul[lang="es"]');
    await word.waitFor({ timeout: 20_000 });
    check(true, `and in Spanish once the account learns that (${await word.innerText()})`);
    await who.db.from("profiles").update({ learning: "ko" }).eq("user_id", who.id);
    await page.goto(`${SITE}/#profile`);
    await page.getByText(`Version ${version}`).waitFor({ timeout: 15_000 });
    check(true, `it's version ${version}`);
    check(errors.length === 0, `no errors on the page${errors.length ? ` (${errors.join(" | ")})` : ""}`);
  } finally { await context.close(); }
});

test("Nothing is left behind", async () => {
  for (const plan of PLANS) {
    const who = await person(plan);
    await clear(who);
    const left = [];
    for (const table of ["study_guides", ...Object.keys(TABLES)]) if ((await who.db.from(table).select("*").eq("user_id", who.id)).data?.length) left.push(table);
    check(!left.length, `${plan}: everything it made is deleted${left.length ? ` (left: ${left.join(", ")})` : ""}`);
    await who.db.auth.signOut();
  }
});
