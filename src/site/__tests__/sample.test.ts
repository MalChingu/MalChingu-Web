// Suites: public, languages, guides
// The sample guide (/sample-guide) in every language: one Claude could save on a free account, the same Korean everywhere (and English for
// Korean speakers), readings as the app writes them, exercises that can be answered, and a meaning for every word someone can tap.
import { afterEach, describe, expect, it } from "vitest";
import { cleanForm, glossInSentence } from "../../core/gloss";
import { hintWords, setHintTexts } from "../../core/hints";
import { cellParts, noteBlocks, noteExamples, noteMeaning, noteRomanization, noteWordCount, shownReadings, type NoteBlock } from "../../core/noteMarkup";
import { setLearned, type LearnPack, type LearnTexts } from "../../core/learned";
import { shownSpans } from "../../core/learnedNotes";
import { FREE_GUIDE_DAYS, FREE_WORDS } from "../../core/plan";
import { answerTiles, checkChoice, checkTiles, choiceRows, practiceTiles, promptBlank } from "../../core/practice";
import { shownReading } from "../../core/readings";
import { romanize } from "../../core/romanizer";
import { setTexts, type Texts } from "../../core/text";
import { BUILT_IN, builtInWords, setLearnedWords, setWordTexts, type WordText } from "../../core/wordBank";
import { taughtTo } from "../../lib/languages";
import { lessonIn, SAMPLE_LANGUAGES, sampleGuide, TOTAL_DAYS, type SampleText } from "../sample/guide";

const samples = import.meta.glob<SampleText>("../sample/*.json", { import: "default", eager: true });
const texts = import.meta.glob<Texts>("../../core/languages/*.json", { import: "default", eager: true });
const packs = import.meta.glob<unknown>(["../../core/learn/en.json", "../../core/learn/en.ko.json"], { import: "default", eager: true });
const sample = (language: string) => samples[`../sample/${language}.json`];
const HANGUL = /[가-힣ㄱ-ㅣ]/;

