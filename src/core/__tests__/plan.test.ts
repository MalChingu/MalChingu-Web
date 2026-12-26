// Suites: free, pro, guides, words
// What each plan allows.
import { describe, expect, it } from "vitest";
import { maxGuideDays, planLimit, wordLimit, type Plan } from "../plan";
import planCases from "./plan.cases.json";

describe("guide limit (shared cases)", () => {
  it.each(planCases.cases)("$plan with $guides guides", (c) => {
    const { plan, guides, ...expected } = c;
    expect(planLimit(plan as Plan | null, guides)).toEqual(expected);
  });
  it.each(planCases.guideDays)("longest guide for $plan", (c) => { expect(maxGuideDays(c.plan as Plan | null)).toBe(c.expect); });
  it.each(planCases.words)("$plan with $words words", (c) => {
    const { plan, words, ...expected } = c;
    expect(wordLimit(plan as Plan | null, words)).toEqual(expected);
  });
});
