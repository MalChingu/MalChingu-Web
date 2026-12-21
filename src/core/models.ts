// Data shapes shared with the Swift app and the Supabase tables.
import type { PracticeSection } from "./practice";

export type PartOfSpeech = "verb" | "adjective" | "noun" | "adverb" | "phrase";
export const PARTS_OF_SPEECH: PartOfSpeech[] = ["verb", "adjective", "noun", "adverb", "phrase"];

/** How hard a word is, and how far a learner has got: the same four steps. Built-in words take theirs from the
 *  National Institute of Korean Language's Basic Korean Dictionary grades (초급 split into Beginner and Upper
 *  Beginner, 중급 Intermediate, 고급 Advanced); Claude gives one for each word it adds to My Words. */
export type Level = "beginner" | "upperBeginner" | "intermediate" | "advanced";
export const LEVELS: Level[] = ["beginner", "upperBeginner", "intermediate", "advanced"];

export const posLabel: Record<PartOfSpeech, string> = {
  verb: "Verb", adjective: "Adjective", noun: "Noun", adverb: "Adverb", phrase: "Phrase",
};
export const posPlural = (pos: PartOfSpeech) => posLabel[pos] + "s";

export type DisplayMode = "korean" | "romanization" | "both";
export const displayLabel: Record<DisplayMode, string> = { korean: "Korean", romanization: "Romanization", both: "Both" };

export interface Example { korean: string; romanization: string; english: string }
export interface Tenses { past: string; present: string; future: string }

export interface Word {
  /** Built-in words use "b-" + hangul; custom words use their row id (lowercase uuid). */
  id: string;
  hangul: string;
  romanization: string;
  /** Accepted English answers, most common first. */
  meanings: string[];
  pos: PartOfSpeech;
  examples: Example[];
  tenses?: Tenses | null;
  /** How hard the word is. Every built-in word has one; My Words added before levels existed don't. */
  level?: Level | null;
}

/** A row of `custom_words`. */
export interface CustomWordRow {
  id: string;
  user_id?: string;
  hangul: string;
  romanization: string;
  meanings: string[];
  pos: PartOfSpeech;
  examples: Example[];
  tenses: Tenses | null;
  level?: Level | null;
  source: string;
  guide_id: string | null;
  day_number: number | null;
  created_at: string;
  updated_at: string;
}

export interface StudyGuideRow {
  id: string;
  title: string;
  overview: string;
  start_date: string;
  total_days: number;
  source_summary: string;
  /** The tutor's name for lesson days ("Lesson with Jihoo"), set by the connector; missing or null without one. */
  tutor?: string | null;
  /** The learner's switch in Edit Guide; false hides romanization in the guide's notes and Practice. Missing = true. */
  show_romanization?: boolean;
  created_at: string;
  updated_at: string;
}

/** What kind of day a guide day is; null or missing is an ordinary study day. */
export type DayType = "study" | "homework" | "lesson" | "review";

export interface GuideSessionRow {
  id: string;
  guide_id: string;
  day_number: number;
  title: string;
  goals: string[];
  grammar_notes: string;
  /** "Check Yourself" questions; missing on rows saved before it existed. */
  self_check?: CheckItem[];
  /** The day's words by spelling, looked up in the built-in words and My Words. */
  vocabulary?: string[];
  /** Pro: the script of the day's voice summary (its audio comes from the voice-summary function). */
  voice_summary?: string | null;
  /** Exercises with an answer key, shown under "Practice"; missing or empty on most days. */
  practice?: PracticeSection[];
  /** 2 on days the connector saved from version 1.15.0 on; null on older days, which keep the older note layout. */
  notes_format?: number | null;
  /** Homework, lesson and review days get a tag; a lesson day a "Lesson with {tutor}" card. */
  day_type?: DayType | null;
  /** About how long the day takes, in minutes. */
  minutes?: number | null;
  updated_at: string;
}

/** A row of `practice_attempts`: the learner's latest attempt at one Practice item of a guide day. */
export interface PracticeAttemptRow {
  user_id?: string;
  session_id: string;
  /** "2.5": section 2's fifth item (`practiceKey`). */
  item_key: string;
  answer: string;
  correct: boolean | null;
  tries: number;
  updated_at: string;
}

/** A row of `user_notes`: the learner's own note, optionally tagged with a guide, a day and a section. */
export interface UserNoteRow {
  id: string;
  guide_id: string | null;
  day_number: number | null;
  section: NoteSection | null;
  body: string;
  created_at: string;
  updated_at: string;
}

export type NoteSection = "notes" | "practice" | "check" | "vocabulary" | "tasks";

/** A row of `saved_translations`: a translation kept from the Translate card. */
export interface SavedTranslationRow {
  id: string;
  source: string;
  source_lang: "ko" | "en";
  translation: string;
  guide_id: string | null;
  day_number: number | null;
  created_at: string;
  updated_at: string;
}

export interface CheckItem {
  question: string;
  answer: string;
  /** A believable wrong answer for the multiple choice (written by Claude; older guides have none). */
  wrong?: string;
}

export interface GuideTaskRow {
  id: string;
  session_id: string;
  guide_id: string;
  position: number;
  text: string;
  done: boolean;
  updated_at: string;
}
