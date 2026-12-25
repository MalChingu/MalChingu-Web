// Checking what a learner types in their own language, and showing it back. English has its own rules, shared with the
// phone apps (answerChecker.ts and englishForms.ts); the other languages' are here. What they let an answer do without:
//
//  - Italian and Spanish: accents, the article, who did it ("lui è andato"), the auxiliary ("andato", "sta mangiando"), and
//    the masculine or feminine ending of an adjective or participle. A slip or two in typing is forgiven, as in English;
//    nonna for nonno isn't a slip.
//  - Chinese: 的 at the end, 很 at the start, 在 (doing it now), when it was and who did it. No slips: one wrong character is
//    another word.
//  - Japanese: だ, です, な or する at the end, who did it, and which kana. A word in kanji counts in kana too (`dictionary`
//    in MeaningForms). No slips either.
//
// Korean doesn't say who did something, so "I went" and "she went" both count: the word lists have both. The cases are in
// __tests__/learner.cases.json.

import { displayMeanings, distance, isCorrectAnswer } from "./answerChecker";
import { formAnswerRight, formsFor, shownForForm, type CardForm } from "./englishForms";
import type { Word } from "./models";
import { textLanguage } from "./text";

type Asked = Pick<Word, "id" | "meanings" | "pos" | "forms">;

/** Letters without their accents ("città" → "citta"); Hangul and kana stay whole. */
export const withoutAccents = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").normalize("NFC");

const withoutBrackets = (s: string) => s.replace(/\s*[(（][^()（）]*[)）]\s*/g, " ");
/** "ha visto / ha guardato" is two answers. */
const each = (answers: string[]) => answers.flatMap((a) => a.split("/")).filter((a) => a.trim());

// ---------------------------------------------------------------- Italian and Spanish

/** What an answer may start with and do without, for a meaning (`articles`) and for a past or present form. */
interface Latin {
  articles: string[]; who: string[]; past: string[]; present: string[];
  /** The ending that agrees with who or what it's about ("bello", "bella", "belli"). */
  ending: RegExp;
  /** A noun for more than one, which Korean doesn't tell apart ("mano", "mani"). */
  many: (noun: string) => string[];
}
const list = (words: string) => words.split(" ");
const LATIN: Partial<Record<string, Latin>> = {
  it: {
    articles: list("il lo la i gli le l un uno una"),
    who: list("io tu lui lei egli ella esso essa noi voi loro essi mi ti si ci vi gli le"),
    past: list("ho hai ha abbiamo avete hanno sono sei e siamo siete"),
    present: list("sono sei e siamo siete sto stai sta stiamo state stanno"),
    ending: /[oaei]$/,
    many: (noun) => [noun.replace(/[oe]$/, "i"), noun.replace(/a$/, "e")],
  },
  es: {
    articles: list("el la los las lo un una unos unas"),
    who: list("yo tu el ella ello usted nosotros nosotras vosotros vosotras ellos ellas ustedes me te se nos os le les"),
    past: list("he has ha hemos habeis han"),
    present: list("soy eres es somos sois son estoy estas esta estamos estais estan"),
    ending: /[oae]s?$/,
    many: (noun) => [`${noun}s`, `${noun}es`],
  },
};

const latinWords = (text: string) => withoutBrackets(text.toLowerCase().normalize("NFC")).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** The words left once those it can do without are gone from the start; the last one always stays. */
function without(words: string[], spare: string[]): string {
  let from = 0;
  while (from < words.length - 1 && spare.includes(withoutAccents(words[from]))) from++;
  return words.slice(from).join(" ");
}

/** Each word of an answer with the one it should be; false when one has more words. */
const wordByWord = (given: string, wanted: string, right: (one: string, other: string) => boolean) => {
  const ones = given.split(" "), others = wanted.split(" ");
  return ones.length === others.length && ones.every((one, i) => right(one, others[i]));
};
/** Whether an answer names the other of a pair, nonna for nonno or hija for hijo: that's another word, not a slip. */
const isHerForHim = (given: string, wanted: string) => {
  const his = /[oi]s?$/, hers = /[ae]s?$/, either = /[oiae]s?$/;
  const differs = (one: string, other: string) => (his.test(other) && hers.test(one)) || (hers.test(other) && his.test(one));
  return wordByWord(given, wanted, (one, other) => one.replace(either, "") === other.replace(either, ""))
    && !wordByWord(given, wanted, (one, other) => !differs(one, other));
};

