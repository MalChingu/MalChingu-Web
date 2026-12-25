import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  alike, deleteAt, indentLines, inlineRuns, INLINE_MARKERS, lineInfo, lineInfoAt, lookAt, newLine, prefix, renumber, replaceText, setLineStyle,
  shown, toggleInline, write, type Edit, type InlineStyle, type LineInfo, type LineStyle, type Look,
} from "../core/noteFormat";
import { Icon, type IconName } from "./Icon";
import { msg, t } from "../core/text";

// A note's text box that shows its formatting the way a word processor does: titles, bulleted and numbered lists at
// three levels, bold and underline, with no markers to see. Underneath, a note is still the plain text the apps share ("## ", "- ",
// "1. ", two spaces a level), and every change goes through core/noteFormat. Each line is a <div> holding only the
// line's text; its style, level and number are data attributes that the CSS draws as a title, a bullet (●, ○, ■ by
// level) or a number. Inside a line, bold and underlined text is wrapped in spans, and its ** and <u> </u> markers sit
// in hidden spans, so the line's text (and every caret offset) is still the stored text. The browser does the plain typing;
// Enter, deleting, typing over a selection and pasting are worked out by noteFormat, which keeps each pair of markers whole.

interface Line { style: LineStyle; level: number; number: number; text: string }

const toLines = (text: string): Line[] =>
  text.split("\n").map((l) => { const i = lineInfo(l); return { style: i.style, level: i.level, number: i.number, text: l.slice(i.marker) }; });
const fromLines = (lines: Line[]) => lines.map((l) => prefix(l.style, l.level, l.number || 1) + l.text).join("\n");
/** Where each line starts in the stored text, and how long its marker is. */
function layout(text: string) {
  let at = 0;
  return text.split("\n").map((l) => { const start = at; at += l.length + 1; return { start, marker: lineInfo(l).marker }; });
}

/** A zero-width space: the caret's place inside an empty bold or underline pair, whose markers are hidden. It's
 *  never part of the stored text. */
const ZW = "\u200b";
const strip = (s: string) => s.replace(/\u200b/g, "");

type Piece = { text: string; mark: boolean; bold: boolean; under: boolean };

/** A line's text in pieces: each bold and underline marker (hidden), and the text between, styled. An empty pair
 *  gets a styled zero-width space between its markers, for the caret to type into. */
function pieces(text: string): Piece[] {
  const mark = new Array<boolean>(text.length).fill(false);
  const bold = new Array<boolean>(text.length).fill(false);
  const under = new Array<boolean>(text.length).fill(false);
  for (const style of ["bold", "underline"] as InlineStyle[]) {
    const [open, close] = INLINE_MARKERS[style];
    const on = style === "bold" ? bold : under;
    for (const [o, c] of inlineRuns(text, style)) {
      for (let i = o; i < o + open.length; i++) mark[i] = true;
      for (let i = c; i < c + close.length; i++) mark[i] = true;
      for (let i = o + open.length; i < c; i++) on[i] = true;
    }
  }
  // Where an empty pair's open marker ends, and what's on there.
  const empty = new Map<number, { bold: boolean; under: boolean }>();
  for (const style of ["bold", "underline"] as InlineStyle[]) {
    const [open] = INLINE_MARKERS[style];
    for (const [o, c] of inlineRuns(text, style)) {
      if (c === o + open.length) empty.set(c, { bold: bold[o] || style === "bold", under: under[o] || style === "underline" });
    }
  }
  const out: Piece[] = [];
  const starts = new Set<number>();
  for (const style of ["bold", "underline"] as InlineStyle[]) {
    for (const [o, c] of inlineRuns(text, style)) { starts.add(o); starts.add(c); }
  }
  for (let i = 0; i <= text.length; i++) {
    const zw = empty.get(i);
    if (zw) out.push({ text: ZW, mark: false, ...zw });
    if (i === text.length) break;
    const last = out[out.length - 1];
    // Each marker is its own piece, so the caret can be placed between two.
    if (last && !zw && !starts.has(i) && last.mark === mark[i] && last.bold === bold[i] && last.under === under[i]) last.text += text[i];
    else out.push({ text: text[i], mark: mark[i], bold: bold[i], under: under[i] });
  }
  return out;
}

/** The line's hidden markers and placeholders, to see when typing has added, filled or broken a pair. */
const shape = (text: string) => pieces(text).filter((p) => p.mark || p.text === ZW).map((p) => p.text).join("|");

