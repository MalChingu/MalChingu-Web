// Whether a screen follows DESIGN.md and is easy to use: contrast, names for screen readers, room for a finger, and nothing on top
// of something else. The ui suite looks at every screen with it (lib/languages.mjs opens them). Where Korimal does otherwise on
// purpose, the guide says so, and it's listed here with its reason.

/** What axe looks for: all of WCAG 2.2 AA, and what helps someone find their way by ear. */
export const DESIGN_RULES = {
  runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"],
  rules: {
    // Every page has its main part; what's beside it (a menu, a pop-up, the copyright) needn't be in one.
    region: { enabled: false },
    // Notes are Claude's text, and a guide's headings are his.
    "heading-order": { enabled: false },
    // Below: `tapAreas` knows which are drawn small on purpose, and that taps count around them.
    "target-size": { enabled: false },
  },
};
/** Texts that may be a little under 4.5:1, and why. */
const PALE = [
  // A day's tag: green or orange on a tint of itself, small and bold (section 2).
  ".day-tag", ".homework", ".review",
];
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** Whether a text axe finds too pale is all right. The tab bar and the tour's card float over the page and blur what's behind
 *  them, which axe can't tell: there it's the text on their own glass that counts, over the page's darkest corner. */
export function contrastOK({ id, where, why, floats }) {
  if (id !== "color-contrast") return false;
  const [text] = why.match(/#[0-9a-f]{6}/) ?? [];
  return PALE.some((selector) => where.includes(selector)) || (floats && !!text && contrast(text, "#ebeafc") >= 4.5);
}

/** In the page: what's wrong with how it's laid out for hands and eyes. `touch`: it's used with a finger. */
export function designProblems(touch) {
  const out = new Set();
  const shows = (el) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !el.closest("[inert], .sr-only");
  const name = (el) => `“${(el.ariaLabel || el.innerText || el.placeholder || el.className || el.tagName).trim().replace(/\s+/g, " ").slice(0, 40)}”`;

  // Room for a finger: 36 px, the smallest button of the guide (Compact, section 4), counting the taps around it that it also
  // takes. These are smaller there: a note's tools, Practice's marks and placed tiles, selects, switches and the plan's badge.
  const SMALLER = [[".note-tool", 31, 36], [".practice-row .round-button", 34, 34], [".practice-chip.placed", 32, 32], ["select", 36, 32], [".switch", 50, 31],
    [".pro-badge", 36, 32], [".icon-button.mic", 32, 32]];
  // A word or link in a text is as tall as its line, a bar of the chart as wide as its day, and the © isn't meant to be found.
  const NOT_BUTTONS = "p a, p button, .muted a, .note-key, .bar-column, .easter-egg, .legal-body a, input[type=radio], input[type=checkbox]:not(.switch)";
  if (touch) for (const el of document.querySelectorAll("button, a[href], select, input, textarea, [role=button], [role=radio], [role=checkbox], [role=switch], [role=menuitem]")) {
    if (!shows(el) || el.matches(NOT_BUTTONS)) continue;
    const box = el.getBoundingClientRect(), around = getComputedStyle(el, "::after"), label = el.closest("label")?.getBoundingClientRect();
    const more = around.content !== "none" && around.position === "absolute" ? [parseFloat(around.width) || 0, parseFloat(around.height) || 0] : [0, 0];
    const width = Math.max(box.width, more[0], label?.width ?? 0), height = Math.max(box.height, more[1], label?.height ?? 0);
    const [, w, h] = SMALLER.find(([selector]) => el.matches(selector)) ?? [null, 36, 36];
    if (width < w - 0.5 || height < h - 0.5) out.add(`${name(el)} is too small for a finger (${Math.round(width)} × ${Math.round(height)}, ${el.className || el.tagName.toLowerCase()})`);
  }

  // Two texts on top of each other, both to be seen.
  const texts = [], walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange();
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    if (!node.data.trim() || el.closest("script, style, option") || !shows(el)) continue;
    range.selectNodeContents(node);
    for (const r of range.getClientRects()) if (r.width > 2 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth) texts.push([el, r, node.data.trim()]);
  }
  texts.sort((a, b) => a[1].top - b[1].top);
  for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length && texts[j][1].top < texts[i][1].bottom; j++) {
    const [a, x, s] = texts[i], [b, y, t] = texts[j];
    const w = Math.min(x.right, y.right) - Math.max(x.left, y.left), h = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
    if (w <= 2 || h <= Math.min(x.height, y.height) * 0.45 || a.contains(b) || b.contains(a)) continue;
    const at = document.elementsFromPoint(Math.max(x.left, y.left) + w / 2, Math.max(x.top, y.top) + h / 2);
    const [over, under] = [a, b].map((el) => at.indexOf(el)).sort((m, n) => m - n);
    // Behind something that can't be seen through (the page behind a sheet, a row behind the tab bar) it's just covered.
    const solid = (el) => [null, "::before"].some((part) => { const s = getComputedStyle(el, part); if (part && s.content === "none") return false; const alpha = /rgba\(.*, ([\d.]+)\)/.exec(s.backgroundColor); return s.backgroundImage !== "none" || s.backdropFilter !== "none" || (s.backgroundColor !== "rgba(0, 0, 0, 0)" && (!alpha || +alpha[1] > 0.5)); });
    if (over < 0 || at.slice(over, under).some(solid)) continue;
    out.add(`“${s.slice(0, 40)}” and “${t.slice(0, 40)}” are on top of each other`);
  }
  return [...out];
}
