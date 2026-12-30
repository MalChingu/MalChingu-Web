// Suites: guides
// A wrong answer in Practice says why.
import { describe, expect, it } from "vitest";
import { practiceMode, type PracticeItem } from "../practice";
import { whyWrong } from "../practiceWhy";
import { builtInWords } from "../wordBank";
import cases from "./practiceWhy.cases.json";

describe("why an answer is wrong (shared cases)", () => {
  it.each(cases.cases as { item: PracticeItem; picked: string; expect: unknown }[])("$picked, not $item.answer", (c) => {
    expect(whyWrong({ mode: "choice", ...c.item }, c.picked, builtInWords())).toEqual(c.expect);
  });
  it("only ever looks at exercises with one right answer", () => {
    expect(cases.cases.every((c) => ["choice", "tiles"].includes(practiceMode({ mode: "choice", ...c.item } as PracticeItem)))).toBe(true);
  });
});
