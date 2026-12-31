import { browserLanguage, locales, rememberedLanguage } from "../lib/languages";
import { SESSION_KEY } from "../lib/session";
import { onlyInSight, PLAN_SEEN } from "./moving";

// Runs in the head of every public page, before any of it shows (tools/pages.mjs puts it there), so nobody sees one page turn into
// another:
//  - / is the app for someone who's signed in, or on the way back from signing in, and the home page for everyone else;
//  - a page without a language in its address opens in the reader's: the one this browser remembers, else its own;
//  - what moves starts from its first picture: the home page's plan waits for the notes, and only what's in sight travels to the next page;
//  - a page that the iPhone, iPad or Android app opened has nothing in its header but the logo and the name.
//
// The script's tag says which page it's on (data-page) and, on the ones without a language, where the others are (data-paths).

const { page, paths } = document.currentScript!.dataset;
const root = document.documentElement;
/** The app's files, filled in when the site is built. */
const APP_FILES = "__APP_FILES__" as unknown as string[];
const { pathname, search, hash } = window.location;
/** Back from Apple or Google, or from their refusal. */
const returning = /[?&#](code|error|error_description|access_token)=/.test(search + hash);

let signedIn = false;
let kept = true;
try {
  signedIn = localStorage.getItem(SESSION_KEY) !== null;
} catch {
  kept = false;   // no storage: a language couldn't be remembered either, so this page stays as it is
}
if (signedIn) root.classList.add("signed-in");

/** The apps' addresses say that it's them (?from=app). The tab remembers it, for the pages that come next and for the way back from signing in
 *  to delete an account. */
let fromApp = new URLSearchParams(search).get("from") === "app";
try {
  if (fromApp) sessionStorage.setItem("korimal.from-app", "1");
  else fromApp = sessionStorage.getItem("korimal.from-app") !== null;
} catch { /* no storage: only this page */ }
if (fromApp) root.classList.add("from-app");

/** Goes on to another address, without this page showing for a moment first (it does if that takes long: there's no connection). */
function goOn(path: string) {
  root.style.visibility = "hidden";
  setTimeout(() => { root.style.visibility = ""; }, 4000);
  window.location.replace(path + search + hash);
}

if (page === "home" && (signedIn || returning)) {
  if (pathname !== "/") goOn("/");
  else {
    root.classList.add("in-app");
    // Its files, all at once instead of one after another.
    for (const file of APP_FILES) document.head.append(Object.assign(document.createElement("link"), { rel: "modulepreload", crossOrigin: "", href: `/${file}` }));
  }
} else if (paths && kept) {
  const path = (JSON.parse(paths) as Record<string, string>)[rememberedLanguage() ?? browserLanguage(locales())];
  if (path) goOn(path);
}

// What moves once it's in sight waits for that (site/inSight.ts). If its code isn't here soon, it's all simply there.
const moving = !root.classList.contains("in-app") && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
if (moving) {
  root.classList.add("may-move");
  setTimeout(() => { if (!root.classList.contains("moves-ready")) root.classList.remove("may-move"); }, 3000);
}

// The days of the plan wait for the tutor's notes to turn into them, once a visit (site/notesToPlan.ts). If its code isn't here soon, they're
// simply there.
if ((page === "home" || page === "start") && moving) {
  let seen = true;
  try { seen = sessionStorage.getItem(PLAN_SEEN) !== null; } catch { /* no storage: it would play every time */ }
  if (!seen) {
    root.classList.add("plan-waiting");
    setTimeout(() => { if (!root.classList.contains("plan-ready")) root.classList.remove("plan-waiting"); }, 3000);
  }
}

// From one public page to another, the header and the paper stay or travel (styles.css). The app opens and closes as it always did.
for (const moment of ["pageswap", "pagereveal"]) window.addEventListener(moment, (e) => {
  const { viewTransition } = e as PageSwapEvent | PageRevealEvent;
  if (!viewTransition) return;
  // One that's cut short (this page goes on to another, or the app opens) isn't an error: the next page simply shows.
  for (const step of [viewTransition.ready, viewTransition.finished, viewTransition.updateCallbackDone]) step.catch(() => {});
  if (root.classList.contains("in-app")) viewTransition.skipTransition();
  else onlyInSight();
});