function latinRight(answer: string, accepted: string[], word: Asked, form: CardForm, rules: Latin): boolean {
  const spare = form === "dictionary" ? rules.articles : [...rules.who, ...rules[form]];
  const inflected = word.pos === "adjective" || form === "past";
  const key = (text: string) => withoutAccents(without(latinWords(text), spare));
  const stem = (text: string) => text.split(" ").map((w) => (w.length > 3 ? w.replace(rules.ending, "") : w)).join(" ");
  const given = key(answer);
  if (!given) return false;
  if (form !== "dictionary") {
    // What is exactly another form's answer is that form, however close it comes: "mangio" on a past card is "I eat", not
    // "mangiò" without its accent. An adjective's present can be the word alone: "è bello", "bello".
    const exact = (text: string) => without(latinWords(text), rules.who);
    const others = form === "past" ? [...word.meanings, ...(word.forms?.present ?? [])]
      : [...(word.pos === "adjective" ? [] : word.meanings), ...(word.forms?.past ?? [])];
    const typed = exact(answer);
    if (!accepted.some((a) => exact(a) === typed) && each(others).some((a) => exact(a) === typed)) return false;
  }
  // As many slips as in English, but no more than one in a short word: "hermano menor" isn't "hermano mayor".
  const slips = (one: string, other: string, allowed: number) => distance(one, other, allowed) <= allowed;
  const near = (one: string, other: string) => one === other
    || (other.length >= 5 && slips(one, other, other.length >= 9 ? 2 : 1)
      && (one.split(" ").length !== other.split(" ").length || wordByWord(one, other, (x, y) => slips(x, y, y.length >= 9 ? 2 : 1))));
  return accepted.some((a) => {
    const wanted = key(a);
    if (inflected) return near(given, wanted) || near(stem(given), stem(wanted));
    return wordByWord(given, wanted, (one, other) => one === other || rules.many(other).includes(one))
      || (!isHerForHim(given, wanted) && near(given, wanted));
  });
}

// ---------------------------------------------------------------- Chinese and Japanese

/** Letters only, in one width; for Japanese also one kana, and 勉強をする as 勉強する. */
function unspacedKey(text: string, language: string): string {
  const plain = withoutBrackets(text.normalize("NFKC").toLowerCase()).replace(/[^\p{L}\p{N}]+/gu, "");
  if (language !== "ja") return plain;
  return plain.replace(/[\u30a1-\u30f6]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60)).replace(/を(?=する|し[たてま])/g, "");
}

/** An answer as it is, and without what it can do without. */
function unspacedKeys(text: string, form: CardForm, language: string): string[] {
  const keys = new Set([unspacedKey(text, language)]);
  const cut = (pattern: RegExp) => { for (const k of [...keys]) { const rest = k.replace(pattern, ""); if (rest) keys.add(rest); } };
  if (language === "ja") {
    if (form !== "dictionary") cut(/^(?:私|わたし|僕|ぼく|俺|おれ|彼女|かのじょ|彼|かれ)(?:は|が)/);
    cut(form === "past" ? /です$/ : /(?:です|だ|な|する)$/);
  } else {
    if (form !== "dictionary") cut(/^(?:[我你他她它咱]们|[我你您他她它])/);
    if (form === "past") cut(/^(?:已经|曾经|以前|之前|当时|那时)/);
    if (form === "present") cut(/^(?:正在|现在|在)/);
    cut(/^(?:很|非常)/);
    cut(/的$/);
  }
  return [...keys].filter(Boolean);
}

function unspacedRight(answer: string, accepted: string[], form: CardForm, language: string): boolean {
  const given = unspacedKeys(answer, form, language);
  return accepted.some((a) => unspacedKeys(a, form, language).some((k) => given.includes(k)));
}

// ---------------------------------------------------------------- What the pages use

/** Whether an answer is right for a word shown in a form: its meaning, or what its past or present form means. */
export function answerRight(answer: string, word: Asked, form: CardForm = "dictionary"): boolean {
  const language = textLanguage();
  const own = word.forms?.[form] ?? [];
  if (language === "en") {
    // A word saved in another language comes with its past and present; English works them out.
    return form === "dictionary" ? isCorrectAnswer(answer, [...word.meanings, ...own])
      : own.length ? isCorrectAnswer(answer, own) : formAnswerRight(answer, word, form);
  }
  // Japanese has one form for "to go" and "goes": 行く, or politely 行きます.
  const accepted = each(form === "dictionary" ? [...word.meanings, ...own, ...(language === "ja" ? word.forms?.present ?? [] : [])] : own);
  const rules = LATIN[language];
  if (rules ? latinRight(answer, accepted, word, form, rules) : unspacedRight(answer, accepted, form, language)) return true;
  // One of My Words can still have its meanings in English, from before this language was chosen.
  return form === "dictionary" && !word.id.startsWith("b-") && isCorrectAnswer(answer, word.meanings.filter((m) => /^[\x20-\x7e]+$/.test(m)));
}

/** The answer to show once a card is turned: the meanings, or what the form means. */
export function shownAnswers(word: Asked, form: CardForm = "dictionary"): string[] {
  if (form === "dictionary") return displayMeanings(word.meanings);
  const own = word.forms?.[form]?.[0];
  return own ? own.split("/").map((a) => a.trim()) : shownForForm(word, form);
}

/** The forms a word can be asked in, from those chosen for the round. In a language other than English, a word whose past
 *  and present aren't known is only asked in its dictionary form, so a right answer is never marked wrong. */
export function askableForms(word: Pick<Word, "tenses" | "pos" | "forms">, chosen: CardForm[]): CardForm[] {
  const forms = formsFor(word, chosen);
  return textLanguage() === "en" ? forms : forms.filter((f) => f === "dictionary" || !!word.forms?.[f]?.length);
}

/** What a search by meaning compares: "to go" and "go", "la città" and "citta", コーヒー and こーひー. */
export function meaningKey(text: string): string {
  const language = textLanguage();
  if (language === "en") return text.toLowerCase().replace(/^to\s+/, "").replace(/\s*\(.*?\)\s*/g, " ").trim();
  const rules = LATIN[language];
  return rules ? withoutAccents(without(latinWords(text), rules.articles)) : unspacedKey(text, language);
}
