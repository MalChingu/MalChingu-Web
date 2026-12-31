// What every browser test uses. A test starts from a made-up account of its own (account.mjs), signed in to the built site
// (site.mjs) with a stand-in for Supabase (server.mjs):
//
//   // Suites: stats
//   import { check, db, signedIn, site, test } from "./lib/korimal.mjs";
//
//   test("Stats counts the words practiced", async () => {
//     db.word_progress = [];
//     const page = await (await signedIn({ viewport: { width: 390, height: 844 } })).newPage();
//     await page.goto(`${site}#stats`);
//     check(await page.getByText("No Words Yet").isVisible(), "a new account sees an empty page");
//   });
//
// `check` notes what's wrong and goes on, so one run shows everything that's broken. Run one file with
// `node tests/browser/stats.mjs`, one test with `node --test-name-pattern="counts" tests/browser/stats.mjs`, and add SHOTS=1
// for pictures (in screenshots/).
import { AssertionError } from "node:assert";
import { AsyncLocalStorage } from "node:async_hooks";
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename } from "node:path";
import nodeTest, { after } from "node:test";
import { CHANCE, MOVED, fixChance, moveClock } from "./clock.mjs";
import { SPANISH } from "./account.mjs";
import { AMPLITUDE, SESSION_KEY, SUPABASE, amplitude, answer, reset, server, session, spanish } from "./server.mjs";
import { ALL_OPEN, LEARNING, MAX_ON_SALE, VERSION, serve } from "./site.mjs";

export * from "./account.mjs";
export { AMPLITUDE, AMPLITUDE_EVENTS, SESSION_KEY, STRIPE, SUPABASE, answer, db, server, session, silentWav, spanish, stripePages } from "./server.mjs";
export { ALL_OPEN, LEARNING, MAX_ON_SALE };

const require = createRequire(import.meta.url);
const { chromium, firefox, webkit } = require("playwright");
/** The accessibility checker, to run in a page. */
export const AXE = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

const FILE = basename(process.argv[1] ?? "", ".mjs");
const served = await serve();
/** The site's address, ending in "/". */
export const site = served.url;
const ENGINE = process.env.BROWSER ?? "chromium";
export const browser = await { chromium, firefox, webkit }[ENGINE].launch(ENGINE === "chromium" ? { args: ["--autoplay-policy=no-user-gesture-required"] } : {});
after(async () => { await browser.close(); await served.close(); });

// ---------------------------------------------------------------- tests and checks

/** The test that's running: its checks, its windows and the errors on its pages. */
const running = new AsyncLocalStorage();
const note = (test, name, ok) => process.env.KORIMAL_RESULTS
  && appendFileSync(process.env.KORIMAL_RESULTS, `${JSON.stringify({ file: FILE, site: VERSION, test: test.name, check: name, ok })}\n`);

/** Notes whether something is as it should be. Every check has a name of its own; what's in brackets at its end is only the
 *  values seen. */
export function check(ok, name) {
  const test = running.getStore();
  test.checks++;
  if (!ok) test.failures.push(name);
  note(test, name, !!ok);
  if (!process.env.KORIMAL_RESULTS) console.log(`${ok ? "✔" : "✘"} ${name}`);
}

function define(name, options, run, { begin = () => {}, end = () => {} } = {}) {
  const { timeout = 120_000, skip = false } = options;
  nodeTest(name, { timeout, skip }, () => {
    const test = { name, checks: 0, failures: [], windows: [], errors: [] };
    return running.run(test, async () => {
      let stopped = null;
      try {
        begin();
        await run();
        // True in every test, whatever it's about.
        check(test.errors.length === 0, `no errors on the page${test.errors.length ? ` (${test.errors.slice(0, 3).join(" | ")})` : ""}`);
        end();
      } catch (error) {
        stopped = error;
        note(test, `stopped: ${error.message.split("\n")[0]}`, false);
      }
      const failed = test.failures.map((f) => `✘ ${f}`).join("\n");
      if (stopped || failed) {
        const pages = test.windows.flatMap((w) => w.pages());
        await Promise.all(pages.map((page, n) => shot(page, `failed-${name.replace(/\W+/g, "-").slice(0, 60)}-${n + 1}`, { always: true }).catch(() => {})));
      }
      await Promise.all(test.windows.map((w) => w.close().catch(() => {})));
      if (stopped) {
        if (failed) stopped.message += `\nBefore that:\n${failed}`;
        throw stopped;
      }
      if (failed) throw new AssertionError({ message: `${test.failures.length} of ${test.checks} checks failed:\n${failed}` });
    });
  });
}