const lookClass = (look: Look) => [look.bold ? "ne-b" : "", look.underline ? "ne-u" : ""].filter(Boolean).join(" ");

function fill(div: HTMLElement, text: string) {
  const parts = pieces(text);
  if (parts.every((p) => !p.mark && !p.bold && !p.under)) { div.textContent = text; return; }
  div.replaceChildren(...parts.map((p) => {
    if (!p.mark && !p.bold && !p.under) return document.createTextNode(p.text);
    const span = document.createElement("span");
    span.className = p.mark ? "ne-mark" : lookClass({ bold: p.bold, underline: p.under });
    span.textContent = p.text;
    return span;
  }));
}

function draw(root: HTMLElement, lines: Line[]) {
  root.replaceChildren(...lines.map((l) => {
    const div = document.createElement("div");
    div.className = "ne-line";
    div.dataset.style = l.style;
    if (l.style === "bullet" || l.style === "numbered") {
      div.dataset.level = String(l.level);
      if (l.style === "numbered") div.dataset.n = String(l.number || 1);
    }
    if (l.text) fill(div, l.text); else div.appendChild(document.createElement("br"));
    return div;
  }));
  root.dataset.empty = String(lines.length === 1 && !lines[0].text && lines[0].style === "normal");
}

/** A line's text from the page, hidden markers and all: the stored text. If the browser has deleted one marker of a pair (a
 *  phone's keyboard can delete without asking), it's written again from how each character looks. */
function textOf(div: HTMLElement): { text: string; whole: boolean } {
  let text = "", seen = "";
  const looks: Look[] = [];
  const marks: number[] = [];
  const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const raw = strip(node.textContent ?? "");
    const on = (name: string) => !!node!.parentElement?.closest(`.${name}`);
    for (const unit of raw.split("")) {
      if (on("ne-mark")) marks.push(text.length);
      else { seen += unit; looks.push({ bold: on("ne-b"), underline: on("ne-u") }); }
      text += unit;
    }
  }
  const hidden = pieces(text).filter((p) => p.text !== ZW).flatMap((p) => p.text.split("").map(() => p.mark));
  const whole = marks.every((at) => hidden[at]);
  return { text: whole ? text : write(seen, looks).text, whole };
}

/** The lines as the page shows them now (after the browser's own typing, deleting or IME composing). */
function read(root: HTMLElement): { lines: Line[]; tidy: boolean } {
  const lines: Line[] = [];
  let tidy = true;
  root.childNodes.forEach((node) => {
    if (node instanceof HTMLDivElement && node.classList.contains("ne-line") && !node.querySelector("div")) {
      const style = (node.dataset.style ?? "normal") as LineStyle;
      const { text, whole } = textOf(node);
      if (!whole) tidy = false;
      // Typing that added or filled a ** or <u> pair: drawn again so it shows.
      const drawn = [...node.querySelectorAll(".ne-mark, .ne-b, .ne-u")].flatMap((e) =>
        e.classList.contains("ne-mark") ? [e.textContent] : e.textContent?.includes(ZW) ? [e.textContent === ZW ? ZW : "+"] : []).join("|");
      if (drawn !== shape(text)) tidy = false;
      lines.push({ style, level: Number(node.dataset.level ?? 1), number: Number(node.dataset.n ?? 1), text });
    } else if (node.nodeName !== "BR" || root.childNodes.length > 1) {
      tidy = false;
      const text = strip(node.textContent ?? "");
      if (text || node.nodeName === "DIV") lines.push(...text.split("\n").map((t) => ({ style: "normal" as LineStyle, level: 1, number: 1, text: t })));
    }
  });
  if (lines.length === 0) { lines.push({ style: "normal", level: 1, number: 1, text: "" }); tidy = false; }
  return { lines, tidy };
}

