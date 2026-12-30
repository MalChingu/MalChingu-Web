// Suites: learning, words, flashcards, today, guides, friends
// The words and rules of the languages someone can learn besides Korean. `npm run suite learning es` looks at one of them.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { CardForm } from "../englishForms";
import { duelPool, saidIn, wordIn } from "../duelWords";
import { flashcardHint } from "../flashcardHint";
import { gloss } from "../gloss";
import { hintWords } from "../hints";
import { pastFormRight, saidRight } from "../koreanWords";
import {
  askedSpans, formReading, kanaLetters, learnedHasForms, learnedHasReading, learnedRight, learnedToSay, learnedUnspaced, pieceMeaning, piecesOf, readSplit, setLearned, writtenIn,
  type LearnedCode, type LearnPack, type LearnTexts,
} from "../learned";
import { learnedExamples, shownSpans } from "../learnedNotes";
import { answerRight, askableForms, shownAnswers } from "../learner";
import { checkSpoken, checkTiles, type PracticeItem } from "../practice";
import { LEVELS, type Word } from "../models";
import { cellParts, noteBlocks, noteSpans, withoutRomanizationText } from "../noteMarkup";
import { readRomanized } from "../romanized";
import { spansText } from "../spans";
import { setTexts } from "../text";
import { builtInWord, builtInWords, guessableWords, setLearnedWords } from "../wordBank";
import { levelPool } from "../wordOfDay";
import duels from "../learn/duels.json";
import cases from "./learned.cases.json";

const packs = import.meta.glob<LearnPack | LearnTexts>("../learn/*.json", { import: "default" });
const texts = import.meta.glob<Record<string, string>>("../languages/{it,es,zh-Hans,ja,ko}.json", { eager: true, import: "default" });
const LEARNED: LearnedCode[] = ["en", "es", "it", "ja", "zh-Hans"], OWN = ["en", "it", "es", "zh-Hans", "ja", "ko"];
const only = String(import.meta.env.KORIMAL_LANGUAGES ?? "").split(",").filter(Boolean);
const asked = LEARNED.filter((code) => !only.length || only.includes(code));

const loaded = Object.fromEntries(await Promise.all(Object.entries(packs).filter(([path]) => asked.some((code) => path.startsWith(`../learn/${code}.`))).map(async ([path, load]) => [path, await load()])));
const file = <T,>(name: string) => loaded[`../learn/${name}.json`] as T;
/** Someone who speaks `own` and learns `code`, as the site sets itself up for them. */
function learn(code: LearnedCode, own: string): Word[] {
  setTexts(own, texts[`../languages/${own}.json`] ?? {});
  const words = setLearned(code, file<LearnPack>(code), file<LearnTexts>(`${code}.${own}`));
  setLearnedWords(words);
  return words;
}
afterAll(() => { setLearned("ko", null, null); setLearnedWords(null); setTexts("en", {}); });

const HANGUL = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/;

