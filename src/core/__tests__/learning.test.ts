// Suites: max, languages
import { describe, expect, it } from "vitest";
import { changeWarning, deletedByChange, inLanguage, isTranslated, nextChange, otherLanguages } from "../learning";
import type { CustomWordRow, GuideSessionRow, GuideTaskRow, PracticeAttemptRow, SavedTranslationRow, StudyGuideRow, UserNoteRow } from "../models";
import type { WordProgress } from "../progress";

// Only on the website for now: the phone apps don't know about languages to learn yet.

/** Rows with just what the rule reads. */
const rows = <T>(...list: object[]) => list as unknown as T[];

const DATA = {
  guides: rows<StudyGuideRow>({ id: "old" }, { id: "korean", learning: "ko" }, { id: "spanish", learning: "es" }),
  sessions: rows<GuideSessionRow>({ id: "old-1", guide_id: "old" }, { id: "korean-1", guide_id: "korean" }, { id: "spanish-1", guide_id: "spanish" }),
  tasks: rows<GuideTaskRow>({ id: "t1", guide_id: "korean" }, { id: "t2", guide_id: "spanish" }),
  practiceAttempts: rows<PracticeAttemptRow>({ item_key: "1.1", session_id: "korean-1" }, { item_key: "1.2", session_id: "spanish-1" }),
  customWords: rows<CustomWordRow>({ id: "바다" }, { id: "playa", learning: "es" }),
  progress: rows<WordProgress>({ word_id: "b-가다" }, { word_id: "b-먹다", learning: "ko" }, { word_id: "playa", learning: "es" }),
  notes: rows<UserNoteRow>({ id: "n1", guide_id: null }, { id: "n2", guide_id: null, learning: "es" },
    // A phone app that doesn't know about languages saved this one in the Spanish guide as Korean.
    { id: "n3", guide_id: "spanish", learning: "ko" }, { id: "n4", guide_id: "korean" },
    // Its guide isn't here (a load that caught it being made): the note's own language counts.
    { id: "n5", guide_id: "unknown", learning: "es" }),
  savedTranslations: rows<SavedTranslationRow>({ id: "s1", guide_id: null }, { id: "s2", guide_id: null, learning: "es" }, { id: "s3", guide_id: "spanish" }),
  studyDays: [{ day: "2026-12-25" }],
};
const ids = (list: object[]) => list.map((row) => Object.values(row)[0]);

describe("one language on screen at a time", () => {
  it("shows Korean's, with everything saved before there were languages", () => {
    const korean = inLanguage(DATA, "ko");
    expect(ids(korean.guides)).toEqual(["old", "korean"]);
    expect(ids(korean.sessions)).toEqual(["old-1", "korean-1"]);
    expect(ids(korean.tasks)).toEqual(["t1"]);
    expect(ids(korean.practiceAttempts)).toEqual(["1.1"]);
    expect(ids(korean.customWords)).toEqual(["바다"]);
    expect(ids(korean.progress)).toEqual(["b-가다", "b-먹다"]);
    expect(ids(korean.notes)).toEqual(["n1", "n4"]);
    expect(ids(korean.savedTranslations)).toEqual(["s1"]);
  });

  it("shows another language's, with a guide's notes in the guide's language", () => {
    const spanish = inLanguage(DATA, "es");
    expect(ids(spanish.guides)).toEqual(["spanish"]);
    expect(ids(spanish.sessions)).toEqual(["spanish-1"]);
    expect(ids(spanish.tasks)).toEqual(["t2"]);
    expect(ids(spanish.practiceAttempts)).toEqual(["1.2"]);
    expect(ids(spanish.customWords)).toEqual(["playa"]);
    expect(ids(spanish.progress)).toEqual(["playa"]);
    expect(ids(spanish.notes)).toEqual(["n2", "n3", "n5"]);
    expect(ids(spanish.savedTranslations)).toEqual(["s2", "s3"]);
  });

  it("every row is in exactly one language", () => {
    const korean = inLanguage(DATA, "ko"), spanish = inLanguage(DATA, "es");
    for (const key of ["guides", "sessions", "tasks", "practiceAttempts", "customWords", "progress", "notes", "savedTranslations"] as const) {
      expect([...ids(korean[key]), ...ids(spanish[key])].sort(), key).toEqual(ids(DATA[key]).sort());
    }
  });

  it("keeps the days, which count every language", () => {
    expect(inLanguage(DATA, "es").studyDays).toBe(DATA.studyDays);
  });

  it("keeps the same lists when there's nothing to leave out", () => {
    const korean = inLanguage(DATA, "ko");
    const again = inLanguage(korean, "ko");
    expect(again.guides).toBe(korean.guides);
    expect(again.notes).toBe(korean.notes);
    expect(again.progress).toBe(korean.progress);
  });
});

