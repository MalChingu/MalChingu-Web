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