function show(language: string) {
  const words = texts[`../../core/languages/${language}.words.json`] as unknown as { words: Record<string, WordText>; hints: Record<string, string> } | undefined;
  setTexts(language, language === "en" ? {} : texts[`../../core/languages/${language}.json`], language);
  setWordTexts(words?.words ?? null);
  setHintTexts(words?.hints ?? null);
  setLearnedWords(language === "ko" ? setLearned("en", packs["../../core/learn/en.json"] as LearnPack, packs["../../core/learn/en.ko.json"] as LearnTexts) : setLearned("ko", null, null));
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

it("each page has the guide of the language it's about", () => {
  expect(SAMPLE_LANGUAGES.map((l) => lessonIn(l).learning)).toEqual(SAMPLE_LANGUAGES.map(taughtTo));
});

describe.each(["en", "ko"] as const)("the guide of the pages in %s", (language) => {
  const { days } = lessonIn(language);
  it("fits a free account", () => {
    expect(TOTAL_DAYS).toBeLessThanOrEqual(FREE_GUIDE_DAYS);
    expect(days.at(-1)!.day).toBeLessThanOrEqual(TOTAL_DAYS);
    expect(new Set(days.flatMap((d) => d.words)).size).toBeLessThanOrEqual(FREE_WORDS);
  });
  it("uses only built-in words, which have their meaning in every language", () => {
    show(language);
    const known = new Set(builtInWords().map((w) => w.hangul));
    expect(days.flatMap((d) => d.words).filter((w) => !known.has(w))).toEqual([]);
  });
  it("has exercises that can be answered, and wrong answers that are wrong", () => {
    show(language);
    for (const { practice } of days) for (const item of practice.flat()) {
      if (item.mode === "choice") expect(item.options!.filter((o) => checkChoice({ prompt: "", ...item }, o))).toEqual([item.answer]);
      if (item.mode === "tiles") {
        expect(checkTiles({ prompt: "", ...item }, answerTiles({ prompt: "", ...item }))).toBe(true);
        expect(practiceTiles({ prompt: "", ...item }, "x").length).toBe(answerTiles({ prompt: "", ...item }).length + item.distractors!.length);
      }
    }
  });
});

describe.each(SAMPLE_LANGUAGES)("in %s", (language) => {
  const text = sample(language), lesson = lessonIn(language), { days } = lesson, korean = lesson.learning === "ko";
  it("has every part of every day", () => {
    expect(text.days.length).toBe(days.length);
    days.forEach((day, n) => {
      const own = text.days[n];
      expect(own.goals.length && own.tasks.length && own.notes.length, `day ${day.day}`).toBeTruthy();
      expect(own.practice.map((p) => p.prompts.length), `day ${day.day}`).toEqual(day.practice.map((p) => p.length));
      for (const part of own.practice) if (part.hints) expect(part.hints.length, part.title).toBe(part.prompts.length);
      // An exercise with a blank has what goes in it, and one with whole sentences to pick from has none.
      day.practice.forEach((items, p) => items.forEach((item, i) => {
        const prompt = own.practice[p].prompts[i];
        if (item.mode === "choice") expect(!!promptBlank(prompt), prompt).toBe(prompt.includes("__"));
        if (item.mode === "choice" && !prompt.includes("__")) expect(choiceRows(item.options!) || prompt.includes("→"), prompt).toBe(true);
      }));
    });
    const { sessions, tasks } = sampleGuide(text, lesson, "2026-12-26");
    expect([sessions.length, tasks.length]).toEqual([days.length, sample("en").days.flatMap((d) => d.tasks).length]);
  });
  // The home page shows both (site/notesToPlan.ts, site/PastForm.tsx).
  it("has a line in its notes for each day that came from one, on the same thing", () => {
    const { became } = lesson, at = (day: number) => days.findIndex((d) => d.day === day), WORDS = /[가-힣]+|[a-z]+/gi;
    expect(new Set(became.map((b) => b.line)).size).toBe(became.length);
    expect(became.map((b) => b.day)).toEqual([...new Set(became.map((b) => b.day))].sort());
    for (const { line, day } of became) {
      expect(text.lesson[line], `line ${line}`).toBeTruthy();
      expect(at(day)).toBeGreaterThanOrEqual(0);
      // What a line has in the language they learn is in that day too; the homework's is the day of homework.
      const taught = (text.lesson[line].match(WORDS) ?? []).filter((w) => /[가-힣]/.test(w) === korean && w !== "I" && w.length > (korean ? 0 : 1));
      if (days[at(day)].type === "homework") expect(line).toBe(text.lesson.length - 1);
      else expect(taught.some((w) => `${text.days[at(day)].title} ${text.days[at(day)].notes}`.includes(w)), `line ${line}, day ${day}`).toBe(true);
    }
  });
  it("has verbs in its notes that go into the past piece by piece, as their day teaches", () => {
    const { day, verbs } = lesson.past, notes = text.days[days.findIndex((d) => d.day === day)].notes.replace(/<\/?u>/g, "");
    for (const { keep, from = "", to = "", slide, drop, add } of verbs) {
      expect(text.lesson.join("\n")).toContain(`${keep}${from}${drop} → ${keep}${to}${add}`);
      expect(notes).toContain(`${keep}${to}${add}`);
      // ㅆ under the letter makes the other one: 가 + ㅆ is 갔.
      if (slide) expect(`${from.normalize("NFD")}\u11bb`.normalize("NFC")).toBe(to);
    }
  });
  it("has notes no longer than a free account's, and the minutes its tasks take", () => {
    text.days.forEach((day) => expect(noteWordCount(day.notes), day.title).toBeLessThanOrEqual(400));
    // A lesson takes as long as it does; the other days, what their tasks say.
    text.days.forEach((day, n) => { if (days[n].type !== "lesson") expect(day.tasks.reduce((sum, task) => sum + Number(/(\d+)/.exec(/[(（][^()（）]*\d[^()（）]*[)）]/.exec(task)?.[0] ?? "0")?.[1] ?? 0), 0), day.title).toBe(days[n].minutes); });
  });
  it.runIf(korean)("teaches the same Korean", () => {
    text.days.forEach((day, n) => expect(sentences(day.notes), day.title).toEqual(sentences(sample("en").days[n].notes)));
    expect(text.lesson.map((l) => l.match(/[가-힣]+/g))).toEqual(sample("en").lesson.map((l) => l.match(/[가-힣]+/g)));
  });
  it.runIf(!korean)("has what's in English in bold, with what it means after it", () => {
    show(language);
    for (const { notes, title } of text.days) for (const line of notes.split("\n").filter((l) => /^(> )?(- |\d+\. |Emma:|나:)/.test(l))) expect(line, title).toMatch(/\*\*[A-Z].*[.?]\*\* — [가-힣][^a-zA-Z]*[.?]$/);
    // A day's example sentences are ones that the app shows with a Listen button.
    text.days.forEach((day, n) => expect(sentences(day.notes).length, `day ${days[n].day}`).toBeGreaterThan(3));
  });
  it.runIf(korean)("reads every Korean sentence as the app does", () => {
    const all = [...text.days.flatMap((d) => lines(noteBlocks(d.notes)).map(plain)), ...text.days.flatMap((d) => d.practice.flatMap((p) => p.prompts)), ...days.flatMap((d) => d.practice.flat().map((i) => i.answer))];
    // A word's brackets may say what it means instead: 가다 (to go).
    const words = new Set(BUILT_IN.map((w) => w.hangul));
    const wrong = all.flatMap((line) => [...line.matchAll(/([가-힣][가-힣 .?!]*?)\s*\(([a-z][a-z .?!]*)\)/g)]).filter(([, korean, reading]) => romanize(korean.trim()) !== reading && !words.has(korean.trim()));
    expect(wrong.map(([all, korean]) => `${all}: ${romanize(korean.trim())}`)).toEqual([]);
  });
  it.runIf(korean)("has no line the app would put a reading of its own under", () => {
    const added = text.days.flatMap((d) => lines(noteBlocks(d.notes)).filter((b) => b.kind === "paragraph" && !noteExamples(b, romanize) && b.spans.length && !cellParts(b.spans).english)
      .filter((b) => plain(b).length > 12 && noteRomanization(b, romanize)).map(plain));
    expect(added).toEqual([]);
  });
  // In katakana for Japanese speakers: only the Korean before a bracket is read, not the Japanese around it.
  it.runIf(korean)("shows how the Korean is read, and nothing else, in every bracket", () => {
    show(language);
    const given = text.days.flatMap((d) => lines(noteBlocks(d.notes)).map((b) => plain(b))), READING = /([가-힣][가-힣 .?!]*?)\s*\(([a-z]{2,}[a-z .?!]*)\)/g;
    const wrong = given.flatMap((line) => {
      const wanted = line.replace(READING, (all, words: string, reading: string) => (romanize(words.trim()) === reading ? `${words} (${shownReading(words.trim(), reading)})` : all));
      const seen = shownReadings([{ text: line, kind: "plain" } as never]).map((s) => s.text).join("");
      return seen === wanted ? [] : [`${seen} | ${wanted}`];
    });
    expect(wrong).toEqual([]);
  });
  it("has a meaning for everything that can be tapped", () => {
    show(language);
    const words = builtInWords();
    /** What a tap on it shows (components/GuideNotes.tsx): what the app knows, what the line says, or what each of its words means. */
    const says = (form: string, block: NoteBlock) => glossInSentence(form, words) ?? noteMeaning(form, block, romanize)
      ?? (!korean && hintWords(cleanForm(form), { hangul: "" }, words).every((w) => w.english || /^(a|an|the)$/i.test(w.text)) ? "each word" : null);
    const silent = text.days.flatMap((d) => lines(noteBlocks(d.notes)).flatMap((block) => (korean
      ? block.spans.filter((s) => s.kind === "bold" && HANGUL.test(s.text)).map((s) => s.text) : shownSpans(block.spans).flatMap((s) => s.form ?? []))
      .filter((form) => !says(form, block)).map((form) => `${cleanForm(form)} (${d.title})`)));
    expect(silent).toEqual([]);
  });
});
