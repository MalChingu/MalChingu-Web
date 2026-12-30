// Pieces of a note's text, as noteMarkup.ts makes them.

/** `underline` is set (true) only on underlined text or bold. */
export type NoteSpan = { kind: "text" | "bold" | "pron"; text: string; underline?: true };

/** The spans covering characters `from` to `to` of their joined text. */
export function sliceSpans(spans: NoteSpan[], from: number, to: number): NoteSpan[] {
  const out: NoteSpan[] = [];
  let at = 0;
  for (const s of spans) {
    const start = Math.max(from, at), end = Math.min(to, at + s.text.length);
    if (end > start) out.push({ ...s, text: s.text.slice(start - at, end - at) });
    at += s.text.length;
  }
  return out;
}

export const spansText = (spans: NoteSpan[]) => spans.map((s) => s.text).join("");

/** What a word means right after how it's read, with nothing between, in a table's cell or where words are listed: "가다 (gada) to go". In a
 *  line that's a sentence. */
export const MEANING_BESIDE = /^\s+(?=["“‘'«(（]?\p{L})/u;

/** What a line lists with " · " between them, when each has some of the learned language; else the whole line. */
export function listedSpans(spans: NoteSpan[], learned: (piece: NoteSpan[]) => boolean): NoteSpan[][] {
  const text = spansText(spans), pieces: NoteSpan[][] = [];
  let at = 0;
  for (const m of text.matchAll(/\s+·\s+/g)) { pieces.push(sliceSpans(spans, at, m.index)); at = m.index + m[0].length; }
  pieces.push(sliceSpans(spans, at, text.length));
  return pieces.length > 1 && pieces.every(learned) ? pieces : [spans];
}
