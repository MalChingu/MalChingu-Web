// Suites: ui
// DESIGN.md's rules that can be read from the code: its colours, its kinds of buttons, one look for every select, and texts big
// enough to read. How the pages turn out is checked in a browser (tests/browser/ui-*.mjs).
import { describe, expect, it } from "vitest";

const [guide] = Object.values(import.meta.glob<string>("../../../DESIGN.md", { query: "?raw", import: "default", eager: true }));
const [sheet] = Object.values(import.meta.glob<string>("../../styles.css", { query: "?raw", import: "default", eager: true }));
const styles = sheet.replace(/\/\*[\s\S]*?\*\//g, "");
const root = /:root \{([\s\S]*?)\n\}/.exec(styles)![1], rest = styles.replace(root, "");
const pages = Object.entries(import.meta.glob<string>("../../**/*.tsx", { query: "?raw", import: "default", eager: true }))
  .map(([path, code]) => ({ file: path.replace("../../", ""), code }));
const hexes = (text: string) => [...text.matchAll(/#([0-9a-f]{6}|[0-9a-f]{3})\b/gi)].map((m) => m[1].toLowerCase()).map((h) => (h.length === 3 ? [...h].map((c) => c + c).join("") : h));
const lines = (pattern: RegExp) => pages.flatMap(({ file, code }) => code.split("\n").filter((l) => pattern.test(l)).map((l) => `${file}: ${l.trim().slice(0, 120)}`));

describe("the design guide, in the code", () => {
  it("every colour is one of the guide's", () => {
    const named = new Set([...hexes(guide), "ffffff", "000000"]);
    // Google's own text on its button, and the text on yellow.
    const also = new Set(["1f1f1f", "3b2a00"]);
    expect([...new Set(hexes(root))].filter((h) => !named.has(h) && !also.has(h)), "in :root, but not in DESIGN.md, section 2").toEqual([]);
    // Elsewhere colours come from :root. The streak star has its own heat, from red to blue, and a shine.
    expect([...new Set(hexes(rest.replace(/[^{}]*\.heat-[^{}]*\{[^}]*\}/g, "")))].filter((h) => !["ffffff", "ffe6a8", "ffe3a1", "747775"].includes(h)), "written out: use a colour of :root").toEqual([]);
  });

  it("no page has colours of its own", () => {
    // The logo, the providers' marks, the sparks and the star are drawings.
    const drawings = ["Logo.tsx", "Icon.tsx", "Plan.tsx", "ui.tsx", "ContinueIn.tsx", "SignIn.tsx"];
    expect(pages.filter(({ file }) => !drawings.some((d) => file.endsWith(d))).flatMap(({ file, code }) =>
      [...code.matchAll(/(?:color|background|fill|stroke|border)\w*[:=]\s*["'{`]+[^"'`]*(#[0-9a-f]{3,8}\b|rgba?\()/gi)].map((m) => `${file}: ${m[0]}`))).toEqual([]);
  });

  it("buttons are of the guide's kinds", () => {
    const kinds = new Set(pages.flatMap(({ code }) => [...code.matchAll(/<Button\b[^>]*?\bkind=\{?"(\w+)"/g)].map((m) => m[1])));
    for (const kind of kinds) expect(["prominent", "glass", "danger", "destructive"], `<Button kind="${kind}">`).toContain(kind);
    // Green is for right only: never a button with text (section 2, Rules).
    expect(/\.button[^{,]*\{[^}]*background:\s*var\(--green/.exec(styles)?.[0] ?? null).toBeNull();
  });

  it("every select has the one look", () => {
    const rules = [...styles.matchAll(/([^{}]+)\{([^}]*)\}/g)].filter(([, selector]) => /(^|[\s,>])select\b/.test(selector));
    const own = rules.filter(([, selector, body]) => selector.trim() !== "select" && /appearance|background-image|padding(?!-(top|bottom))/.test(body) && !/^(button, input, select|select option|select:disabled)/.test(selector.trim()));
    expect(own.map(([, selector]) => selector.trim()), "no arrow, padding or appearance of its own (CLAUDE.md)").toEqual([]);
    expect(lines(/<select[^>]*\bstyle=/)).toEqual([]);
  });

  it("no text is tiny", () => {
    const small = [...styles.matchAll(/([^{}]+)\{[^}]*font-size:\s*(0?\.\d+)rem/g)].filter(([, , size]) => +size < 0.65).map(([, selector, size]) => `${selector.trim()}: ${size}rem`);
    // A friend's name under a picture gets smaller so it's never cut (section 7), and the 10 inside ⟲ is part of the icon.
    expect(small.filter((s) => !/friend-caption|voice-skip/.test(s))).toEqual([]);
  });

  it("light only, and still for those who asked for less motion", () => {
    expect(styles).not.toMatch(/prefers-color-scheme: dark/);
    // What moves without end stops, or slows down, with Reduce Motion.
    const endless = [...styles.matchAll(/([^{}]+)\{[^}]*animation:[^;}]*infinite/g)].map((m) => m[1].trim().split(/\s*,\s*/)[0].split(/[ :]/).filter((p) => p.startsWith(".")).pop()!);
    const calm = [...styles.matchAll(/@media \(prefers-reduced-motion: reduce\) \{((?:[^{}]*\{[^}]*\})+)/g)].map((m) => m[1]).join("\n");
    expect(endless.filter((c) => !calm.includes(c))).toEqual([]);
  });
});