/** A DOM position as a line and an offset in that line's text. */
function locate(root: HTMLElement, node: Node, offset: number): [number, number] {
  if (node === root) return [Math.max(0, Math.min(offset, root.childNodes.length - 1)), 0];
  let line: Node | null = node;
  while (line && line.parentNode !== root) line = line.parentNode;
  if (!line) return [0, 0];
  const range = document.createRange();
  range.setStart(line, 0);
  range.setEnd(node, offset);
  const at = strip(range.toString()).length;
  const n: number = Array.prototype.indexOf.call(root.childNodes, line);
  if (!(line instanceof HTMLDivElement) || textOf(line).whole) return [n, at];
  // Written again: just after the same character.
  const before = document.createElement("div");
  before.append(range.cloneContents());
  before.querySelectorAll(".ne-mark").forEach((mark) => mark.remove());
  const seen = strip(before.textContent ?? "").length;
  const { places } = shown(textOf(line).text);
  return [n, seen > 0 ? places[seen - 1] + 1 : 0];
}

/** Where a place in a line's text is on the page: the cursor's, where what's typed gets the look it should, or an end of a
 *  selection, at the characters in it. Beside text of another look the cursor gets a zero-width space of its own, as the
 *  browser would go on in the text before it. */
function place(root: HTMLElement, line: number, offset: number, side: "cursor" | "start" | "end"): [Node, number] {
  const div = root.childNodes[Math.min(line, root.childNodes.length - 1)] as HTMLElement | undefined;
  if (!div) return [root, 0];
  if (!div.textContent) return [div, 0];
  const look = lookAt(strip(div.textContent), offset);
  let at = 0, seen = false, last: [Node, number] = [div, 0];
  let before: Node | null = null;
  const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node && at <= offset; node = walker.nextNode()) {
    const parent = node.parentElement!, raw = node.textContent ?? "";
    const length = strip(raw).length;
    const alone = { bold: parent.classList.contains("ne-b"), underline: parent.classList.contains("ne-u") };
    if (!parent.classList.contains("ne-mark")) {
      const inside = side === "start" ? at <= offset && offset < at + length : at < offset && offset <= at + length;
      if (side !== "cursor" ? inside : alike(alone, look) && (inside || (at === offset && (!seen || raw === ZW)))) {
        return [node, raw === ZW ? 1 : offset - at];
      }
      if (length) { seen = true; last = [node, length]; }
    }
    at += length;
    if (at <= offset) before = parent === div ? node : parent;
  }
  if (side !== "cursor") return last;
  const space = document.createTextNode(ZW);
  let holder: Node = space;
  if (look.bold || look.underline) {
    const span = document.createElement("span");
    span.className = lookClass(look);
    span.append(space);
    holder = span;
  }
  div.insertBefore(holder, before ? before.nextSibling : div.firstChild);
  return [space, 1];
}

/** The selection, or another range on the page, as offsets in the stored text of these lines (fromLines). */
function selection(root: HTMLElement, now: Line[], other?: StaticRange): [number, number] | null {
  const sel = window.getSelection();
  const range = other ?? (sel?.rangeCount ? sel.getRangeAt(0) : null);
  if (!range || !root.contains(range.startContainer)) return null;
  let at = 0;
  const lines = now.map((l) => {
    const marker = prefix(l.style, l.level, l.number || 1).length;
    const start = at;
    at += marker + l.text.length + 1;
    return { start, marker };
  });
  const stored = (node: Node, offset: number) => {
    const [i, o] = locate(root, node, offset);
    const l = lines[Math.min(i, lines.length - 1)];
    return l.start + l.marker + o;
  };
  return [stored(range.startContainer, range.startOffset), stored(range.endContainer, range.endOffset)];
}

function select(root: HTMLElement, text: string, start: number, end: number) {
  const lines = layout(text);
  const at = (p: number, side: "cursor" | "start" | "end"): [Node, number] => {
    let i = lines.length - 1;
    while (i > 0 && lines[i].start > p) i--;
    return place(root, i, Math.max(0, p - lines[i].start - lines[i].marker), side);
  };
  const [a, ao] = at(start, start === end ? "cursor" : "start");
  const [b, bo] = start === end ? [a, ao] : at(end, "end");
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.setStart(a, ao);
  range.setEnd(b, bo);
  sel.removeAllRanges();
  sel.addRange(range);
}

type Action = "title" | "bold" | "underline" | "bullet" | "numbered" | "outdent" | "indent";
const MAC = /Mac|iPhone|iPad/.test(navigator.platform);
/** The buttons, each with its shortcut as this keyboard shows it. The title's and the lists' are Google Docs' (Word has the
 *  title's too). */
