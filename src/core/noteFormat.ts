// Formatting a note as it's written, like a word processor: Title, Bulleted list, Numbered list, Normal, list levels
// (1 to 3), bold and underline, Enter carrying a list, bold and underline on to the next line, and Backspace at the
// start of an item taking its bullet or number off. Notes are stored as the plain text noteMarkup reads ("## " a title,
// "- " a bullet, "1. " a numbered item, two spaces before the marker for each level below the first, **bold** and
// <u>underlined</u>); the editors show that text formatted, without the markers. Every change is worked out on what a line
// shows (`shown`: its characters and each one's look) and its bold and underline markers are written afresh (`write`), so
// they always come in pairs. Numbered lists are numbered again after every change. The same rules as
// Shared/NoteFormat.swift and Android's core/NoteFormat.kt; the three share note-format cases.

export type LineStyle = "title" | "bullet" | "numbered" | "normal";
export interface Edit { text: string; start: number; end: number }
/** A line's style, its list level (1 to 3; 1 for titles and normal text), the length of its marker (indent included)
 *  and, for a numbered item, its number. */
export interface LineInfo { style: LineStyle; level: number; marker: number; number: number }

export const MAX_LEVEL = 3;
// A marker and its one space: any more are text.
const TITLE = /^#{1,6}\s/;
const LIST = /^( *)([-•*–]|\d{1,3}[.)])\s/;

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
  const from = at > 0 ? text.lastIndexOf("\n", at - 1) + 1 : 0;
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

/** Enter, in place of what's selected. Bold and underline go on on the new line until they're turned off. In a list, the new
 *  line is an item at the same level (the next number for a numbered list); on an empty item, the item moves back a level,
 *  or at the first level the list ends there. */
export function newLine(text: string, start: number, end = start): Edit {
  const cut = start === end ? { text, start } : replaceText(text, start, end, "");
  const at = cut.start;
  const { from, line } = lineAt(cut.text, at);
  const info = lineInfo(line);
  if (at < from + info.marker) return splice(cut.text, at, at, "\n", 1);
  const s = shown(line);
  const i = countBefore(s, at - from);
  const typing: Spot = { at: 0, look: lookAt(cut.text, at) };
  const list = info.style === "bullet" || info.style === "numbered";
  if (list && !s.text.trim()) {
    if (info.level > 1) return indentLines(cut.text, at, at, -1);
    const rest = write("", [], [typing]);
    return splice(cut.text, from, from + line.length, rest.text, rest.places[0]);
  }
  const marker = !list ? "" : info.style === "bullet" ? line.slice(0, info.marker) : prefix("numbered", info.level, info.number + 1);
  const before = line.slice(0, info.marker) + write(s.text.slice(0, i), s.looks.slice(0, i)).text + "\n" + marker;
  const after = write(s.text.slice(i), s.looks.slice(i), [typing]);
  return splice(cut.text, from, from + line.length, before + after.text, before.length + after.places[0]);
}

/** Backspace with the cursor at the very start of a title's or list item's text: a deeper item moves back a level,
 *  anything else becomes normal text. Null when Backspace should just delete. */
export function removeMarker(text: string, at: number): Edit | null {
  const { from, line } = lineAt(text, at);
  const info = lineInfo(line);
  if (info.style === "normal" || at < from + info.marker || countBefore(shown(line), at - from) > 0) return null;
  if (info.level > 1) return indentLines(text, at, at, -1);
  return setLineStyle(text, at, at, "normal");
}

/** Every numbered list numbered again, from 1, with the selection moved with the text. */
export function renumber(text: string, start = 0, end = start): Edit {
  return remark(text, start, end, () => undefined);
}

// ---------------------------------------------------------------- bold and underline

export type InlineStyle = "bold" | "underline";
/** The markers around bold and underlined text, as noteMarkup reads them. */
export const INLINE_MARKERS: Record<InlineStyle, [string, string]> = { bold: ["**", "**"], underline: ["<u>", "</u>"] };
const INLINE: InlineStyle[] = ["bold", "underline"];
/** How a character looks. */
export type Look = Record<InlineStyle, boolean>;
const PLAIN: Look = { bold: false, underline: false };
export const alike = (a: Look, b: Look) => a.bold === b.bold && a.underline === b.underline;

