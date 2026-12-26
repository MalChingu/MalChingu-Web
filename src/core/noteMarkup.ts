// A guide day's notes (written by Claude in simple Markdown) as blocks to show nicely.
// The same rules as Shared/NoteMarkup.swift and Android's core/NoteMarkup.kt; the three share their tests.
//
// Blocks: "## Heading", a line that is only **bold** (a heading too), "- " / "• " / "* " bullets,
// "1. " numbered items (both with a level: two spaces before the marker for each level below the first, up to 3) and paragraphs (one per line). Inside a block: **bold** for the key Korean
// forms, <u>underline</u> (inside or around bold), [한글] for a pronunciation (only when the brackets hold Hangul)
// and `code`, shown as plain text. A marker without its pair, or an empty pair, stays as it's written.
//
// Tables: a line starting with "|", the next line a separator ("|---|:---:|"), then each following "|" line a row.
// `rows[0]` is the header. At most 5 columns (the header's count); rows are cut or padded with empty cells to fit.
// "\|" is a "|" inside a cell. A "|" line without a separator under it stays a paragraph.
//
// Dialogue: ":::dialogue" on its own line, then one line per turn ("A: 어제 뭐 했어요? (eoje mwo haesseoyo?) — What
// did you do yesterday?"; the speaker is the text before the first ": "), until a line that is only ":::" (or the end
// of the notes). Callouts: "> [!tip] Optional title" (or [!mistake], [!irregular]), then its lines, each starting
// with ">", parsed as notes themselves; the next callout's first line starts a new one. Any other "> " line stays a
// paragraph as it's written.

import { OWN_WRITING } from "./koreanWords";
import { learnedCode } from "./learned";
import { learnedCell, learnedExamples, readingCuts } from "./learnedNotes";
import { readingStyle, shownReading } from "./readings";
import { isRomanization } from "./romanized";
import { sliceSpans, spansText, type NoteSpan } from "./spans";

export type { NoteSpan };
/** One turn of a dialogue: who says it (left out when the line names nobody) and what they say. */
export type NoteTurn = { speaker?: string; spans: NoteSpan[] };
export type CalloutTone = "tip" | "mistake" | "irregular";
/** `level` is a list item's depth, 2 or 3 (two spaces before the marker for each level); left out at the first. */
export type NoteBlock = {
  kind: "heading" | "bullet" | "numbered" | "paragraph" | "table" | "dialogue" | "callout";
  number?: number; level?: number;
  /** The line's text; a callout's title (empty without one); empty on tables and dialogues. */
  spans: NoteSpan[];
  /** A table's cells, row by row; the first row is the header. Only on tables, whose `spans` are empty. */
  rows?: NoteSpan[][][];
  /** A dialogue's turns, in order. Only on dialogues. */
  lines?: NoteTurn[];
  /** A callout's kind and what's inside it (notes blocks). Only on callouts. */
  tone?: CalloutTone;
  children?: NoteBlock[];
};

/** Most columns a table shows; more cells in a row are dropped. */
export const TABLE_COLUMNS = 5;

const HANGUL = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힯ힰ-퟿]/;
/** A dialogue turn's speaker: up to 24 characters before the first ": " ("A", "지호", "Teacher"). */
const SPEAKER = /^([^:：]{1,24}?)\s*(?::\s+|：\s*)(.+)$/;
/** A callout's first line: "> [!tip] Optional title". */
const CALLOUT = /^>\s*\[!(tip|mistake|irregular)\]\s*(.*)$/i;

