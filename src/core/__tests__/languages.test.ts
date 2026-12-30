// Suites: languages
import { afterEach, describe, expect, it } from "vitest";
import { browserLanguage, firstToLearn, LANGUAGES, LEARNING, TAUGHT } from "../../lib/language";
import { formatDay } from "../../pages/guideDates";
import { PAGES } from "../../site/pages";
import { SAMPLE_LANGUAGES } from "../../site/sample/guide";
import type { CardForm } from "../englishForms";
import { cleanForm, gloss } from "../gloss";
import { overviewPoints } from "../guideOverview";
import { HINT_LEXICON, hintWords, setHintTexts, shortMeaning } from "../hints";
import { acceptedAnswers } from "../koreanWords";
import { answerRight, askableForms, shownAnswers } from "../learner";
import { noteBlocks, noteExamples, noteWordCount } from "../noteMarkup";
import { readRomanized } from "../romanized";
import { romanize } from "../romanizer";
import { type Blanks, commas, listText, sentences, serverText, setTexts, t, tn, type Texts, type Translation } from "../text";
import { BUILT_IN, builtInWords, setWordTexts, type WordText } from "../wordBank";
import { textsIn } from "./codeTexts";
import cases from "./learner.cases.json";
import textCases from "./text.cases.json";

// Every language Korimal is in has everything: each text of the site, each built-in word, each hint word. A feature with a
// new text fails here until the text is in all of core/languages/<code>.json, and a public page's in site/texts/<code>.json.

const files = import.meta.glob<unknown>("../languages/*.json", { import: "default", eager: true });
interface LanguageWords { words: Record<string, WordText>; hints: Record<string, string> }
const textsOf = (code: string) => files[`../languages/${code}.json`] as Texts;
const wordsOf = (code: string) => files[`../languages/${code}.words.json`] as LanguageWords | undefined;
const CODES = LANGUAGES.map((l) => l.code).filter((code) => code !== "en");
/** The built-in words are Korean, for people who don't speak it, so there are no meanings in Korean. */
const WITH_WORDS = CODES.filter((code) => code !== "ko");

