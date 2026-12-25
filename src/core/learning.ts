import type { CustomWordRow, GuideSessionRow, GuideTaskRow, PracticeAttemptRow, SavedTranslationRow, StudyGuideRow, UserNoteRow } from "./models";
import type { WordProgress } from "./progress";

// Someone can learn several languages, one on screen at a time: they see the guides, words, answers, notes and saved
// translations of the one they're in. Study days aren't here, because the day streak, Days Studied and the 14-day chart
// count every language.

interface Learned {
  guides: StudyGuideRow[];
  sessions: GuideSessionRow[];
  tasks: GuideTaskRow[];
  practiceAttempts: PracticeAttemptRow[];
  customWords: CustomWordRow[];
  progress: WordProgress[];
  notes: UserNoteRow[];
  savedTranslations: SavedTranslationRow[];
}

/** A row without a language is from before there were several: Korean. */
const languageOf = (row: { learning?: string | null }) => row.learning ?? "ko";

/** The rows that match, or the same list when they all do, so what useMemo keeps isn't worked out again. */
function only<T>(rows: T[], matches: (row: T) => boolean): T[] {
  const kept = rows.filter(matches);
  return kept.length === rows.length ? rows : kept;
}

/** An account's data in one language. */
export function inLanguage<D extends Learned>(data: D, learning: string): D {
  const guideLanguages = new Map(data.guides.map((g) => [g.id, languageOf(g)]));
  const here = (row: { learning?: string | null }) => languageOf(row) === learning;
  /** What's in a guide is in the guide's language, whatever the row says: a phone app that doesn't know about languages
   *  saves its notes as Korean. */
  const inGuide = (row: { guide_id: string | null; learning?: string | null }) =>
    (guideLanguages.get(row.guide_id ?? "") ?? languageOf(row)) === learning;
  const sessions = only(data.sessions, inGuide);
  const shown = new Set(sessions.map((s) => s.id));
  return {
    ...data,
    guides: only(data.guides, here),
    sessions,
    tasks: only(data.tasks, inGuide),
    practiceAttempts: only(data.practiceAttempts, (a) => shown.has(a.session_id)),
    customWords: only(data.customWords, here),
    progress: only(data.progress, here),
    notes: only(data.notes, inGuide),
    savedTranslations: only(data.savedTranslations, inGuide),
  };
}