describe("changing to another language", () => {
  const now = Date.parse("2026-12-25T12:00:00Z");

  it("is once in 30 days on Free and Pro, any time on Max", () => {
    expect(nextChange(null, false, now)).toBeNull();
    expect(nextChange(undefined, false, now)).toBeNull();
    expect(nextChange("2026-12-24T12:00:00Z", false, now)?.toISOString()).toBe("2027-01-23T12:00:00.000Z");
    expect(nextChange("2026-11-25T12:00:01Z", false, now)?.toISOString()).toBe("2026-12-25T12:00:01.000Z");
    expect(nextChange("2026-11-25T12:00:00Z", false, now)).toBeNull();
    expect(nextChange("2026-12-24T12:00:00Z", true, now)).toBeNull();
  });

  /** `guides` guides that list 바다 and 학교, and the words in My Words. */
  const korean = (guides: number, ...words: string[]) => ({
    guides: rows<StudyGuideRow>(...Array.from({ length: guides }, (_, i) => ({ id: `g${i}` }))),
    sessions: rows<GuideSessionRow>(...Array.from({ length: guides }, (_, i) => ({ id: `s${i}`, guide_id: `g${i}`, vocabulary: i ? null : ["바다", "학교"] }))),
    customWords: rows<CustomWordRow>(...words.map((hangul) => ({ id: hangul, hangul }))),
  });

  it("deletes guides and words on Free, words no guide lists on Pro, and nothing on Max", () => {
    const data = korean(2, "바다", "도서관", "챙기다");
    expect(deletedByChange(data, "free", false)).toEqual({ guides: 2, words: 3 });
    expect(deletedByChange(data, "pro", false)).toEqual({ guides: 0, words: 2 });
    expect(deletedByChange(data, "pro", true)).toEqual({ guides: 0, words: 0 });
  });

  it("says first what it deletes", () => {
    const says = (plan: "free" | "pro", guides: number, ...words: string[]) => changeWarning(korean(guides, ...words), plan, "Korean");
    expect(says("free", 2, "바다", "도서관")).toBe("Your 2 study guides and 2 words in My Words will be deleted. Your streak and stats stay. You can change again in 30 days.");
    expect(says("free", 1)).toBe("Your 1 study guide will be deleted. Your streak and stats stay. You can change again in 30 days.");
    expect(says("free", 0, "바다")).toBe("Your 1 word in My Words will be deleted. Your streak and stats stay. You can change again in 30 days.");
    expect(says("free", 0)).toBe("Your streak and stats stay. You can change again in 30 days.");
    expect(says("pro", 1, "바다", "도서관", "챙기다")).toBe("The 2 words you added to My Words will be deleted. Your Korean guides come back if you change back. You can change again in 30 days.");
    expect(says("pro", 0, "도서관")).toBe("The word you added to My Words will be deleted. You can change again in 30 days.");
    expect(says("pro", 1, "바다")).toBe("Your Korean guides come back if you change back. You can change again in 30 days.");
    expect(says("pro", 0)).toBe("You can change again in 30 days.");
  });
});

it("knows a word that carried over from another language", () => {
  const [korean, spanish, japanese, own, old] = rows<CustomWordRow>({ id: "1", shared_id: "a", learning: "ko", source: "claude" },
    { id: "2", shared_id: "a", learning: "es", source: "translated" }, { id: "3", shared_id: "a", learning: "ja", source: "translated" },
    { id: "4", shared_id: "b", learning: "es", source: "manual" }, { id: "5" });
  const all = [korean, spanish, japanese, own, old];
  expect(otherLanguages(korean, all)).toEqual({ any: true, from: null });
  expect(otherLanguages(spanish, all)).toEqual({ any: true, from: korean });
  // The word it came from was deleted.
  expect(otherLanguages(spanish, [spanish, japanese])).toEqual({ any: true, from: null });
  expect(otherLanguages(spanish, [spanish, own])).toEqual({ any: false, from: null });
  for (const word of [own, old]) expect(otherLanguages(word, all)).toEqual({ any: false, from: null });
  expect(all.filter(isTranslated)).toEqual([spanish, japanese]);
});
