// Why a picked answer isn't right, for an exercise that doesn't say so itself (`why` on a practice item, which Claude writes). Only what the
// app surely knows. In Korean: which ending or particle follows a consonant or a vowel (파티였어요, 토요일이었어요), which follows ㅏ and ㅗ
// (좋았어요, 먹었어요), what is written as one (오 + 아서 is 와서), the ㅂ that turns into 우 (추워서), and that -서 takes no past. Otherwise what the two words mean, where that's
// what differs. The same rules as Shared/PracticeWhy.swift and Android's core/PracticeWhy.kt; the three share practice-why-cases.json.

import { cleanForm, glossInSentence } from "./gloss";
import { learnedCode } from "./learned";
import type { Word } from "./models";
import { optionParts, promptBlank, type PracticeItem } from "./practice";
import { msg, t } from "./text";

/** A rule in a sentence, or what the picked word and the right one mean ("파티예요", "파티 · party + -예요 (is)"). */
export interface Why { rule: string | null; forms: { form: string; meaning: string }[] }

/** Endings and particles that depend on the noun's last letter: after a consonant, after a vowel, and how they're often misspelled. */
const BY_LAST: [string, string, string[]][] = [
  ["이었어요", "였어요", ["었어요", "이였어요"]], ["이에요", "예요", ["에요", "이예요"]], ["이라서", "라서", []], ["이랑", "랑", []], ["으로", "로", []],
  ["이나", "나", []], ["은", "는", []], ["을", "를", []], ["과", "와", []], ["이", "가", []],
];
const VOWELS = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
/** What two vowels become when they're written as one, as [the stem's, 아 or 어]: 오 + 아 is 와. */
const JOINED: Record<string, string> = { ㅏ아: "ㅏ", ㅓ어: "ㅓ", ㅗ아: "ㅘ", ㅜ어: "ㅝ", ㅣ어: "ㅕ", ㅡ어: "ㅓ", ㅡ아: "ㅏ", ㅐ어: "ㅐ", ㅔ어: "ㅔ", ㅕ어: "ㅕ", ㅚ어: "ㅙ" };

const AFTER_CONSONANT = msg("{noun} ends in a consonant, so it's {ending}. After a vowel it's {other}.");
const AFTER_VOWEL = msg("{noun} ends in a vowel, so it's {ending}. After a consonant it's {other}.");
const AFTER_A_O = msg("The last vowel is {vowel}, so it's {ending}. After other vowels it's {other}.");
const AFTER_OTHERS = msg("The last vowel is {vowel}, so it's {ending}. After ㅏ or ㅗ it's {other}.");
const AFTER_L = msg("After ㄹ it's {ending}, as after a vowel.");
const ONE = msg("{first} + {rest} become one: {word}.");
const B_TO_U = msg("The ㅂ turns into 우 before a vowel: {word}.");
const NO_PAST = msg("No past before -서. The past comes at the end of the sentence.");

const code = (c: string | undefined) => (c && c >= "가" && c <= "힣" ? c.charCodeAt(0) - 0xac00 : -1);
const vowel = (c: string) => VOWELS[Math.floor((code(c) % 588) / 28)];
const final = (c: string) => code(c) % 28;
const syllable = (first: string, middle: string, last = 0) => String.fromCharCode(0xac00 + Math.floor(code(first) / 588) * 588 + VOWELS.indexOf(middle) * 28 + last);
const L = 8, B = 17, SS = 20;

function byLast(picked: string, answer: string): string | null {
  for (const [consonant, open, slips] of BY_LAST) {
    const ending = answer.endsWith(consonant) ? consonant : answer.endsWith(open) ? open : null;
    const noun = ending && answer.slice(0, -ending.length), last = noun ? noun[noun.length - 1] : "";
    if (!ending || !noun || code(last) < 0) continue;
    if (ending === "로" && final(last) === L && picked === `${noun}으로`) return t(AFTER_L, { ending: "-로" });
    if ((final(last) > 0) !== (ending === consonant) || !picked.startsWith(noun) || picked === answer || ![consonant, open, ...slips].includes(picked.slice(noun.length))) continue;
    return t(ending === consonant ? AFTER_CONSONANT : AFTER_VOWEL, { noun, ending: `-${ending}`, other: `-${ending === consonant ? open : consonant}` });
  }
  return null;
}

