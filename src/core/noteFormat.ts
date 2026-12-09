// Formatting a note as it's written: Title, Bullet or Normal for the lines the cursor is on, and Enter carrying a bullet
// on to the next line. Notes are stored as the plain text noteMarkup reads ("## " a title, "- " a bullet). The same
// rules as Shared/NoteFormat.swift and Android's core/NoteFormat.kt; the three share note-format cases.

export type LineStyle = "title" | "bullet" | "normal";
export interface Edit { text: string; start: number; end: number }

const PREFIX: Record<LineStyle, string> = { title: "## ", bullet: "- ", normal: "" };
const MARKER = /^(#{1,6}\s+|[-•*–]\s+)/;

/** What a line is: a title ("## "), a bullet ("- ", "• ", "* ") or normal text. */
export function lineStyle(line: string): LineStyle {
  if (/^#{1,6}\s/.test(line)) return "title";
  if (/^[-•*–]\s/.test(line)) return "bullet";
  return "normal";
}

/** The style of the line the cursor is on (the first selected line). */
export function styleAt(text: string, at: number): LineStyle {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const to = text.indexOf("\n", at);
  return lineStyle(text.slice(from, to < 0 ? text.length : to));
}

/** Every line from `start` to `end` (the selection, in UTF-16 units) made `style`; the selection moves with the text. */
export function setLineStyle(text: string, start: number, end: number, style: LineStyle): Edit {
  const from = text.lastIndexOf("\n", start - 1) + 1;
  // The last selected line: a selection ending just after a newline stops on the line before.
  const last = end > start && text[end - 1] === "\n" ? end - 1 : Math.max(start, end);
  const lineEnd = text.indexOf("\n", last);
  const to = lineEnd < 0 ? text.length : lineEnd;
  const lines: { at: number; marker: number; old: string; next: string }[] = [];
  let at = from;
  for (const line of text.slice(from, to).split("\n")) {
    const marker = line.match(MARKER)?.[0].length ?? 0;
    lines.push({ at, marker, old: line, next: PREFIX[style] + line.slice(marker) });
    at += line.length + 1;
  }
  const move = (p: number) => {
    if (p < from) return p;
    let shift = 0;
    for (const l of lines) {
      const delta = l.next.length - l.old.length;
      if (p <= l.at + l.old.length) return p < l.at + l.marker ? l.at + shift + PREFIX[style].length : p + shift + delta;
      shift += delta;
    }
    return p + shift;
  };
  return { text: text.slice(0, from) + lines.map((l) => l.next).join("\n") + text.slice(to), start: move(start), end: move(end) };
}

/** Enter at `at` (no selection): on a bullet, the new line starts as a bullet too; on an empty bullet, the bullet
 *  goes and the list ends. Null when Enter should just add a line. */
export function continueList(text: string, at: number): Edit | null {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const lineEnd = text.indexOf("\n", at);
  const line = text.slice(from, lineEnd < 0 ? text.length : lineEnd);
  const marker = line.match(/^[-•*–]\s+/)?.[0];
  if (!marker || at < from + marker.length) return null;
  if (!line.slice(marker.length).trim()) {
    const next = text.slice(0, from) + text.slice(from + line.length);
    return { text: next, start: from, end: from };
  }
  const insert = "\n" + marker;
  return { text: text.slice(0, at) + insert + text.slice(at), start: at + insert.length, end: at + insert.length };
}
