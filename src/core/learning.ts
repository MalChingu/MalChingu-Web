import type { CustomWordRow, GuideSessionRow, GuideTaskRow, PracticeAttemptRow, SavedTranslationRow, StudyGuideRow, UserNoteRow } from "./models";
import type { Plan } from "./plan";
import type { WordProgress } from "./progress";
import { sentences, t, tn } from "./text";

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

// ---------------------------------------------------------------- changing to another

/** When someone on Free or Pro can change again: 30 days after their last change. Null when they can now, as on Max. The
 *  database holds them to it (private.limit_learning_change). */
export function nextChange(changedAt: string | null | undefined, max: boolean, now = Date.now()): Date | null {
  const next = changedAt && !max ? new Date(Date.parse(changedAt) + 30 * 86_400_000) : null;
  return next && next.getTime() > now ? next : null;
}

type Kept = Pick<Learned, "guides" | "sessions" | "customWords">;

/** What changing deletes of the language they're in (`data` is inLanguage's): on Free its guides and words, on Pro the words
 *  that none of its guides list, on Max nothing. The database deletes them (private.leave_language). */
export function deletedByChange({ guides, sessions, customWords }: Kept, plan: Plan, max: boolean): { guides: number; words: number } {
  if (max) return { guides: 0, words: 0 };
  if (plan === "free") return { guides: guides.length, words: customWords.length };
  const listed = new Set(sessions.flatMap((s) => s.vocabulary ?? []));
  return { guides: 0, words: customWords.filter((w) => !listed.has(w.hangul)).length };
}

/** What someone on Free or Pro is told before they change. `from` is the name of the language they're in. */
export function changeWarning(data: Kept, plan: Plan, from: string): string {
  const lost = deletedByChange(data, plan, false);
  const guides = tn(lost.guides, "{n} study guide", "{n} study guides"), words = tn(lost.words, "{n} word", "{n} words");
  const again = t("You can change again in 30 days.");
  if (plan === "pro") {
    return sentences(lost.words > 0 && tn(lost.words, "The word you added to My Words will be deleted.", "The {n} words you added to My Words will be deleted."),
      data.guides.length > 0 && t("Your {language} guides come back if you change back.", { language: from }), again);
  }
  return sentences(lost.guides && lost.words ? t("Your {guides} and {words} in My Words will be deleted.", { guides, words })
    : lost.guides ? t("Your {guides} will be deleted.", { guides }) : lost.words > 0 && t("Your {words} in My Words will be deleted.", { words }),
  t("Your streak and stats stay."), again);
}

// ---------------------------------------------------------------- the same word in several languages

/** On Max, My Words carry over into the languages someone learns: the same word has the same `shared_id` in each. Whether a
 *  word is in others too, and which one it was translated from, if that's still there. `all`: every language's words. */
export function otherLanguages(word: CustomWordRow, all: CustomWordRow[]): { any: boolean; from: CustomWordRow | null } {
  const others = word.shared_id ? all.filter((w) => w.shared_id === word.shared_id && w.id !== word.id) : [];
  return { any: others.length > 0, from: (isTranslated(word) && others.find((w) => !isTranslated(w))) || null };
}

/** Whether Korimal translated the word from another of their languages. */
export const isTranslated = (word: CustomWordRow): boolean => word.source === "translated";
