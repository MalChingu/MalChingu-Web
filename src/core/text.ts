// Interface text in the learner's own language. The English sentence is the key: t("Save") looks "Save" up in the loaded
// language and shows the English when it isn't there, so the code stays readable and nothing is ever blank.
//
//  - Blanks: t("Day {day} of {total}", { day, total }).
//  - Counts: tn(words, "{n} word", "{n} words"). English picks by 1 or not; the other languages keep their own forms
//    under the second text.
//  - One English text for two things: t("Start|a button") and t("Start|a date"). What follows the | tells the two apart
//    for whoever translates them, and is never shown.
//  - Text in a fixed list (a tab's label): msg("Today") marks it where it's written, and t(tab.label) translates it where
//    it's shown, so a change of language reaches it.
//
// The languages are in core/languages, two files each; lib/language.ts chooses and loads one. languages.test.ts checks that every
// language has every text, and that no visible text in the code skips t().

export type Blanks = Record<string, string | number>;
/** A text in another language: one text, or one for each of the language's plural forms (Intl.PluralRules). */
export type Translation = string | { one: string; other: string };
export type Texts = Record<string, Translation>;

interface Current {
  code: string;
  texts: Texts;
  plurals: Intl.PluralRules;
  /** The language's locale for dates; undefined is the browser's own. */
  locale: string | undefined;
}

const ENGLISH: Current = { code: "en", texts: {}, plurals: new Intl.PluralRules("en"), locale: undefined };
let current = ENGLISH;

/** Shows text in a language from now on (its texts loaded by lib/language.ts). English needs none. */
export function setTexts(code: string, texts: Texts, locale?: string): void {
  current = { code, texts, plurals: new Intl.PluralRules(code), locale };
}

/** The language the texts are in: "en", "it", … */
export const textLanguage = () => current.code;
/** The locale for dates in that language; undefined is the browser's own. */
export const textLocale = () => current.locale;

/** A text's English: the key without its note after the |. */
export function englishText(key: string): string {
  const note = key.indexOf("|");
  return note < 0 ? key : key.slice(0, note);
}

const fill = (text: string, blanks?: Blanks) =>
  blanks ? text.replace(/\{(\w+)\}/g, (blank, name: string) => (name in blanks ? String(blanks[name]) : blank)) : text;

/** A text in the learner's language, its {blanks} filled in. */
export function t(key: string, blanks?: Blanks): string {
  const found = Object.hasOwn(current.texts, key) ? current.texts[key] : undefined;
  return fill(typeof found === "string" ? found : found?.other ?? englishText(key), blanks);
}

/** A text about a count, {n} in it: `one` for 1 in English, `other` for the rest. */
export function tn(n: number, one: string, other: string, blanks?: Blanks): string {
  const found = Object.hasOwn(current.texts, other) ? current.texts[other] : undefined;
  const text = found === undefined ? englishText(n === 1 ? one : other)
    : typeof found === "string" ? found
    : current.plurals.select(n) === "one" ? found.one : found.other;
  return fill(text, { n, ...blanks });
}

/** Marks a text in a fixed list for translation; t() translates it where it's shown. */
export const msg = (key: string): string => key;

/** A message from the server (they're in English) in the learner's language. One with a number in it is looked up with
 *  {n} in the number's place ("A duel has {n} answers."); one that isn't known shows as it came. */
export function serverText(message: string): string {
  if (Object.hasOwn(current.texts, message)) return t(message);
  const numbers: string[] = [];
  const key = message.replace(/\d+/g, (n) => { numbers.push(n); return numbers.length === 1 ? "{n}" : `{n${numbers.length}}`; });
  if (!numbers.length || !Object.hasOwn(current.texts, key)) return message;
  return t(key, Object.fromEntries(numbers.map((n, i) => [i ? `n${i + 1}` : "n", n])));
}

/** The blanks of a text made with t(key, …), read back out of it; null when it isn't that text. */
export function blanksOf(key: string, made: string): Record<string, string> | null {
  const pattern = t(key).split(/(\{\w+\})/)
    .map((p) => (/^\{\w+\}$/.test(p) ? `(?<${p.slice(1, -1)}>.+?)` : p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))).join("");
  const found = new RegExp(`^${pattern}$`, "u").exec(made);
  return found ? { ...found.groups } : null;
}

/** Whether the language is written without spaces between words and sentences. */
export const unspaced = (code: string = current.code) => code === "ja" || code.startsWith("zh");

/** Sentences one after another; empty ones are left out. Chinese and Japanese put no space between them. */
export const sentences = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(unspaced() ? "" : " ");

/** Short parts of one sentence: "20 s a card, hints on". */
export const commas = (...parts: (string | null | undefined | false)[]) =>
  parts.filter(Boolean).join(current.code === "ja" ? "、" : unspaced() ? "，" : ", ");

/** "Ana, Ben and Cal" as the language lists names (Chinese with a space between its characters and Latin ones, as elsewhere). */
export function listText(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (current.code === "en") return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
  const list = new Intl.ListFormat(current.code, { type: "conjunction" }).format(items);
  return current.code === "zh-Hans" ? list.replace(/(\w)和/g, "$1 和").replace(/和(\w)/g, "和 $1") : list;
}
