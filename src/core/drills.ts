// What a guide day's Vocabulary can be practised for: what the words mean, or one of their forms, each from the day the guide has got to it.
// Korimal makes the past and the future itself, and in Korean -서 (so) and -고 (and). Any other form comes with the guide, written by Claude for
// the day's words: -지만 (but), the imperfect, the て form. The same rules as Shared/Drills.swift and Android's core/Drills.kt; the three share
// drills.cases.json.

import { learnedCode, learnedHasReading } from "./learned";
import type { Word } from "./models";
import { msg, t } from "./text";

/** A form that came with a guide (guide_sessions.word_forms): what it's called ("-지만 (but)"), and each word's. `reading` is for Chinese,
 *  whose forms can't be read from the word's own line. */
export interface WordForms { name: string; forms: { word: string; form: string; reading?: string }[] }
/** Which form a card asks for: 갔어요, 갈 거예요, 가서 or 가고 for 가다, or one that came with the guide. */
export type Drill = OwnDrill | WordForms;
type OwnDrill = "past" | "future" | "so" | "and";
/** What a round asks for: what the word on the card means, or one of its forms. */
export type PracticeMode = "meaning" | Drill;

const OWN: OwnDrill[] = ["past", "future", "so", "and"];
const NAMES: Record<OwnDrill, string> = { past: msg("Past Form"), future: msg("Future Form"), so: msg("-서 (so)"), and: msg("-고 (and)") };
/** What it's called, on the buttons of a guide's Vocabulary. */
export const drillName = (drill: Drill): string => (typeof drill === "object" ? drill.name : t(NAMES[drill]));

/** What a card that asks for a form says. Spanish and Italian verbs say who did it: the form is the one for "I". */
export function askedForm(drill: Drill): string {
  const name = drillName(drill), past = drill === "past", I = { es: "yo", it: "io" }[learnedCode() as string];
  if (!past && drill !== "future") return /^[-~～〜]/.test(name) ? t("With {ending}", { ending: name }) : name;
  if (I) return past ? t("Past form with “{word}”", { word: I }) : t("Future form with “{word}”", { word: I });
  return learnedHasReading() ? (past ? t("Past form (polite)") : t("Future form (polite)")) : past ? t("Past form") : t("Future form");
}

/** The form of a word that a card asks for; null when it has none, like the past of a noun. */
export function drillForm(word: Pick<Word, "hangul" | "tenses">, drill: Drill): string | null {
  const { hangul, tenses } = word;
  if (typeof drill === "object") return drill.forms.find((f) => f.word === hangul)?.form || null;
  if (drill === "past" || drill === "future") return tenses?.[drill] || null;
  if (learnedCode() !== "ko" || !tenses || !hangul.endsWith("다")) return null;
  if (drill === "and") return `${hangul.slice(0, -1)}고`;
  // As the present form, with -서 for its -요: 가요 → 가서, 추워요 → 추워서. 계시다 (계세요) is 계셔서, and 아니다 (아니에요) goes its own way.
  if (/세요$/.test(tenses.present) && hangul.endsWith("시다")) return `${hangul.slice(0, -2)}셔서`;
  return /요$/.test(tenses.present) && !/[에예]요$/.test(tenses.present) ? `${tenses.present.slice(0, -1)}서` : null;
}

/** How a form that came with the guide is read, when the guide says so. */
export const drillReading = (word: Pick<Word, "hangul">, drill: Drill): string | undefined =>
  (typeof drill === "object" ? drill.forms.find((f) => f.word === word.hangul)?.reading || undefined : undefined);

/** A day of a guide: what it says (its title as a heading, its notes, exercises and tasks), its words, and the forms that came with it. */
export interface TaughtDay { texts: string[]; words: Pick<Word, "hangul" | "tenses">[]; given?: WordForms[] | null }

/** How the notes write an ending they teach. 가서 or 가고 in a sentence isn't that yet: 만나서 반가워요 comes on the first day. */
const ENDINGS: Partial<Record<OwnDrill, RegExp>> = {
  future: /(?<![가-힣])(?:[(（]으[)）]|으)?[ㄹ을](?:\s*\/\s*[ㄹ을])?\s*거[예에]요/,
  so: /[-~～]\s*(?:[(（]?[아어여](?:\s*\/\s*[아어여])*[)）]?)?서(?![가-힣])|[아어]서\s*[/·,]\s*[아어]서|해서\s*[/·,]\s*[아어]서/,
  // -고 싶어요 (want to) and -고 있어요 (is doing) say something else.
  and: /[-~～]\s*고(?![가-힣])(?!\s*(?:싶|있|나서|말|계))/,
};
const TITLES: Partial<Record<OwnDrill, RegExp>> = {
  past: /^#+ .*(?:\bpast\b|\bpasad|\bpassat|pret[eé]rit|過去|过去|과거)/im, future: /^#+ .*(?:\bfutur|将来|未来|미래)/im,
};
/** Something in the past: a syllable that ends in ㅆ (갔어요, 먹었어요, 했습니다), but for 있다 (there is) and 겠 (will); ました in Japanese. */
const saysPast = (text: string): boolean => (learnedCode() === "ko"
  ? Array.from(text).some((c) => c >= "가" && c <= "힣" && (c.charCodeAt(0) - 0xac00) % 28 === 20 && c !== "있" && c !== "겠")
  : learnedCode() === "ja" && /ました|でした|かった/.test(text));

/** The forms that the last of these days can be practised in, by what it and the days before it say: `days` starts with the guide's first. The
 *  past and the future once they're used, named or in a heading, -서 and -고 once they're taught, and what came with that day. */
export function taughtDrills(days: TaughtDay[]): Drill[] {
  const day = days[days.length - 1];
  if (!day) return [];
  const text = days.flatMap((d) => d.texts).join("\n").replace(/\*\*|<\/?u>/g, ""), small = text.toLowerCase();
  const given = (day.given ?? []).filter((g) => g?.name && Array.isArray(g.forms) && day.words.some((w) => drillForm(w, g)));
  /** One that came with the day but that Korimal makes itself: all its forms are the same. */
  const own = (g: WordForms) => OWN.find((drill) => day.words.every((w) => !drillForm(w, g) || drillForm(w, g) === drillForm(w, drill)));
  const taught = (drill: OwnDrill) => TITLES[drill]?.test(text) || small.includes(t(NAMES[drill]).toLowerCase()) || given.some((g) => own(g) === drill)
    || (drill === "past" && saysPast(text)) || (learnedCode() === "ko" ? ENDINGS[drill]?.test(text)
      : (drill === "past" || drill === "future") && days.some((d) => d.words.some((w) => w.tenses?.[drill] && small.includes(w.tenses[drill].toLowerCase()))));
  return [...OWN.filter((drill) => taught(drill) && day.words.some((w) => drillForm(w, drill))), ...given.filter((g) => !own(g))];
}