for (const code of asked) describe(`the words of ${code}`, () => {
  const pack = file<LearnPack>(code), names = pack.words.map((w) => w.split("¦")[0]);

  it("has enough for a year of words of the day at every level, each word once", () => {
    const words = learn(code, OWN.find((o) => o !== code)!);
    expect(words.length).toBeGreaterThan(1000);
    expect(new Set(words.map((w) => w.id)).size).toBe(words.length);
    expect(words.filter((w) => !LEVELS.includes(w.level!)).map((w) => w.hangul)).toEqual([]);
    for (const level of LEVELS) expect(levelPool(guessableWords(), level).length, level).toBeGreaterThan(200);
  });

  it("has sentences with the word in them, their forms and how they're read", () => {
    const words = learn(code, OWN.find((o) => o !== code)!), wrong: string[] = [];
    for (const w of words) {
      if (w.examples.length < 2) wrong.push(`${w.hangul}: ${w.examples.length} sentences`);
      for (const e of w.examples) {
        const spans = askedSpans(e.korean, w, e.asked);
        if (!spans.length || spans.some(([a, b]) => b <= a || b > e.korean.length)) wrong.push(`${w.hangul} isn't in "${e.korean}"`);
        if (learnedUnspaced() !== !!e.romanization || HANGUL.test(e.romanization)) wrong.push(`"${e.korean}" is read "${e.romanization}"`);
      }
      if (["ja", "zh-Hans", "en"].includes(code) && !w.romanization) wrong.push(`${w.hangul} has nothing under it`);
      // "may" and "should" have no past of their own.
      if (w.pos === "verb" && learnedHasForms() !== !!w.tenses && !["may", "should"].includes(w.hangul)) wrong.push(`${w.hangul}: its forms`);
      if (w.tenses && (!w.tenses.past || !w.tenses.present || (code === "ja") !== !w.tenses.future)) wrong.push(`${w.hangul}: ${JSON.stringify(w.tenses)}`);
    }
    expect(wrong).toEqual([]);
  });

  // "close" is said one way as a verb and another as an adjective: a card that says it's a verb shows that one.
  it.runIf(code === "en")("shows one way of saying a word", () => {
    expect(learn(code, "ko").filter((w) => !/^\/[^/,]+\/$/.test(w.romanization)).map((w) => `${w.hangul} ${w.romanization}`)).toEqual([]);
  });

  it("splits its sentences into words without losing a letter", () => {
    learn(code, OWN.find((o) => o !== code)!);
    for (const s of pack.sentences) {
      const { text, pieces } = readSplit(s);
      expect(pieces.map((p) => text.slice(p.start, p.end))).toEqual(pieces.map((p) => p.text));
      // What's between the words is only spaces and marks.
      let at = 0;
      for (const p of [...pieces, { start: text.length, end: text.length }]) { expect(text.slice(at, p.start), text).not.toMatch(/[\p{L}\p{N}]/u); at = p.end; }
    }
  });

  it.each(OWN.filter((o) => o !== code))("takes its own answers from someone who speaks %s", (own) => {
    const words = learn(code, own), wrong: string[] = [];
    const theirs = file<LearnTexts>(`${code}.${own}`);
    expect([theirs.words.length, theirs.sentences.length]).toEqual([pack.words.length, pack.sentences.length]);
    if (own !== "ko") expect([...theirs.words, ...theirs.sentences, ...theirs.glosses].filter((t) => HANGUL.test(t))).toEqual([]);
    for (const w of words) {
      if (!w.meanings.length || w.meanings.some((m) => !m.trim())) wrong.push(`${w.hangul}: no meaning`);
      if (w.examples.some((e) => !e.english)) wrong.push(`${w.hangul}: a sentence without its meaning`);
      for (const m of w.meanings) if (!answerRight(m, w)) wrong.push(`${w.hangul}: "${m}"`);
      for (const form of askableForms(w, ["dictionary", "past", "present"] as CardForm[])) {
        const shown = shownAnswers(w, form);
        if (!shown.length) wrong.push(`${w.hangul}, ${form}: no answer`);
        for (const m of shown) if (!answerRight(m, w, form)) wrong.push(`${w.hangul}, ${form}: "${m}"`);
      }
      // Typed in the learned language, and as it's read.
      if (!learnedRight(w.hangul, w.hangul, w.romanization)) wrong.push(`${w.hangul} for itself`);
      if (learnedUnspaced()) for (const r of w.romanization.split(" · ")) if (!learnedRight(r, w.hangul, w.romanization)) wrong.push(`${w.hangul} as "${r}"`);
      if (w.tenses) {
        if (!pastFormRight(w.tenses.past, w.tenses.past, w)) wrong.push(`${w.tenses.past} for itself`);
        if (w.tenses.past !== w.tenses.present && pastFormRight(w.tenses.present, w.tenses.past, w)) wrong.push(`${w.tenses.present} for ${w.tenses.past}`);
        if (formReading(w.tenses.past, w) && !pastFormRight(formReading(w.tenses.past, w).split(" · ").at(-1)!, w.tenses.past, w)) wrong.push(`${w.tenses.past} as it's read`);
      }
    }
    expect(wrong).toEqual([]);
  });

  it("says what every word of a sentence means, but for names", () => {
    learn(code, OWN.find((o) => o !== code)!);
    const pieces = pack.sentences.flatMap((s) => readSplit(s).pieces), without = pieces.filter((p) => pieceMeaning(p) === null);
    expect(without.length / pieces.length, without.slice(0, 30).map((p) => p.text).join(", ")).toBeLessThan(0.03);
  });

  it("keeps the words' ids, which streaks and saved cards are stored under", () => {
    learn(code, OWN.find((o) => o !== code)!);
    expect(builtInWords()[0].id).toBe(`b-${code}:${names[0]}`);
    expect(builtInWord(`b-${code}:${names[5]}`)?.hangul).toBe(names[5]);
    // A duel between people who learn different languages knows its words by their Korean.
    expect(builtInWord("b-가다")?.hangul).toBe("가다");
  });
});