const TOOLS: { icon: IconName; label: string; action: Action; keys: string }[] = [
  { icon: "letterT", label: msg("Title"), action: "title", keys: MAC ? "⌥⌘1" : "Ctrl+Alt+1" },
  { icon: "bold", label: msg("Bold"), action: "bold", keys: MAC ? "⌘B" : "Ctrl+B" },
  { icon: "underline", label: msg("Underline"), action: "underline", keys: MAC ? "⌘U" : "Ctrl+U" },
  { icon: "listBullet", label: msg("Bulleted List"), action: "bullet", keys: MAC ? "⇧⌘8" : "Ctrl+Shift+8" },
  { icon: "listNumber", label: msg("Numbered List"), action: "numbered", keys: MAC ? "⇧⌘7" : "Ctrl+Shift+7" },
  { icon: "indentLess", label: msg("Decrease Indent"), action: "outdent", keys: MAC ? "⇧Tab" : "Shift+Tab" },
  { icon: "indentMore", label: msg("Increase Indent"), action: "indent", keys: "Tab" },
];

/** The button a key is the shortcut of. */
function shortcut(e: KeyboardEvent): Action | null {
  // AltGr types a character, and says it's Ctrl and Alt.
  if (!(e.metaKey || e.ctrlKey) || e.getModifierState("AltGraph")) return null;
  // Alt and Shift change what a number key types, so the numbers go by the key itself.
  if (e.altKey) return !e.shiftKey && e.code === "Digit1" ? "title" : null;
  if (e.shiftKey) return e.code === "Digit8" ? "bullet" : e.code === "Digit7" ? "numbered" : null;
  const key = letter(e);
  return key === "b" ? "bold" : key === "u" ? "underline" : null;
}
/** The letter on a key, also with Caps Lock on or a Korean keyboard. */
const letter = (e: KeyboardEvent) => (/^[a-z]$/i.test(e.key) ? e.key : e.code.replace("Key", "")).toLowerCase();

/** A note's text box with Title, Bold, Underline, Bulleted List, Numbered List and the two indents above it, for the
 *  lines the cursor is on (Bold and Underline for the selected text). Enter carries a list, bold and underline on, Tab and
 *  Shift-Tab change an item's level, Backspace at the start of an item takes its bullet off, each button has a shortcut
 *  (TOOLS), Ctrl/⌘ + Z undoes, and Ctrl/⌘ + Enter saves. */
/** The text box's height as it was last dragged to, by its corner or a floating note's top edge, in page pixels:
 *  remembered in this browser, like Text Size. */
const HEIGHT_KEY = "korimal.noteHeight";

