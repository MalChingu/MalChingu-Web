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
import { listedSpans, MEANING_BESIDE, sliceSpans, spansText, type NoteSpan } from "./spans";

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
const OWN = new RegExp(OWN_WRITING, "u");
const ENGLISH_DASH = /^\s*(?:(?:[—–-]|=)\s+|——\s*)/;
/** Where a note line's Korean ends: at a dash or "=" before the English, a bracket, or a word of the learner's own
 *  language. A bracket right after a syllable holding one or two syllables, like 게임(을), is an optional particle and
 *  part of the Korean. -1 when the Korean runs to the end. */
const KOREAN_ENDS = new RegExp(String.raw`\s[—–\-]\s|——|\s=\s|[(（]|${OWN_WRITING}`, "gu");
function koreanStop(text: string): number {
  for (const m of text.matchAll(KOREAN_ENDS)) {
    const i = m.index ?? 0;
    if ((m[0] === "(" || m[0] === "（") && i > 0 && /[가-힣]/.test(text[i - 1]) && /^[(（][가-힣]{1,2}[)）]/.test(text.slice(i))) continue;
    // "쉬 + 었어요 = 쉬었어요": only Korean after it.
    if (/^\s=\s$/.test(m[0]) && !OWN.test(text.slice(i))) continue;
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

/** One example, in its parts: the Korean (its spans, so bold forms stay), its romanization (written in brackets after it, else made by the app)
 *  and what it means or what's said of it, null when there's nothing. `lead` is what comes before it ("하고 works after any noun:"), on a line
 *  above it. */
export interface NoteLineParts { lead: NoteSpan[] | null; korean: NoteSpan[]; romanization: string; english: NoteSpan[] | null }

/** The bracket right after a place in a text, unless it's Korean: where what's inside goes from and to, and where the text goes on. It may hold a
 *  bracket itself: "장(을) 보다 (jang(eul) boda)". */
function bracketAt(text: string, at: number): { from: number; to: number; end: number } | null {
  const open = at + text.slice(at).search(/\S|$/);
  let depth = 0;
  for (let i = open; /[(（]/.test(text[open] ?? "") && i < text.length; i++) {
    if (/[(（]/.test(text[i])) depth++;
    else if (/[)）]/.test(text[i]) && --depth === 0) {
      const inside = text.slice(open + 1, i);
      return OWN.test(inside) ? { from: open + 1, to: i, end: i + 1 } : null;
    }
  }
  return null;
}

/** The bracket after a line's Korean (`korean`, up to character `at` of the text): its romanization, or else where its
 *  meaning is inside it ("마시다 (to drink)"). `end` is where the text goes on after it (`at` without a bracket). */
function bracketAfter(text: string, at: number, korean: string): { roman: string | null; meaning: [number, number] | null; end: number } {
  const b = bracketAt(text, at);
  if (!b) return { roman: null, meaning: null, end: at };
  const inside = text.slice(b.from, b.to);
  if (!/[가-힣]/.test(inside) && isRomanization(inside, korean, ENGLISH_DASH.test(text.slice(b.end)))) return { roman: inside.trim(), meaning: null, end: b.end };
  return { roman: null, meaning: [b.from, b.to], end: b.end };
}

/** Only the Hangul syllables, for comparing a tapped form with a line's Korean. */
const syllables = (text: string) => Array.from(text).filter((c) => /[가-힣]/.test(c)).join("");

/** The English a note line already gives for a tapped form: when the form is the whole Korean of one of the line's examples
 *  (spaces, dots and punctuation aside), that example's English; else null, and the word pop-up looks the form up as
 *  usual. "아무것도 안 했어요" on "- **아무것도 안 했어요.** — I didn't do anything." → "I didn't do anything." */
export function noteMeaning(form: string, block: NoteBlock, romanize: (korean: string) => string): string | null {
  const same = learnedCode() === "ko" ? syllables : (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const tapped = same(form);
  const example = tapped ? noteExamples(block, romanize)?.find((e) => e.english && same(spansText(e.korean)) === tapped) : undefined;
  return (example?.english && spansText(example.english).trim()) || null;
}

// ---------------------------------------------------------------- examples, the same everywhere
// Wherever an example is, in a line, a list, a tip or a table's cell, it's shown the same way: the Korean, how it's read under it without
// brackets, and what it means, each on a line of its own. Several on one line come under each other, and what stood between them (a full
// stop, a comma, " · ") goes. Forms with an arrow or a slash stay together. Only in the middle of a sentence do brackets stay.

/** Where an example may start: Korean, also after a reply's arrow, a ✅ or ❌, or an ending's dash. */
const START = String.raw`(?:→\s*)?(?:[✅❌✓✗]\s*)?[-~～]?[가-힣]`;
const STARTS = new RegExp(`^${START}`, "u");
/** Between two forms of one example: "좋아요 (joayo) → 좋아서 (joaseo)", "마셔요 (masyeoyo) / 마셨어요 (masyeosseoyo)". */
const LINK = /^\s*([→/])\s*(?=(?:[✅❌✓✗]\s*)?[-~～]?[가-힣])/u;
/** What a line says before an example: up to a full stop, ?, ! or a colon, with Korean after it. */
const BEFORE_EXAMPLE = new RegExp(String.raw`(?:[.!?…~]["'”’)）]?\s+|[。？！]["'”’」』)）]?\s*|:\s+|：\s*)(?=${START})`, "gu");
/** More about a form, right after its bracket: "예뻐서 (yeppeoseo): ㅡ drops", "제 (je), my polite". */
const MORE = /^[:：,，.。]\s+/;
/** Another word with how it's read, in what's said of an example without a dash: "어제 (eoje), yesterday, 오늘 (oneul), today" and "갔어요
 *  (gasseoyo). It's the same with 만나다 (mannada)." are sentences, and stay as they're written: a line is all examples or all text. */
const READ_TOO = /[가-힣][.?!]?\s*[(（][A-Za-z][^()（）]*[)）]/;
/** Romanized by the app: without the ✅ and ❌ of a common mistake. */
const inLetters = (korean: string, romanize: (korean: string) => string) => romanize(korean.replace(/[✅❌✓✗]\s*/g, "")).replace(/\s+/g, " ").trim();

/** `read`: its romanization is written there. `said`: what it means is written after it, not only in a bracket. */
type Example = NoteLineParts & { read: boolean; said: boolean };

/** Whether text starts a Korean example: Korean followed by its (romanization) or by "— English". */
function startsExample(text: string): boolean {
  if (!STARTS.test(text)) return false;
  const stop = koreanStop(text);
  return stop >= 0 && (!!bracketAt(text, stop) || ENGLISH_DASH.test(text.slice(stop)));
}

/** The Korean examples a line is from character `from` to its end, one after another; null when it's anything else. `loose` lets the first start
 *  with other text, up to its bracket: "past 더웠어요 (deowosseoyo)", "name + 씨의 (ssiui)", and its meaning come without a dash. */
function examplesFrom(spans: NoteSpan[], from: number, romanize: (korean: string) => string, loose = false): Example[] | null {
  const text = spansText(spans), korean: NoteSpan[] = [], forms: { said: string; roman: string | null }[] = [], links: string[] = [];
  let meaning: [number, number] | null = null, at = from + text.slice(from).search(/\S|$/);
  for (;;) {
    const rest = text.slice(at);
    let stop = koreanStop(rest);
    if (loose && !forms.length) stop = [...rest.matchAll(/[(（]/g)].map((m) => m.index).find((i) => /[가-힣]/.test(rest.slice(0, i)) && bracketAt(rest, i)) ?? 0;
    else if (!STARTS.test(rest)) return null;
    if (stop < 0) stop = rest.length;
    const end = rest.slice(0, stop).trimEnd().length;
    if (!end) return null;
    const bracket = bracketAfter(rest, stop, rest.slice(0, end)), form = sliceSpans(spans, at, at + end);
    korean.push(...form);
    forms.push({ said: spansText(form.filter((s) => s.kind !== "pron")).trim(), roman: bracket.roman });
    meaning = bracket.meaning && [at + bracket.meaning[0], at + bracket.meaning[1]];
    const link = bracket.end > stop && !bracket.meaning ? rest.slice(bracket.end).match(LINK) : null;
    at += bracket.end;
    if (!link) break;
    korean.push({ kind: "text", text: ` ${link[1]} ` });
    links.push(link[1]);
    at += link[0].length;
  }
  const read = forms.some((f) => f.roman !== null);
  if (forms.reduce((n, f) => n + syllables(f.said).length, 0) < (read ? 1 : 2)) return null;
  const roman = forms.map((f, i) => (links[i - 1] ? ` ${links[i - 1]} ` : "") + (f.roman ?? inLetters(f.said, romanize))).join("");
  /** This example, with what the line says of it between two characters, then the ones after it. */
  const and = (english: NoteSpan[] | null, said = false, after: Example[] = []): Example[] =>
    [{ lead: null, korean, romanization: roman, english: english?.length ? english : null, read, said }, ...after];
  const inBracket = () => meaning && sliceSpans(spans, ...meaning);
  const tail = text.slice(at), dash = tail.match(ENGLISH_DASH);
  // Words with their meanings stay a sentence: "운동하다 (exercise), 러닝하다 (go running)".
  const mark = tail.match(MORE), more = !dash && mark && (meaning ? !/^[,，]/.test(mark[0]) : forms[forms.length - 1].roman !== null) ? mark : null;
  if (dash || more) {
    const after = at + (dash ?? more)![0].length;
    // "제 가방 (je gabang), 제 이름 (je ireum)": the next one, not more about this one.
    const next = more && startsExample(text.slice(after)) ? examplesFrom(spans, after, romanize) : null;
    if (next) return and(inBracket(), false, next);
    if (more && !/^[:：]/.test(more[0]) && !OWN.test(text.slice(after))) return null;
    // A meaning in brackets before the dash is where the English starts: "우리 (we, our) — used for family".
    const start = meaning ? meaning[0] - 1 : after, upTo = (end: number) => sliceSpans(spans, start, text.slice(0, end).trimEnd().length);
    const goesOn = (end: number) => !!more && !/^[:：]/.test(more[0]) && READ_TOO.test(text.slice(after, end));
    for (const m of text.slice(after).matchAll(BEFORE_EXAMPLE)) {
      const cut = after + m.index + m[0].length;
      const then = startsExample(text.slice(cut)) ? examplesFrom(spans, cut, romanize) : null;
      if (then) return goesOn(cut) ? null : and(upTo(cut), true, then);
    }
    return goesOn(text.length) ? null : and(upTo(text.length), true);
  }
  if (/^[.,:;!?。！？]*\s*$/.test(tail)) return and(inBracket());
  const beside = loose && read && !meaning && !/[가-힣]/.test(tail) ? tail.match(MEANING_BESIDE) : null;
  if (beside) return and(sliceSpans(spans, at + beside[0].length, text.trimEnd().length), true);
  const next = (read || meaning) && STARTS.test(tail.trimStart()) ? examplesFrom(spans, at, romanize) : null;
  return next && and(inBracket(), false, next);
}

/** The examples of a line, or of one thing it lists: all of it, or what's after a lead-in ("하고 works after any noun: …"). */
function linesExamples(spans: NoteSpan[], romanize: (korean: string) => string, loose: boolean): Example[] | null {
  const whole = examplesFrom(spans, 0, romanize);
  if (whole) return whole;
  const text = spansText(spans);
  for (const m of text.matchAll(BEFORE_EXAMPLE)) {
    const cut = m.index + m[0].length, rest = examplesFrom(spans, cut, romanize) ?? (loose ? examplesFrom(spans, cut, romanize, true) : null);
    if (!rest?.every((e) => e.read || e.english)) continue;
    rest[0] = { ...rest[0], lead: sliceSpans(spans, 0, text.slice(0, cut).trimEnd().length) };
    return rest;
  }
  return loose ? examplesFrom(spans, 0, romanize, true) : null;
}

function allExamples(spans: NoteSpan[], romanize: (korean: string) => string, cell: boolean): Example[] | null {
  const pieces = listedSpans(spans, (piece) => /[가-힣]/.test(spansText(piece)));
  if (pieces.length === 1) return linesExamples(spans, romanize, cell);
  // What's listed gets a line of its own in any case.
  return pieces.flatMap((piece) => linesExamples(piece, romanize, true) ??
    [{ lead: null, korean: piece, romanization: noteRomanization({ kind: "paragraph", spans: piece }, romanize) ?? "", english: null, read: false, said: false }]);
}

const partsOf = ({ lead, korean, romanization, english }: NoteLineParts): NoteLineParts => ({ lead, korean, romanization, english });

/** A note line's examples, in order: one per sentence ("버스가 안 왔어요. (beoseuga an wasseoyo.) 그래서 늦었어요. (geuraeseo neujeosseoyo.) — …") or per
 *  thing it lists ("좋다 → 좋았어요 (joasseoyo) · 가다 → 갔어요 (gasseoyo)"). A lead-in goes on the one it's before. Null when the line isn't
 *  examples (it shows as written). */
export function noteExamples(block: NoteBlock, romanize: (korean: string) => string): NoteLineParts[] | null {
  if (block.kind === "heading" || block.kind === "table" || block.kind === "dialogue" || block.kind === "callout") return null;
  if (learnedCode() !== "ko") return learnedExamples(block.spans);
  return allExamples(block.spans, romanize, false)?.map(partsOf) ?? null;
}

/** A table cell that's a whole example, several, or several forms: "우리 게임했어요. (uri geimhaesseoyo.) — We played games.", "가다 → 갔어요
 *  (gasseoyo) · 좋다 → 좋았어요 (joasseoyo)". They're shown like any other example. A form without its romanization in the table gets none,
 *  as the cells beside it have none. Null for a word, a form or a header, which cellParts splits. */
export function cellExamples(spans: NoteSpan[], romanize: (korean: string) => string): NoteLineParts[] | null {
  const { romanization, english } = cellParts(spans);
  if (romanization || english) return null;
  if (learnedCode() !== "ko") return learnedExamples(spans, true);
  const examples = allExamples(spans, romanize, true);
  if (!examples || (examples.length === 1 && !examples[0].read && !examples[0].english)) return null;
  return examples.map((e) => partsOf(e.read || e.said ? e : { ...e, romanization: "" }));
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

/** What a reading is of. Of Korean, only the Korean right before its bracket, with the marks it ends in: a note in Japanese has Japanese around
 *  it, as in "「へ」にあたり、가다 (gada)". */
const READ_KOREAN = /\p{Script=Hangul}[\p{Script=Hangul}\d\s.,!?…~"'“”‘’]*[.?!,~…。？！]{0,3}["'”’]?$/u;
/** Of the other languages, the Korean, Japanese or Chinese right before it. */
const READ_TEXT = /[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々](?:[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々\d\s.,!?…~。、，！？"'“”‘’]*[^\s])?$/u;
/** The same for Korean, in a line that may be Japanese itself: "「へ」にあたり、가다 (gada)" is only about 가다. */
const READ_KOREAN = /\p{Script=Hangul}(?:[\p{Script=Hangul}\d\s.,!?…~"'“”‘’]*[^\s])?$/u;
/** Where a text's readings aren't what its reader is shown (core/readings.ts), and what they are instead: "図書館 (toshokan)" is
 *  "図書館 (としょかん)" to a Korean speaker. */
function readingChanges(text: string): [number, number, string][] {
  if (readingStyle() === "as given") return [];
  return romanizationCuts(text).map(([from, to]) => {
    const [, open, given, close] = text.slice(from, to).match(/^(\s*[(（])([\s\S]*)([)）])$/)!;
    const shown = shownReading(text.slice(0, from).match(learnedCode() === "ko" ? READ_KOREAN : READ_TEXT)?.[0] ?? "", given.trim());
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
