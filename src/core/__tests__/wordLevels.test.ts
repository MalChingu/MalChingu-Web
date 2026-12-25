// Suites: today, words, flashcards
// Words by level.
import { describe, expect, it } from "vitest";
import { LEVELS } from "../models";
import type { Level } from "../progress";
import { BUILT_IN } from "../wordBank";
import { levelPool, wordOfTheDay } from "../wordOfDay";
import levelCases from "./wordLevel.cases.json";

describe("word levels (shared cases)", () => {
  it("every built-in word has a level, with these counts", () => {
    expect(BUILT_IN.every((w) => w.level && LEVELS.includes(w.level))).toBe(true);
    expect(Object.fromEntries(LEVELS.map((l) => [l, BUILT_IN.filter((w) => w.level === l).length]))).toEqual(levelCases.counts);
  });
  it("a level's pool is its words, plus the level directly below when it has fewer than a year's worth", () => {
    for (const level of levelCases.levels as Level[]) {
      const pool = levelPool(BUILT_IN, level);
      expect(pool.length, level).toBe(levelCases.pools[level]);
      const i = LEVELS.indexOf(level);
      const allowed = levelCases.counts[level] >= levelCases.poolMin || i === 0 ? [level] : [level, LEVELS[i - 1]];
      expect(pool.every((w) => allowed.includes(w.level!)), level).toBe(true);
    }
  });
  it.each(levelCases.days)("word of the day by level on $day", (c) => {
    for (const level of levelCases.levels as Level[]) {
      expect(wordOfTheDay(c.day, BUILT_IN, level)?.id, level).toBe((c as Record<string, string>)[level]);
    }
  });
  it.each(levelCases.pinned)("$note", (c) => {
    expect(wordOfTheDay(c.day, BUILT_IN, c.level as Level, c.saved)?.id).toBe(c.expect);
  });
});
