import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  continueList, indentLines, inlineRuns, INLINE_MARKERS, lineInfo, lineInfoAt, prefix, removeMarker, renumber, setLineStyle,
  toggleInline, type Edit, type InlineStyle, type LineInfo, type LineStyle,
} from "../core/noteFormat";
import { Icon, type IconName } from "./Icon";
import { msg, t } from "../core/text";

// A note's text box that shows its formatting the way a word processor does: titles, bulleted and numbered lists at
// three levels, bold and underline, with no markers to see. Underneath, a note is still the plain text the apps share ("## ", "- ",
// "1. ", two spaces a level), and every change goes through core/noteFormat. Each line is a <div> holding only the
// line's text; its style, level and number are data attributes that the CSS draws as a title, a bullet (●, ○, ■ by
// level) or a number. Inside a line, bold and underlined text is wrapped in spans, and its ** and <u> </u> markers sit
// in hidden spans, so the line's text (and every caret offset) is still the stored text.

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

function fill(div: HTMLElement, text: string) {
  const parts = pieces(text);
  if (parts.every((p) => !p.mark && !p.bold && !p.under)) { div.textContent = text; return; }
  div.replaceChildren(...parts.map((p) => {
    if (!p.mark && !p.bold && !p.under) return document.createTextNode(p.text);
    const span = document.createElement("span");
    span.className = p.mark ? "ne-mark" : [p.bold ? "ne-b" : "", p.under ? "ne-u" : ""].filter(Boolean).join(" ");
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

/** The lines as the page shows them now (after the browser's own typing, deleting or IME composing). */
function read(root: HTMLElement): { lines: Line[]; tidy: boolean } {
  const lines: Line[] = [];
  let tidy = true;
  root.childNodes.forEach((node) => {
    if (node instanceof HTMLDivElement && node.classList.contains("ne-line") && !node.querySelector("div")) {
      const style = (node.dataset.style ?? "normal") as LineStyle;
      const text = strip(node.textContent ?? "");
      // Typing that added, filled or broke a ** or <u> pair: drawn again so it shows.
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
  return [Array.prototype.indexOf.call(root.childNodes, line), strip(range.toString()).length];
}

function place(root: HTMLElement, line: number, offset: number): [Node, number] {
  const div = root.childNodes[Math.min(line, root.childNodes.length - 1)];
  if (!div) return [root, 0];
  const walker = document.createTreeWalker(div, NodeFilter.SHOW_TEXT);
  let left = offset;
  let fallback: [Node, number] | null = null;
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const raw = t.textContent ?? "";
    const hidden = !!t.parentElement?.classList.contains("ne-mark");
    // An empty pair's placeholder: the caret goes after it, inside the pair.
    if (raw === ZW) { if (left === 0) return [t, 1]; continue; }
    const length = raw.length;
    // The caret never rests in a hidden marker (it can't be seen or typed into there): it goes to the text next to it.
    if (!hidden && left <= length) return [t, left];
    if (hidden && left < length && !fallback) fallback = [t, left];
    // Just after a closing marker, with plain text (or nothing) next: the browser would type into the styled text
    // before the marker, so the caret gets a zero-width space of its own here, outside the pair.
    const span = t.parentElement!;
    if (hidden && left === length && (!span.nextSibling || span.nextSibling.nodeType === Node.TEXT_NODE)) {
      const next = span.nextSibling;
      if (next?.textContent?.startsWith(ZW)) return [next, 1];
      const zw = document.createTextNode(ZW);
      span.after(zw);
      return [zw, 1];
    }
    left -= length;
    if (left < 0) break;
  }
  if (fallback) return fallback;
  return [div, div.childNodes.length && div.lastChild?.nodeName === "BR" ? 0 : div.childNodes.length];
}

/** The selection as offsets in the stored text of these lines (fromLines). */
function selection(root: HTMLElement, shown: Line[]): [number, number] | null {
  const sel = window.getSelection();
  if (!sel || sel.rangeCount === 0 || !root.contains(sel.getRangeAt(0).startContainer)) return null;
  const range = sel.getRangeAt(0);
  let at = 0;
  const lines = shown.map((l) => {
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
  const at = (p: number): [Node, number] => {
    let i = lines.length - 1;
    while (i > 0 && lines[i].start > p) i--;
    return place(root, i, Math.max(0, p - lines[i].start - lines[i].marker));
  };
  const [a, ao] = at(start);
  const [b, bo] = at(end);
  const sel = window.getSelection();
  if (!sel) return;
  const range = document.createRange();
  range.setStart(a, ao);
  range.setEnd(b, bo);
  sel.removeAllRanges();
  sel.addRange(range);
}

const TOOLS: { icon: IconName; label: string; action: "title" | "bold" | "underline" | "bullet" | "numbered" | "outdent" | "indent" }[] = [
  { icon: "heading", label: msg("Title"), action: "title" },
  { icon: "bold", label: msg("Bold"), action: "bold" },
  { icon: "underline", label: msg("Underline"), action: "underline" },
  { icon: "listBullet", label: msg("Bulleted List"), action: "bullet" },
  { icon: "listNumber", label: msg("Numbered List"), action: "numbered" },
  { icon: "indentLess", label: msg("Decrease Indent"), action: "outdent" },
  { icon: "indentMore", label: msg("Increase Indent"), action: "indent" },
];

/** Whether the cursor is in bold or underlined text. */
function inlineAt(text: string, at: number): Record<InlineStyle, boolean> {
  const from = text.lastIndexOf("\n", at - 1) + 1;
  const end = text.indexOf("\n", at);
  const line = text.slice(from, end < 0 ? text.length : end);
  const on = (style: InlineStyle) => inlineRuns(line, style).some(([o, c]) => from + o + INLINE_MARKERS[style][0].length <= at && at <= from + c);
  return { bold: on("bold"), underline: on("underline") };
}

/** A note's text box with Title, Bold, Underline, Bulleted List, Numbered List and the two indents above it, for the
 *  lines the cursor is on (Bold and Underline for the selected text). Enter carries a list on, Tab and Shift-Tab
 *  change an item's level, Backspace at the start of an item takes its bullet off, Ctrl/⌘ + B and U make text bold
 *  and underlined, and Ctrl/⌘ + Enter saves. */
/** The text box's height as it was last dragged to, by its corner or a floating note's top edge, in page pixels:
 *  remembered in this browser, like Text Size. */
const HEIGHT_KEY = "korimal.noteHeight";

export function NoteEditor({ value, onChange, onSave }: { value: string; onChange: (value: string) => void; onSave: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  /** The text as last drawn or sent up, so a new `value` from outside is drawn and our own isn't drawn again. */
  const shown = useRef<string | null>(null);
  const composing = useRef(false);
  const [current, setCurrent] = useState<LineInfo>(() => lineInfoAt(value, value.length));
  const [inline, setInline] = useState<Record<InlineStyle, boolean>>({ bold: false, underline: false });

  useLayoutEffect(() => {
    const root = box.current;
    if (!root || value === shown.current) return;
    shown.current = value;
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
      setInline(inlineAt(t, sel[0]));
    }
  }, []);
  useEffect(() => {
    document.addEventListener("selectionchange", follow);
    return () => document.removeEventListener("selectionchange", follow);
  }, [follow]);

  const send = (next: string) => {
    shown.current = next;
    box.current!.dataset.empty = String(next === "");
    onChange(next);
  };
  /** Draws an edit's text and puts the selection where it says. */
  const apply = (edit: Edit) => {
    const root = box.current!;
    draw(root, toLines(edit.text));
    select(root, edit.text, edit.start, edit.end);
    send(fromLines(toLines(edit.text)));
    setCurrent(lineInfoAt(edit.text, edit.start));
    setInline(inlineAt(edit.text, edit.start));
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
    if (redraw && !composing.current) apply(next);
    else send(t);
  };

  useEffect(() => {
    const root = box.current;
    if (!root) return;
    const before = (e: InputEvent) => {
      if (e.isComposing || composing.current) return;
      if (!root.contains(window.getSelection()?.anchorNode ?? null)) return;
      const [t, start, end] = now();
      if (e.inputType === "insertParagraph" || e.inputType === "insertLineBreak") {
        e.preventDefault();
        const cut = t.slice(0, start) + t.slice(end);
        apply(continueList(cut, start) ?? { text: cut.slice(0, start) + "\n" + cut.slice(start), start: start + 1, end: start + 1 });
      } else if (e.inputType === "deleteContentBackward" && start === end) {
        const edit = removeMarker(t, start);
        if (edit) { e.preventDefault(); apply(edit); }
      }
    };
    const paste = (e: ClipboardEvent) => {
      e.preventDefault();
      const [t, start, end] = now();
      const pasted = (e.clipboardData?.getData("text/plain") ?? "").replace(/\r\n?/g, "\n");
      const at = start + pasted.length;
      apply(renumber(t.slice(0, start) + pasted + t.slice(end), at, at));
    };
    const compositionEnd = () => { composing.current = false; changed(); };
    const compositionStart = () => { composing.current = true; };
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

  const run = (action: (typeof TOOLS)[number]["action"]) => {
    const [t, start, end] = now();
    const style = lineInfoAt(t, start).style;
    box.current!.focus();
    if (action === "bold" || action === "underline") apply(toggleInline(t, start, end, action));
    else if (action === "indent" || action === "outdent") apply(indentLines(t, start, end, action === "indent" ? 1 : -1));
    else apply(setLineStyle(t, start, end, style === action ? "normal" : action));
  };

  const keys = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); onSave(); return; }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && (e.key === "b" || e.key === "u")) {
      e.preventDefault();
      run(e.key === "b" ? "bold" : "underline");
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
            <button key={tool.action} type="button" className={`note-tool ${pressed ? "on" : ""}`} title={t(tool.label)} aria-label={t(tool.label)}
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
