import { useSyncExternalStore } from "react";
import { setHintTexts } from "../core/hints";
import { setTexts, t, textLanguage, type Texts } from "../core/text";
import { englishTexts, setWordTexts, type WordText } from "../core/wordBank";
import { browserLanguage, LANGUAGES, languageOf, LEARNING, locales, rememberedLanguage, rememberLanguage, type LanguageCode } from "./languages";

export * from "./languages";

// The learner's own language ("Your Language"): everything but the Korean is in it. It's kept in two places:
//  - this browser, so the page opens in it before anyone has signed in;
//  - the account (profiles.language), for their other devices, for Translate and for Claude.
// Signing in brings the account's, unless one was just picked on a public page: then the account takes that one
// (store.tsx). With nothing chosen yet, it's the browser's own language when Korimal is in it, else English. Every public
// page has an address for each language (site/pages.ts).
//
// Someone's own language is never the one they learn. Any can be picked, but two that are the same can't be saved (components/
// Language.tsx). So while Korean is the only one to learn, no account is in it.
//
// A language is two files in core/languages: its texts (<code>.json) and its built-in words (<code>.words.json). They load
// only for the people who use it. English has none: the code and words.json are in English. Korean has only its texts: the
// built-in words are Korean ones, for people who don't speak it.

/** What a language to learn is called, for the middle of a sentence: only English gives it a capital there. */
export function learningName(code: string | undefined): string {
  const name = t((LEARNING.find((l) => l.code === code) ?? LEARNING[0]).name);
  return textLanguage() === "en" ? name : name.toLowerCase();
}

/** The language the page is in. */
export const currentLanguage = () => LANGUAGES.find((l) => l.code === textLanguage()) ?? LANGUAGES[0];

// ---------------------------------------------------------------- showing one

const files = import.meta.glob<unknown>("../core/languages/*.json", { import: "default" });
const file = <T>(name: string) => files[`../core/languages/${name}.json`]() as Promise<T>;
interface LanguageWords { words: Record<string, WordText>; hints: Record<string, string> }

const LANGUAGE_EVENT = "korimal:language";
/** The language asked for last: one that finishes loading after another was chosen isn't shown. */
let asked: LanguageCode | null = null;

/** Shows the page in a language, once its files are here. False when they can't be loaded (offline): then the page
 *  stays as it is. */
async function show(code: LanguageCode): Promise<boolean> {
  asked = code;
  if (code !== textLanguage()) {
    let texts: Texts = {};
    let words: LanguageWords | null = null;
    try {
      if (code !== "en") [texts, words] = await Promise.all([file<Texts>(code), code === "ko" ? null : file<LanguageWords>(`${code}.words`)]);
    } catch (e) {
      console.warn("Korimal: couldn't load the language", code, e);
      return false;
    }
    if (asked !== code) return true;
    setWordTexts(words?.words ?? null);
    setHintTexts(words?.hints ?? null);
    setTexts(code, texts, localeFor(code));
  }
  document.documentElement.lang = code;
  window.dispatchEvent(new Event(LANGUAGE_EVENT));
  return true;
}

/** Where the browser's own locale is in the language, dates follow it ("it-CH", "en-GB"). */
const localeFor = (code: LanguageCode) => locales().find((l) => languageOf(l) === code) ?? code;

/** The built-in words in a language to learn, by their Korean, for a duel with someone who learns another one (core/duelWords.ts). Null
 *  when they can't be loaded (offline). */
export async function wordsIn(code: string): Promise<Record<string, WordText> | null> {
  if (code === "en" || code === "ko") return englishTexts();
  try { return (await file<LanguageWords>(`${code}.words`)).words; } catch { return null; }
}

/** Before the page first shows (main.tsx): the language it's in (`code`, on a public page), else the one this browser
 *  remembers, else its own. */
export async function openLanguage(code: LanguageCode = rememberedLanguage() ?? browserLanguage(locales())): Promise<void> {
  if (code === "en" || !(await show(code))) {
    setTexts("en", {}, localeFor("en"));
    document.documentElement.lang = "en";
  }
}

/** Shows a language and remembers it in this browser; false when it couldn't be loaded. */
export async function showLanguage(code: LanguageCode): Promise<boolean> {
  if (!(await show(code))) return false;
  rememberLanguage(code);
  return true;
}

/** The page's language, following every change. The app and the store use it, so everything under them shows again in
 *  the new one, in place. */
export function useLanguage(): LanguageCode {
  return useSyncExternalStore(
    (changed) => { window.addEventListener(LANGUAGE_EVENT, changed); return () => window.removeEventListener(LANGUAGE_EVENT, changed); },
    () => currentLanguage().code,
    () => currentLanguage().code,
  );
}
