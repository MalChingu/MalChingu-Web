// Which word a Korean form in a sentence comes from, and what its ending says: 매워서 is 맵다 (so), 자리예요 is 자리 (is). For the words of
// a hint in a sentence Claude wrote, and the purple words in a guide's notes. It works from the three tenses a word already has, so
// irregular verbs need no rules of their own: 매워요 gives 매워-, and 매울 거예요 gives 매우-.
// The same rules as Shared/KoreanForms.swift and Android's core/KoreanForms.kt; the three share koreanForms.cases.json.

import type { Word } from "./models";
import { commas, msg, t } from "./text";

/** What an ending says, in brackets behind the word's meaning. */
const SAYS = {
  past: msg("past|an ending"), so: msg("so|an ending"), soAnd: msg("so / and|an ending"), but: msg("but|an ending"), butAnd: msg("but / and|an ending"),
  if: msg("if|an ending"), please: msg("please / polite|an ending"), polite: msg("polite|an ending"), will: msg("will|an ending"), shall: msg("shall we?|an ending"),
  lets: msg("let's|an ending"), want: msg("want to|an ending"), must: msg("have to|an ending"), even: msg("even if|an ending"), order: msg("in order to|an ending"),
  while: msg("while|an ending"), or: msg("or|particle"), try: msg("try|an ending"), become: msg("become|an ending"), that: msg("that|an ending"),
  is: msg("is|an ending"), was: msg("was|an ending"), plural: msg("plural|an ending"),
};
type Says = keyof typeof SAYS;
export interface KoreanForm { word: Word; ending: string; says: Says[] }

/** What a verb's ending follows: its stem (맵), its present without 요 (매워), its past without 어요 (매웠), or its future without ㄹ (매우).
 *  An ending that starts with a single letter goes under the syllable before it: 매운 is 매우 + ㄴ. */
type After = "stem" | "present" | "past" | "future";
const VERBS: [After, string, string][] = [
  ["stem", "", "는 던 네요 네 니 냐 나 지요 죠 지 기 기를 기가 기는 기로 기도 기에 기에는 기만 게 다 잖아요 잖아 거든요 구나 군요 나요 는지 는게 는건 는걸 도록 습니다 습니까 고 고요 자마자 느라 느라고 더라고요"],
  ["stem", "but", "지만"], ["stem", "butAnd", "는데 는데요"], ["stem", "or", "거나"], ["stem", "lets", "자"], ["stem", "will", "겠어요 겠습니다 겠네요 겠다"], ["stem", "while", "다가"],
  ["stem", "that", "다고 는다고 다는"], ["stem", "even", "는데도"], ["stem", "is", "기예요"],
  ["present", "", ""], ["present", "soAnd", "서 서요"], ["present", "even", "도"], ["present", "must", "야 야지 야죠 야해요 야돼요"],
  ["present", "please", "주세요 줘요 줘 주실래요 줄래요 주시겠어요"], ["present", "past", "줬어요 주셨어요 버렸어요 놓았어요 놨어요 뒀어요 있었어요"], ["present", "will", "줄게요 드릴게요"],
  ["present", "try", "보세요 봐요 봐 보고 볼게요 볼래요"], ["present", "past try", "봤어요"], ["present", "", "있어요 있는"],
  ["present", "become", "져요 질 지면 져서 지고 지는"], ["present", "past become", "졌어요 진 졌는데 졌지만"],
  ["future", "if", "면"], ["future", "so", "니까 니까요"], ["future", "order", "러 려고 려면"], ["future", "while", "면서"], ["future", "that", "ㄴ다고 ㄴ다는"],
  ["future", "please", "세요"], ["future", "polite", "시는 시고 시면 시지만 시네요 시죠 시나요 시겠어요 실 신 셔서 십니다 십니까 실래요 실까요"], ["future", "past polite", "셨어요 셨어 셨는데 셨습니다 셨죠 셨네요 셨지만"],
  ["future", "", "ㅂ니다 ㅂ니까 ㄹ ㄹ지 ㄹ지도 ㄹ수록 ㄹ걸 ㄹ걸요 ㄴ지"], ["future", "lets", "ㅂ시다"], ["future", "past", "ㄴ"], ["future", "butAnd", "ㄴ데 ㄴ데요"],
  ["future", "shall", "ㄹ까요 ㄹ까"], ["future", "will", "ㄹ게요 ㄹ게 ㄹ거예요 ㄹ거야"], ["future", "want", "ㄹ래요 ㄹ래"],
  ["past", "past", "어 습니다 습니까 네요 지요 죠 잖아요 잖아 거든요 던 을 을지도 고 고요 다 나요 니 냐 는지 더라고요"], ["past", "past but", "지만"], ["past", "past butAnd", "는데 는데요"],
  ["past", "past if", "으면"], ["past", "past so", "으니까 어서"], ["past", "past must", "어야"], ["past", "past that", "다고 다는"], ["past", "past even", "어도 는데도"],
];
/** What follows a noun: some only go after a vowel. */
const NOUNS: ["vowel" | "any", string, string][] = [
  ["vowel", "is", "예요 야 네요 죠"], ["any", "is", "이에요 이야 이네요 이죠 입니다 입니까 인가요 이다 이고"], ["vowel", "is polite", "세요"], ["any", "is polite", "이세요"],
  ["vowel", "is but", "지만"], ["any", "is but", "이지만"], ["any", "is butAnd", "인데 인데요"], ["vowel", "is if", "면"], ["any", "is if", "이면"], ["vowel", "is so", "라서"], ["any", "is so", "이라서 이니까"],
  ["vowel", "was", "였어요 였어 였습니다 였네요"], ["any", "was", "이었어요 이었어 이었습니다 이었네요"], ["vowel", "was butAnd", "였는데"], ["any", "was butAnd", "이었는데"],
  ["vowel", "that", "라고 라는"], ["any", "that", "이라고 이라는"], ["any", "", "인 인지 요 이요"], ["any", "plural", "들 들이 들은 들을 들과 들이랑 들에게 들한테 들도 들의"],
];

