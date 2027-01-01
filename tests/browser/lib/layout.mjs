// What's wrong with a screen: for any test that has one open.
//
//   const problems = await page.evaluate(layoutProblems, "a title that may break in its middle");

/** In the page: everything it shows or says, by screen reader too. What's marked as English is meant to be, and each
 *  language in a list goes by its own name. `learned`: what's marked as the language someone learns is left out. */
export function textsShown(learned) {
  // In Korean, the campaign page's exercise and the word of the day are in the English they teach.
  const out = new Set(), skip = "script, style, main[lang=en], article[lang=en], option[lang], a[lang], .asked [lang=en], .asked-options[lang=en], .headline-hangul[lang=en]";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement.closest(skip) && !(learned && node.parentElement.closest("[lang]")?.lang === learned)) out.add(node.data.trim());
  }
  for (const el of document.querySelectorAll("*")) {
    if (el.closest(skip)) continue;
    for (const name of ["aria-label", "placeholder", "title", "alt", "data-placeholder"]) if (el.hasAttribute(name)) out.add(el.getAttribute(name).trim());
  }
  out.add(document.title);
  return [...out].filter(Boolean);
}

/** In the page of someone who learns `learned` and speaks `own`: Korean where neither is Korean, and Chinese or Japanese that isn't marked as
 *  such, which would be drawn in another language's font. */
export function strayTexts([learned, own]) {
  const out = new Set(), hangul = /[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3]/, han = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;
  const unspaced = (code) => code === "ja" || code === "zh-Hans", korean = learned !== "ko" && own !== "ko";
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement, text = node.data.trim();
    if (!text || el.closest("script, style, option, a[lang]")) continue;
    if (korean && hangul.test(text)) out.add(`Korean: “${text}”`);
    if (unspaced(learned) && !unspaced(own) && han.test(text) && el.closest("[lang]")?.lang !== learned) out.add(`not marked as ${learned}: “${text}”`);
  }
  if (korean) for (const el of document.querySelectorAll("[aria-label], [placeholder], [title]")) for (const name of ["aria-label", "placeholder", "title"]) if (hangul.test(el.getAttribute(name) ?? "")) out.add(`Korean: “${el.getAttribute(name)}”`);
  return [...out];
}

/** In the page: what's wider than the window, text that's cut off or sticks out of its button, words broken across lines, tabs,
 *  segments and tags on more than one line, and (but on the smallest phone) short text that wraps because what's beside it takes
 *  the room. (In a list of words, a phrase may take a second line.) `title`: the guide's, which ends in "…" where it's too long. */
