// English in hints, by level. A hint is one of the word's example sentences; for learners who need it, each word of
// the sentence shows its English underneath, except the word being asked about (in any of its forms). Fewer hints
// get English as the level rises: the later hints, opened when you're stuck, keep it longest. The English sentence
// itself still only appears once you've answered. The same rules as Shared/Hints.swift and Android core/Hints.kt;
// the three share hints.cases.json and hintWords.json.
//
// A word's English comes from, in order: a future across two words (만날 거예요 → "meet" "will"), the hint lexicon
// (hintWords.json: everyday words and forms the sentences use that aren't study words, like 그 "that" or 더 "more"),
// then the notes' gloss rules over the learner's words and the lexicon (so 봄에는 is 봄 "spring" + 에는).
// A sentence Claude wrote for a guide's word comes with what each of its words means there (Example.words). An older one, or one whose
// words don't match, is worked out: the lexicon's words, the gloss rules, and what any other form comes from (koreanForms.ts).

import { cleanForm, GLOSS, gloss } from "./gloss";
import lexicon from "./hintWords.json";
import { endingSays, koreanForm, koreanNumber, verbOf, wordsFor } from "./koreanForms";
import { formInSentence } from "./koreanWords";
import { askedPieces, askedSpans, learnedCode, pieceMeaning, piecesToShow } from "./learned";
import { meaningIn, meantIn, onlyMeant } from "./meaningIn";
import type { Example, Tenses, Word } from "./models";
import type { Level } from "./progress";
import { romanize } from "./romanizer";
import { blanksOf, t, textLanguage } from "./text";

/** What the hints know besides the study words, each with its English (hintWords.json):
 *  - a word: "거기": ["there"]. A verb also has what it is (v, or a for an adjective) and its past, present and future forms: ["to
 *    attend", "", "v 다녔어요 다녀요 다닐"]; those of 하다 verbs are worked out.
 *  - a form as it's meant in a built-in sentence, with the word it's a form of, so a form of the word being asked about stays hidden.
 *  - a noun and the verb it changes: "모자 쓰다" is "to wear". "-도 되다" is 되다 behind a verb with that ending (먹어도 돼요), and "-어 보다"
 *    behind one without (먹어 봤어요).
 *  - a word before one that starts a certain way: "일 층" is "one" in "일 층에". "#시" counts, behind a number: 3시에.
 *  A key with its punctuation ("네," yes) is tried before the bare form ("네" four). */
export const HINT_LEXICON: Record<string, string[]> = lexicon;

