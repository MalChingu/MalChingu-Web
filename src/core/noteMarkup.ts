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

/** `underline` is set (true) only on underlined text or bold. */
export type NoteSpan = { kind: "text" | "bold" | "pron"; text: string; underline?: true };
/** `level` is a list item's depth, 2 or 3 (two spaces before the marker for each level); left out at the first. */
export type NoteBlock = {
  kind: "heading" | "bullet" | "numbered" | "paragraph" | "table"; number?: number; level?: number; spans: NoteSpan[];
  /** A table's cells, row by row; the first row is the header. Only on tables, whose `spans` are empty. */
  rows?: NoteSpan[][][];
};

/** Most columns a table shows; more cells in a row are dropped. */
export const TABLE_COLUMNS = 5;

const HANGUL = /[ᄀ-ᇿ㄰-㆏ꥠ-꥿가-힯ힰ-퟿]/;

export function noteBlocks(text: string): NoteBlock[] {
  const blocks: NoteBlock[] = [];
  const lines = text.split(/\r?\n/);
  for (let n = 0; n < lines.length; n++) {
    const raw = lines[n];
    const line = raw.trim();
    if (!line) continue;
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

/** A table cell split for showing: the Korean (its spans) and the romanization written in brackets after it, shown
 *  muted under it. "마<u>셔</u>요 (masyeoyo)" → 마셔요 (셔 underlined) and "masyeoyo". Null romanization when the
 *  cell isn't Korean followed by one bracket of Latin letters (a header, "ㅏ / ㅗ", English, two romanized forms). */
export function cellParts(spans: NoteSpan[]): { korean: NoteSpan[]; romanization: string | null } {
  const text = spans.map((s) => s.text).join("");
  const m = text.match(/^(.*[가-힣].*?)\s*[(（]([^()（）가-힣]*[A-Za-z]{2,}[^()（）가-힣]*)[)）]\s*$/);
  // Two romanized forms in one cell ("마셔요 (masyeoyo) / 마셨어요 (masyeosseoyo)") stay as written.
  if (!m || /[(（][^()（）가-힣]*[A-Za-z]{2,}/.test(m[1])) return { korean: spans, romanization: null };
  return { korean: sliceSpans(spans, 0, m[1].length), romanization: m[2].trim() };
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
/** Where a note line's Korean ends: at a dash or "=" before the English, a bracket, or a word in Latin letters. A
 *  bracket right after a syllable holding one or two syllables, like 게임(을), is an optional particle and part of the
 *  Korean. -1 when the Korean runs to the end. */
const KOREAN_ENDS = /\s[—–-]\s|\s=\s|[(（]|[A-Za-z]{2,}/g;
function koreanStop(text: string): number {
  for (const m of text.matchAll(KOREAN_ENDS)) {
    const i = m.index ?? 0;
    if ((m[0] === "(" || m[0] === "（") && i > 0 && /[가-힣]/.test(text[i - 1]) && /^[(（][가-힣]{1,2}[)）]/.test(text.slice(i))) continue;
    return i;
  }
  return -1;
}

export function noteRomanization(block: NoteBlock, romanize: (korean: string) => string): string | null {
  if (block.kind === "heading") return null;
  const text = block.spans.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim();
  if (!/^[가-힣]/.test(text)) return null;
  // Already romanized: "(jeoneun keopineun joahago)".
  if (/\([^()가-힣]*[a-z]{2,}[^()가-힣]*\)/.test(text)) return null;
  const end = koreanStop(text);
  const korean = (end < 0 ? text : text.slice(0, end)).replace(/[\s→:,;]+$/, "").trim();
  if ((korean.match(/[가-힣]/g)?.length ?? 0) < 2) return null;
  return romanize(korean).trim();
}

/** A note line that teaches a Korean sentence, in its three parts: the Korean (its spans, so bold forms stay), its
 *  romanization (the one written in brackets after it, else made by `romanize`) and the English after a dash or "="
 *  (null when there's none). The apps show each on its own line. A lead-in before the sentence ("하고 works after any
 *  noun: 동생하고 식당에 갔어요. — …") is `lead`, shown on a line above it; then the English is required. Null when
 *  the line isn't that shape: a heading, a line that starts in English with no such lead-in, Korean shorter than two
 *  syllables, or something else after the Korean ("씻었어요 [씨서써요] means washed"); those show as they are, with
 *  `noteRomanization` under them. */
export interface NoteLineParts { lead: NoteSpan[] | null; korean: NoteSpan[]; romanization: string; english: NoteSpan[] | null }

export function noteLineParts(block: NoteBlock, romanize: (korean: string) => string): NoteLineParts | null {
  if (block.kind === "heading") return null;
  const whole = exampleParts(block.spans, romanize);
  if (whole) return whole;
  // A lead-in: everything up to ": " before the Korean example.
  const text = block.spans.map((s) => s.text).join("");
  const colon = text.search(/:\s+[가-힣]/);
  if (colon < 0) return null;
  const start = colon + 1 + (text.slice(colon + 1).match(/^\s+/)?.[0].length ?? 0);
  const rest = exampleParts(sliceSpans(block.spans, start, text.length), romanize);
  if (!rest || !rest.english) return null;
  return { ...rest, lead: sliceSpans(block.spans, 0, colon + 1) };
}

function exampleParts(spans: NoteSpan[], romanize: (korean: string) => string): NoteLineParts | null {
  const text = spans.map((s) => s.text).join("");
  if (!/^[가-힣]/.test(text)) return null;
  const found = koreanStop(text);
  let at = found < 0 ? text.length : found;
  const koreanEnd = text.slice(0, at).replace(/\s+$/, "").length;
  let roman: string | null = null;
  const written = text.slice(at).match(/^\s*[(（]([^()（）가-힣]*[A-Za-z]{2,}[^()（）가-힣]*)[)）]/);
  if (written) { roman = written[1].trim(); at += written[0].length; }
  let english: NoteSpan[] | null = null;
  const dash = text.slice(at).match(/^\s*(?:[—–-]|=)\s+/);
  if (dash) {
    const start = at + dash[0].length;
    english = start < text.length ? sliceSpans(spans, start, text.length) : null;
  } else if (text.slice(at).trim()) {
    return null;
  }
  const korean = sliceSpans(spans, 0, koreanEnd);
  const spoken = korean.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim();
  if ((spoken.match(/[가-힣]/g)?.length ?? 0) < 2) return null;
  return { lead: null, korean, romanization: roman ?? romanize(spoken).trim(), english };
}

/** The spans covering characters `from` to `to` of their joined text. */
function sliceSpans(spans: NoteSpan[], from: number, to: number): NoteSpan[] {
  const out: NoteSpan[] = [];
  let at = 0;
  for (const s of spans) {
    const start = Math.max(from, at), end = Math.min(to, at + s.text.length);
    if (end > start) out.push({ ...s, text: s.text.slice(start - at, end - at) });
    at += s.text.length;
  }
  return out;
}

/** Only the Hangul syllables, for comparing a tapped form with a line's Korean. */
const syllables = (text: string) => Array.from(text).filter((c) => /[가-힣]/.test(c)).join("");

/** The English a note line already gives for a tapped form: when the form is the line's whole Korean example
 *  (spaces, dots and punctuation aside), the line's English; else null, and the word pop-up looks the form up as
 *  usual. "아무것도 안 했어요" on "- **아무것도 안 했어요.** — I didn't do anything." → "I didn't do anything." */
export function noteMeaning(form: string, block: NoteBlock, romanize: (korean: string) => string): string | null {
  const parts = noteLineParts(block, romanize);
  if (!parts?.english) return null;
  const tapped = syllables(form);
  if (!tapped || tapped !== syllables(parts.korean.map((s) => s.text).join(""))) return null;
  const english = parts.english.map((s) => s.text).join("").trim();
  return english || null;
}