/** The bold or underlined runs on a line: where each opening marker and its closing marker start. Empty runs count,
 *  so a pair just added (the cursor between) is one. */
export function inlineRuns(line: string, style: InlineStyle): [number, number][] {
  const [open, close] = INLINE_MARKERS[style];
  const out: [number, number][] = [];
  let i = line.indexOf(open);
  while (i >= 0) {
    const end = line.indexOf(close, i + open.length);
    if (end < 0) break;
    out.push([i, end]);
    i = line.indexOf(open, end + close.length);
  }
  return out;
}

/** What a line shows: its characters after the title, bullet or number marker (`marker` long), how each looks and where
 *  each is in the line. Its bold and underline markers aren't in it. */
export interface Shown { marker: number; text: string; looks: Look[]; places: number[] }

export function shown(line: string): Shown {
  const marker = lineInfo(line).marker;
  const body = line.slice(marker);
  const looks: Look[] = [...Array(body.length)].map(() => ({ ...PLAIN }));
  const hidden = new Array<boolean>(body.length).fill(false);
  for (const style of INLINE) {
    const [open, close] = INLINE_MARKERS[style];
    for (const [o, c] of inlineRuns(body, style)) {
      hidden.fill(true, o, o + open.length).fill(true, c, c + close.length);
      for (let i = o + open.length; i < c; i++) looks[i][style] = true;
    }
  }
  const at = [...Array(body.length).keys()].filter((i) => !hidden[i]);
  return { marker, text: at.map((i) => body[i]).join(""), looks: at.map((i) => looks[i]), places: at.map((i) => marker + i) };
}

/** How many characters a line shows before a place in it. */
const countBefore = (s: Shown, offset: number) => s.places.filter((p) => p < offset).length;

/** How what's typed at `at` will look: in between a pair of markers, as they say. */
export function lookAt(text: string, at: number): Look {
  const { from, line } = lineAt(text, at);
  const { marker } = lineInfo(line);
  const on = (style: InlineStyle) => inlineRuns(line.slice(marker), style)
    .some(([o, c]) => o + INLINE_MARKERS[style][0].length <= at - from - marker && at - from - marker <= c);
  return { bold: on("bold"), underline: on("underline") };
}

/** A place to keep track of while a line is written: before its `at`th character, for typing in this look. */
interface Spot { at: number; look: Look }

/** A line's characters with the markers their looks need, always in pairs and one pair inside the other, and where the
 *  spots end up. A spot in a look that the text beside it doesn't have gets an empty pair to type into. */
export function write(text: string, looks: Look[], spots: Spot[] = []): { text: string; places: number[] } {
  let out = "";
  const open: InlineStyle[] = [];
  const places = spots.map(() => -1);
  const settle = (at: number) => spots.forEach((s, k) => {
    if (s.at === at && places[k] < 0 && alike(s.look, { bold: open.includes("bold"), underline: open.includes("underline") })) places[k] = out.length;
  });
  const turn = (look: Look, at: number) => {
    while (open.some((style) => !look[style])) out += INLINE_MARKERS[open.pop()!][1];
    // The one that goes on longer opens first, so it doesn't have to close for the other.
    const until = (style: InlineStyle) => { let i = at; while (looks[i]?.[style]) i++; return i; };
    for (const style of INLINE.filter((one) => look[one] && !open.includes(one)).sort((a, b) => until(b) - until(a))) {
      out += INLINE_MARKERS[style][0];
      open.push(style);
    }
  };
  for (let i = 0; i <= text.length; i++) {
    const next = looks[i] ?? PLAIN;
    settle(i);
    spots.forEach((s, k) => { if (s.at === i && places[k] < 0 && !alike(s.look, next)) { turn(s.look, i); settle(i); } });
    turn(next, i);
    settle(i);
    if (i < text.length) out += text[i];
  }
  return { text: out, places };
}

