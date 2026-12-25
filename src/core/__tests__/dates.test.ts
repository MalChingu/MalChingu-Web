// Suites: dates, today, guides, stats
// Days are counted by the calendar on someone's wall, wherever they are. Three years of them, in time zones that make it hard: the
// clocks change at 2:00 (New York, Rome), by half an hour (Lord Howe) or at midnight itself (Santiago, Cairo), and the first and the
// last places on Earth to start a day.
import { afterEach, describe, expect, it } from "vitest";
import { guideDate, guideDayNumber } from "../../pages/guideDates";
import type { StudyGuideRow } from "../models";
import { dailyStreak, longestDayStreak } from "../progress";
import { addDays, dayString, wordOfDay } from "../wordOfDay";
import { BUILT_IN } from "../wordBank";

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env, here = env.TZ;
const PLACES = ["UTC", "America/New_York", "Europe/Rome", "Asia/Seoul", "Australia/Lord_Howe", "America/Santiago", "Africa/Cairo", "America/St_Johns", "Asia/Kolkata",
  "Asia/Kathmandu", "Pacific/Kiritimati", "Pacific/Pago_Pago"];
afterEach(() => { if (here === undefined) delete env.TZ; else env.TZ = here; });

/** The calendar itself, without a time zone: 2026-01-01 to 2028-12-31. */
const CALENDAR = Array.from({ length: 1096 }, (_, i) => new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10));
const guide = (start_date: string, total_days: number) => ({ start_date, total_days }) as StudyGuideRow;

describe("the calendar", () => {
  it.each(PLACES)("in %s: no day is skipped or comes twice", (place) => {
    env.TZ = place;
    const wrong: string[] = [];
    for (let i = 0; i + 1 < CALENDAR.length; i++) {
      if (addDays(CALENDAR[i], 1) !== CALENDAR[i + 1]) wrong.push(`the day after ${CALENDAR[i]} is ${addDays(CALENDAR[i], 1)}`);
      if (addDays(CALENDAR[i + 1], -1) !== CALENDAR[i]) wrong.push(`the day before ${CALENDAR[i + 1]} is ${addDays(CALENDAR[i + 1], -1)}`);
      // Each moment of the day is that day's, its first and last included.
      const [y, m, d] = CALENDAR[i].split("-").map(Number);
      for (const at of [new Date(y, m - 1, d, 0, 0, 0), new Date(y, m - 1, d, 3, 30), new Date(y, m - 1, d, 23, 59, 59)]) {
        if (dayString(at) !== CALENDAR[i]) wrong.push(`${at.toISOString()} is ${dayString(at)}, not ${CALENDAR[i]}`);
      }
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it.each(PLACES)("in %s: a guide's days are the calendar's", (place) => {
    env.TZ = place;
    const wrong: string[] = [];
    for (let i = 0; i + 14 < CALENDAR.length; i++) {
      const it = guide(CALENDAR[i], 14);
      for (const n of [1, 2, 8, 14]) {
        if (guideDayNumber(it, CALENDAR[i + n - 1]) !== n) wrong.push(`${CALENDAR[i + n - 1]} is day ${guideDayNumber(it, CALENDAR[i + n - 1])} of a guide from ${CALENDAR[i]}, not ${n}`);
        if (guideDate(it, n) !== CALENDAR[i + n - 1]) wrong.push(`day ${n} from ${CALENDAR[i]} is ${guideDate(it, n)}`);
      }
      if (guideDayNumber(it, CALENDAR[i + 14]) !== null) wrong.push(`a guide from ${CALENDAR[i]} doesn't end`);
    }
    expect(wrong.slice(0, 5)).toEqual([]);
  });

  it.each(PLACES)("in %s: a streak goes on through every day", (place) => {
    env.TZ = place;
    const last = CALENDAR[CALENDAR.length - 1];
    expect([dailyStreak(new Set(CALENDAR), last), longestDayStreak(new Set(CALENDAR))]).toEqual([CALENDAR.length, CALENDAR.length]);
    // A day without a right answer ends it, whichever day it is.
    for (const missing of ["2026-03-08", "2026-12-31", "2027-01-01", "2028-02-29", "2026-09-06"]) {
      const from = CALENDAR.indexOf(missing);
      expect(dailyStreak(new Set(CALENDAR.filter((day) => day !== missing)), last), missing).toBe(CALENDAR.length - from - 1);
    }
  });

  it("(these places really are elsewhere)", () => {
    env.TZ = "Asia/Seoul";
    expect(new Date(2026, 6, 1).getTimezoneOffset()).toBe(-540);
  });

  it("the word of the day is the same everywhere, for the same date", () => {
    const words = PLACES.map((place) => { env.TZ = place; return CALENDAR.slice(0, 400).map((day) => wordOfDay(day, BUILT_IN)?.id).join(); });
    expect(new Set(words).size).toBe(1);
  });
});