const FINAL: Record<string, string> = { "ㄴ": "\u11ab", "ㄹ": "\u11af", "ㅂ": "\u11b8" };
/** An ending as single letters. */
const letters = (text: string) => (FINAL[text[0]] ? FINAL[text[0]] + text.slice(1).normalize("NFD") : text.normalize("NFD"));
const withL = (text: string) => (text.normalize("NFD") + FINAL["ㄹ"]).normalize("NFC");
const says = (text: string) => text.split(" ").filter(Boolean) as Says[];
/** The shortest ending first, so 빌려주세요 is 빌려주다 and not 빌리다; none at all (먹어) comes last. */
const VERB_ENDINGS = VERBS.flatMap(([after, what, endings]) => endings.split(" ").map((ending) => ({ after, says: says(what), ending, letters: letters(ending) })))
  .sort((a, b) => (a.letters.length || 99) - (b.letters.length || 99));
const NOUN_ENDINGS = NOUNS.flatMap(([after, what, endings]) => endings.split(" ").map((ending) => ({ after, says: says(what), ending }))).sort((a, b) => a.ending.length - b.ending.length);

const syllable = (text: string) => text.charCodeAt(text.length - 1) - 0xac00;
const endsInVowel = (text: string) => syllable(text) >= 0 && syllable(text) < 11172 && syllable(text) % 28 === 0;
const isVerb = (w: Pick<Word, "hangul" | "pos" | "tenses">) => w.hangul.endsWith("다") && (w.pos === "verb" || w.pos === "adjective" || !!w.tenses);

type Tense = "hangul" | "past" | "present" | "future";
/** How a word is written in one of its tenses, when `base` is what comes before the ending: with 매우, its future is 매울 거예요. */
function written(after: After, base: string, ending: string): [Tense, string][] {
  // 살다 loses its ㄹ before ㄴ (사는, 사네요) and keeps it in 살면.
  if (after === "stem") return endsInVowel(base) && /^[는네나니냐]/.test(ending) ? [["hangul", base + "다"], ["hangul", withL(base) + "다"]] : [["hangul", base + "다"]];
  if (after === "present") return [["present", base + "요"]];
  if (after === "past") return [["past", base + "어요"]];
  if (endsInVowel(base)) return [["future", `${withL(base)} 거예요`]];
  return /^[면러려]/.test(ending) && syllable(base) % 28 === 8 ? [["hangul", base + "다"]] : [];
}
/** 하다 as it's written before each kind of ending: 게임했 is 게임. */
const DOING: Record<After, string> = { stem: "하", present: "해", past: "했", future: "하" };