/** `insert` in place of the text from `start` to `end`, the cursor `at` into it, and the lists numbered again. */
function splice(text: string, start: number, end: number, insert: string, at: number): Edit {
  return renumber(text.slice(0, start) + insert + text.slice(end), start + at);
}

/** What typing, pasting (`insert`) or deleting (nothing to insert) does to what's selected, as in a word processor: the
 *  text on either side keeps its look, and the new text gets that of the first character it replaces, or of the place
 *  it's typed at (`look` says otherwise). */
export function replaceText(text: string, start: number, end: number, insert: string, look?: Look): Edit {
  const lo = Math.min(start, end), hi = Math.max(start, end);
  const first = lineAt(text, lo), last = lineAt(text, hi);
  const a = shown(first.line), b = shown(last.line);
  const i = countBefore(a, lo - first.from), j = countBefore(b, hi - last.from);
  const gone = lo < hi && i < (first.from === last.from ? j : a.text.length);
  const typed = look ?? (gone ? a.looks[i] : (lo < hi ? a.looks[i - 1] : undefined) ?? lookAt(text, lo));
  // Each new line: its title, bullet or number marker, and its characters. The first goes on from what's before `lo`.
  const lines = insert.split("\n").map((line, n) => {
    const own = n > 0 || lo === first.from ? lineInfo(line).marker : 0;
    const s = shown(line.slice(own));
    // A marker in the middle of a line is only text.
    const body = s.marker ? { text: line.slice(own), looks: [...line.slice(own)].map(() => PLAIN) } : s;
    return { marker: line.slice(0, own), text: body.text, looks: body.looks.map((l) => ({ bold: l.bold || typed.bold, underline: l.underline || typed.underline })) };
  });
  const top = lines[0], end_ = lines[lines.length - 1];
  top.marker = first.line.slice(0, Math.min(lo - first.from, a.marker)) + top.marker;
  top.text = a.text.slice(0, i) + top.text;
  top.looks = [...a.looks.slice(0, i), ...top.looks];
  const at = end_.text.length;
  // Taken out from the very start of a line, what follows keeps its own marker.
  if (lo === first.from && !end_.marker && !at) end_.marker = last.line.slice(Math.min(hi - last.from, b.marker), b.marker);
  end_.text += b.text.slice(j);
  end_.looks.push(...b.looks.slice(j));
  let place = 0;
  const out = lines.map((l, n) => {
    // "- ", "1. " or "## " just typed at the start of a line, bold or not, makes it that style.
    const own = !l.marker && n === lines.length - 1 && lineInfo(l.text).marker === at ? at : 0;
    const w = write(l.text.slice(own), l.looks.slice(own), n === lines.length - 1 ? [{ at: at - own, look: typed }] : []);
    if (w.places.length) place = l.marker.length + own + w.places[0];
    return l.marker + l.text.slice(0, own) + w.text;
  });
  const before = out.slice(0, -1).reduce((n, l) => n + l.length + 1, 0);
  return splice(text, first.from, last.from + last.line.length, out.join("\n"), before + place);
}

/** Backspace (`by` -1) or Delete (1) with nothing selected. */
export function deleteAt(text: string, at: number, by: 1 | -1): Edit {
  const { from, line } = lineAt(text, at);
  const s = shown(line);
  const i = countBefore(s, at - from);
  // An emoji is two units long.
  const pair = (k: number) => /[\uD800-\uDBFF][\uDC00-\uDFFF]/.test(s.text.slice(k, k + 2));
  const after = (one: Shown, k: number) => (k > 0 ? one.places[k - 1] + 1 : one.marker);
  if (by > 0) {
    const next = from + line.length + 1;
    const to = i < s.text.length ? from + after(s, i + (pair(i) ? 2 : 1)) : next + lineInfo(lineAt(text, next).line).marker;
    return i < s.text.length || next <= text.length ? replaceText(text, at, to, "", lookAt(text, at)) : { text, start: at, end: at };
  }
  if (i > 0) return replaceText(text, from + s.places[i - (i > 1 && pair(i - 2) ? 2 : 1)], from + after(s, i), "");
  const marker = removeMarker(text, at);
  if (marker || from === 0) return marker ?? { text, start: at, end: at };
  // At the start of a line, it goes on from the one before.
  const before = lineAt(text, from - 1);
  const last = shown(before.line);
  return replaceText(text, before.from + after(last, last.text.length), at, "", last.text ? undefined : lookAt(text, at));
}

