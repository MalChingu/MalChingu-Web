import { useSyncExternalStore } from "react";
import { setHintTexts } from "../core/hints";
import { msg, setTexts, t, textLanguage, type Texts } from "../core/text";
import { setWordTexts, type WordText } from "../core/wordBank";

// The learner's own language ("Your Language"): everything but the Korean is in it. It's kept in two places:
//  - this browser, so the page opens in it before anyone has signed in;
//  - the account (profiles.language), for their other devices, for Translate and for Claude.
// Signing in brings the account's, unless one was just picked on the sign-in page: then the account takes that one
// (store.tsx). With nothing chosen yet, it's the browser's own language when Korimal is in it, else English.
//
// Someone's own language is never the one they learn. While Korean is the only one to learn, it's listed but can't be picked.
//
// A language is two files in core/languages: its texts (<code>.json) and its built-in words (<code>.words.json). They load
// only for the people who use it. English has none: the code and words.json are in English. Korean has only its texts: the
// built-in words are Korean ones, for people who don't speak it.

export type LanguageCode = "en" | "it" | "es" | "zh-Hans" | "ja" | "ko";

/** The languages Korimal is in, each by its own name, in the order they're listed. `speech` is what the microphone
 *  listens for, `translator` what the browser's own translator calls it. */
export const LANGUAGES: { code: LanguageCode; name: string; speech: string; translator: string }[] = [
  { code: "en", name: "English", speech: "en-US", translator: "en" },
  { code: "it", name: "Italiano", speech: "it-IT", translator: "it" },
  { code: "es", name: "Español", speech: "es-ES", translator: "es" },
  { code: "zh-Hans", name: "简体中文", speech: "zh-CN", translator: "zh" },
  { code: "ja", name: "日本語", speech: "ja-JP", translator: "ja" },
  { code: "ko", name: "한국어", speech: "ko-KR", translator: "ko" },
];

/** The languages to learn ("Language to Learn"): Korean, for now. */
export type LearningCode = "ko";
export const LEARNING: { code: LearningCode; name: string }[] = [{ code: "ko", name: msg("Korean") }];

/** The first language to learn for someone who speaks this one; undefined when there's none, so it can't be Your Language. */
export const firstToLearn = (own: LanguageCode): LearningCode | undefined => LEARNING.find((l) => l.code !== own)?.code;

/** What a language to learn is called, for the middle of a sentence: only English gives it a capital there. */
export function learningName(code: string | undefined): string {
  const name = t((LEARNING.find((l) => l.code === code) ?? LEARNING[0]).name);
  return textLanguage() === "en" ? name : name.toLowerCase();
}

export const isLanguage = (code: unknown): code is LanguageCode => LANGUAGES.some((l) => l.code === code);
export const isLearning = (code: unknown): code is LearningCode => LEARNING.some((l) => l.code === code);

/** The language the page is in. */
export const currentLanguage = () => LANGUAGES.find((l) => l.code === textLanguage()) ?? LANGUAGES[0];

// ---------------------------------------------------------------- the browser's own language

/** Which language a locale is in ("it-CH" is Italian); null when Korimal isn't in it. Traditional Chinese isn't Simplified. */
function languageOf(locale: string): LanguageCode | null {
  try {
    const { language, script } = new Intl.Locale(locale).maximize();
    const code = language === "zh" ? `zh-${script}` : language;
    return isLanguage(code) ? code : null;
  } catch {
    return null;
  }
}

/** The first of the browser's languages that Korimal is in and that leaves one to learn, else English. */
export function browserLanguage(locales: readonly string[]): LanguageCode {
  // A browser in Traditional Chinese also lists plain "zh", which would read as Simplified.
  const traditional = locales.some((l) => /^zh-(?:hant|tw|hk|mo)\b/i.test(l));
  for (const locale of locales) {
    const found = traditional && /^zh$/i.test(locale) ? null : languageOf(locale);
    if (found && firstToLearn(found)) return found;
  }
  return "en";
}

const locales = () => (navigator.languages?.length ? navigator.languages : [navigator.language || "en"]);

// ---------------------------------------------------------------- what this browser remembers

const KEY = "korimal.language";
const PICKED_KEY = "korimal.languagePicked";

function read(key: string): string | null {
  try { return localStorage.getItem(key); } catch { return null; }
}
function write(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, value);
  } catch {
    // Private browsing can refuse storage; the language still applies until the page closes.
  }
}

/** The language this browser remembers: the last account's, or one picked on the sign-in page. */
export function rememberedLanguage(): LanguageCode | null {
  const saved = read(KEY);
  return isLanguage(saved) ? saved : null;
}

/** Whether a language was picked on the sign-in page since the last sign-in; asking forgets it. */
export function takePickedLanguage(): boolean {
  const picked = read(PICKED_KEY) !== null;
  if (picked) write(PICKED_KEY, null);
  return picked;
}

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

/** Before the page first shows (main.tsx): the language this browser remembers, else its own. */
export async function openLanguage(): Promise<void> {
  const code = rememberedLanguage() ?? browserLanguage(locales());
  if (code === "en" || !(await show(code))) {
    setTexts("en", {}, localeFor("en"));
    document.documentElement.lang = "en";
  }
}

/** Shows a language and remembers it in this browser; false when it couldn't be loaded. */
export async function showLanguage(code: LanguageCode): Promise<boolean> {
  if (!(await show(code))) return false;
  write(KEY, code);
  return true;
}

/** One picked on the sign-in page: the account they sign in to takes it. */
export async function pickLanguage(code: LanguageCode): Promise<boolean> {
  if (!(await showLanguage(code))) return false;
  write(PICKED_KEY, "1");
  return true;
}

/** The page's language, following every change. The app and the store use it, so everything under them shows again in
 *  the new one, in place. */
export function useLanguage(): LanguageCode {
  return useSyncExternalStore(
    (changed) => { window.addEventListener(LANGUAGE_EVENT, changed); return () => window.removeEventListener(LANGUAGE_EVENT, changed); },
    () => currentLanguage().code,
  );
}
