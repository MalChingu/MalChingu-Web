import { describe, expect, it } from "vitest";
import { inLanguage } from "../learning";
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