export function NoteEditor({ value, onChange, onSave }: { value: string; onChange: (value: string) => void; onSave: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  /** The text as last drawn or sent up, so a new `value` from outside is drawn and our own isn't drawn again. */
  const drawn = useRef<string | null>(null);
  const composing = useRef(false);
  const [current, setCurrent] = useState<LineInfo>(() => lineInfoAt(value, value.length));
  const [inline, setInline] = useState<Look>({ bold: false, underline: false });
  /** The text and the cursor before each change, for Undo and Redo: the browser's own lose track when a line is drawn again. */
  const past = useRef<Edit[]>([]);
  const future = useRef<Edit[]>([]);
  /** The text and the cursor before the change being made. */
  const was = useRef<Edit>({ text: value, start: value.length, end: value.length });
  /** What's being done without a pause: a word typed, or characters deleted one after another, is undone in one go. */
  const going = useRef({ kind: "", at: 0 });

  useLayoutEffect(() => {
    const root = box.current;
    if (!root || value === drawn.current) return;
    drawn.current = value;
    past.current = [];
    future.current = [];
    draw(root, toLines(value));
  }, [value]);

  // It opens at least as tall as it was last dragged to, and still grows with its text. A height it's dragged to now is
  // exact.
  useLayoutEffect(() => {
    const root = box.current!;
    let last = 0;
    try { last = Number(localStorage.getItem(HEIGHT_KEY)) || 0; } catch { /* storage is blocked */ }
    if (last) root.style.minHeight = `min(${last}px, var(--note-most))`;
    const dragged = new MutationObserver(() => {
      if (!root.style.height) return;
      root.style.minHeight = "";
      try { localStorage.setItem(HEIGHT_KEY, String(Math.round(parseFloat(getComputedStyle(root).height)))); } catch { /* storage is blocked */ }
    });
    dragged.observe(root, { attributes: true, attributeFilter: ["style"] });
    return () => dragged.disconnect();
  }, []);

  /** The text and selection as the page shows them now. */
  const now = (): [string, number, number] => {
    const root = box.current!;
    const { lines } = read(root);
    const t = fromLines(lines);
    const [start, end] = selection(root, lines) ?? [t.length, t.length];
    return [t, start, end];
  };
  const follow = useCallback(() => {
    const root = box.current;
    if (!root || !root.contains(window.getSelection()?.anchorNode ?? null)) return;
    const { lines } = read(root);
    const sel = selection(root, lines);
    if (sel) {
      const t = fromLines(lines);
      setCurrent(lineInfoAt(t, sel[0]));
      setInline(lookAt(t, sel[0]));
    }
  }, []);
  useEffect(() => {
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [follow]);

  const send = (next: string) => {
    drawn.current = next;
    box.current!.dataset.empty = String(next === "");
    onChange(next);
  };
  /** Draws an edit's text and puts the selection where it says. */
  const show = (edit: Edit) => {
    const root = box.current!;
    draw(root, toLines(edit.text));
    select(root, edit.text, edit.start, edit.end);
    send(fromLines(toLines(edit.text)));
    setCurrent(lineInfoAt(edit.text, edit.start));
    setInline(lookAt(edit.text, edit.start));
  };
  /** Something for Undo to go back to: what there `was`. */
  const keep = (kind: "typing" | "deleting" | "") => {
    if (!kind || kind !== going.current.kind || Date.now() - going.current.at > 1000) past.current = [...past.current.slice(-199), was.current];
    going.current = { kind, at: Date.now() };
    future.current = [];
  };
  const apply = (edit: Edit, kind: "deleting" | "" = "") => {
    if (edit.text !== was.current.text) keep(kind);
    show(edit);
  };
  const undo = (from: typeof past, to: typeof past) => {
    const back = from.current.pop();
    if (!back) return;
    const [text, start, end] = now();
    to.current.push({ text, start, end });
    going.current.kind = "";
    show(back);
  };

  /** After the browser's own change: a line typed as "- ", "1. " or "## " takes that style, the numbers are put
   *  right, and anything the browser added that isn't a line is tidied into one. */
  const changed = () => {
    const root = box.current!;
    const { lines, tidy } = read(root);
    // A normal line's text is stored as it is, so one typed as "- x" reads back as a bullet.
    const t = fromLines(lines);
    const [start, end] = selection(root, lines) ?? [t.length, t.length];
    const next = renumber(t, start, end);
    const parsed = toLines(next.text);
    const redraw = !tidy || parsed.length !== lines.length || parsed.some((l, i) =>
      l.style !== lines[i].style || l.text !== lines[i].text || (l.style !== "normal" && (l.level !== lines[i].level || l.number !== lines[i].number)));
    if (composing.current) { send(t); return; }
    if (next.text !== was.current.text) {
      keep("typing");
      // A word at a time.
      if (/\s/.test(next.text[next.start - 1] ?? "")) going.current.kind = "";
    }
    if (redraw) show(next);
    else send(t);
  };

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const before = (e: InputEvent) => {
      if (e.isComposing || composing.current) return;
      if (!root.contains(window.getSelection()?.anchorNode ?? null)) return;
      const [t, start, end] = now();
      was.current = { text: t, start, end };
      // A phone's keyboard may not wait for an answer: then `changed` puts right what the browser did.
      if (!e.cancelable) return;
      const type = e.inputType;
      const from = () => { const range = e.getTargetRanges?.()[0]; return range ? selection(root, read(root).lines, range) : null; };
      if (type === "historyUndo" || type === "historyRedo") {
        e.preventDefault();
        if (type === "historyUndo") undo(past, future); else undo(future, past);
      } else if (type === "insertParagraph" || type === "insertLineBreak") {
        e.preventDefault();
        apply(newLine(t, start, end));
      } else if (type.startsWith("delete") && type !== "deleteByDrag") {
        e.preventDefault();
        // The selection, or as much as the browser takes for this key: a character, a word, a line.
        const by = type.endsWith("Forward") ? 1 : -1;
        const range = start === end ? from() : null;
        const line = t.lastIndexOf("\n", start - 1) + 1;
        const atStart = by < 0 && !shown(t.slice(line, start)).text;
        apply(start !== end ? replaceText(t, start, end, "")
          : !range || range[0] === range[1] || atStart ? deleteAt(t, start, by)
          : replaceText(t, range[0], range[1], "", by > 0 ? lookAt(t, start) : undefined), "deleting");
      } else if (type === "insertReplacementText") {
        // A spelling put right.
        const range = from();
        const word = e.data ?? e.dataTransfer?.getData("text/plain");
        if (range && word) { e.preventDefault(); apply(replaceText(t, range[0], range[1], word)); }
      } else if (type === "insertText" && e.data) {
        // Over a selection, or the space that makes "-", "1." or "##" a list or a title. The browser types the rest.
        const edit = start !== end || e.data === " " ? replaceText(t, start, end, e.data) : null;
        if (edit && (start !== end || lineInfoAt(edit.text, edit.start).style !== lineInfoAt(t, start).style)) { e.preventDefault(); apply(edit); }
      }
    };
    const paste = (e: ClipboardEvent) => {
      e.preventDefault();
      const [t, start, end] = now();
      was.current = { text: t, start, end };
      apply(replaceText(t, start, end, (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n")));
    };
    const compositionEnd = () => { composing.current = false; changed(); };
    const compositionStart = () => {
      const [text, start, end] = now();
      was.current = { text, start, end };
      composing.current = true;
    };
    root.addEventListener("beforeinput", before);
    root.addEventListener("paste", paste);
    root.addEventListener("compositionstart", compositionStart);
    root.addEventListener("compositionend", compositionEnd);
    return () => {
      root.removeEventListener("beforeinput", before);
      root.removeEventListener("paste", paste);
      root.removeEventListener("compositionstart", compositionStart);
      root.removeEventListener("compositionend", compositionEnd);
    };
  });

  useEffect(() => {
    const focus = () => {
      const root = box.current;
      if (!root || root.contains(document.activeElement)) return;
      root.focus({ preventScroll: true });
      const t = fromLines(read(root).lines);
      select(root, t, t.length, t.length);
    };
    focus();
    // Again once a sheet around it has taken focus for itself.
    const frame = requestAnimationFrame(() => { if (!document.activeElement?.closest("input, select, button, textarea")) focus(); });
    return () => cancelAnimationFrame(frame);
  }, []);

  const run = (action: Action) => {
    const [t, start, end] = now();
    was.current = { text: t, start, end };
    const style = lineInfoAt(t, start).style;
    box.current!.focus();
    if (action === "bold" || action === "underline") apply(toggleInline(t, start, end, action));
    else if (action === "indent" || action === "outdent") apply(indentLines(t, start, end, action === "indent" ? 1 : -1));
    else apply(setLineStyle(t, start, end, style === action ? "normal" : action));
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(); return; }
    const action = shortcut(e);
    if (action) { e.preventDefault(); run(action); return; }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && (letter(e) === "z" || (letter(e) === "y" && !MAC && !e.shiftKey))) {
      e.preventDefault();
      if (letter(e) === "z" && !e.shiftKey) undo(past, future); else undo(future, past);
      return;
    }
    if (e.key === "Tab" && (current.style === "bullet" || current.style === "numbered")) {
      e.preventDefault();
      run(e.shiftKey ? "outdent" : "indent");
    }
  };

  const list = current.style === "bullet" || current.style === "numbered";
  return (
    <div className="note-editor">
      <div className="note-tools" role="toolbar" aria-label={t("Formatting")}>
        {TOOLS.map((tool) => {
          const pressed = tool.action === "bold" || tool.action === "underline" ? inline[tool.action] : tool.action === current.style;
          const disabled = (tool.action === "indent" && (!list || current.level >= 3)) || (tool.action === "outdent" && (!list || current.level <= 1));
          return (
            <button key={tool.action} type="button" className={`note-tool ${pressed ? "on" : ""}`} title={tool.keys} aria-label={t(tool.label)}
              aria-pressed={tool.action === "indent" || tool.action === "outdent" ? undefined : pressed} disabled={disabled}
              onMouseDown={(e) => e.preventDefault()} onClick={() => run(tool.action)}>
              <Icon name={tool.icon} size={20} />
            </button>
          );
        })}
      </div>
      <div ref={box} className="text-input text-area note-input note-rich" contentEditable suppressContentEditableWarning role="textbox"
        aria-multiline="true" aria-label={t("Note")} data-placeholder={t("What do you want to remember?")} spellCheck
        onInput={changed} onKeyDown={keys} />
    </div>
  );
}
