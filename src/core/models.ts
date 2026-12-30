// Data shapes shared with the Swift app and the Supabase tables.
import type { WordForms } from "./drills";
import type { PracticeSection } from "./practice";
import { msg } from "./text";

export type PartOfSpeech = "verb" | "adjective" | "noun" | "adverb" | "phrase";
export const PARTS_OF_SPEECH: PartOfSpeech[] = ["verb", "adjective", "noun", "adverb", "phrase"];

/** How hard a word is, and how far a learner has got: the same four steps. Built-in words take theirs from the
 *  National Institute of Korean Language's Basic Korean Dictionary grades (초급 split into Beginner and Upper
 *  Beginner, 중급 Intermediate, 고급 Advanced); Claude gives one for each word it adds to My Words. */
export type Level = "beginner" | "upperBeginner" | "intermediate" | "advanced";
export const LEVELS: Level[] = ["beginner", "upperBeginner", "intermediate", "advanced"];

export const posLabel: Record<PartOfSpeech, string> = {
  verb: msg("Verb"), adjective: msg("Adjective"), noun: msg("Noun"), adverb: msg("Adverb"), phrase: msg("Phrase"),
};
export const posPlural: Record<PartOfSpeech, string> = {
  verb: msg("Verbs"), adjective: msg("Adjectives"), noun: msg("Nouns"), adverb: msg("Adverbs"), phrase: msg("Phrases"),
};

export type DisplayMode = "korean" | "romanization" | "both";

/** `english` is the sentence in the learner's own language, whichever it is (the phone apps know it by this name). */
export interface Example {
  korean: string; romanization: string; english: string;
  /** Which of the sentence's words are the one it's an example of, by number, for the built-in words of a language other than Korean
   *  (core/learned.ts). */
  asked?: number[];
  /** The sentence word by word, each with what it means there in the learner's language: the small meanings under a hint. Claude gives
   *  them with a guide's words. */
  words?: [string, string][];
}
/** `future` is empty in Japanese, which has no future form. */
export interface Tenses { past: string; present: string; future: string }

/** What counts as a word's answer in a language other than English, by the card's form (core/learner.ts; English works its
 *  past and present out itself, englishForms.ts). In `past` and `present` the first is the one shown. `dictionary` has
 *  other ways to write the meanings, never shown: a Japanese meaning in kana. */
export interface MeaningForms { dictionary?: string[]; past?: string[]; present?: string[] }

export interface Word {
  /** Built-in words use "b-" + hangul, or "b-es:" + the word in another language; custom words use their row id (lowercase uuid). */
  id: string;
  hangul: string;
  romanization: string;
  /** Accepted answers in the learner's own language, most common first. */
  meanings: string[];
  forms?: MeaningForms | null;
  pos: PartOfSpeech;
  examples: Example[];
  tenses?: Tenses | null;
  /** How hard the word is. Every built-in word has one; My Words added before levels existed don't. */
  level?: Level | null;
  /** The language it's in, when that isn't Korean: its spelling (`hangul`) and example sentences then are in that one. */
  learning?: string;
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
  /** Set by the connector for a word it writes in a language other than English. */
  meaning_forms?: MeaningForms | null;
  level?: Level | null;
  /** The language it's a word of (core/learning.ts); missing is Korean. */
  learning?: string;
  /** The same for one word in every language it carried over to (Max). */
  shared_id?: string;
  /** "claude" (the connector), "manual", or "translated" from another language (Max). */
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
  /** The language it teaches (core/learning.ts); missing is Korean. */
  learning?: string;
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
  /** The day's words by spelling, looked up in the built-in words and My Words. */
  vocabulary?: string[];
  /** Pro: the script of the day's voice summary (its audio comes from the voice-summary function). */
  voice_summary?: string | null;
  /** The day's exercises with their answers, shown under "Practice"; may be missing or empty. */
  practice?: PracticeSection[];
  /** Forms the day's words can be practised in besides the ones Korimal makes itself (core/drills.ts); the connector saves them from 1.21.0 on. */
  word_forms?: WordForms[] | null;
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
  /** The language being learned when it was written (core/learning.ts). */
  learning?: string;
  created_at: string;
  updated_at: string;
}

export type NoteSection = "notes" | "practice" | "vocabulary" | "tasks";

/** A note's section from how it's stored: "check" (Check Yourself, from older app versions) is part of Practice now. */
export const noteSection = (stored: string | null): NoteSection | null =>
  stored === "check" ? "practice" : (stored as NoteSection | null);

/** A row of `saved_translations`: a translation kept from the Translate card. */
export interface SavedTranslationRow {
  id: string;
  source: string;
  /** "en" is the learner's own language, whichever it was then: `language` says which. */
  source_lang: "ko" | "en";
  translation: string;
  /** How the Japanese or Chinese in it is read. */
  reading?: string | null;
  language?: string;
  /** The language being learned when it was saved (core/learning.ts). */
  learning?: string;
  guide_id: string | null;
  day_number: number | null;
  created_at: string;
  updated_at: string;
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
