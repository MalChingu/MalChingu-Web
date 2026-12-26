// Suites: public, languages, guides
// The sample guide (/sample-guide) in every language: one Claude could save on a free account, the same Korean everywhere, readings as the
// app writes them, exercises that can be answered, and a meaning for every word someone can tap.
import { afterEach, describe, expect, it } from "vitest";
import { cleanForm, gloss } from "../../core/gloss";
import { setHintTexts } from "../../core/hints";
import { cellParts, noteBlocks, noteExamples, noteMeaning, noteRomanization, noteWordCount, type NoteBlock } from "../../core/noteMarkup";
import { FREE_GUIDE_DAYS, FREE_WORDS } from "../../core/plan";
import { answerTiles, checkChoice, checkTiles, choiceRows, practiceTiles, promptBlank } from "../../core/practice";
import { romanize } from "../../core/romanizer";
import { setTexts, type Texts } from "../../core/text";
import { BUILT_IN, builtInWords, setWordTexts, type WordText } from "../../core/wordBank";
import { DAYS, SAMPLE_LANGUAGES, sampleGuide, TOTAL_DAYS, type SampleText } from "../sample/guide";

const samples = import.meta.glob<SampleText>("../sample/*.json", { import: "default", eager: true });
const texts = import.meta.glob<Texts>("../../core/languages/*.json", { import: "default", eager: true });
const sample = (language: string) => samples[`../sample/${language}.json`];
const HANGUL = /[가-힣ㄱ-ㅣ]/;

function show(language: string) {
  const words = texts[`../../core/languages/${language}.words.json`] as unknown as { words: Record<string, WordText>; hints: Record<string, string> } | undefined;
  setTexts(language, language === "en" ? {} : texts[`../../core/languages/${language}.json`], language);
  setWordTexts(words?.words ?? null);
  setHintTexts(words?.hints ?? null);
}
afterEach(() => show("en"));

/** Every line of a day's notes, those in callouts, tables and dialogues too. */
const lines = (blocks: NoteBlock[]): NoteBlock[] => blocks.flatMap((b) => [b, ...lines(b.children ?? []),
  ...(b.rows ?? []).flat().map((spans): NoteBlock => ({ kind: "paragraph", spans })), ...(b.lines ?? []).map((turn): NoteBlock => ({ kind: "paragraph", spans: turn.spans }))]);
const plain = (block: NoteBlock) => block.spans.map((s) => s.text).join("");
/** The Korean sentences a day teaches. */
const sentences = (notes: string) => lines(noteBlocks(notes)).flatMap((b) => noteExamples(b, romanize) ?? []).map((e) => e.korean.map((s) => s.text).join(""));

it("there's one for every language of the public pages, and no other", () => {
  expect(Object.keys(samples).map((file) => /(\S+)\/(.+)\.json/.exec(file)![2]).sort()).toEqual([...SAMPLE_LANGUAGES].sort());
});

describe("the guide", () => {
  it("fits a free account", () => {
    expect(TOTAL_DAYS).toBeLessThanOrEqual(FREE_GUIDE_DAYS);
    expect(DAYS.at(-1)!.day).toBeLessThanOrEqual(TOTAL_DAYS);
    expect(new Set(DAYS.flatMap((d) => d.words)).size).toBeLessThanOrEqual(FREE_WORDS);
  });
  it("uses only built-in words, which have their meaning in every language", () => {
    const known = new Set(BUILT_IN.map((w) => w.hangul));
    expect(DAYS.flatMap((d) => d.words).filter((w) => !known.has(w))).toEqual([]);
  });
  it("has exercises that can be answered, and wrong answers that are wrong", () => {
    for (const { practice } of DAYS) for (const item of practice.flat()) {
      if (item.mode === "choice") expect(item.options!.filter((o) => checkChoice({ prompt: "", ...item }, o))).toEqual([item.answer]);
      if (item.mode === "tiles") {
        expect(checkTiles({ prompt: "", ...item }, answerTiles({ prompt: "", ...item }))).toBe(true);
        expect(practiceTiles({ prompt: "", ...item }, "x").length).toBe(answerTiles({ prompt: "", ...item }).length + item.distractors!.length);
      }
    }
  });
});

describe.each(SAMPLE_LANGUAGES)("in %s", (language) => {
  const text = sample(language);
  it("has every part of every day", () => {
    expect(text.days.length).toBe(DAYS.length);
    DAYS.forEach((day, n) => {
      const own = text.days[n];
      expect(own.goals.length && own.tasks.length && own.notes.length, `day ${day.day}`).toBeTruthy();
      expect(own.practice.map((p) => p.prompts.length), `day ${day.day}`).toEqual(day.practice.map((p) => p.length));
      for (const part of own.practice) if (part.hints) expect(part.hints.length, part.title).toBe(part.prompts.length);
      // An exercise with a blank has what goes in it, and one with whole sentences to pick from has none.
      day.practice.forEach((items, p) => items.forEach((item, i) => {
        const prompt = own.practice[p].prompts[i];
        if (item.mode === "choice") expect(!!promptBlank(prompt), prompt).toBe(!choiceRows(item.options!) && !prompt.includes("→"));
      }));
    });
    const { sessions, tasks } = sampleGuide(text, "2026-12-26");
    expect([sessions.length, tasks.length]).toEqual([DAYS.length, sample("en").days.flatMap((d) => d.tasks).length]);
  });
  it("teaches the same Korean, in notes no longer than a free account's", () => {
    text.days.forEach((day, n) => {
      expect(sentences(day.notes), day.title).toEqual(sentences(sample("en").days[n].notes));
      expect(noteWordCount(day.notes), day.title).toBeLessThanOrEqual(400);
    });
    expect(text.lesson.map((l) => l.match(/[가-힣]+/g))).toEqual(sample("en").lesson.map((l) => l.match(/[가-힣]+/g)));
  });
  it("reads every Korean sentence as the app does", () => {
    const all = [...text.days.flatMap((d) => lines(noteBlocks(d.notes)).map(plain)), ...text.days.flatMap((d) => d.practice.flatMap((p) => p.prompts)), ...DAYS.flatMap((d) => d.practice.flat().map((i) => i.answer))];
    // A word's brackets may say what it means instead: 가다 (to go).
    const words = new Set(BUILT_IN.map((w) => w.hangul));
    const wrong = all.flatMap((line) => [...line.matchAll(/([가-힣][가-힣 .?!]*?)\s*\(([a-z][a-z .?!]*)\)/g)]).filter(([, korean, reading]) => romanize(korean.trim()) !== reading && !words.has(korean.trim()));
    expect(wrong.map(([all, korean]) => `${all}: ${romanize(korean.trim())}`)).toEqual([]);
  });
  it("has no line the app would put a reading of its own under", () => {
    const added = text.days.flatMap((d) => lines(noteBlocks(d.notes)).filter((b) => b.kind === "paragraph" && !noteExamples(b, romanize) && b.spans.length && !cellParts(b.spans).english)
      .filter((b) => plain(b).length > 12 && noteRomanization(b, romanize)).map(plain));
    expect(added).toEqual([]);
  });
  it("has a meaning for everything that can be tapped", () => {
    show(language);
    const words = builtInWords();
    const silent = text.days.flatMap((d) => lines(noteBlocks(d.notes)).flatMap((block) => block.spans.filter((s) => s.kind === "bold" && HANGUL.test(s.text))
      .filter((s) => !gloss(s.text, words) && !noteMeaning(s.text, block, romanize)).map((s) => `${cleanForm(s.text)} (${d.title})`)));
    expect(silent).toEqual([]);
  });
});
