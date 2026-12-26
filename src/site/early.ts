import { browserLanguage, locales, rememberedLanguage } from "../lib/languages";
import { SESSION_KEY } from "../lib/session";

// Runs in the head of every public page, before any of it shows (tools/pages.mjs puts it there), so nobody sees one page turn into
// another:
//  - / is the app for someone who's signed in, or on the way back from signing in, and the home page for everyone else;
//  - a page without a language in its address opens in the reader's: the one this browser remembers, else its own.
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
