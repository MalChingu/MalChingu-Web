// Formatting a note as it's written, like a word processor: Title, Bulleted list, Numbered list, Normal, list levels
// (1 to 3), Enter carrying a list on to the next line, and Backspace at the start of an item taking its bullet or
// number off. Notes are stored as the plain text noteMarkup reads ("## " a title, "- " a bullet, "1. " a numbered
// item, two spaces before the marker for each level below the first); the editors show that text formatted, without
// the markers. Numbered lists are numbered again after every change. The same rules as Shared/NoteFormat.swift and
// Android's core/NoteFormat.kt; the three share note-format cases.

export type LineStyle = "title" | "bullet" | "numbered" | "normal";
export interface Edit { text: string; start: number; end: number }
/** A line's style, its list level (1 to 3; 1 for titles and normal text), the length of its marker (indent included)
 *  and, for a numbered item, its number. */
export interface LineInfo { style: LineStyle; level: number; marker: number; number: number }

export const MAX_LEVEL = 3;
const TITLE = /^#{1,6}\s+/;
const LIST = /^( *)([-•*–]|\d{1,3}[.)])\s+/;

/** What a line is, and how deep in a list. */
export function lineInfo(line: string): LineInfo {
  const t = line.match(TITLE);
  if (t) return { style: "title", level: 1, marker: t[0].length, number: 0 };
  const m = line.match(LIST);
  if (!m) return { style: "normal", level: 1, marker: 0, number: 0 };
  const level = Math.min(MAX_LEVEL, 1 + Math.floor(m[1].length / 2));
  const numbered = /\d/.test(m[2]);
  return { style: numbered ? "numbered" : "bullet", level, marker: m[0].length, number: numbered ? Number(m[2].slice(0, -1)) : 0 };
}

/** What a line is: a title ("## "), a bullet ("- ", "• ", "* "), a numbered item ("1. ") or normal text. */
export function lineStyle(line: string): LineStyle {
  return lineInfo(line).style;
}

/** The marker a line of this style and level starts with. */
export function prefix(style: LineStyle, level = 1, number = 1): string {
  const indent = "  ".repeat(Math.max(0, Math.min(MAX_LEVEL, level) - 1));
  switch (style) {
    case "title": return "## ";
    case "bullet": return `${indent}- `;
    case "numbered": return `${indent}${number}. `;
    default: return "";
  }
}

function lineAt(text: string, at: number) {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at);
  return { from, line: text.slice(from, end < 0 ? text.length : end) };
}

/** The line the cursor is on (the first selected line). */
export function lineInfoAt(text: string, at: number): LineInfo {
  return lineInfo(lineAt(text, at).line);
}

/** The style of the line the cursor is on (the first selected line). */
export function styleAt(text: string, at: number): LineStyle {
  return lineInfoAt(text, at).style;
}

/** The indexes of the first and last lines a selection touches (a selection ending just after a newline stops on the
 *  line before). */
function selectedLines(text: string, start: number, end: number): [number, number] {
  const last = end > start && text[end - 1] === "\n" ? end - 1 : Math.max(start, end);
  const count = (to: number) => text.slice(0, to).split("\n").length - 1;
  return [count(Math.min(start, end)), count(last)];
}

/** Gives some lines new markers (`change` returns a line's new marker, or undefined to keep it), numbers every
 *  numbered list again, and moves the selection with the text. Only markers change: a position inside an old marker
 *  moves to the start of the line's text. */