/** The cases of the languages that were asked for, each set up for whoever it's about. */
const about = <T extends { learning: string; own?: string }>(list: T[]) => list.filter((c) => asked.includes(c.learning as LearnedCode));
const setUp = (c: { learning: string; own?: string }) => learn(c.learning as LearnedCode, c.own ?? OWN.find((o) => o !== c.learning)!);

describe("the rules of the languages someone learns", () => {
  it.each(about(cases.answers))("$learning: $wanted", (c) => {
    setUp(c);
    for (const a of c.right) expect(learnedRight(a, c.wanted, c.reading), a).toBe(true);
    for (const a of c.wrong) expect(learnedRight(a, c.wanted, c.reading), a).toBe(false);
  });
  it.each(about(cases.said))("$learning, said: $answer", (c) => {
    setUp(c);
    for (const a of c.right) expect(saidRight(a, c.answer), a).toBe(true);
    for (const a of c.wrong) expect(saidRight(a, c.answer), a).toBe(false);
  });
  it.each(about(cases.readings))("$learning: $form is read $reading", (c) => {
    expect(formReading(c.form, { hangul: c.word, romanization: c.under, learning: c.learning })).toBe(c.reading);
  });
  it.each(about(cases.writtenIn))("$learning and $own: $text", (c) => { setUp(c); expect(writtenIn(c.text)).toBe(c.is); });
  it.each(about(cases.toSay))("$learning, read aloud: $text", (c) => { setUp(c); expect(learnedToSay(c.text)).toBe(c.say); });
  it.each(about(cases.hints))("$learning for $own: $sentence", (c) => {
    const words = setUp(c);
    expect(hintWords(c.sentence, c.word as Word, words).map((w) => [w.text, w.english])).toEqual(c.words);
  });
  it.each(about(cases.asked))("$learning: the word in $sentence", (c) => { setUp(c); expect(askedSpans(c.sentence, c.word as Word)).toEqual(c.spans); });
  it.each(about(cases.pastStarts))("$learning: $past starts with $start", (c) => {
    setUp(c);
    expect(flashcardHint({ hangul: c.word, meanings: ["x"], examples: [], tenses: { past: c.past, present: "", future: "" } }, c.word, true)).toEqual({ kind: "start", text: c.start });
  });
  it.each(about(cases.glosses))("$learning for $own: what $form means", (c) => {
    const found = gloss(c.form, setUp(c));
    expect([found?.meaning ?? null, found?.word?.hangul ?? null]).toEqual([c.meaning, c.word]);
  });
});

describe("typed as it's read, for Translate", () => {
  it.each(about(cases.typed))("$learning for $own: $text", (c) => { expect(readRomanized(c.text, setUp(c))).toBe(c.is); });
});