export function noteBlocks(text: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  const lines = text.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    const line = raw.trim();
    if (!line) continue;
    if (/^:::\s*dialogue\s*$/i.test(line)) {
      const turns: NoteTurn[] = [];
      for (n++; n < lines.length && lines[n].trim() !== ":::"; n++) {
        const turn = lines[n].trim();
        if (!turn) continue;
        const m = turn.match(SPEAKER);
        turns.push(m ? { speaker: m[1].trim(), spans: noteSpans(m[2]) } : { spans: noteSpans(turn) });
      }
      blocks.push({ kind: "dialogue", spans: [], lines: turns });
      continue;
    }
    const callout = line.match(CALLOUT);
    if (callout) {
      const inside: string[] = [];
      // Its lines run until a line that isn't "> …", or the next callout.
      while (n + 1 < lines.length && lines[n + 1].trim().startsWith(">") && !CALLOUT.test(lines[n + 1].trim())) {
        inside.push(lines[++n].replace(/^\s*>\s?/, ""));
      }
      blocks.push({ kind: "callout", tone: callout[1].toLowerCase() as CalloutTone, spans: noteSpans(callout[2].trim()),
        children: noteBlocks(inside.join("\n")) });
      continue;
    }
    const header = tableCells(line);
    const rule = header && n + 1 < lines.length ? tableCells(lines[n + 1].trim()) : null;
    if (header && rule && rule.every((c) => /^:?-+:?$/.test(c))) {
      const width = Math.min(TABLE_COLUMNS, header.length);
      const row = (cells: string[]) => Array.from({ length: width }, (_, i) => noteSpans(cells[i] ?? ""));
      const rows = [row(header)];
      n += 2;
      for (; n < lines.length; n++) {
        const cells = tableCells(lines[n].trim());
        if (!cells) break;
        rows.push(row(cells));
      }
      n--;
      blocks.push({ kind: "table", spans: [], rows });
      continue;
    }
    const indent = raw.match(/^[ \t]*/)![0].replace(/\t/g, "  ").length;
    const level = Math.min(3, 1 + Math.floor(indent / 2));
    const deep = level > 1 ? { level } : {};
    let m: RegExpMatchArray | null;
    if ((m = line.match(/^#{1,6}\s+(.+)$/)) || (m = line.match(/^\*\*([^*]+)\*\*:?$/))) {
      blocks.push({ kind: "heading", spans: noteSpans(withoutColon(m[1])) });
    } else if ((m = line.match(/^[-•*–]\s+(.+)$/))) {
      blocks.push({ kind: "bullet", ...deep, spans: noteSpans(m[1]) });
    } else if ((m = line.match(/^(\d{1,3})[.)]\s+(.+)$/))) {
      blocks.push({ kind: "numbered", number: Number(m[1]), ...deep, spans: noteSpans(m[2]) });
    } else {
      blocks.push({ kind: "paragraph", spans: noteSpans(line) });
    }
  }
  return blocks;
}

/** A table line's cells, trimmed ("\\|" is a "|" in a cell); null when the line doesn't start with "|". */
function tableCells(line: string): string[] | null {
  if (!line.startsWith("|")) return null;
  let body = line.slice(1);
  if (body.endsWith("|") && !body.endsWith("\\|")) body = body.slice(0, -1);
  const cells: string[] = [];
  let cell = "";
  for (let i = 0; i < body.length; i++) {
    if (body[i] === "\\" && body[i + 1] === "|") { cell += "|"; i++; continue; }
    if (body[i] === "|") { cells.push(cell.trim()); cell = ""; continue; }
    cell += body[i];
  }
  cells.push(cell.trim());
  return cells;
}

const CELL_BRACKET = new RegExp(String.raw`^(.*[가-힣].*?)\s*[(（]([^()（）가-힣]*${OWN_WRITING}[^()（）가-힣]*)[)）]\s*$`, "u");
const OTHER_BRACKET = new RegExp(String.raw`[(（][^()（）가-힣]*${OWN_WRITING}`, "u");

/** A table cell split for showing: the Korean (its spans) and what's in brackets after it, shown muted under it: its
 *  `romanization`, or its meaning (`english`), which stays when the guide hides romanization. "마<u>셔</u>요 (masyeoyo)" →
 *  마셔요 (셔 underlined) and "masyeoyo"; "마시다 (to drink)" → 마시다 and "to drink". Both null when the cell isn't Korean
 *  followed by one bracket of Latin, Chinese or Japanese writing (a header, "ㅏ / ㅗ", English, two romanized forms). */