/** Null when it's no form of a word that's known. */
export function koreanForm(form: string, words: Word[]): KoreanForm | null {
  const all = form.normalize("NFD");
  const noun = (text: string) => words.find((w) => w.hangul === text && !isVerb(w));
  let doing: KoreanForm | null = null;
  for (const { after, says, ending, letters: end } of VERB_ENDINGS) {
    if (!all.endsWith(end) || all.length <= end.length) continue;
    const base = all.slice(0, all.length - end.length).normalize("NFC");
    for (const [where, text] of written(after, base, ending)) {
      const word = words.find((w) => isVerb(w) && (where === "hangul" ? w.hangul : w.tenses?.[where]) === text);
      if (!word) continue;
      // An adjective describes: 매운 is "spicy" and not past, and 매워서 is "so", never "and".
      const is = word.pos === "adjective" || /[있없]다$/.test(word.hangul);
      return { word, ending, says: !is ? says : ending === "ㄴ" ? [] : says.map((s) => (s === "soAnd" ? "so" : s === "please" ? "polite" : s)) };
    }
    const thing = base.endsWith(DOING[after]) ? base.slice(0, -1) : "";
    if (!doing && thing.length > 1) { const word = noun(thing); if (word) doing = { word, ending, says }; }
  }
  if (doing) return doing;
  for (const { after, says, ending } of NOUN_ENDINGS) {
    const base = form.slice(0, -ending.length);
    // One syllable behind one syllable is more likely another word: 화면 (screen) isn't 화 (anger).
    if (!form.endsWith(ending) || base.length < (ending.length > 1 ? 1 : 2) || (after === "vowel" && !endsInVowel(base))) continue;
    // 내일까지예요 has a particle between.
    const word = noun(base) ?? noun(base.replace(/(?:까지|부터|에서|처럼|한테|만)$/, ""));
    if (word) return { word, ending, says };
  }
  return null;
}

/** The first consonant and vowel of a text, which an ending never changes: 간, 갈 and 갑니다 start like 가다. */
const start = (text: string) => { const code = text.charCodeAt(0) - 0xac00; return code >= 0 && code < 11172 ? Math.floor(code / 28) : text.charCodeAt(0); };
/** The words that can be in a sentence, by how its words start: 써요 starts like the present of 쓰다. */
export function wordsFor(forms: string[], words: Word[]): Word[] {
  const starts = new Set(forms.filter(Boolean).map(start));
  return words.filter((w) => starts.has(start(w.hangul)) || (w.tenses && (starts.has(start(w.tenses.past)) || starts.has(start(w.tenses.present)) || starts.has(start(w.tenses.future)))));
}

/** The verb of a noun, also with its particle: 퇴근 and 퇴근을 are of 퇴근하다. */
export const verbOf = (form: string, words: Word[]): Word | null =>
  words.find((w) => w.hangul === `${form}하다` || w.hangul === `${form.replace(/(?:에서|[은는이가을를도에])$/, "")}하다`) ?? null;

const TENS: Record<string, number> = { 열: 10, 스물: 20, 서른: 30, 마흔: 40, 쉰: 50, 예순: 60, 일흔: 70, 여든: 80, 아흔: 90 };
const ONES: Record<string, number> = { 한: 1, 하나: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5, 여섯: 6, 일곱: 7, 여덟: 8, 아홉: 9 };
/** A number in letters, as 스물네 (24) or 오천 (5000), with what's left of the text behind it. Null for a single 이 or 사, which have other
 *  meanings too. */
export function koreanNumber(text: string): { value: number; rest: string } | null {
  const own = new RegExp(`^(${Object.keys(TENS).join("|")})(하나|다섯|여섯|일곱|여덟|아홉|[한두둘세셋네넷])`).exec(text);
  if (own) return { value: TENS[own[1]] + ONES[own[2]], rest: text.slice(own[0].length) };
  const [read] = /^[일이삼사오육칠팔구십백천만]{2,}/.exec(text) ?? [];
  // 이만 is "(by) now".
  if (!read || read === "이만") return null;
  let value = 0, below = 0, digit = 0;
  for (const c of read) {
    const n = "일이삼사오육칠팔구".indexOf(c) + 1, unit = ({ 십: 10, 백: 100, 천: 1000 } as Record<string, number>)[c];
    if (n) { if (digit) return null; digit = n; } else if (unit) { below += (digit || 1) * unit; digit = 0; } else { value += (below + digit || 1) * 10000; below = digit = 0; }
  }
  return /[십백천]/.test(read) || value > 10000 ? { value: value + below + digit, rest: text.slice(read.length) } : null;
}

/** What an ending says, in words: "past, but". Empty for one that only says how it's said. `asked` is for a question: 가세요? isn't a request. */
export const endingSays = (form: Pick<KoreanForm, "says">, asked = false): string =>
  commas(...form.says.map((s) => t(SAYS[asked && s === "please" ? "polite" : s])));