function remark(text: string, start: number, end: number, change: (info: LineInfo, i: number) => string | undefined): Edit {
  const lines = text.split("\n");
  const infos = lines.map(lineInfo);
  const markers = lines.map((l, i) => change(infos[i], i) ?? l.slice(0, infos[i].marker));
  // Number the lists again, from 1: a numbered item continues its level's count (a bullet between items doesn't stop
  // it), an item ends the counts below its level, and a line that isn't in a list ends them all.
  const counts = new Array(MAX_LEVEL + 1).fill(0);
  markers.forEach((marker, i) => {
    const now = lineInfo(marker);
    if (now.style !== "bullet" && now.style !== "numbered") { counts.fill(0); return; }
    for (let l = now.level + 1; l <= MAX_LEVEL; l++) counts[l] = 0;
    if (now.style === "bullet") return;
    counts[now.level] += 1;
    markers[i] = prefix("numbered", now.level, counts[now.level]);
  });
  const out: string[] = [];
  const starts: number[] = [];
  const newStarts: number[] = [];
  let at = 0;
  let newAt = 0;
  lines.forEach((l, i) => {
    starts.push(at); newStarts.push(newAt);
    const next = markers[i] + l.slice(infos[i].marker);
    out.push(next);
    at += l.length + 1; newAt += next.length + 1;
  });
  const move = (p: number) => {
    let i = starts.length - 1;
    while (i > 0 && starts[i] > p) i--;
    const offset = p - starts[i];
    const oldMarker = infos[i].marker;
    const sameMarker = markers[i] === lines[i].slice(0, oldMarker);
    if (sameMarker) return newStarts[i] + offset;
    return newStarts[i] + markers[i].length + Math.max(0, offset - oldMarker);
  };
  return { text: out.join("\n"), start: move(start), end: move(end) };
}

/** Every line from `start` to `end` (the selection, in UTF-16 units) made `style`; a list keeps each line's level. */
export function setLineStyle(text: string, start: number, end: number, style: LineStyle): Edit {
  const [first, last] = selectedLines(text, start, end);
  return remark(text, start, end, (info, i) => {
    if (i < first || i > last) return undefined;
    const list = info.style === "bullet" || info.style === "numbered";
    return prefix(style, list ? info.level : 1);
  });
}

/** The selected list items moved a level deeper (`by` 1) or back out (`by` -1), between levels 1 and 3. */
export function indentLines(text: string, start: number, end: number, by: 1 | -1): Edit {
  const [first, last] = selectedLines(text, start, end);
  return remark(text, start, end, (info, i) => {
    if (i < first || i > last || (info.style !== "bullet" && info.style !== "numbered")) return undefined;
    return prefix(info.style, Math.max(1, Math.min(MAX_LEVEL, info.level + by)));
  });
}

/** Enter at `at` (no selection): in a list, the new line is an item at the same level (the next number for a
 *  numbered list); on an empty item, the item moves back a level, or at the first level the list ends there. Null
 *  when Enter should just add a line. */
export function continueList(text: string, at: number): Edit | null {
  const { from, line } = lineAt(text, at);
  const info = lineInfo(line);
  if ((info.style !== "bullet" && info.style !== "numbered") || at < from + info.marker) return null;
  if (!line.slice(info.marker).trim()) {
    if (info.level > 1) return indentLines(text, at, at, -1);
    const next = text.slice(0, from) + text.slice(from + line.length);
    return remark(next, from, from, () => undefined);
  }
  const insert = "\n" + (info.style === "bullet" ? line.slice(0, info.marker) : prefix("numbered", info.level, info.number + 1));
  const next = text.slice(0, at) + insert + text.slice(at);
  return remark(next, at + insert.length, at + insert.length, () => undefined);
}

/** Backspace with the cursor at the very start of a title's or list item's text: a deeper item moves back a level,
 *  anything else becomes normal text. Null when Backspace should just delete. */
export function removeMarker(text: string, at: number): Edit | null {
  const { from, line } = lineAt(text, at);
  const info = lineInfo(line);
  if (info.style === "normal" || at !== from + info.marker) return null;
  if (info.level > 1) return indentLines(text, at, at, -1);
  return setLineStyle(text, at, at, "normal");
}

/** Every numbered list numbered again, from 1, with the selection moved with the text. */
export function renumber(text: string, start = 0, end = start): Edit {
  return remark(text, start, end, () => undefined);
}