/** Bold or underline on or off for the selection, like a word processor's B and U: on for the selected text of each line
 *  (after its title, bullet or number marker, without the spaces at either end), or off when all of it is already bold
 *  (underlined). With no selection: at the end of bold text the cursor steps out of it, inside it it's all unbolded, and
 *  anywhere else what's typed next is bold. */
export function toggleInline(text: string, start: number, end: number, style: InlineStyle): Edit {
  const lo = Math.min(start, end), hi = Math.max(start, end);
  if (lo === hi) {
    const { from, line } = lineAt(text, lo);
    const s = shown(line);
    const at = Math.max(lo - from, s.marker);
    const i = countBefore(s, at);
    const look = lookAt(text, from + at);
    let [first, last] = [i, i];
    while (look[style] && first > 0 && s.looks[first - 1][style]) first--;
    while (look[style] && s.looks[last]?.[style]) last++;
    if (last > i) s.looks.slice(first, last).forEach((l) => { l[style] = false; });
    const w = write(s.text, s.looks, [{ at: i, look: { ...look, [style]: !look[style] } }]);
    return splice(text, from, from + line.length, line.slice(0, s.marker) + w.text, s.marker + w.places[0]);
  }
  const lines = text.split("\n");
  const [top, bottom] = selectedLines(text, lo, hi);
  let from = 0;
  // The selected characters of each line.
  const parts = lines.map((line, n) => {
    const at = from;
    from += line.length + 1;
    const s = shown(line);
    let a = n < top || n > bottom ? 0 : countBefore(s, lo - at), b = n < top || n > bottom ? 0 : countBefore(s, hi - at);
    while (a < b && /\s/.test(s.text[a])) a++;
    while (b > a && /\s/.test(s.text[b - 1])) b--;
    return { at, line, s, a, b };
  });
  const chosen = parts.filter((p) => p.a < p.b);
  if (!chosen.length) return { text, start, end };
  const off = chosen.every((p) => p.s.looks.slice(p.a, p.b).every((l) => l[style]));
  for (const p of chosen) p.s.looks.slice(p.a, p.b).forEach((l) => { l[style] = !off; });
  let out = "", newStart = -1, newEnd = -1;
  for (const p of parts) {
    if (out || p.at > 0) out += "\n";
    const spots: Spot[] = [];
    const spot = (at: number, look: Look | undefined) => { spots.push({ at, look: look ?? PLAIN }); return spots.length - 1; };
    // The selection stays on the same characters: from inside the first one's look to inside the last one's.
    const a = p === chosen[0] ? spot(p.a, p.s.looks[p.a]) : -1;
    const b = p === chosen[chosen.length - 1] ? spot(p.b, p.s.looks[p.b - 1]) : -1;
    const marker = p.line.slice(0, p.s.marker);
    const w = p.a < p.b ? write(p.s.text, p.s.looks, spots) : { text: p.line.slice(p.s.marker), places: [] };
    if (a >= 0) newStart = out.length + marker.length + w.places[a];
    if (b >= 0) newEnd = out.length + marker.length + w.places[b];
    out += marker + w.text;
  }
  return { text: out, start: newStart, end: newEnd };
}

/** A note as it's saved: without the empty pairs that B and U leave when nothing's typed in them, or empty lines and list
 *  items at either end. */
export function savedText(text: string): string {
  const lines = text.split("\n").map((line) => {
    const s = shown(line);
    const again = line.slice(0, s.marker) + write(s.text, s.looks).text;
    const t = shown(again);
    return t.text === s.text && t.marker === s.marker && t.looks.every((l, i) => alike(l, s.looks[i])) ? again : line;
  });
  while (lines.length && !shown(lines[0]).text.trim()) lines.shift();
  while (lines.length && !shown(lines[lines.length - 1]).text.trim()) lines.pop();
  return lines.join("\n").trim();
}
