// Suites: speed
// Alone
// How fast the site is where it's slowest: on a cheap phone (four times slower than this computer) with a slow connection, and with
// an account that has years of studying in it. The limits are about twice what it takes today, so it's a change that fails here, not
// a busy moment. (Alone: the runner starts nothing else beside it.)
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { GUIDE, PHONE, SUPABASE, USER, answer, check, dayOf, db, signedIn, signedOut, site, stamp, test } from "./lib/korimal.mjs";
import { built } from "./lib/site.mjs";

test("What a visitor has to download", async () => {
  const folder = await built(), files = readdirSync(folder, { recursive: true }).filter((f) => statSync(join(folder, f)).isFile());
  const kb = (list) => Math.round(list.reduce((sum, f) => sum + gzipSync(readFileSync(join(folder, f)), { level: 9 }).length, 0) / 1024);
  const page = readFileSync(join(folder, "index.html"), "utf8"), first = [...page.matchAll(/(?:src|href)="\/(assets\/[^"]+)"/g)].map((m) => m[1]);
  check(first.length >= 2 && kb([...first, "index.html"]) <= 60, `the home page, its code and styles stay under 60 KB (${kb([...first, "index.html"])} KB, in ${first.length + 1} files)`);
  // What / gets for someone who's signed in (src/site/early.ts).
  const app = [...new Set([...first, ...JSON.parse(/\["assets\/[^\]]+\]/.exec(page)?.[0] ?? "[]")])];
  check(app.length >= 5 && kb(app) <= 480, `the app's code and styles stay under 480 KB (${kb(app)} KB, in ${app.length} files)`);
  // A language is loaded when it's needed: its texts, the meanings of 1,000 words, or all it takes to learn it (Japanese is the biggest,
  // as each of its words in 3,000 sentences has its reading).
  for (const file of files.filter((f) => /assets\/(it|es|ja|ko|zh-Hans)[.-].*\.js$/.test(f))) check(kb([file]) <= 170, `${file.replace(/^assets\/|-[\w-]{8}\.js$/g, "")} stays under 170 KB (${kb([file])} KB)`);
  check(!app.some((f) => /(it|es|ja|ko|zh-Hans)[.-]/.test(f.replace("assets/", "").split("-")[0] + "-")), "and none is loaded before it's needed");
  const pictures = files.filter((f) => /\.(png|jpe?g|webp|svg|ico)$/.test(f)), big = pictures.filter((f) => statSync(join(folder, f)).size > 100 * 1024);
  check(!big.length, `no picture is over 100 KB${big.length ? ` (${big.join(", ")})` : ""}`);
});

/** A cheap phone on a slow connection. The stand-in server's answers take a moment too. */
async function slowPhone(context, { network = true } = {}) {
  await context.unroute(SUPABASE);
  await context.route(SUPABASE, async (route) => { await new Promise((done) => setTimeout(done, 150)); return answer(route); });
  const page = await context.newPage(), devtools = await context.newCDPSession(page);
  await devtools.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  if (network) await devtools.send("Network.emulateNetworkConditions", { offline: false, latency: 150, downloadThroughput: 1_600_000 / 8, uploadThroughput: 750_000 / 8 });
  return page;
}
const seconds = async (work) => { const began = performance.now(); await work(); return Math.round((performance.now() - began) / 100) / 10; };

test("On a cheap phone with a slow connection", async () => {
  const visitor = await slowPhone(await signedOut({ viewport: PHONE, hasTouch: true, isMobile: true }));
  const sees = await seconds(async () => { await visitor.goto(site, { waitUntil: "commit" }); await visitor.getByRole("link", { name: "Open a Sample Guide" }).waitFor(); });
  check(sees <= 4, `the home page is there within 4 s (${sees} s)`);
  const learner = await slowPhone(await signedIn({ viewport: PHONE, hasTouch: true, isMobile: true }));
  const studies = await seconds(async () => { await learner.goto(`${site}#today`, { waitUntil: "commit" }); await learner.locator(".wotd .headline-hangul").waitFor(); });
  check(studies <= 10, `today's word is there within 10 s (${studies} s)`);
  // The next time the files are already on the phone.
  const again = await seconds(async () => { await learner.reload({ waitUntil: "commit" }); await learner.locator(".wotd .headline-hangul").waitFor(); });
  check(again <= 7, `and the next time within 7 s (${again} s)`);
});

test("With years of studying in the account", async () => {
  const words = JSON.parse(readFileSync(new URL("../../src/core/words.json", import.meta.url), "utf8")), row = { user_id: USER, created_at: stamp, updated_at: stamp };
  const id = (kind, n) => `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`, ago = (n) => dayOf(new Date(Date.now() - n * 86_400_000));
  db.custom_words = Array.from({ length: 2000 }, (_, n) => ({ ...db.custom_words[n % 2], id: id("a", n), hangul: `낱말${n}`, guide_id: null, day_number: null, learning: "ko" }));
  db.word_progress = [...words.map((w) => w.id), ...db.custom_words.map((w) => w.id)].map((word_id, n) => ({ ...row, word_id, streak: n % 7, best_streak: n % 9, correct: n % 40, wrong: n % 11, dont_know: n % 5, hints_used: 0,
    last_reviewed: stamp, first_reviewed: stamp, learning: "ko" }));
  db.study_days = Array.from({ length: 1100 }, (_, n) => ({ ...row, day: ago(n), reviews: 40, correct: 30, quiz_answers: 1, flashcard_answers: 39, dont_know: 3, hints_used: 2 }));
  const [guide] = db.study_guides, [session] = db.guide_sessions, [task] = db.guide_tasks;
  for (let g = 0; g < 60; g++) {
    const guide_id = g ? id("b", g) : GUIDE;
    if (g) db.study_guides.push({ ...guide, id: guide_id, title: `Guide ${g}`, start_date: ago(g * 14), total_days: 14, learning: "ko" });
    for (let d = g ? 1 : 3; d <= 14; d++) {
      const session_id = id("c", g * 100 + d);
      db.guide_sessions.push({ ...session, id: session_id, guide_id, day_number: d, learning: "ko" });
      for (let t = 0; t < 4; t++) db.guide_tasks.push({ ...task, id: id("d", g * 1000 + d * 10 + t), session_id, guide_id, position: t, text: `Task ${t}`, done: g > 0 });
    }
  }
  db.user_notes = Array.from({ length: 800 }, (_, n) => ({ ...row, id: id("e", n), body: `Note ${n}: 먹었어요 is the past of 먹다`, guide_id: GUIDE, day_number: 1, section: null, learning: "ko" }));
  const page = await slowPhone(await signedIn({ viewport: PHONE, hasTouch: true, isMobile: true }), { network: false });
  const opens = await seconds(async () => { await page.goto(`${site}#today`); await page.locator(".wotd .headline-hangul").waitFor(); });
  check(opens <= 12, `it opens within 12 s (${opens} s)`);
  const tab = (name) => page.getByRole("button", { name, exact: true }).click();
  const steps = {
    Flashcards: async () => { await tab("Flashcards"); await page.getByRole("button", { name: "Start", exact: true }).waitFor(); },
    "My Words": async () => { await page.getByRole("button", { name: /My Words/ }).click(); await page.locator(".word-row").first().waitFor(); },
    Guides: async () => { await tab("Guides"); await page.locator(".guide-card").nth(59).waitFor(); },
    "My Notes": async () => { await page.getByRole("button", { name: /My Notes/ }).click(); await page.locator(".notebook-item").first().waitFor(); },
    Stats: async () => { await tab("Stats"); await page.locator(".bar-column").nth(13).waitFor(); },
    Profile: async () => { await tab("Profile"); await page.locator(".profile-name").waitFor(); },
    Today: async () => { await tab("Today"); await page.locator(".wotd").waitFor(); },
  };
  // The site's own work: its code, and working out where everything goes. Drawing isn't counted, as this computer may have no
  // graphics card, and blurs every glass card by hand.
  const devtools = await page.context().newCDPSession(page);
  await devtools.send("Performance.enable");
  const worked = async () => (await devtools.send("Performance.getMetrics")).metrics.filter((m) => ["ScriptDuration", "LayoutDuration", "RecalcStyleDuration"].includes(m.name)).reduce((sum, m) => sum + m.value, 0);
  const limits = { "My Words": 3, "My Notes": 5 }, limit = (name) => limits[name] ?? 1.5, took = {};   // those two draw all there is
  const goThrough = async () => {
    for (const [name, open] of Object.entries(steps)) {
      const before = await worked();
      await open();
      took[name] = Math.min(took[name] ?? Infinity, Math.round((await worked() - before) * 10) / 10);
    }
  };
  await goThrough();
  // Other programs take the computer's time too: what's over its limit gets a second go.
  if (Object.keys(steps).some((name) => took[name] > limit(name))) await goThrough();
  for (const name of Object.keys(steps)) check(took[name] <= limit(name), `${name} opens with less than ${limit(name)} s of work (${took[name]} s)`);
});
