// A guide's notes and exercises when it teaches a language other than Korean. Korean is told apart by its letters; Spanish and English
// aren't, so Claude writes everything in the learned language in **bold** there, the part a line is about underlined inside it:
//
//   - **Voy <u>a la escuela</u>.** — I go to school.
//   - **学校<u>に</u>行きます。** (gakkou ni ikimasu.) — I go to school.
//
// noteMarkup.ts and practice.ts ask here when the language isn't Korean. Where the bold is missing, the words decide (writtenIn).
// The same rules as Shared/LearnedNotes.swift and Android's core/LearnedNotes.kt; the three share learned.cases.json.

import { isLearnedWord, isOwnWord, learnedCode, learnedUnspaced, piecesOf, writtenIn } from "./learned";
import { listedSpans, MEANING_BESIDE, sliceSpans, spansText, type NoteSpan } from "./spans";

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

/** What may stand before a marked example: quotes, a Spanish ¿ or ¡, a reply's arrow, a ✅ or ❌. */
const OPENS = /^[\s"“'¿¡→✅❌✓✗]*$/;
/** Between two forms of one example: "**飲む** (nomu) → **飲みました** (nomimashita)". */
const LINK = /^\s*([→/])\s*/;
/** Where a line may go on with an example: after a full stop, ?, ! or a colon. */
const BEFORE_EXAMPLE = /(?:[.!?…~]["'”’)]?\s+|[。？！]["'”’」』)）]?\s*|:\s+|：\s*)(?:→\s*)?$/;
/** More about a form, right after how it's read: "**行く** (iku): irregular". */
const MORE = /^[:：,，.。]\s*/;

/** The examples a line is from a place to its end, one after another; null when it's anything else. `loose` is for a table's cell and where
 *  words are listed: what they mean may come right after how they're read, "**行く** (iku) to go". */
function examplesFrom(spans: NoteSpan[], ranges: [number, number][], from: number, loose = false): LearnedExample[] | null {
  const text = spansText(spans), korean: NoteSpan[] = [], readings: string[] = [];
  let at = from + text.slice(from).search(/\S|$/), meaning: [number, number] | null = null, bracket: RegExpMatchArray | null;
  const starts = (place: number) => ranges.find(([a]) => a >= place && OPENS.test(text.slice(place, a)));
  for (;;) {
    const bold = starts(at);
    let end: number;
    if (bold) end = bold[1] + (text.slice(bold[1]).match(/^[.?!…。？！"”'’]+/)?.[0].length ?? 0);
    else {
      // Not marked: what's before the dash or bracket, when its words are the learned language's. (What a line says before a marked example isn't.)
      const stop = text.slice(at).search(STOP), marks = ranges.find(([a]) => a > at && a < at + stop);
      if (stop < 1 || writtenIn(text.slice(at, at + stop)) !== "learned" || (marks && writtenIn(text.slice(at, marks[0])) === "own")) return null;
      end = at + text.slice(at, at + stop).trimEnd().length;
    }
    korean.push(...sliceSpans(spans, at, end));
    bracket = text.slice(end).match(BRACKET);
    at = end + (bracket?.[0].length ?? 0);
    meaning = null;
    if (bracket && isReading(bracket[1])) readings.push(bracket[1].trim());
    else if (bracket) meaning = [at - 1 - bracket[1].length, at - 1];
    const link = bracket && !meaning ? text.slice(at).match(LINK) : null;
    if (!link || !starts(at + link[0].length)) break;
    korean.push({ kind: "text", text: ` ${link[1]} ` });
    readings.push(link[1]);
    at += link[0].length;
  }
  const and = (english: NoteSpan[] | null, after: LearnedExample[] = []): LearnedExample[] =>
    [{ lead: null, korean, romanization: readings.join(" "), english: english?.length ? english : null }, ...after];
  const inBracket = () => meaning && sliceSpans(spans, ...meaning);
  /** Whether a marked part is an example itself: how it's read, or what it means, comes right after it. */
  const isExample = ([, b]: [number, number]) => { const rest = text.slice(b).replace(/^[.?!…。？！]+/, ""); return BRACKET.test(rest) || DASH.test(rest); };
  const tail = text.slice(at), dash = tail.match(DASH), more = dash || !readings.length || meaning ? null : tail.match(MORE);
  if (dash || (more && tail.slice(more[0].length).trim())) {
    const after = at + (dash ?? more)![0].length, now = more && starts(after);
    const next = now && isExample(now) ? examplesFrom(spans, ranges, after) : null;
    if (next) return and(null, next);
    // A meaning in brackets before the dash is where it starts: "**ir** (to go) — irregular".
    const start = meaning ? meaning[0] - 1 : after, upTo = (end: number) => sliceSpans(spans, start, text.slice(0, end).trimEnd().length);
    // "**昨日** (きのう), yesterday, **今日** (きょう), today" is a sentence that goes on.
    const goesOn = (end: number) => !!more && !/^[:：]/.test(more[0]) && ranges.some((r) => r[0] >= after && r[0] < end && BRACKET.test(text.slice(r[1])));
    for (const range of ranges) {
      if (range[0] <= after || !BEFORE_EXAMPLE.test(text.slice(after, range[0])) || !isExample(range)) continue;
      const cut = range[0] - (text.slice(after, range[0]).match(/→\s*$/)?.[0].length ?? 0), then = examplesFrom(spans, ranges, cut);
      if (then) return goesOn(cut) ? null : and(upTo(cut), then);
    }
    return goesOn(text.length) ? null : and(upTo(text.length));
  }
  if (/^[.,:;!?。！？]*\s*$/.test(tail)) return and(inBracket());
  const beside = loose && readings.length && !meaning && !ranges.some(([a]) => a >= at) && writtenIn(tail) !== "learned" ? tail.match(MEANING_BESIDE) : null;
  if (beside) return and(sliceSpans(spans, at + beside[0].length, text.trimEnd().length));
  const next = bracket && starts(at) ? examplesFrom(spans, ranges, at) : null;
  return next && and(inBracket(), next);
}

/** The examples of a line, or of one thing it lists: all of it, or what's after a lead-in ("With places: **Voy a casa.** — …"). */
function linesExamples(spans: NoteSpan[], loose: boolean): LearnedExample[] | null {
  const ranges = marked(spans), text = spansText(spans), whole = examplesFrom(spans, ranges, 0, loose);
  if (whole) return whole;
  for (const [a] of ranges) {
    if (!BEFORE_EXAMPLE.test(text.slice(0, a))) continue;
    const rest = examplesFrom(spans, ranges, a, loose);
    if (!rest?.every((e) => e.romanization || e.english)) continue;
    rest[0] = { ...rest[0], lead: sliceSpans(spans, 0, text.slice(0, a).trimEnd().length) };
    return rest;
  }
  return null;
}

/** A line's examples, or a table cell's, by the same rules as Korean's (noteMarkup.ts): one per sentence, or per thing it lists with " · "
 *  between them. A lead-in goes on the one it's before. Null when the line isn't examples, so it shows as it's written. */
export function learnedExamples(spans: NoteSpan[], cell = false): LearnedExample[] | null {
  const pieces = listedSpans(spans, (piece) => marked(piece).length > 0);
  if (pieces.length > 1) return pieces.flatMap((piece) => linesExamples(piece, true) ?? [{ lead: null, korean: piece, romanization: "", english: null }]);
  const examples = linesExamples(spans, cell);
  return cell && examples?.length === 1 && !examples[0].romanization && !examples[0].english ? null : examples;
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
