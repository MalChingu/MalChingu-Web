import { msg } from "../core/text";
import { ALL_LANGUAGES_OPEN } from "./features";

// The languages Korimal is in and the ones it teaches, and which one a browser gets. Showing one is lib/language.ts's. This file
// brings nothing else along, as every public page runs it before it shows (site/early.ts).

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

/** The languages Korimal teaches, by their English names, in the same order. `speech` is the voice that reads them and what the microphone
 *  listens for: Spanish is Latin America's, as its words are (carro, jugo, computadora). `hello` is what Play Sample says. */
export type LearningCode = LanguageCode;
export const TAUGHT: { code: LearningCode; name: string; speech: string; hello: string }[] = [
  { code: "en", name: msg("English"), speech: "en-US", hello: "Hello. Nice to meet you." },
  { code: "it", name: msg("Italian"), speech: "it-IT", hello: "Ciao. Piacere di conoscerti." },
  { code: "es", name: msg("Spanish"), speech: "es-MX", hello: "Hola. Mucho gusto." },
  { code: "zh-Hans", name: msg("Chinese"), speech: "zh-CN", hello: "你好。很高兴认识你。" },
  { code: "ja", name: msg("Japanese"), speech: "ja-JP", hello: "こんにちは。はじめまして。" },
  { code: "ko", name: msg("Korean"), speech: "ko-KR", hello: "안녕하세요. 만나서 반갑습니다." },
];
/** Those that can be picked ("Language to Learn"): only Korean, until the others are open (lib/features.ts). */
export const LEARNING = TAUGHT.filter((l) => ALL_LANGUAGES_OPEN || l.code === "ko");

/** What the public pages in this language are about learning: Korean, and English for Korean speakers. */
export const taughtTo = (own: LanguageCode): LearningCode => (own === "ko" ? "en" : "ko");
/** The same, for what sign-up starts with. Undefined while there's nothing else to learn. */
export const firstToLearn = (own: LanguageCode): LearningCode | undefined => LEARNING.find((l) => l.code === taughtTo(own))?.code;

export const isLanguage = (code: unknown): code is LanguageCode => LANGUAGES.some((l) => l.code === code);
export const isLearning = (code: unknown): code is LearningCode => LEARNING.some((l) => l.code === code);

// ---------------------------------------------------------------- the browser's own language

/** Which language a locale is in ("it-CH" is Italian); null when Korimal isn't in it. Traditional Chinese isn't Simplified. */
export function languageOf(locale: string): LanguageCode | null {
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

/** The browser's languages, the first one first. */
export const locales = () => (navigator.languages?.length ? navigator.languages : [navigator.language || "en"]);

// ---------------------------------------------------------------- what this browser remembers

const KEY = "korimal.language";
const LEARNING_KEY = "korimal.learning";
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

/** The language this browser remembers: the last account's, or one picked on a public page. */
export function rememberedLanguage(): LanguageCode | null {
  const saved = read(KEY);
  return isLanguage(saved) ? saved : null;
}
export const rememberLanguage = (code: LanguageCode) => write(KEY, code);
/** The language that was being learned here last, so the app opens with its words. */
export function rememberedLearning(): LearningCode {
  const saved = read(LEARNING_KEY);
  return isLearning(saved) ? saved : "ko";
}
export const rememberLearning = (code: LearningCode) => write(LEARNING_KEY, code === "ko" ? null : code);

/** One picked on a public page: the account they sign in to takes it. */
export function rememberPicked(code: LanguageCode): void {
  rememberLanguage(code);
  write(PICKED_KEY, "1");
}
/** Whether a language was picked on a public page since the last sign-in; asking forgets it. */
export function takePickedLanguage(): boolean {
  const picked = read(PICKED_KEY) !== null;
  if (picked) write(PICKED_KEY, null);
  return picked;
}