/** A test, with an account of its own. `account`: "learner" (set up, the default) or "new" (about to sign up). */
export function test(name, options, run) {
  if (typeof options === "function") [options, run] = [{}, options];
  define(name, options, run, {
    begin: () => reset(options.account),
    end() {
      if (server.others !== SPANISH) return;
      const some = (set) => (set.size ? ` (${[...set].slice(0, 5).join(" | ")})` : "");
      check(spanish.shown.size === 0, `nothing in Spanish shows while learning Korean${some(spanish.shown)}`);
      check(spanish.changed.size === 0, `and nothing of it is changed or deleted${some(spanish.changed)}`);
      check(spanish.untagged.size === 0, `every answer, note and translation is saved as Korean${some(spanish.untagged)}`);
    },
  });
}

/** A test that brings its own server (languages.mjs does), so several can run at the same time. */
export const sharedTest = (name, options, run) => (typeof options === "function" ? define(name, {}, options) : define(name, options, run));

// ---------------------------------------------------------------- windows

/** A window of its own (Playwright's options), signed out. It answers with the stand-in server. `zoom` is the Text Size picked in it: none, so
 *  that the page starts as it does for everyone (100%), or 1.25, 1.5 or 2. */
export async function signedOut(options = {}) {
  const { server: answering = answer, zoom = null, ...rest } = options;
  const context = await browser.newContext(rest);
  if (zoom) await context.addInitScript((size) => { try { localStorage.getItem("malchingu.zoom") ?? localStorage.setItem("malchingu.zoom", String(size)); } catch { /* no storage here */ } }, zoom);
  const test = running.getStore();
  test.windows.push(context);
  if (MOVED) await context.addInitScript(moveClock, MOVED);
  await context.addInitScript(fixChance, CHANCE);
  // Only the site's own errors: a script a test adds runs on the empty page before it too.
  context.on("weberror", (error) => { if (error.page()?.url().startsWith(site)) test.errors.push(error.error().message); });
  // Every page watches for anything of the Spanish guide, words and notes (see SPANISH).
  await context.exposeFunction("__spanishShown", (text) => { if (server.others === SPANISH) spanish.shown.add(text); });
  await context.addInitScript(() => {
    const look = (text) => { const found = /.{0,30}(Madrid|playa).{0,30}/s.exec(text ?? ""); if (found) window.__spanishShown(found[0]); };
    new MutationObserver((changes) => changes.forEach((c) => {
      if (c.type === "childList") c.addedNodes.forEach((n) => look(n.textContent)); else look(c.target.data ?? c.target.getAttribute(c.attributeName));
    })).observe(document, { subtree: true, childList: true, characterData: true, attributeFilter: ["aria-label", "title", "placeholder"] });
  });
  await context.route(SUPABASE, answering);
  await context.route(AMPLITUDE, amplitude);
  // A window that becomes a phone's, or a computer's again, changes the app's zoom a moment later: a new size is there once that is.
  context.on("page", (page) => {
    const resize = page.setViewportSize.bind(page);
    page.setViewportSize = async (size) => {
      await resize(size);
      await page.waitForFunction(() => { const root = document.documentElement; return !root.classList.contains("in-app") || (innerWidth >= 900) === !!root.style.zoom; }, null, { timeout: 3000 }).catch(() => {});
    };
  });
  return context;
}

/** The same, signed in as the made-up account, until the site signs out. */
export const signedIn = (options = {}) => signedOut({ ...options,
  storageState: { cookies: [], origins: [{ origin: site.slice(0, -1), localStorage: [{ name: SESSION_KEY, value: JSON.stringify(session) }] }] } });

/** How big a computer's page is at first: each of its own pixels is this many of the window's, which boundingBox and the pointer count in. */
export const ZOOM = 1;
export const PHONE = { width: 390, height: 844 }, COMPUTER = { width: 1280 * ZOOM, height: 860 * ZOOM };
/** For what has to work on both. */
export const SIZES = [["phone", PHONE], ["desktop", COMPUTER]];

/** A page of a signed-in window of its own, opened at "#today" and the like. */
export async function visit(at, options) {
  const page = await (await signedIn(options)).newPage();
  await page.goto(`${site}${at}`);
  return page;
}

/** A picture of a page or a part of it, with SHOTS=1: screenshots/<file>-<name>.png. */
export async function shot(target, name, { always = false, ...options } = {}) {
  if (!always && !process.env.SHOTS) return;
  mkdirSync("screenshots", { recursive: true });
  await target.screenshot({ path: `screenshots/${FILE}-${name}${VERSION === "closed" ? "-closed" : ""}.png`, ...options });
}

// ---------------------------------------------------------------- finding things

/** A page (not a sheet) by its title: a friend's page, a friend request. */
export const pageTitled = (page, title) => page.locator(".page", { has: page.getByRole("heading", { name: title, level: 1, exact: true }) });