export function cellParts(spans: NoteSpan[]): { korean: NoteSpan[]; romanization: string | null; english: string | null } {
  if (learnedCode() !== "ko") return learnedCell(spans);
  const text = spans.map((s) => s.text).join("");
  const m = text.match(CELL_BRACKET);
  // Two romanized forms in one cell ("마셔요 (masyeoyo) / 마셨어요 (masyeosseoyo)") stay as written.
  if (!m || OTHER_BRACKET.test(m[1])) return { korean: spans, romanization: null, english: null };
  const under = m[2].trim();
  const romanized = isRomanization(under, m[1]);
  return { korean: sliceSpans(spans, 0, m[1].length), romanization: romanized ? under : null, english: romanized ? null : under };
}

function withoutColon(text: string): string {
  return text.trim().replace(/[:：]$/, "").trim();
}

export function noteSpans(text: string): NoteSpan[] {
  const spans: NoteSpan[] = [];
  let under = false;
  const add = (kind: NoteSpan["kind"], piece: string, underline = under && kind !== "pron") => {
    if (!piece) return;
    const last = spans[spans.length - 1];
    if (kind === "text" && last?.kind === "text" && !!last.underline === underline) last.text += piece;
    else spans.push(underline ? { kind, text: piece, underline: true } : { kind, text: piece });
  };
  // Bold text, with any underlined part of it (**a <u>b</u>**) as its own span.
  const addBold = (inner: string) => {
    let j = 0;
    while (j < inner.length) {
      const open = under ? -1 : inner.indexOf("<u>", j);
      const close = open < 0 ? -1 : inner.indexOf("</u>", open + 3);
      if (open < 0 || close < 0) { add("bold", inner.slice(j)); return; }
      add("bold", inner.slice(j, open));
      add("bold", inner.slice(open + 3, close), true);
      j = close + 4;
    }
  };
  let i = 0;
  while (i < text.length) {
    if (text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) { addBold(text.slice(i + 2, end)); i = end + 2; continue; }
      add("text", "**"); i += 2; continue;
    }
    if (!under && text.startsWith("<u>", i)) {
      const end = text.indexOf("</u>", i + 3);
      if (end > i + 3) { under = true; i += 3; continue; }
    }
    if (under && text.startsWith("</u>", i)) { under = false; i += 4; continue; }
    if (text[i] === "[") {
      const end = text.indexOf("]", i + 1);
      const inner = end > i + 1 ? text.slice(i + 1, end) : "";
      if (inner && HANGUL.test(inner) && !inner.includes("[")) { add("pron", inner); i = end + 1; continue; }
    }
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) { add("text", text.slice(i + 1, end)); i = end + 1; continue; }
    }
    add("text", text[i]); i++;
  }
  return spans;
}

/** The romanization a note line is missing: when a bullet, numbered item or paragraph starts with a Korean sentence
 *  ("강아지랑 고양이는 춤을 춰요. — The dog and the cat dance.") and nothing in it is romanized in brackets, the
 *  romanization of that Korean (up to the English: a dash, a bracket or a word in Latin letters). Null for headings,
 *  lines that start in English (grammar rules) or are already romanized, and Korean shorter than two syllables. */
/** A bracket of Latin, Chinese or Japanese writing after Korean, and the dash or "=" before a line's English ("english"
 *  here is the learner's own language; Chinese writes its dash double, without spaces). */
const ROMAN_BRACKET = new RegExp(String.raw`^\s*[(（]([^()（）가-힣]*${OWN_WRITING}[^()（）가-힣]*)[)）]`, "u");
const ENGLISH_DASH = /^\s*(?:(?:[—–-]|=)\s+|——\s*)/;
/** Where a note line's Korean ends: at a dash or "=" before the English, a bracket, or a word of the learner's own
 *  language. A bracket right after a syllable holding one or two syllables, like 게임(을), is an optional particle and
 *  part of the Korean. -1 when the Korean runs to the end. */
const KOREAN_ENDS = new RegExp(String.raw`\s[—–\-]\s|——|\s=\s|[(（]|${OWN_WRITING}`, "gu");
function koreanStop(text: string): number {
  for (const m of text.matchAll(KOREAN_ENDS)) {
    const i = m.index ?? 0;
    if ((m[0] === "(" || m[0] === "（") && i > 0 && /[가-힣]/.test(text[i - 1]) && /^[(（][가-힣]{1,2}[)）]/.test(text.slice(i))) continue;
    return i;
  }
  return -1;
}