describe("a duel between people who learn different languages", () => {
  const WORDS = duels.words as Record<string, string>;
  it.each(cases.duelPool)("picks from words that $learning have", (c) => {
    const pool = duelPool(c.learning).map((w) => w.hangul);
    expect(c.in.filter((w) => !pool.includes(w))).toEqual([]);
    expect(c.out.filter((w) => pool.includes(w))).toEqual([]);
  });
  it.each(about(cases.duelCards))("shows $word as $shown to someone who learns $learning and speaks $own", (c) => {
    setUp(c);
    const card = wordIn(builtInWord(`b-${c.word}`)!, c.learning, c.own);
    expect(card).toMatchObject({ id: `b-${c.word}`, hangul: c.shown, romanization: c.under, learning: c.learning });
    for (const a of c.right) expect(answerRight(a, card), a).toBe(true);
    for (const a of c.wrong) expect(answerRight(a, card), a).toBe(false);
  });
  it.each(asked)("has every word in the list of %s, with its sentences, and never the same one twice", (code) => {
    learn(code, OWN.find((o) => o !== code)!);
    const cards = Object.keys(WORDS).map((w) => wordIn(builtInWord(`b-${w}`)!, code, "x"));
    expect(cards.length).toBeGreaterThan(400);
    expect(cards.filter((w) => w.examples.length < 2 || w.learning !== code).map((w) => w.hangul)).toEqual([]);
    expect(new Set(cards.map((w) => w.hangul.toLowerCase())).size).toBe(cards.length);
  });
  it("has no word that's written the same in two languages, which would give the answer away", () => {
    expect(Object.entries(WORDS).filter(([, said]) => { const all = said.split("¦").map((w) => w.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")); return all.length !== 5 || new Set(all).size < 5; })).toEqual([]);
  });
  it("still says a word of a language that's no longer learned", () => {
    setLearned("ko", null, null); setLearnedWords(null);
    const go = builtInWord("b-가다")!;
    expect([saidIn(go, "it"), saidIn(go, "ko"), saidIn(go), wordIn(go, "ko", "en")]).toEqual(["andare", "가다", "가다", go]);
    expect(wordIn(go, "it", "en")).toMatchObject({ hangul: "andare", learning: "it", meanings: go.meanings });
    expect(wordIn(go, "it", "ko").meanings).toEqual(["가다"]);
  });
});

describe("a guide's notes in another language", () => {
  it.each(about(cases.shown))("$learning for $own, what stands out: $line", (c) => {
    setUp(c);
    expect(shownSpans(noteSpans(c.line), !c.own_notes).map((p) => [p.text, ...(p.form ? ["key", p.form] : [p.its ? "its" : p.kind === "bold" ? "strong" : "text"])])).toEqual(c.parts);
  });
  it.each(about(cases.notes))("$learning for $own: $line", (c) => {
    setUp(c);
    const found = learnedExamples(noteBlocks(c.line)[0].spans);
    expect(found?.map((e) => ({ lead: spansText(e.lead ?? []), text: spansText(e.korean), reading: e.romanization, meaning: spansText(e.english ?? []) })) ?? null).toEqual(c.examples);
  });
  it.each(about(cases.cellExamples))("$learning for $own, a cell's examples: $cell", (c) => {
    setUp(c);
    const found = learnedExamples(noteBlocks(`| ${c.cell} |\n|---|`)[0].rows![0][0], true);
    expect(found?.map((e) => ({ lead: spansText(e.lead ?? []), text: spansText(e.korean), reading: e.romanization, meaning: spansText(e.english ?? []) })) ?? null).toEqual(c.examples);
  });
  it.each(about(cases.cells))("$learning for $own, a cell: $cell", (c) => {
    setUp(c);
    const found = cellParts(noteSpans(c.cell));
    expect({ text: spansText(found.korean), reading: found.romanization, meaning: found.english }).toEqual({ text: c.text, reading: c.reading, meaning: c.meaning });
  });
  it.each(about(cases.tilesWithoutWho))("$learning, $placed for $item.answer", (c) => { setUp(c); expect(checkTiles(c.item as PracticeItem, c.placed)).toBe(c.expect); });
  it.each(about(cases.saidWithoutWho))("$learning, said $heard for $item.answers", (c) => { setUp(c); expect(checkSpoken(c.item as PracticeItem, c.heard)).toBe(c.expect); });
  it.each(about(cases.withoutReadings))("$learning for $own, romanization off: $text", (c) => { setUp(c); expect(withoutRomanizationText(c.text)).toBe(c.shown); });
});

if (asked.includes("ja")) it.each(cases.kana)("$kana in our letters", (c) => { expect(kanaLetters(c.kana)).toBe(c.letters); });

describe("answers in Korean, for someone who speaks it", () => {
  beforeAll(() => { learn(asked[0], "ko"); });
  for (const { word, cards } of cases.koreanAnswers) for (const { form, right, wrong } of cards) {
    it(`${word.id}, ${form}`, () => {
      for (const a of right) expect(answerRight(a, word as Word, form as CardForm), a).toBe(true);
      for (const a of wrong) expect(answerRight(a, word as Word, form as CardForm), a).toBe(false);
    });
  }
});

it("goes back to Korean", () => {
  learn(asked[0], "ko");
  expect([learnedHasReading(), builtInWords()[0].learning]).toEqual([learnedUnspaced(), asked[0]]);
  setLearned("ko", null, null); setLearnedWords(null);
  expect([learnedHasReading(), builtInWords()[0].hangul, piecesOf("가다").length]).toEqual([true, expect.stringMatching(HANGUL), expect.any(Number)]);
});
