// Suites: flashcards, guides
// What a guide day's Vocabulary can be practised for.
import { afterEach, describe, expect, it } from "vitest";
import { askedForm, drillForm, drillName, drillReading, taughtDrills, type Drill, type TaughtDay } from "../drills";
import { flashcardHint } from "../flashcardHint";
import { formRight } from "../koreanWords";
import { setLearned, type LearnedCode } from "../learned";
import type { Tenses } from "../models";
import { builtInWords } from "../wordBank";
import cases from "./drills.cases.json";

afterEach(() => { setLearned("ko", null, null); });
const NOTHING = { words: [], sentences: [], forms: {}, endings: "" };
const learning = (code: string) => { setLearned(code as LearnedCode, NOTHING, { words: [], sentences: [], glosses: [] } as never); };
const DRILLS: Drill[] = ["past", "future", "so", "and"];

describe("the forms a card asks for (shared cases)", () => {
  it.each(cases.forms)("$word ($learning)", (c) => {
    learning(c.learning);
    expect(DRILLS.map((d) => drillForm({ hangul: c.word, tenses: c.tenses as Tenses | null }, d))).toEqual([c.past, c.future, c.so, c.and]);
  });
  it.each(cases.taught as { learning: string; about: string; texts?: string[]; given?: TaughtDay["given"]; days?: Partial<TaughtDay>[]; expect: string[] }[])("$about ($learning)", (c) => {
    learning(c.learning);
    const words = cases.words[c.learning as "ko"], days = c.days ?? [{ texts: c.texts, given: c.given }];
    expect(taughtDrills(days.map((d) => ({ words, texts: [], ...d }))).map((d) => (typeof d === "object" ? d.name : d))).toEqual(c.expect);
  });
  it.each(cases.given)("$name of $word, which came with the guide", (c) => {
    learning(c.learning);
    const word = { hangul: c.word, romanization: c.under, learning: c.learning as LearnedCode, meanings: [], examples: [], tenses: null };
    const drill = { name: c.name, forms: [{ word: "other", form: "other" }, { word: c.word, form: c.form, ...("reading" in c ? { reading: c.reading } : {}) }] };
    expect([drillName(drill), drillForm(word, drill), askedForm(drill)]).toEqual([c.name, c.form, c.asked]);
    expect(flashcardHint(word, c.word, drill)).toEqual(c.hint ? { kind: "start", text: c.hint } : null);
    const right = (given: string) => formRight(given, c.form, word, drillReading(word, drill));
    expect([...c.right, ...c.wrong].map(right)).toEqual([...c.right.map(() => true), ...c.wrong.map(() => false)]);
  });
});

it("every built-in verb and adjective has all four, and -서 follows its past form", () => {
  const verbs = builtInWords().filter((w) => w.tenses);
  expect(verbs.length).toBeGreaterThan(400);
  expect(verbs.filter((w) => DRILLS.some((d) => !drillForm(w, d))).map((w) => w.hangul)).toEqual([]);
  // 갔어요 is 가 + ㅆ어요, and 가서 has the same 가.
  const stem = (form: string, end: number) => { const last = form.at(end - 1)!.charCodeAt(0) - 0xac00; return form.slice(0, end - 1) + String.fromCharCode(0xac00 + last - (last % 28)); };
  expect(verbs.filter((w) => stem(w.tenses!.past, -2) !== drillForm(w, "so")!.slice(0, -1)).map((w) => `${w.hangul}: ${drillForm(w, "so")}`)).toEqual([]);
});

it("the hint is how the form starts, and -고 has none, as it's always the word itself", () => {
  const come = { hangul: "오다", meanings: ["to come"], examples: [{ korean: "친구가 와요.", romanization: "chinguga wayo.", english: "A friend is coming." }], tenses: { past: "왔어요", present: "와요", future: "올 거예요" } };
  expect(DRILLS.map((d) => flashcardHint(come, "오다", d))).toEqual([{ kind: "start", text: "왔" }, { kind: "start", text: "올" }, { kind: "start", text: "와" }, null]);
});