function byVowel(picked: string, answer: string): string | null {
  const at = [...answer].findIndex((c, i) => c !== picked[i]);
  if (at < 1 || picked.length !== answer.length || picked.slice(at + 1) !== answer.slice(at + 1) || code(answer[at - 1]) < 0) return null;
  const bright = "아았".includes(answer[at]), last = vowel(answer[at - 1]);
  if (![["아", "어"], ["았", "었"]].some((two) => two.includes(answer[at]) && two.includes(picked[at])) || "ㅏㅑㅗ".includes(last) !== bright) return null;
  return t(bright ? AFTER_A_O : AFTER_OTHERS, { vowel: last, ending: `-${answer.slice(at)}`, other: `-${picked.slice(at)}` });
}

/** 오아서 for 와서, also with the 아 left out: 보서 for 봐서. And 춥어서 for 추워서. */
function asOne(picked: string, answer: string): string | null {
  for (let i = 0; i + 1 < picked.length; i++) {
    const a = picked[i], before = picked.slice(0, i);
    if (code(a) < 0) continue;
    const written = "아어았었".includes(picked[i + 1]);
    for (const b of written ? [picked[i + 1]] : final(a) ? [] : ["아", "어"]) {
      const rest = (written ? "" : b) + picked.slice(i + 1), after = rest.slice(1);
      if (final(a) === B && "어었".includes(b) && before + syllable(a, vowel(a)) + syllable("아", "ㅝ", final(b)) + after === answer) return t(B_TO_U, { word: answer });
      const one = final(a) ? undefined : a === "하" ? "ㅐ" : JOINED[vowel(a) + ("아았".includes(b) ? "아" : "어")];
      if (one && before + syllable(a, one, final(b)) + after === answer) return t(ONE, { first: before + a, rest, word: answer });
    }
  }
  return null;
}

/** 왔어서, 추웠어서, but not 있어서. */
const pastBeforeSeo = (picked: string, answer: string): string | null => {
  const before = picked.at(-3);
  return picked.endsWith("어서") && answer.endsWith("서") && before && before !== "있" && final(before) === SS ? t(NO_PAST) : null;
};

/** Null when there's nothing the app is sure of. `picked` and `answer` are options, or sentences that differ in one word. */
export function whyNot(picked: string, answer: string, words: Word[]): Why | null {
  const parts = (text: string) => text.split("\n")[0].trim().split(/\s+/).map((w) => cleanForm(w)).filter(Boolean);
  const [given, right] = [parts(picked), parts(answer)], apart = right.map((_, i) => i).filter((i) => given[i] !== right[i]);
  if (given.length !== right.length || apart.length !== 1) return null;
  const [p, r] = [given[apart[0]], right[apart[0]]];
  const rule = learnedCode() === "ko" ? pastBeforeSeo(p, r) ?? byLast(p, r) ?? byVowel(p, r) ?? asOne(p, r) : null;
  if (rule) return { rule, forms: [] };
  const forms = [p, r].map((form) => ({ form, meaning: glossInSentence(form, words, true)?.meaning ?? "" }));
  // What the right one means alone says nothing of the other.
  return forms.every((f) => f.meaning) && forms[0].meaning !== forms[1].meaning ? { rule: null, forms } : null;
}

/** Why a wrong answer to an exercise is wrong: the guide's own reason, else what the app knows. What goes in a blank is looked at in its sentence:
 *  집에서 있어요, not just 에서. */
export function whyWrong(item: PracticeItem, picked: string, words: Word[]): Why | null {
  if (item.why) return { rule: item.why, forms: [] };
  const blank = item.mode === "choice" ? promptBlank(item.prompt) : null;
  const whole = (option: string) => (blank ? blank[0] + optionParts(option, false).text + blank[1] : option);
  return whyNot(whole(picked), whole(item.answer ?? ""), words);
}
