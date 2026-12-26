// A guide's notes and exercises when it teaches a language other than Korean. Korean is told apart by its letters; Spanish and English
// aren't, so Claude writes everything in the learned language in **bold** there, the part a line is about underlined inside it:
//
//   - **Voy <u>a la escuela</u>.** — I go to school.
//   - **学校<u>に</u>行きます。** (gakkou ni ikimasu.) — I go to school.
//
// noteMarkup.ts and practice.ts ask here when the language isn't Korean. Where the bold is missing, the words decide (writtenIn).
// The same rules as Shared/LearnedNotes.swift and Android's core/LearnedNotes.kt; the three share learned.cases.json.

import { isLearnedWord, isOwnWord, learnedCode, learnedUnspaced, piecesOf, writtenIn } from "./learned";
import { sliceSpans, spansText, type NoteSpan } from "./spans";

/** One example of a line: a lead-in before it, the sentence, how it's read ("" when nothing says it) and what it means. */
export interface LearnedExample { lead: NoteSpan[] | null; korean: NoteSpan[]; romanization: string; english: NoteSpan[] | null }

/** The dash or "=" before a line's meaning. */
const DASH = /^\s*(?:(?:[—–-]|=)\s+|——\s*)/;
const STOP = /\s[—–-]\s|——|\s=\s|[(（]/u;
const BRACKET = /^\s*[(（]([^()（）]+)[)）]/;
const LETTER = /[\p{L}\p{N}]/u;

const ROMAJI = /^(?:(?:[kgsztdnhbpmrwjfyv]|ch|sh|ts|cch|ssh|tts|tch|kk|ss|tt|pp|gg|dd|[kgnhbpmr]y|kky|ppy|jj)?[aiueoāīūēōâîûêô]|n'?)+$/;
const PINYIN = /^(?:(?:zh|ch|sh|[bpmfdtnlgkhjqxrzcsyw])?(?:iang|iong|uang|ueng|ang|eng|ing|ong|iao|ian|uai|uan|üan|ai|ei|ao|ou|an|en|er|ia|ie|iu|in|ua|uo|ui|un|ue|üe|ün|a|o|e|i|u|ü|v)[1-5]?'?)+$/;
const TONES = /[āáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ]/;

/** Whether what's in brackets after a word or sentence says how it's read ("gakkou ni ikimasu", "xuéxiào", がっこう, /skuːl/), and not
 *  what it means ("to go"). */
export function isReading(text: string): boolean {
  const t = text.trim();
  if (/^\/.+\/$/.test(t)) return true;
  if (!learnedUnspaced()) return false;
  const ja = learnedCode() === "ja";
  if (/^[\p{Script=Hiragana}\p{Script=Katakana}ー\s.,。、?!？！・·]+$/u.test(t)) return ja;
  if (!/\p{Script=Latin}/u.test(t) || /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(t)) return false;
  if (!ja && TONES.test(t.normalize("NFC").toLowerCase())) return true;
  const words = t.normalize("NFC").toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{N}']+/gu) ?? [];
  return words.every((w) => (ja ? ROMAJI : PINYIN).test(w) || /^\d+$/.test(w)) && !words.every(isOwnWord);
}

/** Whether bold in a guide's notes is in the learned language, as it should be: all but what surely isn't. "a" is a word of both. */
export function couldBeLearned(text: string): boolean {
  const is = writtenIn(text);
  return is === "learned" || (is === "own" && !learnedUnspaced() && isLearnedWord(text.trim())) || (is === null && (learnedUnspaced() ? /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u : /\p{Script=Latin}/u).test(text));
}

/** A piece of a line as it's shown. A key form can be tapped: `form` is what that explains. `its` is the rest of what's in the learned language. */
export type ShownSpan = NoteSpan & { form?: string; its?: true };

/** How a line's bold shows. All of the learned language is bold in a guide's notes, but as in Korean only what the line is about stands out
 *  as a key form: the underlined part, or a word or short phrase without one. The rest of a sentence is plain. A tap explains the whole words
 *  the form is in: "hablé" for "habl<u>é</u>". In the learner's own notes (`sure` is false) only what is surely the language counts. */
export function shownSpans(spans: NoteSpan[], sure = true): ShownSpan[] {
  const out: ShownSpan[] = [];
  for (let i = 0; i < spans.length;) {
    let end = i;
    while (end < spans.length && spans[end].kind === "bold") end++;
    if (end === i) { out.push(spans[i++]); continue; }
    const run = spans.slice(i, end), text = spansText(run), pieces = piecesOf(text);
    i = end;
    if (!(sure ? couldBeLearned(text) : writtenIn(text) === "learned")) { out.push(...run); continue; }
    const about = run.some((s) => s.underline), sentence = /[.?!…。？！]["'”’」)）]*\s*$/.test(text) || pieces.length > 3;
    let at = 0;
    for (const { kind, text: part, underline } of run) {
      const from = at, to = at += part.length;
      if (about ? !underline : sentence) { out.push({ kind, text: part, its: true }); continue; }
      const inWord = learnedUnspaced() || /[\p{L}\p{M}]$/u.test(text.slice(0, from)) || /^[\p{L}\p{M}]/u.test(text.slice(to));
      const whole = inWord ? pieces.filter((p) => p.start < to && p.end > from) : [];
      out.push({ kind, text: part, form: whole.length ? text.slice(whole[0].start, whole[whole.length - 1].end) : part.trim() });
    }
  }
  return out;
}

/** Where a line has the learned language, as it's marked: its bold parts, those next to each other as one. */
function marked(spans: NoteSpan[]): [number, number][] {
  const text = spansText(spans), out: [number, number][] = [];
  let at = 0;
  for (const s of spans) {
    const end = at + s.text.length, last = out[out.length - 1];
    if (s.kind === "bold" && couldBeLearned(s.text)) {
      if (last && /^[\s.,;!?¿¡…'’"“”。、，！？]*$/u.test(text.slice(last[1], at))) last[1] = end; else out.push([at, end]);
    } else if (s.kind === "bold" && last && last[1] === at && !LETTER.test(s.text)) last[1] = end;   // **Voy <u>a casa</u>.**
    at = end;
  }
  return out;
}

/** The example that starts at a place in a line: null when it isn't one. `end` is where the line goes on. */
function exampleAt(spans: NoteSpan[], text: string, ranges: [number, number][], from: number): { example: LearnedExample; end: number } | null {
  const bold = ranges.find(([a, b]) => b > from && a >= from && !/[^\s"“'¿¡]/.test(text.slice(from, a)));
  let end: number;
  if (bold) end = bold[1] + (text.slice(bold[1]).match(/^[.?!…。？！"”'’]+/)?.[0].length ?? 0);
  else {
    // Not marked: what's before the dash or bracket, when its words are the learned language's.
    const stop = text.slice(from).search(STOP);
    if (stop < 1 || writtenIn(text.slice(from, from + stop)) !== "learned") return null;
    end = from + text.slice(from, from + stop).trimEnd().length;
  }
  const bracket = text.slice(end).match(BRACKET);
  let at = end, reading = "", meaning: [number, number] | null = null;
  if (bracket) {
    at = end + bracket[0].length;
    if (isReading(bracket[1])) reading = bracket[1].trim(); else meaning = [at - 1 - bracket[1].length, at - 1];
  }
  let english: NoteSpan[] | null = meaning && sliceSpans(spans, ...meaning), next = at;
  const dash = text.slice(at).match(DASH);
  if (dash) {
    const after = at + dash[0].length;
    // Up to the next example: a marked one after a full stop, with its own bracket or dash.
    const then = ranges.find(([a, b]) => a > after && /(?:[.!?…~]["'”’)]?\s+|[。？！]["'”’」』)）]?\s*)$/.test(text.slice(after, a)) && (BRACKET.test(text.slice(b).replace(/^[.?!…。？！]+/, "")) || DASH.test(text.slice(b).replace(/^[.?!…。？！]+/, ""))));
    next = then ? then[0] : text.length;
    // A meaning in brackets before the dash is where it starts: "**ir** (to go) — irregular".
    const start = meaning ? meaning[0] - 1 : after, stop = text.slice(0, next).trimEnd().length;
    english = stop > start ? sliceSpans(spans, start, stop) : null;
  } else if (text.slice(at).trim() && !(bracket && ranges.some(([a]) => a >= at && !text.slice(at, a).trim()))) return null;
  const start = from + (text.slice(from, end).match(/^\s*/)?.[0].length ?? 0);
  return { example: { lead: null, korean: sliceSpans(spans, start, end), romanization: reading, english }, end: next };
}

function examplesFrom(spans: NoteSpan[]): LearnedExample[] | null {
  const text = spansText(spans), ranges = marked(spans), out: LearnedExample[] = [];
  for (let at = 0; text.slice(at).trim();) {
    const found = exampleAt(spans, text, ranges, at);
    if (!found) return null;
    out.push(found.example);
    at = found.end;
  }
  return out.length ? out : null;
}

/** A line's examples, one after another, each with how it's read and what it means; the text before the first ("With places: **Voy a
 *  casa.** — …") goes on it as its lead-in. Null when the line isn't examples, so it shows as it's written. */
export function learnedExamples(spans: NoteSpan[]): LearnedExample[] | null {
  const whole = examplesFrom(spans);
  if (whole) return whole;
  const text = spansText(spans);
  const first = marked(spans).find(([a]) => /(?::\s+|：\s*)$/.test(text.slice(0, a)));
  if (!first) return null;
  const rest = examplesFrom(sliceSpans(spans, first[0], text.length));
  if (!rest?.some((e) => e.english)) return null;
  rest[0] = { ...rest[0], lead: sliceSpans(spans, 0, text.slice(0, first[0]).trimEnd().length) };
  return rest;
}

/** A table cell or an answer: the words, and what's in brackets behind them: how they're read or what they mean. */
export function learnedCell(spans: NoteSpan[]): { korean: NoteSpan[]; romanization: string | null; english: string | null } {
  const text = spansText(spans), m = text.match(/^(.*?\S)\s*[(（]([^()（）]+)[)）]\s*$/);
  const whole = { korean: spans, romanization: null, english: null };
  if (!m || /[(（]/.test(m[1])) return whole;
  const isMarked = marked(spans).some(([a, b]) => a === 0 && b >= m[1].length);
  if (!isMarked && writtenIn(m[1]) !== "learned") return whole;
  const under = m[2].trim();
  return { korean: sliceSpans(spans, 0, m[1].length), ...(isReading(under) ? { romanization: under, english: null } : { romanization: null, english: under }) };
}

/** Where a text says how something is read, in brackets behind it, to hide it (Show Romanization off in Edit Guide). */
export function readingCuts(text: string): [number, number][] {
  if (learnedCode() === "en") return [...text.matchAll(/\s*[(（]\/[^()（）/]+\/[)）]/g)].map((m) => [m.index, m.index + m[0].length]);
  if (!learnedUnspaced()) return [];
  return [...text.matchAll(/(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー][.?!,~…。？！、]{0,3}["'”’」]?)\s*[(（]([^()（）]+)[)）]/gu)]
    .filter((m) => isReading(m[1])).map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
}
