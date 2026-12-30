// Suites: learning, guides, words, translate
// What's shown under a word or sentence: everyone gets what beginner's books in their own language use (core/readings.ts).
import { afterAll, describe, expect, it } from "vitest";
import { setLearned, type LearnedCode, type LearnPack, type LearnTexts } from "../learned";
import { shownReadings, shownReadingsText } from "../noteMarkup";
import { displayRomanization, katakana, readAs, readingStyle, shownReading } from "../readings";
import { setTexts } from "../text";
import { BUILT_IN } from "../wordBank";
import cases from "./readings.cases.json";

const packs = import.meta.glob<unknown>("../learn/*.json", { import: "default", eager: true });
const CODES = ["en", "it", "es", "zh-Hans", "ja", "ko"] as const;
/** As someone who speaks `own` learns `learning`; its words come back. */
function learn(learning: string, own: string) {
  setTexts(own, {}, own);
  const words = setLearned(learning as LearnedCode, (packs[`../learn/${learning}.json`] ?? null) as LearnPack | null, (packs[`../learn/${learning}.${own}.json`] ?? null) as LearnTexts | null);
  return learning === "ko" ? BUILT_IN : words;
}
afterAll(() => { learn("ko", "en"); });

it("says for every pair of languages what's shown", () => {
  const listed = cases.styles.flatMap(({ learning, ...by }) => Object.entries(by).flatMap(([style, all]) => (all as string[]).map((own) => [learning, own, style])));
  const all = CODES.flatMap((learning) => CODES.filter((own) => own !== learning).map((own) => [learning, own, readingStyle(learning, own)]));
  expect(listed.sort()).toEqual(all.sort());
});
it.each(cases.shown)("$learning for $own: $text", ({ learning, own, text, given, shown }) => { learn(learning, own); expect(shownReading(text, given)).toBe(shown); });
it.each(cases.katakana)("%s is %s", (korean, kana) => expect(katakana(korean)).toBe(kana));
it.each(cases.texts)("$learning for $own, in a text: $text", ({ learning, own, text, shown }) => {
  learn(learning, own);
  expect(shownReadingsText(text)).toBe(shown);
  expect(shownReadings([{ kind: "text", text }]).map((s) => s.text).join("")).toBe(shown);
});

it("works out every built-in Japanese sentence from its letters alone, as one from Claude or Translate", () => {
  const known = new Map<string, [string, string]>();
  for (const w of learn("ja", "ko")) for (const e of w.examples) known.set(e.korean, [e.romanization, shownReading(e.korean, e.romanization).replace(/\s/g, "")]);
  const pack = packs["../learn/ja.json"] as LearnPack;
  setLearned("ja", { ...pack, sentences: pack.sentences.map((s) => s.replace(/:[^\]]*\]/g, "]")) }, packs["../learn/ja.ko.json"] as LearnTexts);
  expect([...known].filter(([text, [letters, kana]]) => shownReading(text, letters).replace(/\s/g, "") !== kana).map(([text]) => text)).toEqual([]);
  expect(known.size).toBeGreaterThan(3000);
});
it("takes no time for a long text whose letters don't fit it", () => {
  learn("ja", "ko");
  const text = "私は毎日東京の会社で日本語と英語の勉強を始めて友達に電話を掛ける。".repeat(12), started = performance.now();
  shownReading(text, "kanakana mada nani mo wakaranai no ni ".repeat(30));
  expect(performance.now() - started).toBeLessThan(500);
});

describe.each(CODES.flatMap((learning) => CODES.filter((own) => own !== learning).map((own) => [learning, own] as const)))("every built-in word and sentence of %s for %s", (learning, own) => {
  it("has only what they read", () => {
    const words = learn(learning, own), style = readingStyle(learning, own), wrong: string[] = [];
    // The letters of a text itself may stay: Wi-Fi, 3.
    const kana = /^[\p{Script=Hiragana}\p{Script=Katakana}ー\s]+$/u, strip = (line: string, text: string) => [...line].filter((c) => !text.includes(c) && !/[\s.,!?]/.test(c)).join("");
    for (const w of words) for (const [text, line] of [[w.hangul, displayRomanization(w)], ...w.examples.map((e) => [e.korean, readAs(e.korean, e.romanization)])]) {
      const rest = strip(line, text);
      if (style === "none" ? line && line !== text : style !== "as given" && rest && !kana.test(rest)) wrong.push(`${text}: ${line}`);
      if (style === "kana" && /\p{Script=Han}/u.test(line) && line !== text) wrong.push(`${text}: ${line}`);
      if (style === "kana" && /\p{Script=Han}/u.test(text) && line === text) wrong.push(`${text} has no reading`);
    }
    expect(wrong).toEqual([]);
  });
});