const sources = Object.fromEntries(Object.entries(
  import.meta.glob<string>("../../**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true }),
).filter(([file]) => !/^\.\/|\.test\./.test(file)).map(([file, code]) => [file.replace(/^\.\.\/\.\.\//, "src/").replace(/^\.\.\//, "src/core/"), code]));
/** The public pages (src/site) have texts of their own, which the app doesn't load and the phone apps don't have. */
const isPublic = (file: string) => file.startsWith("src/site/");
const part = (wanted: (file: string) => boolean) => textsIn(Object.fromEntries(Object.entries(sources).filter(([file]) => wanted(file))));
const code = part((file) => !isPublic(file)), site = part(isPublic);
const publicTexts = import.meta.glob<Texts>("../../site/texts/*.json", { import: "default", eager: true });
const publicOf = (language: string) => publicTexts[`../../site/texts/${language}.json`];

/** Shows the site in a language, as lib/language.ts does. */
function show(language: string) {
  const own = language === "en" ? null : wordsOf(language);
  setTexts(language, language === "en" ? {} : textsOf(language), language);
  setWordTexts(own?.words ?? null);
  setHintTexts(own?.hints ?? null);
}
afterEach(() => show("en"));

const blanks = (text: string) => [...new Set(text.match(/\{\w+\}/g) ?? [])].sort().join(" ");
const versions = (text: Translation) => (typeof text === "string" ? [text] : [text.one, text.other]);

describe("the site's own code", () => {
  it("shows no text that isn't in t(), tn() or msg()", () => {
    // The Privacy Policy and the Terms of Service are only in English, and say so. What Play Sample says is in the language it's a sample
    // of, and the sample guide's answers in the one it teaches.
    expect([...code.loose, ...site.loose].filter((place) => !/^src\/(pages\/Legal\.tsx|site\/sample\/guide\.ts):/.test(place) && !TAUGHT.some((l) => place.endsWith(` ${l.hello}`)))).toEqual([]);
  });
  it("takes the built-in words from builtInWords(), which has them in the learner's language", () => {
    expect(Object.keys(sources).filter((file) => file !== "src/core/wordBank.ts" && /\bBUILT_IN\b|\/words\.json/.test(sources[file]))).toEqual([]);
  });
});

it.each(CODES)("%s has every text, with the same blanks, and none that isn't used", (language) => {
  const texts = textsOf(language);
  expect([...code.keys].filter(([key]) => !Object.hasOwn(texts, key)).map(([key, place]) => `${place} ${key}`), "missing").toEqual([]);
  expect(Object.keys(texts).filter((key) => !code.keys.has(key)), "not used").toEqual([]);
  expect(Object.entries(texts).filter(([key, text]) => versions(text).some((v) => !v.trim() || blanks(v) !== blanks(key))).map(([key]) => key),
    "blanks").toEqual([]);
});

it.each(CODES)("%s has every text of the public pages it has, with the same blanks, and none that isn't used", (language) => {
  const own = publicOf(language), app = textsOf(language);
  // A language without a sample guide (Korean) has only the pages everyone needs: signing in, the documents, deleting an account.
  const everything = SAMPLE_LANGUAGES.some((l) => l === language);
  const needed = everything ? site.keys : new Map([...part((file) => /site\/(Frame|Login|Documents)\.tsx$/.test(file)).keys,
    ...Object.entries(PAGES).filter(([, page]) => page.everyone).flatMap(([name, page]) => [page.title, page.description].map((key): [string, string] => [key, name]))]);
  expect([...needed].filter(([key]) => !Object.hasOwn(own, key) && !Object.hasOwn(app, key)).map(([key, place]) => `${place} ${key}`), "missing").toEqual([]);
  expect(Object.keys(own).filter((key) => !needed.has(key)), "not used").toEqual([]);
  expect(Object.keys(own).filter((key) => Object.hasOwn(app, key)), "the app has it already").toEqual([]);
  expect(Object.entries(own).filter(([key, text]) => versions(text).some((v) => !v.trim() || blanks(v) !== blanks(key))).map(([key]) => key), "blanks").toEqual([]);
});

describe.each(WITH_WORDS)("%s", (language) => {
  it("has every built-in word: meanings, three examples, and past and present for verbs and adjectives", () => {
    const { words } = wordsOf(language)!;
    expect(Object.keys(words).sort()).toEqual(BUILT_IN.map((w) => w.hangul).sort());
    const full = (list: string[] | undefined) => !!list?.length && list.every((text) => text.trim());
    expect(BUILT_IN.filter((w) => {
      const own = words[w.hangul];
      return !full(own.meanings) || own.examples.length !== w.examples.length || !full(own.examples)
        || (w.tenses ? !full(own.forms?.past) || !full(own.forms?.present) : !!own.forms?.past || !!own.forms?.present);
    }).map((w) => w.hangul)).toEqual([]);
  });

  it("has every hint word", () => {
    const { hints } = wordsOf(language)!;
    expect(Object.keys(hints).sort()).toEqual(Object.keys(HINT_LEXICON).sort());
    expect(Object.keys(hints).filter((form) => !hints[form].trim())).toEqual([]);
  });

  it("takes every answer it shows, and every other one it has, on a word's own card", () => {
    show(language);
    const wrong: string[] = [];
    for (const word of builtInWords()) {
      for (const form of askableForms(word, ["dictionary", "past", "present"])) {
        const all = [...shownAnswers(word, form), ...(form === "dictionary" ? word.meanings : []), ...(word.forms?.[form] ?? []).flatMap((a) => a.split("/"))];
        for (const answer of all) if (!answerRight(answer, word, form)) wrong.push(`${word.hangul} (${form}): ${answer}`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("asks every verb and adjective in its past and present too", () => {
    show(language);
    const all: CardForm[] = ["dictionary", "past", "present"];
    expect(builtInWords().filter((w) => w.tenses && askableForms(w, all).length !== 3).map((w) => w.hangul)).toEqual([]);
  });
});

// The phone apps put their texts together the same way: text.cases.json is in their tests too.
describe("putting a text together", () => {
  it.each(textCases.texts)("$language: $key", ({ language, key, blanks, expect: wanted }) => { show(language); expect(t(key, blanks as Blanks | undefined)).toBe(wanted); });
  it.each(textCases.counts)("$language: $other", ({ language, one, other, expect: wanted }) => {
    show(language);
    expect(Object.fromEntries(Object.keys(wanted).map((n) => [n, tn(Number(n), one, other)]))).toEqual(wanted);
  });
  it.each(textCases.server)("$language, from the server: $message", ({ language, message, expect: wanted }) => { show(language); expect(serverText(message)).toBe(wanted); });
  it.each(textCases.lists)("$language, a list: $items", ({ language, items, expect: wanted }) => { show(language); expect(listText(items)).toBe(wanted); });
  it.each(textCases.sentences)("$language, sentences: $parts", ({ language, parts, expect: wanted }) => { show(language); expect(sentences(...parts)).toBe(wanted); });
  it.each(textCases.commas)("$language, parts: $parts", ({ language, parts, expect: wanted }) => { show(language); expect(commas(...parts)).toBe(wanted); });
  it.each(textCases.dates)("$language: $day", ({ language, date, ...wanted }) => {
    const as = (options: Intl.DateTimeFormatOptions) => formatDay(date, options);
    show(language);
    expect({
      day: as({ month: "short", day: "numeric" }), dayAndYear: as({ month: "short", day: "numeric", year: "numeric" }),
      weekdayAndDay: as({ weekday: "short", month: "short", day: "numeric" }), longWeekdayAndDay: as({ weekday: "long", month: "short", day: "numeric" }),
      weekday: as({ weekday: "short" }), letter: as({ weekday: "narrow" }),
    }).toEqual(wanted);
  });
});

describe("guides in the learner's own language", () => {
  const joined = (spans: { text: string }[] | null | undefined) => (spans ? spans.map((s) => s.text).join("") : undefined);
  it.each(cases.noteLines)("$language: $line", ({ line, lead, korean, romanization, own }) => {
    const parts = noteExamples(noteBlocks(line)[0], romanize);
    expect(parts?.map((p) => ({ lead: joined(p.lead), korean: joined(p.korean), romanization: p.romanization, own: joined(p.english) })))
      .toEqual([{ lead, korean, romanization, own }]);
  });
  it.each(cases.noteWords)("$text is $count words", ({ text, count }) => { expect(noteWordCount(text)).toBe(count); });
  it.each(cases.points)("overview: $text", ({ text, points }) => { expect(overviewPoints(text)).toEqual(points); });
  it.each(cases.practiceAnswers)("answer: $answer", ({ answer, accepted }) => { expect(acceptedAnswers(answer)).toEqual(accepted); });
});

it.each(cases.typedKorean)("$language: $text typed into Translate is $korean", ({ language, text, korean }) => {
  show(language);
  expect(readRomanized(text, builtInWords())).toBe(korean);
});

it.each(cases.underWords)("$language: a hint's meanings are short enough to go under its words", ({ language, under }) => {
  show(language);
  const short = (form: string) => { const found = gloss(form, builtInWords()); return found && shortMeaning(found.meaning); };
  expect(Object.fromEntries(Object.keys(under).map((form) => [form, short(form)]))).toEqual(under);
});

it.each(["en", ...WITH_WORDS])("%s: a word with -고 in a built-in hint shows its meaning, with no Korean in it", (language) => {
  show(language);
  const words = builtInWords();
  const shown = words.flatMap((w) => w.examples.filter((e) => /고(?![가-힣])/.test(e.korean)).flatMap((e) => hintWords(e.korean, w, words)))
    .filter((h) => cleanForm(h.text).endsWith("고") && !h.target);
  expect(shown.length).toBeGreaterThan(30);
  expect(shown.filter((h) => !h.english || /[가-힣]/.test(h.english)).map((h) => `${h.text} ${h.english}`)).toEqual([]);
});

it("opens in the browser's language when Korimal is in it, else in English", () => {
  const cases: [string[], string][] = [
    [["it-IT", "en-US"], "it"], [["es-419", "es"], "es"], [["ja"], "ja"], [["en-GB"], "en"],
    [["zh-CN", "zh"], "zh-Hans"], [["zh"], "zh-Hans"], [["zh-Hans-SG"], "zh-Hans"],
    // Traditional Chinese isn't Simplified, though its browsers also list "zh"; the next one they list counts.
    [["zh-TW", "zh", "en"], "en"], [["zh-HK", "zh", "ja"], "ja"],
    [["fr-FR", "it"], "it"], [["fr-FR"], "en"], [["not a locale"], "en"], [[], "en"],
    // Korean speakers have the other languages to learn. While Korean is the only one (lib/features.ts), it can't be their own.
    ...(LEARNING.length > 1 ? [[["ko-KR", "ja"], "ko"], [["ko"], "ko"]] : [[["ko-KR", "ja"], "ja"], [["ko-KR", "ko"], "en"]]) as [string[], string][],
  ];
  for (const [locales, expected] of cases) expect(browserLanguage(locales), locales.join(", ")).toBe(expected);
});

it("starts with Korean to learn, and with English for Korean speakers", () => {
  for (const { code } of LANGUAGES) expect(firstToLearn(code), code).toBe(code !== "ko" ? "ko" : LEARNING.length > 1 ? "en" : undefined);
  expect(LANGUAGES.filter((l) => firstToLearn(l.code) !== undefined).map((l) => l.code)).toEqual(LEARNING.length > 1 ? LANGUAGES.map((l) => l.code) : ["en", "it", "es", "zh-Hans", "ja"]);
});
