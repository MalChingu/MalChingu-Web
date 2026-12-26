import { withoutAccents } from "./learner";
import type { CustomWordRow, MeaningForms, Word } from "./models";
import raw from "./words.json";

/** The 1,000 built-in words (each with its level) in English, identical to the Swift and Android apps' words.json. What
 *  a learner sees is builtInWords(), in their own language. */
export const BUILT_IN: Word[] = raw as Word[];

/** A built-in word in another language: core/languages/<code>.words.json has one for each, by its Korean. */
export interface WordText {
  meanings: string[];
  forms?: MeaningForms;
  /** The example sentences, in the order of words.json. */
  examples: string[];
}

const bank = (all: Word[]) => ({ all, byID: new Map(all.map((w) => [w.id, w])), byHangul: new Map(all.map((w) => [w.hangul, w])) });
let shown = bank(BUILT_IN);

/** Shows the built-in words in a language from now on; null is English. Their ids stay, so progress and streaks do too. */
export function setWordTexts(texts: Record<string, WordText> | null): void {
  shown = bank(!texts ? BUILT_IN : BUILT_IN.map((w) => {
    const own = texts[w.hangul];
    return own ? { ...w, meanings: own.meanings, forms: own.forms,
      examples: w.examples.map((e, i) => ({ ...e, english: own.examples[i] ?? e.english })) } : w;
  }));
}

/** The built-in words in English, by their Korean, as the other languages' files have them. */
export const englishTexts = (): Record<string, WordText> =>
  Object.fromEntries(BUILT_IN.map((w) => [w.hangul, { meanings: w.meanings, examples: w.examples.map((e) => e.english) }]));

/** The built-in words in the learner's language. */
export const builtInWords = () => shown.all;
export const builtInWord = (id: string) => shown.byID.get(id) ?? null;

export const customToWord = (row: CustomWordRow): Word => ({
  id: row.id.toLowerCase(), hangul: row.hangul, romanization: row.romanization, meanings: row.meanings,
  pos: row.pos, examples: row.examples ?? [], tenses: row.tenses, level: row.level ?? null,
  ...(row.meaning_forms ? { forms: row.meaning_forms } : {}), ...(row.learning && row.learning !== "ko" ? { learning: row.learning } : {}),
});

/** The learner's own words, oldest first. */
export function activeCustomWords(rows: CustomWordRow[]): Word[] {
  return [...rows]
    .sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at))
    .map(customToWord);
}

/** Why a spelling can't be added to My Words: it's built in, or already saved. Null when it's new. */
export function duplicateOf(hangul: string, mine: { hangul: string }[]): "builtIn" | "mine" | null {
  const h = hangul.trim();
  if (shown.byHangul.has(h)) return "builtIn";
  return mine.some((w) => w.hangul.trim() === h) ? "mine" : null;
}

/** A guide day's words: each spelling looked up in My Words first (the guide may have added it), then the
 *  built-in words. Spellings found in neither are skipped; each spelling appears once. */
export function guideDayWords(spellings: string[], mine: Word[]): Word[] {
  const own = new Map(mine.map((w) => [w.hangul, w]));
  const seen = new Set<string>();
  const out: Word[] = [];
  for (const raw of spellings) {
    const h = raw.trim();
    if (seen.has(h)) continue;
    seen.add(h);
    const word = own.get(h) ?? shown.byHangul.get(h);
    if (word) out.push(word);
  }
  return out;
}

const folded = (s: string) => withoutAccents(s.toLowerCase()).replace(/[\s\-'’.]/g, "");

/** The My Words search: the Hangul, the romanization (spaces and hyphens ignored) or any meaning contains the query. */
export function matchesSearch(word: Pick<Word, "hangul" | "romanization" | "meanings" | "forms">, query: string): boolean {
  const q = folded(query);
  if (!q) return true;
  return [word.hangul, word.romanization, ...word.meanings, ...(word.forms?.dictionary ?? [])].some((s) => folded(s).includes(q));
}