/** Its words, for the rules about particles and endings. */
const asWords = (words: [string, string[]][]): Word[] => words.map(([hangul, [meaning, , verb]]) => {
  const [kind, past, present, future] = verb?.split(" ") ?? [], stem = hangul.slice(0, -2);
  const tenses = !kind ? null : past ? { past, present, future: `${future} 거예요` } : { past: `${stem}했어요`, present: `${stem}해요`, future: `${stem}할 거예요` };
  return { id: `h-${hangul}`, hangul, romanization: "", meanings: [meaning], pos: kind === "v" ? "verb" : kind ? "adjective" : "noun", examples: [], tenses };
});
function read(words: Record<string, string[]>) {
  const all = Object.entries(words), pairs = new Map<string, { other: string; meaning: string }[]>();
  for (const [key, [meaning]] of all) if (key.includes(" ")) { const [one, other] = key.split(" "); pairs.set(one, [...(pairs.get(one) ?? []), { other, meaning }]); }
  // What a form means in one built-in sentence may be wrong in a sentence of a guide: there only the words count. "(books)" only counts things.
  return { lexicon: words, pairs, general: asWords(all.filter(([key, [, of]]) => !/[ #]/.test(key) && !of && !HINT_LEXICON[key][0].startsWith("("))) };
}

let shown = read(HINT_LEXICON);

/** Shows the lexicon in a language from now on: each form's meaning by its Korean (core/languages/<code>.words.json);
 *  null is English. */
export function setHintTexts(texts: Record<string, string> | null): void {
  shown = read(!texts ? HINT_LEXICON
    : Object.fromEntries(Object.entries(HINT_LEXICON).map(([form, [english, ...of]]) => [form, [texts[form] ?? english, ...of]])));
}

/** "to meet" → "meet", "to be busy" → "busy". */
const plainVerb = (meaning: string) => meaning.replace(/^to (be )?/, "");

/** How many of a word's hints (counted from the last) show English at each level. */
const ENGLISH_HINTS: Record<Level, number> = { beginner: 3, upperBeginner: 2, intermediate: 1, advanced: 0 };

/** Whether hint `index` (from 0) of `slots` shows English: Beginner all 3, Upper Beginner hints 2–3, Intermediate
 *  hint 3, Advanced none. A flashcard's single hint (`slots` 1) shows it up to Intermediate. */
export function hintHasEnglish(level: Level, index: number, slots: number): boolean {
  return index >= slots - ENGLISH_HINTS[level];
}

export interface HintWord {
  text: string;
  /** Null for the word being asked about, and for words the app doesn't know. */
  english: string | null;
  /** The word being asked about (or a form of it). */
  target: boolean;
}

/** A gloss's meaning, cut down to fit under a word: "커피 (coffee) + 는 · topic" → "coffee",
 *  "Past of 가다 · to go" → "to go (past)", "Not · 덥다 · to be hot" → "not hot", "먹다 · to eat + -고 (and)" → "to eat",
 *  "I (polite, as the topic)" → "I". The -고 isn't put into words: it's "and" in 먹고 가요, but not in 먹고 싶어요 (want to eat)
 *  or 먹고 있어요 (is eating). */
export function shortMeaning(meaning: string): string {
  const within = (sentence: string) => blanksOf(sentence, meaning)?.meaning;
  const itself = within(GLOSS.particle) ?? within(GLOSS.present);
  if (itself) return itself;
  const past = within(GLOSS.past);
  if (past) return t("{meaning} (past)", { meaning: past });
  const notPast = within(GLOSS.notPast);
  const not = notPast ?? within(GLOSS.not);
  if (not) {
    const said = plainVerb(not.replace(/ \+ .*$/, ""));
    return notPast ? t("not {meaning} (past)", { meaning: said }) : t("not {meaning}", { meaning: said });
  }
  // Only after "not": "Not · 덥다 · to be hot + -고 (and)" fits this sentence too.
  const and = within(GLOSS.and);
  if (and) return and;
  // A table entry: "I (polite, as the topic)" → "I", "Not (before a verb)" → "not". Only English starts its own with a
  // capital: the other languages write them small, as they do meanings.
  const plain = meaning.replace(/\s*[(（][^)）]*[)）]$/, "");
  return textLanguage() === "en" && /^[A-Z][a-z]/.test(plain) ? plain[0].toLowerCase() + plain.slice(1) : plain;
}

const PARTICLE = /(?:이|가|을|를|은|는|도|만|에|로|으로)$/;
type Found = { meaning: string; word: Word | null };
/** A word with its particle or in one of its tenses (gloss.ts). */
const byGloss = (text: string, known: Word[]): Found | null => { const g = gloss(text, known); return g && { meaning: shortMeaning(g.meaning), word: g.word }; };
/** One with any other ending. */
function byEnding(text: string, known: Word[]): Found | null {
  const f = koreanForm(cleanForm(text), known);
  if (!f) return null;
  const note = endingSays(f, /[?？]/.test(text)), meaning = plainVerb(f.word.meanings[0] ?? "");
  return { meaning: note ? t("{meaning} ({note})", { meaning, note }) : meaning, word: f.word };
}
const byRule = (text: string, known: Word[]) => byGloss(text, known) ?? byEnding(text, known);

/** "24시간" is "24 hours", and "스물네" 24. */
function number(form: string): string | null {
  const [, digits, behind] = /^(\d[\d,.]*)([가-힣]+)$/.exec(form) ?? [], said = digits ? null : koreanNumber(form), rest = (said ? said.rest : behind) ?? "";
  if (!digits && !said) return null;
  const counts = rest && (shown.lexicon[`#${rest}`] ?? shown.lexicon[`#${rest.replace(PARTICLE, "")}`] ?? shown.lexicon[`#${rest.replace(/(?:까지|부터|예요|이에요|쯤|마다|만에)$/, "")}`]);
  return rest && !counts ? null : [digits ?? said!.value, counts?.[0]].filter(Boolean).join(" ");
}

/** The verbs that mean something else with a noun up to three words before (돈을 다 썼어요 is "to spend"), and 보다 right behind another
 *  verb's form (먹어 봤어요 is "to try"). */
function changedBy(before: string[], known: Word[]): Word[] {
  // 떠들면 안 돼요: the 안 between them doesn't matter.
  const last = (/^[안못]$/.test(before[before.length - 1] ?? "") ? before[before.length - 2] : before[before.length - 1]) ?? "", form = last ? koreanForm(last, known) : null;
  const nouns = before.slice(-3).flatMap((b) => [b, b.replace(PARTICLE, "")]);
  return [...(form && last !== form.word.hangul ? [`-${form.ending || "어"}`] : []), ...new Set(nouns)].flatMap((noun) => shown.pairs.get(noun) ?? [])
    .flatMap(({ other, meaning }) => { const verb = other.endsWith("다") && known.find((w) => w.hangul === other); return verb ? [{ ...verb, meanings: [meaning] }] : []; });
}

/** "민지 씨", "민지씨는": a name, which nobody can look up. */
function nameBefore(form: string, after: string): string | null {
  const [, name] = /^([가-힣]{1,4})씨(?=$|[는은가이를을의도와과랑한께])/.exec(/^씨(?![가-힣]{3})/.test(after) ? `${form}씨` : form) ?? [];
  return name ? t("{name} (a name)", { name: romanize(name).replace(/^./, (c) => c.toUpperCase()) }) : null;
}

/** What a hint tells besides its sentence: `asked`, `english` (its translation in the learner's language) and `words` of its Example. */
export type HintOf = Partial<Pick<Example, "asked" | "english" | "words">>;

/** Where each of the given words is in the sentence; null when they aren't in it one after another. */
function placed(sentence: string, given: [string, string][] | undefined): { text: string; start: number; end: number; meaning: string }[] | null {
  if (!Array.isArray(given) || !given.length) return null;
  const spots: { start: number; end: number; meaning: string }[] = [];
  for (const [word, meaning] of given) {
    const start = sentence.indexOf(word, spots[spots.length - 1]?.end ?? 0);
    if (!word || !meaning || start < 0) return null;
    spots.push({ start, end: start + word.length, meaning });
  }
  // The marks between them go with the word before.
  return spots.map((s, i) => ({ ...s, text: sentence.slice(i ? s.start : 0, spots[i + 1]?.start ?? sentence.length).trim() }));
}

/** The sentence's words, each with its English, the asked-about word (in any of its forms) left without. A word with several meanings
 *  shows the one that the sentence's translation uses. */
export function hintWords(sentence: string, target: { id?: string; hangul: string; tenses?: Tenses | null }, words: Word[], { asked, english: translation, words: given }: HintOf = {}): HintWord[] {
  const told = placed(sentence, given);
  if (told) {
    const its = learnedCode() === "ko" ? [formInSentence(sentence, target)] : askedSpans(sentence, target, asked);
    return told.map(({ text, start, end, meaning }) => {
      const isTarget = its.some((span) => span && start < span[1] && end > span[0]) || shown.lexicon[cleanForm(text)]?.[1] === target.hangul;
      return { text, english: isTarget ? null : meaning, target: isTarget };
    });
  }
  if (learnedCode() !== "ko") {
    const its = askedPieces(sentence, target, asked);
    return piecesToShow(sentence).map(({ text, piece, number }) => {
      const isTarget = its.includes(number);
      return { text, english: isTarget ? null : pieceMeaning(piece), target: isTarget };
    });
  }
  const span = formInSentence(sentence, target);
  const tokens = Array.from(sentence.matchAll(/\S+/g), (m) => ({ text: m[0], start: m.index ?? 0, end: (m.index ?? 0) + m[0].length }));
  const forms = tokens.map((x) => cleanForm(x.text)), study = wordsFor(forms, words);
  const builtIn = !target.id || target.id.startsWith("b-"), known = meantIn([...study, ...wordsFor(forms, shown.general)], translation);
  const out: HintWord[] = [];
  const add = (i: number, english: string | null, word?: string | null) => {
    const target = english !== null && !!word && word === asking;
    out.push({ text: tokens[i].text, english: target ? null : english, target });
  };
  const asking = target.hangul;
  for (let i = 0; i < tokens.length; i++) {
    const { text, start, end } = tokens[i], form = forms[i];
    if (span !== null && start < span[1] && end > span[0]) {
      out.push({ text, english: null, target: true });
      continue;
    }
    // A form of the word being asked about, though it isn't written like it (꿨어요 of 꿈꾸다), or only a part of it (거짓말 안 해요).
    if ((shown.lexicon[text] ?? shown.lexicon[form])?.[1] === asking || (asking.endsWith("하다") && asking.length > 2 && form.replace(PARTICLE, "") === asking.slice(0, -2))) { out.push({ text, english: null, target: true }); continue; }
    const beside = changedBy(forms.slice(0, i), known);
    // A future across two words: 만날 거예요 → "meet" "will".
    const isFuture = forms[i + 1] === "거예요";
    if (isFuture) {
      const phrase = `${form} 거예요`, future = (list: Word[]) => list.filter((w) => w.tenses?.future === phrase);
      const all = future(beside).length ? future(beside) : future(builtIn ? study : known);
      const told = translation && all.length > 1 ? all.filter((w) => meaningIn(w.meanings[0] ?? "", translation)) : [];
      // 살 거예요 is the future of both 사다 (buy) and 살다 (live): both meanings when the translation doesn't tell.
      const verbs = told.length ? told : all;
      if (verbs.length > 0) {
        const isTarget = verbs.some((v) => v.hangul === asking);
        const english = [...new Set(verbs.map((v) => plainVerb(meantIn([v], translation)[0].meanings[0] ?? "")))].join(" / ");
        out.push({ text, english: isTarget ? null : english, target: isTarget });
        out.push({ text: tokens[i + 1].text, english: isTarget ? null : t("will|the future, under a Korean word"), target: isTarget });
        i++;
        continue;
      }
    }
    const changed = beside.length ? byRule(text, beside) : null;
    if (changed?.word) { add(i, changed.meaning, changed.word.hangul); continue; }
    // 거예요 is "will" only behind a future, else "thing (is)": 제 거예요.
    const isThing = !builtIn && /^거(?:예요|야)$/.test(form) && ((forms[i - 1] ?? "").charCodeAt((forms[i - 1] ?? "").length - 1) - 0xac00) % 28 !== 8;
    const after = forms[i + 1] ?? "", next = after && shown.pairs.get(form)?.find((p) => !p.other.endsWith("다") && after.startsWith(p.other));
    if (next) { add(i, onlyMeant(next.meaning, translation)); continue; }
    const lex = shown.lexicon[text] ?? shown.lexicon[form];
    if (lex && builtIn) { add(i, onlyMeant(lex[0], translation), lex[1]); continue; }
    if (isThing) { add(i, byEnding("거예요", known)?.meaning ?? null); continue; }
    // One form can be of two words: 산 is a mountain and "bought". The translation tells.
    const all = [lex && !lex[1] ? { meaning: onlyMeant(lex[0], translation), word: null, means: lex[0] } : null, ...[byGloss, byEnding].map((by) => { const f = by(text, known); return f && { ...f, means: f.word?.meanings[0] ?? "" }; })].filter((x) => x !== null);
    const found: Found | null = (translation ? all.find((x) => meaningIn(onlyMeant(x.means, translation), translation)) : null) ?? all[0]
      // 저도요: the 요 only makes it polite.
      ?? (form.length > 2 && form.endsWith("요") ? byRule(form.slice(0, -1), known) : null);
    if (found) { add(i, found.meaning, found.word?.hangul); continue; }
    const verb = lex ? null : verbOf(form, known);
    add(i, lex ? lex[0] : verb ? plainVerb(verb.meanings[0] ?? "") : number(form) ?? nameBefore(form, forms[i + 1] ?? ""), lex?.[1] ?? verb?.hangul);
  }
  return out;
}
