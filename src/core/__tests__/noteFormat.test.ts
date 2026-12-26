// Suites: notes
// Bold, underline, titles and lists while typing a note.
import { describe, expect, it } from "vitest";
import { deleteAt, indentLines, lineStyle, newLine, removeMarker, replaceText, savedText, setLineStyle, toggleInline, type Edit, type InlineStyle, type LineStyle } from "../noteFormat";
import noteFormatCases from "./noteFormat.cases.json";

describe("note formatting (shared cases)", () => {
  it.each(noteFormatCases.style)("$style: $text", (c) => {
    expect(setLineStyle(c.text, c.start, c.end, c.style as LineStyle)).toEqual(c.expect);
  });
  it.each(noteFormatCases.lineStyle)("$line", (c) => { expect(lineStyle(c.line)).toBe(c.expect); });
  it.each(noteFormatCases.enter)("enter in $text at $at", (c) => { expect(newLine(c.text, c.at)).toEqual(c.expect); });
  it.each(noteFormatCases.indent)("indent $by: $text", (c) => { expect(indentLines(c.text, c.start, c.end, c.by as 1 | -1)).toEqual(c.expect); });
  it.each(noteFormatCases.backspace)("backspace in $text at $at", (c) => { expect(removeMarker(c.text, c.at)).toEqual(c.expect); });
  it.each(noteFormatCases.inline)("$style: $text ($start-$end)", (c) => {
    expect(toggleInline(c.text, c.start, c.end, c.style as InlineStyle)).toEqual(c.expect);
  });
  it.each(noteFormatCases.saved)("saved: $text", (c) => { expect(savedText(c.text)).toBe(c.expect); });
  /** One key pressed, or something selected or pasted. */
  const press = (e: Edit, [what, a, b]: string[]): Edit => {
    switch (what) {
      case "type": return replaceText(e.text, e.start, e.end, a);
      case "enter": return newLine(e.text, e.start, e.end);
      case "select": return { text: e.text, start: Number(a), end: Number(b) };
      case "bold": case "underline": return toggleInline(e.text, e.start, e.end, what);
      default: return e.start !== e.end ? replaceText(e.text, e.start, e.end, "") : deleteAt(e.text, e.start, what === "back" ? -1 : 1);
    }
  };
  it.each(noteFormatCases.typing)("$name", (c) => {
    expect((c.steps as string[][]).reduce(press, { text: c.text, start: c.start, end: c.end })).toEqual(c.expect);
  });
  it.each(noteFormatCases.random)("random keys → $expect.text", (c) => {
    expect((c.steps as string[][]).reduce(press, { text: c.text, start: c.text.length, end: c.text.length })).toEqual(c.expect);
  });
});