export function layoutProblems(title) {
  const out = new Set(), root = document.documentElement;
  for (const el of [root, ...document.querySelectorAll(".onboarding, .sheet, .sheet-body, .floating-panel, .upgrade-modal, .confirm")]) {
    if (el.scrollWidth > el.clientWidth) out.add(`${el.className || "the page"} is ${el.scrollWidth - el.clientWidth}px too wide`);
  }
  const ink = document.createElement("canvas").getContext("2d");
  const width = (el, text, part) => { const s = getComputedStyle(el, part); ink.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; return ink.measureText(text).width; };
  const inside = (el) => { const s = getComputedStyle(el); return el.offsetWidth - ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"]
    .reduce((sum, side) => sum + parseFloat(s[side]), 0); };
  for (const el of document.querySelectorAll("select, input[placeholder]")) {
    const chosen = el.matches("select"), text = chosen ? el.selectedOptions[0]?.textContent ?? "" : el.placeholder;
    const wide = Math.round(width(el, text, chosen ? null : "::placeholder")), room = Math.round(inside(el));
    if (text !== title && el.offsetWidth && wide > room + 1) out.add(`“${text}” doesn't fit its box (${wide}px in ${room}px)`);
  }
  for (const el of document.querySelectorAll(".segmented, .tabs, .button, .form-row, .chips, .page-header, .sheet-header")) {
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "visible") {
      out.add(`something sticks out of “${el.innerText.slice(0, 50).replace(/\s+/g, " ")}” (${el.className})`);
    }
  }
  // The chosen segment is bolder, so wider: they have to stay on one line whichever is chosen (four: in two pairs).
  for (const track of document.querySelectorAll(".segmented")) {
    const buttons = [...track.querySelectorAll("button")], chosen = buttons.find((b) => b.classList.contains("on"));
    for (const button of buttons) {
      chosen?.classList.remove("on");
      button.classList.add("on");
      const lines = new Set(buttons.map((b) => Math.round(b.getBoundingClientRect().top))).size;
      if (lines > (buttons.length === 4 ? 2 : 1)) out.add(`“${track.innerText.replace(/\s+/g, " ")}” takes ${lines} lines with “${button.innerText}” chosen`);
      button.classList.remove("on");
    }
    chosen?.classList.add("on");
  }
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement, text = node.data.trim();
    if (!text || el.closest("script, style, option, .sr-only, [aria-hidden=true]") || getComputedStyle(el).visibility === "hidden" || !el.checkVisibility()) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    const lines = [...range.getClientRects()].filter((r) => r.width > 0);
    if (!lines.length) continue;
    if (el.closest(".tab, .segmented button, .chip, .pos-tag, .day-tag, .level-tag, .form-tag, .today-badge")
      && lines.some((r) => r.top > lines[0].bottom - 2)) out.add(`“${text}” takes two lines`);
    let block = el;   // the paragraph, title or label it's in
    while (getComputedStyle(block).display === "inline") block = block.parentElement;
    const whole = block.innerText.trim(), rows = new Set(lines.map((r) => Math.round(r.top))).size;
    // Chinese and Japanese wrap anywhere, so what has no room gets a line for each character.
    if (/[\u3040-\u30ff\u4e00-\u9fff]{2}/.test(text) && whole.length < 2 * rows) out.add(`“${text}” is squeezed`);
    for (const word of lines.length > 1 ? node.data.matchAll(/[\p{Script=Latin}\p{Script=Hangul}]{2,}/gu) : []) {
      range.setStart(node, word.index);
      range.setEnd(node, word.index + word[0].length);
      if (new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1) out.add(`“${word[0]}” breaks in the middle`);
    }
    if (innerWidth >= 360 && rows > 1 && !el.closest("h1, h2, .practice-row, .word-row-left, .task-text") && whole.length <= (/[\u3040-\u30ff\u4e00-\u9fff]/.test(whole) ? 12 : 24)) {
      for (let part = block, n = 0; part.parentElement && n < 3; part = part.parentElement, n++) {
        const row = getComputedStyle(part.parentElement), at = part.getBoundingClientRect();
        if (row.display.endsWith("flex") && row.flexDirection === "row" && [...part.parentElement.children].some((c) => {
          const box = c.getBoundingClientRect();
          return c !== part && box.top < at.bottom && box.bottom > at.top && (c.matches("button, select, input, .stepper") || c.querySelector("button, select, input"));
        })) out.add(`“${whole}” wraps beside a button`);
      }
    }
    const left = Math.min(...lines.map((r) => r.left)), right = Math.max(...lines.map((r) => r.right));
    const top = Math.min(...lines.map((r) => r.top)), bottom = Math.max(...lines.map((r) => r.bottom));
    for (let up = el; up && up !== document.body; up = up.parentElement) {
      const style = getComputedStyle(up), box = up.getBoundingClientRect();
      if (/auto|scroll/.test(style.overflowX + style.overflowY) || style.textOverflow === "ellipsis" || box.height < 1) break;   // (0: folded away)
      const holds = up.matches("button, .button, .chip, .pos-tag, .day-tag, .level-tag, .today-badge") || /hidden|clip/.test(style.overflowX);
      if (holds && (right > box.right + 1 || left < box.left - 1 || bottom > box.bottom + 2 || top < box.top - 2)) {
        out.add(`“${text.slice(0, 50)}” doesn't fit in ${up.className || up.tagName}`);
        break;
      }
    }
  }
  return [...out];
}

/** The accessibility rules every screen has to pass (axe-core). Contrast is checked by the ui suite. */
export const RULES = ["label", "select-name", "button-name", "link-name", "document-title", "html-has-lang", "html-lang-valid",
  "valid-lang", "aria-valid-attr-value", "aria-required-children", "aria-required-parent"];