export function noteRomanization(block: NoteBlock, romanize: (korean: string) => string): string | null {
  if (block.kind === "heading" || learnedCode() !== "ko") return null;
  const text = block.spans.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim();
  if (!/^[가-힣]/.test(text)) return null;
  // Already romanized: "(jeoneun keopineun joahago)".
  if (/\([^()가-힣]*[a-z]{2,}[^()가-힣]*\)/.test(text)) return null;
  const end = koreanStop(text);
  const korean = (end < 0 ? text : text.slice(0, end)).replace(/[\s→:,;：，；、]+$/, "").trim();
  if ((korean.match(/[가-힣]/g)?.length ?? 0) < 2) return null;
  return romanize(korean).trim();
}

/** A note line that teaches a Korean sentence, in its three parts: the Korean (its spans, so bold forms stay), its
 *  romanization (the one written in brackets after it, else made by `romanize`) and the English after a dash or "=", or
 *  in the brackets ("마시다 (to drink)"); null when there's none. The apps show each on its own line. A lead-in before the sentence ("하고 works after any
 *  noun: 동생하고 식당에 갔어요. — …") is `lead`, shown on a line above it; then the English is required. Null when
 *  the line isn't that shape: a heading, a line that starts in English with no such lead-in, Korean shorter than two
 *  syllables, or something else after the Korean ("씻었어요 [씨서써요] means washed"); those show as they are, with
 *  `noteRomanization` under them. */
export interface NoteLineParts { lead: NoteSpan[] | null; korean: NoteSpan[]; romanization: string; english: NoteSpan[] | null }

/** The colon after a lead-in, before the Korean example. */
const LEAD_IN = /(?::\s+|：\s*)[가-힣]/;

export function noteLineParts(block: NoteBlock, romanize: (korean: string) => string): NoteLineParts | null {
  if (block.kind === "heading") return null;
  if (learnedCode() !== "ko") {
    const examples = learnedExamples(block.spans);
    return examples?.length === 1 ? examples[0] : null;
  }
  const whole = exampleParts(block.spans, romanize);
  if (whole) return whole;
  // A lead-in: everything up to ": " before the Korean example.
  const text = block.spans.map((s) => s.text).join("");
  const colon = text.search(LEAD_IN);
  if (colon < 0) return null;
  const start = colon + 1 + (text.slice(colon + 1).match(/^\s+/)?.[0].length ?? 0);
  const rest = exampleParts(sliceSpans(block.spans, start, text.length), romanize);
  if (!rest || !rest.english) return null;
  return { ...rest, lead: sliceSpans(block.spans, 0, colon + 1) };
}

/** The bracket after a line's Korean (`korean`, up to character `at` of the text): its romanization, or else where its
 *  meaning is inside it ("마시다 (to drink)"). `end` is where the text goes on after it (`at` without a bracket). */
function bracketAfter(text: string, at: number, korean: string): { roman: string | null; meaning: [number, number] | null; end: number } {
  const m = text.slice(at).match(ROMAN_BRACKET);
  if (!m) return { roman: null, meaning: null, end: at };
  const end = at + m[0].length;
  if (isRomanization(m[1], korean, ENGLISH_DASH.test(text.slice(end)))) return { roman: m[1].trim(), meaning: null, end };
  return { roman: null, meaning: [end - 1 - m[1].length, end - 1], end };
}

