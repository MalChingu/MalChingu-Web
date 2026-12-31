// Suites: ui, notes, guides
// Large and zoomed windows: where the floating buttons and panels go.
import { ZOOM, check, db, shot, signedIn, site, test } from "./lib/korimal.mjs";

// A 2K screen (2560 wide) has room beside the content: the Notes button sits just beside it (20px from its right
// edge, level with the side column's bottom), not over the Days card, which then only scrolls when its days don't
// fit, with no scrollbar. A narrower window (1440) puts it back under the last button of the guide's header.
test("A 2K screen", async () => {
  const context = await signedIn({ viewport: { width: 2560, height: 1440 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".day-card").first().waitFor({ timeout: 10000 });
  const boxes = async () => [await page.getByRole("button", { name: "Hide Translate and Days" }).boundingBox(),
    await page.getByRole("button", { name: "Open Notes" }).boundingBox(), await page.locator(".guide-side").boundingBox()];
  let [menu, fab, side] = await boxes();
  const days = await page.locator(".guide-side .day-list").evaluate((el) => {
    const style = getComputedStyle(el);
    return { padding: style.paddingBottom, bar: style.scrollbarWidth, scrolls: el.scrollHeight > el.clientHeight + 1 };
  });
  check(Math.abs(fab.x - (menu.x + menu.width + 20 * ZOOM)) <= 1.5 && Math.abs(fab.y + fab.height - (side.y + side.height)) <= 1.5
    && fab.x >= side.x + side.width && Math.abs(fab.width - 48 * ZOOM) < 1,
    `2K screen: the Notes button (48px) sits beside the content, 20px from its edge and level with the side column's bottom (header ${Math.round(menu.x + menu.width)}, Notes ${Math.round(fab.x)}–${Math.round(fab.y + fab.height)}, column bottom ${Math.round(side.y + side.height)})`);
  check(days.padding === "14px" && days.bar === "none" && !days.scrolls,
    `2K screen: the Days card keeps no room for the button, shows no scrollbar and doesn't scroll when its days fit (${JSON.stringify(days)})`);
  await shot(page, "wide-2k-fab");
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(200);
  [menu, fab] = await boxes();
  const mid = (b) => Math.round(b.x + b.width / 2);
  check(Math.abs(mid(menu) - mid(fab)) <= 1 && await page.locator(":root[data-beside]").count() === 0,
    `1440 window (no room beside the content): the Notes button sits right under the header's last button (${mid(menu)}, Notes ${mid(fab)})`);
});

// At 100%, where Text Size starts, and at 125%: with the sidebar beside the page on a laptop and a guide's right column too when both fit. The two are as wide as each other, and so are the gaps beside the page. In a window with no room for the sidebar ☰ opens it. Phones have 100%.
test("Text Size starts at 100%, and Shift with + and − changes it", async () => {
  const context = await signedIn({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".day-card").first().waitFor({ timeout: 10000 });
  const look = () => page.evaluate(() => {
    const box = (q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b?.width ? b : null; }, menu = box(".tabs"), main = box(".guide-main"), side = box(".guide-side");
    const beside = !!side && side.left >= main.right, inWindow = document.documentElement.scrollWidth <= innerWidth + 1;
    return { zoom: Number(document.documentElement.style.zoom || 1), menu: !!menu && menu.right <= main.left && menu.left >= 0, beside, inWindow,
      gaps: beside ? [main.left - menu.right, side.left - main.right].map(Math.round) : null, widths: beside ? [menu.width, side.width].map(Math.round) : null };
  });
  const start = await page.evaluate(() => [document.documentElement.style.zoom, document.querySelector(".text-size-value")?.innerText].join());
  check(start === ",100%", `it starts at 100% (${start})`);
  for (const width of [1920, 1440, 1280, 1140, 1000, 900, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(400);
    const at = await look();
    check(at.zoom === 1 && at.inWindow && at.menu === (width >= 900) && at.beside === (width >= 1140) && await page.locator(".tab.text-size").isVisible() === (width >= 900), `${width} px at 100%: ${at.beside ? "with" : "without"} a guide's right column beside it (${JSON.stringify(at)})`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.keyboard.press("Shift+Equal");
  await page.waitForFunction(() => document.documentElement.style.zoom === "1.25");
  for (const [width, zoom, beside] of [[2560, 1.25, true], [1920, 1.25, true], [1512, 1.25, true], [1440, 1.25, true], [1366, 1.25, false], [1280, 1.25, false], [1125, 1.25, false], [1100, 1.25, false], [900, 1.25, false], [390, 1, false]]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(400);   // the sidebar slides away
    const at = await look();
    check(at.zoom === zoom && at.beside === beside && at.inWindow && at.menu === (width >= 1125), `${width} px: ${zoom * 100}%, ${beside ? "with" : "without"} a guide's right column beside it (${JSON.stringify(at)})`);
    if (beside) check(at.gaps[0] === at.gaps[1] && at.widths[0] === at.widths[1], `${width} px: the same gap on both sides (${at.gaps.join(" and ")} px), and columns of the same width (${at.widths.join(" and ")} px)`);
    const [row, round, menu] = [await page.locator(".tab.text-size").isVisible(), await page.locator(".fab-zoom").isVisible(), await page.getByRole("button", { name: "Menu", exact: true }).isVisible()];
    check(row === (width >= 1125) && round === (width >= 900 && width < 1125) && menu === round, `${width} px: Text Size is ${row ? "in the sidebar" : round ? "a round button, and ☰ opens the sidebar" : "not on a phone"}`);
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(120);
  await shot(page, "text-size-125");
  // Shift with + and −: a size up, a size down, and no further than the last. The number pad's too.
  const now = () => page.evaluate(() => document.documentElement.style.zoom || "1"), went = [await now()];
  for (const key of ["Shift+Equal", "Shift+Equal", "Shift+Equal", "Shift+Minus", "Shift+Minus", "Shift+Minus", "Shift+Minus", "Shift+NumpadAdd", "Shift+NumpadSubtract"]) { await page.keyboard.press(key); went.push(await now()); }
  check(went.join() === "1.25,1.5,2,2,1.5,1.25,1,1,1.25,1", `Shift with + and −: ${went.join(", ")}`);
  await page.keyboard.press("Equal");
  await page.keyboard.press("Minus");
  await page.keyboard.press("Control+Shift+Equal").catch(() => {});
  check(await now() === "1", "not without Shift, and not with Ctrl, which is the browser's own");
  // Where someone types they're letters.
  const search = page.locator(".tabs ~ * input, .translate-card textarea, textarea").first();
  await search.click();
  await page.keyboard.press("Shift+Equal");
  await page.keyboard.press("Shift+Minus");
  check(await now() === "1" && (await search.inputValue()).endsWith("+_"), `in a text box they write + and _ (${await search.inputValue()})`);
  await search.fill("");
  await page.locator(".page-header h1").first().click();
  // Each press is the next size, and after 200% it's 100% again. The one picked stays when the page is opened again.
  const sizes = [], button = page.getByRole("button", { name: /^Text Size \d+%/ }), size = () => page.evaluate(() => document.documentElement.style.zoom);
  for (let i = 0; i < 7; i++) { sizes.push((await button.first().getAttribute("aria-label")).match(/\d+/)[0]); if (i < 6) await button.first().click(); }
  check(sizes.join(", ") === "100, 125, 150, 200, 100, 125, 150", `the button goes ${sizes.join(", ")}`);
  await page.reload();
  await button.first().waitFor();
  check(await size() === "1.5", `the size picked is remembered (${await size()})`);
  // 100% picked earlier is 100% still.
  await page.evaluate(() => localStorage.setItem("malchingu.zoom", "1"));
  await page.reload();
  await page.locator(".tab.text-size").waitFor();
  check(await size() === "" && (await page.locator(".text-size-value").innerText()) === "100%", "and so is 100%");
});

// What opens beside something is beside it, at every Text Size: a guide's ⋯ menu, what a word in the notes means, what Pro adds, and the right
// sidebar reaches the bottom. Safari measures a zoomed page in the page's own pixels, Chrome in the window's: once as each does it.
test("Menus and pop-ups open where they belong", async () => {
  db.guide_sessions[0].grammar_notes = "## Hello\n- **안녕하세요** is hello.\n- Say **감사합니다** for thank you.";
  for (const browser of ["Chrome", "Safari"]) for (const zoom of [1, 1.25, 1.5, 2]) {
    const context = await signedIn({ viewport: { width: 1440 * Math.max(1, zoom - 0.25), height: 900 }, zoom }), page = await context.newPage(), at = `${browser}, ${zoom * 100}%`;
    if (browser === "Safari") await page.addInitScript(() => {
      const real = Element.prototype.getBoundingClientRect;
      Element.prototype.getBoundingClientRect = function () { const b = real.call(this), z = Number(document.documentElement.style.zoom || 1); return new DOMRect(b.x / z, b.y / z, b.width / z, b.height / z); };
    });
    await page.goto(`${site}#guides`);
    await page.locator(".guide-card").first().click();
    await page.locator(".day-card").first().waitFor();
    await page.waitForTimeout(150);
    const height = page.viewportSize().height;
    const side = await page.locator(".guide-side").boundingBox();
    check(Math.abs(height - 32 * zoom - side.y - side.height) <= 2, `${at}: the right sidebar reaches down to the bottom (${Math.round(side.y + side.height)} of ${height})`);
    const more = page.getByRole("button", { name: "Guide Options" }), button = await more.boundingBox();
    await more.click();
    const menu = await page.getByRole("menu").boundingBox();
    check(menu.y >= button.y + button.height && menu.y < button.y + button.height + 12 * zoom && Math.abs(menu.x + menu.width - button.x - button.width) <= 24 * zoom,
      `${at}: the menu opens right under ⋯ (${JSON.stringify([button, menu].map((b) => [Math.round(b.x), Math.round(b.y), Math.round(b.width)]))})`);
    await page.keyboard.press("Escape");
    // (On the next page, and lower down.)
    const notes = page.locator(".section-toggle", { hasText: "Notes" });
    if (await notes.getAttribute("aria-expanded") === "false") await notes.click();
    const word = page.locator(".note-key").last();
    await word.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    await word.hover();
    const tip = page.locator("#gloss-tip");
    await tip.waitFor();
    const [w, p] = [await word.boundingBox(), await tip.boundingBox()], middle = w.x + w.width / 2;
    const gap = p.y >= w.y + w.height ? p.y - w.y - w.height : w.y - p.y - p.height;
    check(gap >= 0 && gap <= 14 * zoom && p.x <= middle && p.x + p.width >= middle, `${at}: a word's meaning opens beside it (${Math.round(gap)} px away)`);
    await page.mouse.move(5, 5);
    const pro = page.locator(".tabs .upgrade-button"), from = await pro.boundingBox();
    await pro.hover();
    const list = page.getByRole("dialog", { name: "Upgrade to Pro" });
    await list.waitFor();
    await page.waitForTimeout(350);
    const l = await list.boundingBox(), menuBox = await page.locator(".tabs").boundingBox();
    check(l.x >= menuBox.x && l.x + l.width <= menuBox.x + menuBox.width && l.y + l.height <= from.y && from.y - l.y - l.height <= 20 * zoom, `${at}: what Pro adds opens above its button, inside the sidebar`);
  }
});

// Zoomed in on a laptop (Text Size 150% on 1512×982): no sidebar, so a Text Size button (a magnifying glass with +) sits at
// the bottom left. The floating buttons are a little bigger than the page's back button (48px against 40px, zoomed) and sit in the middle of the space
// between the content and the window's edge. Notes and Translate open and close their panels, a click elsewhere
// closes them (a note with unsaved text is kept, and the Notes button opens it again), and Saved Translations opens the
// Notes panel on Translations.
test("Zoomed in on a laptop", async () => {
  const context = await signedIn({ viewport: { width: 1512, height: 982 } });
  await context.addInitScript(() => localStorage.setItem("malchingu.zoom", "1.5"));
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".day-card").first().waitFor({ timeout: 10000 });
  const zoomFab = page.locator(".fab-zoom");
  const notesFab = page.getByRole("button", { name: "Open Notes" });
  const translateFab = page.getByRole("button", { name: "Open Translate" });
  const gone = (locator) => locator.waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
  /** The buttons' sizes, and their centres against the middle of the space beside the content (the column's box
   *  less its 28px padding, zoomed). */
  const placed = async (zoom) => {
    const app = await page.locator(".app").boundingBox();
    const back = await page.getByRole("button", { name: "Back to Study Guides" }).first().boundingBox();
    const [z, t, n] = [await zoomFab.boundingBox(), await translateFab.boundingBox(), await notesFab.boundingBox()];
    const right = (app.x + app.width - 28 * zoom + 1512) / 2;
    const left = (app.x + 28 * zoom) / 2;
    const middle = (b) => Math.round(b.x + b.width / 2);
    return {
      sized: [z, t, n].every((b) => Math.abs(b.width - back.width * 1.2) < 1 && Math.abs(b.height - 48 * zoom) < 1 && Math.abs(b.width - 48 * zoom) < 1),
      centred: Math.abs(middle(t) - right) <= 2 && Math.abs(middle(n) - right) <= 2 && Math.abs(middle(z) - left) <= 2,
      at: { right: Math.round(right), left: Math.round(left), translate: middle(t), notes: middle(n), zoom: middle(z), size: Math.round(n.width) },
    };
  };
  let at = await placed(1.5);
  check(at.sized && at.centred, `zoomed laptop at 150%: the buttons are 72×72 (the back button is 60) and centred in the space beside the content (${JSON.stringify(at.at)})`);
  const glass = await zoomFab.evaluate((b) => {
    const r = b.getBoundingClientRect(), i = b.querySelector("svg")?.getBoundingClientRect();
    return { text: b.innerText.trim(), off: i ? Math.max(Math.abs(i.x + i.width / 2 - r.x - r.width / 2), Math.abs(i.y + i.height / 2 - r.y - r.height / 2)) : 99 };
  });
  check(glass.text === "" && glass.off < 1 && (await zoomFab.getAttribute("aria-label")).includes("150%"),
    `the Text Size button shows only its magnifying glass with +, centred (${JSON.stringify(glass)})`);
  await shot(page, "zoomed-laptop-fabs");

  const notes = page.getByRole("dialog", { name: "Notes" });
  const translate = page.getByRole("dialog", { name: "Translate" });
  const heading = page.getByRole("heading", { name: "Greetings", exact: true });
  await notesFab.click();
  await notes.waitFor({ timeout: 5000 });
  await notesFab.click();
  check(await gone(notes), "the Notes button closes its open panel");
  await notesFab.click();
  await notes.waitFor();
  await heading.click();
  check(await gone(notes), "a click on the page closes the Notes panel");
  await notesFab.click();
  await notes.getByRole("button", { name: "Add Note" }).click();
  const newNote = page.getByRole("dialog", { name: "New Note" });
  await newNote.waitFor();
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
  await page.keyboard.type("Half a thought");
  // The top edge follows the pointer at any Text Size (in a taller window: in this one the note already fills it).
  await page.setViewportSize({ width: 1512, height: 1400 });
  const edge = await newNote.getByRole("separator", { name: "Height" }).boundingBox();
  const tallAt = (await newNote.boundingBox()).height;
  await page.mouse.move(edge.x + edge.width / 2, edge.y + 4);
  await page.mouse.down();
  await page.mouse.move(edge.x + edge.width / 2, edge.y - 56, { steps: 4 });
  await page.mouse.up();
  const grown = (await newNote.boundingBox()).height - tallAt;
  check(Math.abs(grown - 60) <= 2, `at 150%: dragging a note's top edge up 60px makes it 60px taller (${Math.round(grown)})`);
  await page.evaluate(() => localStorage.removeItem("korimal.noteHeight"));
  await page.setViewportSize({ width: 1512, height: 982 });
  await heading.click();
  check(await gone(newNote), "a click on the page closes a new note with unsaved text");
  await page.getByRole("button", { name: "Open Unsaved Note" }).click();
  await newNote.waitFor({ timeout: 5000 });
  check((await newNote.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Half a thought", "and the Notes button opens it again, text and all");
  await newNote.getByRole("button", { name: "Back to Notes" }).click();
  await page.getByRole("alertdialog", { name: "Discard Unsaved Note?" }).getByRole("button", { name: "Discard", exact: true }).click();
  await notes.waitFor({ timeout: 5000 });
  await notesFab.click();
  check(await gone(notes), "← asks, then goes back to the list, and the Notes button closes it");
  await translateFab.click();
  await translate.waitFor();
  await translateFab.click();
  check(await gone(translate), "the Translate button closes its open panel");
  await translateFab.click();
  await translate.waitFor();
  await heading.click();
  check(await gone(translate), "a click on the page closes Translate");
  await translateFab.click();
  await translate.getByRole("button", { name: "Saved Translations" }).click();
  await notes.waitFor({ timeout: 5000 });
  check(await gone(translate) && await notes.getByRole("radio", { name: "Translations" }).getAttribute("aria-checked") === "true",
    "Saved Translations closes Translate and opens the Notes panel on Translations");
  await notesFab.click();
  await gone(notes);

  await zoomFab.click();
  await page.waitForFunction(() => document.documentElement.style.zoom === "2");
  at = await placed(2);
  check(at.sized && at.centred && (await zoomFab.getAttribute("aria-label")).includes("200%"),
    `at 200%: 96×96 (the back button is 80), and centred beside the content (${JSON.stringify(at.at)})`);
  await shot(page, "zoomed-laptop-fabs-200");
  await zoomFab.click();
  await page.waitForFunction(() => !document.documentElement.style.zoom);
  check(await page.locator(".fab-zoom").count() === 0 && await page.locator(".tab.text-size").isVisible()
    && (await page.locator(".tab.text-size").innerText()).includes("100%"),
    "back at 100%: the sidebar returns with Text Size at 100%, and the button goes");
});
