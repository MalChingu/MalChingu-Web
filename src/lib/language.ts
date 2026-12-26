import { useSyncExternalStore } from "react";
import { setHintTexts } from "../core/hints";
import { learnedCode, setLearned, type LearnPack, type LearnTexts } from "../core/learned";
import { msg, setTexts, t, textLanguage, type Texts } from "../core/text";
import { setLearnedWords, setWordTexts, type WordText } from "../core/wordBank";
import {
  browserLanguage, LANGUAGES, languageOf, locales, rememberedLanguage, rememberedLearning, rememberLanguage, rememberLearning, TAUGHT, type LanguageCode, type LearningCode,
} from "./languages";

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
// A language is two files in core/languages: its texts (<code>.json) and what the Korean words mean in it (<code>.words.json). English
// has none: the code and words.json are in English. Korean has only its texts. A language to learn other than Korean is two more in
// core/learn: its words, and what they mean in the learner's own language. They load only for the people who use them.

/** What a language to learn is called, for the middle of a sentence: only English gives it a capital there. */
export function learningName(code: string | undefined): string {
  const name = t(TAUGHT.find((l) => l.code === (code ?? "ko"))!.name);
  return textLanguage() === "en" ? name : name.toLowerCase();
}

/** The language someone learns now. */
export const learnedLanguage = () => TAUGHT.find((l) => l.code === learnedCode())!;
/** Its name in the middle of a sentence. */
export const learnedName = () => learningName(learnedCode());

/** The language the page is in. */
export const currentLanguage = () => LANGUAGES.find((l) => l.code === textLanguage()) ?? LANGUAGES[0];

// ---------------------------------------------------------------- showing one

const files = import.meta.glob<unknown>("../core/languages/*.json", { import: "default" });
const file = <T>(name: string) => files[`../core/languages/${name}.json`]() as Promise<T>;
interface LanguageWords { words: Record<string, WordText>; hints: Record<string, string> }
// The words of the languages to learn that aren't Korean (core/learned.ts), and what they mean in each of the others.
const packs = import.meta.glob<unknown>("../core/learn/*.*.json", { import: "default" }), languages = import.meta.glob<unknown>("../core/learn/{en,es,it,ja,zh-Hans}.json", { import: "default" });
const pack = <T>(name: string) => (packs[`../core/learn/${name}.json`] ?? languages[`../core/learn/${name}.json`])() as Promise<T>;

const LANGUAGE_EVENT = "korimal:language";
export const COULDNT_LOAD = msg("Couldn't load this language. Check you're online, then reload the page.");
/** What the page shows: "en>es" for someone who speaks English and learns Spanish. */
const shownNow = () => `${textLanguage()}>${learnedCode()}`;

/** Loads what it takes to show the page to someone who speaks `code` and learns `learning`. What comes back shows it, at once and
 *  everywhere; null when the files can't be loaded (offline). */
export async function loadLanguage(code: LanguageCode, learning: LearningCode): Promise<(() => void) | null> {
  // Nobody learns their own language: sign-up can pass through that for a moment.
  const learned = learning === code ? "ko" : learning;
  try {
    const [texts, words, its, means] = await Promise.all([
      code === "en" ? {} : file<Texts>(code), code === "en" || code === "ko" ? null : file<LanguageWords>(`${code}.words`),
      learned === "ko" ? null : pack<LearnPack>(learned), learned === "ko" ? null : pack<LearnTexts>(`${learned}.${code}`),
    ]);
    return () => {
      if (shownNow() !== `${code}>${learned}`) {
        setWordTexts(words?.words ?? null);
        setHintTexts(words?.hints ?? null);
        setTexts(code, texts, localeFor(code));
        setLearnedWords(setLearned(learned, its, means));
      }
      document.documentElement.lang = code;
      window.dispatchEvent(new Event(LANGUAGE_EVENT));
    };
  } catch (e) {
    console.warn("Korimal: couldn't load the language", code, learning, e);
    return null;
  }
}

/** Where the browser's own locale is in the language, dates follow it ("it-CH", "en-GB"). */
const localeFor = (code: LanguageCode) => locales().find((l) => languageOf(l) === code) ?? code;

/** The languages asked for last: ones that finish loading after others were chosen aren't shown. */
let asked: unknown = null;

async function show(code: LanguageCode, learning: LearningCode): Promise<boolean> {
  const mine = asked = {};
  const ready = await loadLanguage(code, learning);
  if (ready && asked === mine) ready();
  return ready !== null;
}

/** Before the page first shows (main.tsx): the language it's in and the one it's about (on a public page), else the ones this browser
 *  remembers, else its own. */
export async function openLanguage(code: LanguageCode = rememberedLanguage() ?? browserLanguage(locales()), learning: LearningCode = rememberedLearning()): Promise<void> {
  if ((code === "en" && learning === "ko") || !(await show(code, learning))) {
    setTexts("en", {}, localeFor("en"));
    document.documentElement.lang = "en";
  }
}

/** Shows a language, for someone who learns `learning` (the one it is now, when left out), and remembers both in this browser; false
 *  when they couldn't be loaded. */
export async function showLanguage(code: LanguageCode, learning: LearningCode = learnedCode()): Promise<boolean> {
  if (!(await show(code, learning))) return false;
  rememberLanguage(code);
  rememberLearning(learning);
  return true;
}

/** What the page shows ("en>es"), following every change. The app and the store use it, so everything under them shows again in
 *  the new language, in place. */
export function useShown(): string {
  return useSyncExternalStore((changed) => { window.addEventListener(LANGUAGE_EVENT, changed); return () => window.removeEventListener(LANGUAGE_EVENT, changed); }, shownNow, shownNow);
}
/** The page's own language. */
export function useLanguage(): LanguageCode {
  useShown();
  return currentLanguage().code;
}