function exampleParts(spans: NoteSpan[], romanize: (korean: string) => string): NoteLineParts | null {
  const text = spans.map((s) => s.text).join("");
  if (!/^[가-힣]/.test(text)) return null;
  const found = koreanStop(text);
  const stop = found < 0 ? text.length : found;
  const koreanEnd = text.slice(0, stop).replace(/\s+$/, "").length;
  const { roman, meaning, end: at } = bracketAfter(text, stop, text.slice(0, koreanEnd));
  let english: NoteSpan[] | null = null;
  const dash = text.slice(at).match(ENGLISH_DASH);
  if (dash) {
    // A meaning in brackets before the dash is where the English starts: "우리 (we, our) — used for family".
    const start = meaning ? meaning[0] - 1 : at + dash[0].length;
    english = start < text.length ? sliceSpans(spans, start, text.length) : null;
  } else if (text.slice(at).trim()) {
    return null;
  } else if (meaning) {
    english = sliceSpans(spans, ...meaning);
  }
  const korean = sliceSpans(spans, 0, koreanEnd);
  const spoken = korean.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim();
  if ((spoken.match(/[가-힣]/g)?.length ?? 0) < 2) return null;
  return { lead: null, korean, romanization: roman ?? romanize(spoken).trim(), english };
}

/** Only the Hangul syllables, for comparing a tapped form with a line's Korean. */
const syllables = (text: string) => Array.from(text).filter((c) => /[가-힣]/.test(c)).join("");

/** The English a note line already gives for a tapped form: when the form is the line's whole Korean example
 *  (spaces, dots and punctuation aside), the line's English; else null, and the word pop-up looks the form up as
 *  usual. "아무것도 안 했어요" on "- **아무것도 안 했어요.** — I didn't do anything." → "I didn't do anything." */
export function noteMeaning(form: string, block: NoteBlock, romanize: (korean: string) => string): string | null {
  const parts = noteLineParts(block, romanize);
  if (!parts?.english) return null;
  const same = learnedCode() === "ko" ? syllables : (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const tapped = same(form);
  if (!tapped || tapped !== same(spansText(parts.korean))) return null;
  const english = parts.english.map((s) => s.text).join("").trim();
  return english || null;
}

// ---------------------------------------------------------------- newer guide days (notes_format 2)
// Days the connector saved from version 1.15 on show their example lines with Listen, split a line that teaches
// more than one sentence, and fold long notes into their sections. Older days keep noteLineParts' single example.

/** Where one example's English may end and another example start: after a full stop, ? or !, before Korean. */
const NEXT_EXAMPLE = /(?:[.!?…~]["'”’)）]?\s+|[。？！]["'”’」』)）]?\s*)(?=[가-힣])/g;

/** Whether text starts a Korean example: Korean followed by its (romanization) or by "— English". */
function startsExample(text: string): boolean {
  if (!/^[가-힣]/.test(text)) return false;
  const stop = koreanStop(text);
  if (stop < 0) return false;
  return ROMAN_BRACKET.test(text.slice(stop)) || ENGLISH_DASH.test(text.slice(stop));
}

/** A line's Korean examples, one after another: each Korean, then its (romanization) or one made by `romanize`, then
 *  its English after a dash or "=", or in the brackets. A new example starts after an example's bracket, or after a
 *  sentence of its English when Korean with its own romanization or English follows. Null when the line isn't only examples. */
function examplesFrom(spans: NoteSpan[], romanize: (korean: string) => string): NoteLineParts[] | null {
  const text = spans.map((s) => s.text).join("");
  const out: NoteLineParts[] = [];
  let pos = 0;
  for (;;) {
    pos += text.slice(pos).match(/^\s*/)![0].length;
    if (pos >= text.length) break;
    const rest = text.slice(pos);
    if (!/^[가-힣]/.test(rest)) return null;
    const found = koreanStop(rest);
    const stop = found < 0 ? rest.length : found;
    const koreanEnd = rest.slice(0, stop).replace(/\s+$/, "").length;
    const { roman, meaning, end: at } = bracketAfter(rest, stop, rest.slice(0, koreanEnd));
    let english: NoteSpan[] | null = null;
    let next: number;
    const dash = rest.slice(at).match(ENGLISH_DASH);
    if (dash) {
      const after = at + dash[0].length;
      const start = meaning ? meaning[0] - 1 : after;
      next = rest.length;
      for (const m of rest.slice(after).matchAll(NEXT_EXAMPLE)) {
        const cut = after + (m.index ?? 0) + m[0].length;
        if (startsExample(rest.slice(cut))) { next = cut; break; }
      }
      const end = rest.slice(0, next).replace(/\s+$/, "").length;
      english = end > start ? sliceSpans(spans, pos + start, pos + end) : null;
    } else {
      const after = rest.slice(at);
      if (after.trim() && !((roman || meaning) && /^\s*[가-힣]/.test(after))) return null;
      if (meaning) english = sliceSpans(spans, pos + meaning[0], pos + meaning[1]);
      next = at;
    }
    const korean = sliceSpans(spans, pos, pos + koreanEnd);
    const spoken = korean.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim();
    if ((spoken.match(/[가-힣]/g)?.length ?? 0) < 2) return null;
    out.push({ lead: null, korean, romanization: roman ?? romanize(spoken).trim(), english });
    pos += next;
  }
  return out.length ? out : null;
}

/** A note line's examples on a newer day: like noteLineParts, but a line teaching several sentences
 *  ("버스가 안 왔어요. (beoseuga an wasseoyo.) 그래서 늦었어요. (geuraeseo neujeosseoyo.) — …") gives one example per
 *  sentence, each shown as Korean with Listen, romanization and English. A lead-in goes on the first. Null when the
 *  line isn't examples (it shows as written). */
export function noteExamples(block: NoteBlock, romanize: (korean: string) => string): NoteLineParts[] | null {
  if (block.kind === "heading" || block.kind === "table" || block.kind === "dialogue" || block.kind === "callout") return null;
  if (learnedCode() !== "ko") return learnedExamples(block.spans);
  const whole = examplesFrom(block.spans, romanize);
  if (whole) return whole;
  const text = block.spans.map((s) => s.text).join("");
  const colon = text.search(LEAD_IN);
  if (colon < 0) return null;
  const start = colon + 1 + (text.slice(colon + 1).match(/^\s+/)?.[0].length ?? 0);
  const rest = examplesFrom(sliceSpans(block.spans, start, text.length), romanize);
  if (!rest || !rest.some((e) => e.english)) return null;
  rest[0] = { ...rest[0], lead: sliceSpans(block.spans, 0, colon + 1) };
  return rest;
}

/** A table cell that's a whole example, or several, each with what it means after a dash: "우리 게임했어요. (uri geimhaesseoyo.) — We played
 *  games." It's shown like any other example, each part on a line of its own. Null for a word, a form or a header, which cellParts splits. */
export function cellExamples(spans: NoteSpan[], romanize: (korean: string) => string): NoteLineParts[] | null {
  const { romanization, english } = cellParts(spans);
  if (romanization || english) return null;
  const examples = noteExamples({ kind: "paragraph", spans }, romanize);
  return examples?.some((e) => e.english) ? examples : null;
}

/** A bracket of Latin letters right after Korean (and its full stop or ?): "가요. (gayo.)", "가요 (go)". */
const INLINE_BRACKET = /(?<=[가-힣][.?!,~…。？！]{0,3}["'”’]?)\s*[(（]([^()（）가-힣]*[A-Za-z]{2,}[^()（）가-힣]*)[)）]/g;

/** Where a text has romanization in brackets after its Korean, for hiding it. Brackets with a meaning aren't in it. */
function romanizationCuts(text: string): [number, number][] {
  if (learnedCode() !== "ko") return readingCuts(text);
  return [...text.matchAll(INLINE_BRACKET)].filter((m) => isRomanization(m[1], text.slice(0, m.index)))
    .map((m) => [m.index ?? 0, (m.index ?? 0) + m[0].length]);
}

/** Text without the romanization written after its Korean, for a guide with Show Romanization off in Edit Guide. What
 *  brackets say in English stays: "마시다 (to drink)". */
export function withoutRomanizationText(text: string): string {
  let out = "", at = 0;
  for (const [from, to] of romanizationCuts(text)) { out += text.slice(at, from); at = to; }
  return out + text.slice(at);
}

/** What a reading is of: the Korean, Japanese or Chinese right before its bracket. */
const READ_TEXT = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々](?:[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々\d\s.,!?…~。、，！？"'“”‘’]*[^\s])?$/u;
/** Where a text's readings aren't what its reader is shown (core/readings.ts), and what they are instead: "図書館 (toshokan)" is
 *  "図書館 (としょかん)" to a Korean speaker. */
function readingChanges(text: string): [number, number, string][] {
  if (readingStyle() === "as given") return [];
  return romanizationCuts(text).map(([from, to]) => {
    const [, open, given, close] = text.slice(from, to).match(/^(\s*[(（])([\s\S]*)([)）])$/)!;
    const shown = shownReading(text.slice(0, from).match(READ_TEXT)?.[0] ?? "", given.trim());
    return [from, to, shown && open + shown + close];
  });
}

/** A text with its readings as they're shown: an exercise's prompt or answer. */
export function shownReadingsText(text: string): string {
  let out = "", at = 0;
  for (const [from, to, shown] of readingChanges(text)) { out += text.slice(at, from) + shown; at = to; }
  return out + text.slice(at);
}

/** The same for a line of the notes. */
export function shownReadings(spans: NoteSpan[]): NoteSpan[] {
  const text = spans.map((s) => s.text).join(""), changes = readingChanges(text);
  if (!changes.length) return spans;
  const out: NoteSpan[] = [];
  let at = 0;
  for (const [from, to, shown] of changes) {
    out.push(...sliceSpans(spans, at, from));
    if (shown) out.push({ ...sliceSpans(spans, from, from + 1)[0], text: shown });
    at = to;
  }
  return [...out, ...sliceSpans(spans, at, text.length)];
}

/** Spans without the romanization written after their Korean (empty spans dropped; the others keep their kind). */
export function withoutRomanization(spans: NoteSpan[]): NoteSpan[] {
  const cuts = romanizationCuts(spans.map((s) => s.text).join(""));
  if (!cuts.length) return spans;
  const out: NoteSpan[] = [];
  let at = 0;
  for (const s of spans) {
    let kept = "";
    for (let i = 0; i < s.text.length; i++) {
      const c = at + i;
      if (!cuts.some(([a, b]) => c >= a && c < b)) kept += s.text[i];
    }
    if (kept) out.push({ ...s, text: kept });
    at += s.text.length;
  }
  return out;
}

const UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー]/gu;

/** How many words notes have, for their length limit (the connector's: 400 on a free account, 2,000 on Pro) and
 *  for folding long notes: every piece between spaces with a letter or digit in it (Korean, romanization, English),
 *  or every two characters of Chinese and Japanese, which have no spaces. List markers, "#", "**", "<u>", backticks,
 *  table pipes and rules, ":::" lines and "[!tip]" are left out. */
export function noteWordCount(text: string): number {
  let count = 0;
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.trim();
    if (!line || line.startsWith(":::")) continue;
    if (/^[|:\-\s]+$/.test(line) && line.includes("-")) continue;
    for (let before = ""; before !== line;) {
      before = line;
      line = line.replace(/^(?:>\s?|#{1,6}\s+|[-•*–]\s+|\d{1,3}[.)]\s+|\[![A-Za-z]+\]\s*)/, "").trimStart();
    }
    const body = line.replace(/\*\*|<\/?u>|`/g, "").replace(/\|/g, " ");
    for (const word of body.split(/\s+/)) {
      const rest = word.replace(UNSPACED, "");
      count += Math.ceil((word.length - rest.length) / 2) + (/[\p{Script=Latin}0-9가-힣]/u.test(rest) ? 1 : 0);
    }
  }
  return count;
}

/** Notes longer than this many words fold into their sections on newer days. */
export const NOTE_FOLD_WORDS = 400;

/** Notes split at their headings: what comes before the first heading (heading null), then each heading with the
 *  blocks under it. Empty groups are left out. */
export function noteSections(blocks: NoteBlock[]): { heading: NoteBlock | null; blocks: NoteBlock[] }[] {
  const out: { heading: NoteBlock | null; blocks: NoteBlock[] }[] = [];
  let current: { heading: NoteBlock | null; blocks: NoteBlock[] } = { heading: null, blocks: [] };
  for (const b of blocks) {
    if (b.kind === "heading") {
      if (current.heading || current.blocks.length) out.push(current);
      current = { heading: b, blocks: [] };
    } else current.blocks.push(b);
  }
  if (current.heading || current.blocks.length) out.push(current);
  return out;
}
