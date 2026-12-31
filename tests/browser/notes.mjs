// Suites: notes
// My Notes and the notes panel: writing, keeping what isn't saved, and the shortcut for a new note.
import { COMPUTER, GUIDE, USER, ZOOM, check, db, visit, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

test("My Notes: nothing yet, then editing a note", async () => {
  // My Notes: empty states for All, This Week and Today.
  const page = await visit("#guides", { viewport: COMPUTER });
  await page.getByRole("button", { name: /My Notes/ }).click();
  await page.getByText("No notes yet").waitFor({ timeout: 15000 });
  await page.getByRole("radio", { name: "This Week" }).click();
  check(await page.getByText("No notes this week").isVisible(), "My Notes: No notes this week");
  await page.getByRole("radio", { name: "Today" }).click();
  check(await page.getByText("No notes today").isVisible(), "My Notes: No notes today");
  await page.getByRole("radio", { name: "All", exact: true }).click();

  // Editing a note from My Notes: a modal with no ←, ✓ waits for a change, a click outside or Esc closes it.
  db.user_notes = [{ id: "99999999-9999-4999-8999-999999999991", user_id: USER, guide_id: null, day_number: null, section: null,
    body: "Ask about 에서", created_at: stamp, updated_at: stamp }];
  await page.reload();
  await page.getByRole("button", { name: /My Notes/ }).click();
  await page.getByRole("button", { name: "Edit Note" }).click();
  const editor = page.getByRole("dialog", { name: "Edit Note" });
  await editor.waitFor();
  check(await editor.getByRole("button", { name: "Back to Notes" }).count() === 0, "editing from My Notes has no Back button");
  check(await editor.getByRole("button", { name: "Save Note" }).isDisabled(), "✓ waits for a change");
  await editor.getByRole("textbox", { name: "Note" }).click();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(" and 에");
  check(await editor.getByRole("button", { name: "Save Note" }).isEnabled(), "a change turns ✓ on");
  await shot(page, "my-notes-edit");
  await page.mouse.click(40, 840);
  await editor.waitFor({ state: "detached" });
  check(db.user_notes[0].body === "Ask about 에서", "a click outside closes it without saving");
  check(await page.getByRole("button", { name: "Open Unsaved Note" }).isVisible(), "the Notes button shows while a note is unsaved");
  await page.getByRole("button", { name: "Edit Note" }).click();
  await editor.waitFor();
  check((await editor.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Ask about 에서 and 에", "Edit opens it again with what was typed");
  await editor.getByRole("button", { name: "Discard Changes" }).click();
  await page.getByRole("alertdialog", { name: "Discard Unsaved Note?" }).getByRole("button", { name: "Discard", exact: true }).click();
  await editor.waitFor({ state: "detached" });
  check(await page.getByRole("button", { name: "Open Unsaved Note" }).count() === 0, "Discard Changes asks, then drops them and the Notes button goes");
  await page.getByRole("button", { name: "Edit Note" }).click();
  await editor.waitFor();
  check((await editor.getByRole("textbox", { name: "Note" }).innerText()).trim() === "Ask about 에서", "Edit then starts from the saved note");
  await page.keyboard.press("Escape");
  await editor.waitFor({ state: "detached" });
  check(true, "Esc closes it too");
});

// A note with unsaved text is never lost: closing it any way tucks it away, a red dot on the Notes button says one is
// waiting, and the button opens it again, also from another page or after a reload. Its top edge drags to make it taller.
test("A note with unsaved text is never lost", async () => {
  db.user_notes = [{ id: "99999999-9999-4999-8999-999999999992", user_id: USER, guide_id: GUIDE, day_number: 1, section: "notes",
    body: "An older note", created_at: stamp, updated_at: stamp }];
  const context = await signedIn({ viewport: { width: 1512 * ZOOM, height: 828 * ZOOM } });
  const page = await context.newPage();
  const guideCard = page.getByRole("button", { name: /Travel Basics/ });
  const fab = page.getByRole("button", { name: "Open Notes" });
  const waiting = page.getByRole("button", { name: "Open Unsaved Note" });
  const list = page.getByRole("dialog", { name: "Notes" });
  const note = page.getByRole("dialog", { name: "New Note" });
  const edited = page.getByRole("dialog", { name: "Edit Note" });
  const ask = page.getByRole("alertdialog", { name: "Discard Unsaved Note?" });
  const heading = page.getByRole("heading", { name: "Greetings", exact: true });
  const text = async (dialog) => (await dialog.getByRole("textbox", { name: "Note" }).innerText()).trim();
  const gone = (locator) => locator.waitFor({ state: "detached", timeout: 3000 }).then(() => true, () => false);
  const typing = () => page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
  await page.goto(`${site}#guides`);
  await guideCard.click();
  await fab.click();
  await list.getByRole("button", { name: "Add Note" }).click();
  await typing();
  check(await page.locator(".note-tool").first().evaluate((b) => getComputedStyle(b).borderTopWidth) === "0px", "the note's toolbar buttons have no raised border");
  await heading.click();
  check(await gone(note) && await fab.isVisible(), "an empty note just closes");
  await fab.click();
  await list.getByRole("button", { name: "Add Note" }).click();
  await typing();
  await page.keyboard.type("Ask the tutor about 에서");

  // Taller, by its top edge or the text box's own corner.
  const box = () => note.locator(".note-rich").evaluate((b, zoom) => Math.round(b.getBoundingClientRect().height / zoom), ZOOM);
  const grip = note.getByRole("separator", { name: "Height" });
  const drag = async (by) => {
    const at = await grip.boundingBox();
    await page.mouse.move(at.x + at.width / 2, at.y + 4);
    await page.mouse.down();
    await page.mouse.move(at.x + at.width / 2, at.y + 4 - by * ZOOM, { steps: 5 });
    await page.mouse.up();
    return box();
  };
  const [boxBefore, bottom] = [await box(), (await note.boundingBox()).y + (await note.boundingBox()).height];
  const boxAfter = await drag(150);
  const panel = await note.boundingBox();
  check(boxAfter - boxBefore === 150 && Math.abs(panel.y + panel.height - bottom) <= 1,
    `dragging a note's top edge up 150px gives its text box 150px more, and the panel's bottom stays (${boxBefore} → ${boxAfter})`);
  await shot(page, "note-stretched");
  const tallest = await drag(2000);
  check(Math.abs((await note.boundingBox()).y - 16) <= 1, `it stops 16px from the window's top (${tallest}px of text box, panel at ${Math.round((await note.boundingBox()).y)})`);
  const corner = await note.locator(".note-rich").boundingBox();
  await page.mouse.move(corner.x + corner.width - 5, corner.y + corner.height - 5);
  await page.mouse.down();
  await page.mouse.move(corner.x + corner.width - 5, corner.y + corner.height + 180 * ZOOM, { steps: 5 });
  await page.mouse.up();
  check(await box() > 828 / 2 + 50, `its corner takes the text box past half the window (${await box()}px of 828)`);
  await shot(page, "note-corner");
  const smallest = await drag(-2000);
  check(smallest === 120, `and goes back to its smallest (${smallest}px)`);
  await grip.press("ArrowUp");
  check(await box() === 160, `↑ on the edge adds 40px (${await box()})`);

  await heading.click();
  check(await gone(note), "a click on the page closes a note with unsaved text");
  check(await waiting.locator(".fab-dot").isVisible(), "the Notes button gets a red dot");
  await shot(page, "note-waiting");
  await waiting.click();
  await note.waitFor({ timeout: 5000 });
  check(await text(note) === "Ask the tutor about 에서" && await box() === 160, "and opens the note again, as tall as it was");
  await page.keyboard.press("Escape");
  check(await gone(note) && await waiting.isVisible(), "Esc tucks it away too");
  await page.getByRole("button", { name: "Back to Study Guides" }).first().click();
  await guideCard.waitFor();
  check(await waiting.isVisible(), "the button shows on the Guides page while a note waits");
  await page.getByRole("button", { name: "Stats" }).first().click();
  await page.getByRole("button", { name: "Guides" }).first().click();
  await page.reload();
  await guideCard.click();
  await waiting.click();
  await note.waitFor({ timeout: 5000 });
  check(await text(note) === "Ask the tutor about 에서" && await note.locator("select").nth(1).inputValue() === "1",
    "after another page and a reload it's still there, with its day");
  await note.getByRole("button", { name: "Back to Notes" }).click();
  await ask.getByRole("button", { name: "Keep Editing" }).click();
  check(await gone(ask) && await text(note) === "Ask the tutor about 에서", "← asks first, and Keep Editing stays in the note");

  // Couldn't be saved: the text stays, instead of going with the failed save.
  const refuse = (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, contentType: "application/json", body: '{"message":"down"}' }) : route.fallback());
  await context.route("**/rest/v1/user_notes*", refuse);
  await note.getByRole("button", { name: "Save Note" }).click();
  await page.getByText("Couldn't save the note. Please try again.").waitFor({ timeout: 10000 });
  check(db.user_notes.length === 1 && await list.locator(".note-row").count() === 1 && await waiting.isVisible(),
    "a note that couldn't be saved stays unsaved, not lost, and isn't in the list");
  await context.unroute("**/rest/v1/user_notes*", refuse);
  await waiting.click();
  await note.waitFor({ timeout: 5000 });
  await note.getByRole("button", { name: "Save Note" }).click();
  await list.getByText("Ask the tutor about 에서").waitFor({ timeout: 5000 });
  check(db.user_notes.length === 2 && await page.locator(".fab-dot").count() === 0, "saved, it's in the list and the dot goes");

  // Another note while one waits: asks, and either answer opens a note.
  await list.getByRole("button", { name: /Edit note: An older note/ }).click();
  await edited.waitFor();
  await typing();
  await page.keyboard.press("ControlOrMeta+End");
  await page.keyboard.type(", changed");
  await heading.click();
  await gone(edited);
  await page.keyboard.press("Alt+KeyN");
  await ask.getByRole("button", { name: "Keep Editing" }).click();
  await edited.waitFor({ timeout: 5000 });
  check(await text(edited) === "An older note, changed", "a new note while one waits asks first, and Keep Editing opens the one that waits");
  await heading.click();
  await gone(edited);
  await page.keyboard.press("Alt+KeyN");
  await ask.getByRole("button", { name: "Discard", exact: true }).click();
  await note.waitFor({ timeout: 5000 });
  check(await text(note) === "" && db.user_notes.some((n) => n.body === "An older note"), "Discard opens the new one, and the saved note is as it was");

  // The guide it's for is deleted while the note is tucked away: it's saved without one.
  await typing();
  await page.keyboard.type("For a guide that's gone");
  await heading.click();
  await gone(note);
  const rows = [db.study_guides, db.guide_sessions, db.guide_tasks];
  [db.study_guides, db.guide_sessions, db.guide_tasks] = [[], [], []];
  await page.goto(`${site}#guides`);
  await page.reload();
  await waiting.click();
  await Promise.all([page.waitForResponse((r) => r.url().includes("/user_notes") && r.request().method() === "POST"),
    note.getByRole("button", { name: "Save Note" }).click()]);
  await list.getByText("For a guide that's gone").waitFor({ timeout: 5000 });
  const orphan = db.user_notes.find((n) => n.body === "For a guide that's gone");
  check(orphan?.guide_id === null && orphan.day_number === null && orphan.section === null && await waiting.count() === 0,
    "a note for a guide that's been deleted since is saved without one");
  [db.study_guides, db.guide_sessions, db.guide_tasks] = rows;
  await page.reload();
  await guideCard.click();
  await heading.waitFor({ timeout: 5000 });
  await page.keyboard.press("Alt+KeyN");
  await note.waitFor({ timeout: 5000 });
  await typing();
  await page.keyboard.type("Gone at sign-out");
  await page.evaluate((id) => localStorage.setItem(`malchingu.connectorKey.${id}`, "kt_e2etestkey"), USER);
  await heading.click();
  await gone(note);
  await page.getByRole("button", { name: /Profile/ }).first().click();
  await page.getByRole("button", { name: "Sign Out" }).click();
  const leaving = page.getByRole("alertdialog", { name: "Sign Out?" });
  check((await leaving.innerText()).includes("The note you haven't saved is deleted."), "Sign Out says an unsaved note goes");
  await leaving.getByRole("button", { name: "Sign Out" }).click();
  await page.getByRole("button", { name: "Sign in with Apple" }).waitFor({ timeout: 10000 });
  check(await page.evaluate(() => Object.keys(localStorage).every((k) => !/keptNote|connectorKey/.test(k))),
    "and it does, along with the connector link this browser kept");
});

// My Notes on a phone: a note's buttons (copy, edit, delete) and a translation's (listen, copy, delete) sit on
// their own centred line under the date, as round 40px buttons.
test("My Notes on a phone", async () => {
  db.user_notes = [{ id: "99999999-9999-4999-8999-999999999991", user_id: USER, guide_id: GUIDE, day_number: 1, section: null,
    body: "에서 marks where something happens.", created_at: stamp, updated_at: stamp }];
  db.saved_translations = [{ id: "99999999-9999-4999-8999-999999999992", user_id: USER, source: "station", source_lang: "en",
    translation: "역", guide_id: GUIDE, day_number: 2, created_at: stamp, updated_at: stamp }];
  const context = await signedIn({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /My Notes/ }).click({ timeout: 15000 });
  const line = async (what) => {
    const item = page.locator(".notebook-item").first();
    await item.waitFor({ timeout: 5000 });
    return item.evaluate((card) => {
      const date = card.querySelector(".notebook-foot .grow").getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const buttons = [...card.querySelectorAll(".notebook-actions button")].map((b) => b.getBoundingClientRect());
      const [first, last] = [buttons[0], buttons[buttons.length - 1]];
      return { below: first.top >= date.bottom, off: Math.round(Math.abs((first.left + last.right) / 2 - (box.left + box.width / 2))),
        sizes: buttons.map((b) => `${Math.round(b.width)}×${Math.round(b.height)}`), count: buttons.length };
    }).then((r) => ({ what, ...r }));
  };
  const note = await line("note");
  check(note.below && note.off <= 2 && note.count === 3 && note.sizes.every((s) => s === "40×40"),
    `a phone: a note's copy, edit and delete sit on their own centred line (${JSON.stringify(note)})`);
  await shot(page, "notes-phone");
  await page.getByRole("radio", { name: "Translations" }).click();
  await page.getByText("station", { exact: true }).waitFor({ timeout: 5000 });
  const translation = await line("translation");
  // Listen shows only with a Korean voice, which the test browser doesn't have: copy and delete here.
  const voice = await page.evaluate(() => speechSynthesis.getVoices().some((v) => v.lang.startsWith("ko")));
  check(translation.below && translation.off <= 2 && translation.count === (voice ? 3 : 2) && translation.sizes.every((s) => s === "40×40"),
    `a phone: a translation's listen, copy and delete sit on their own centred line (${JSON.stringify(translation)})`);
  await shot(page, "translations-phone");
  await context.close();
  db.user_notes = [];
  db.saved_translations = [];
});

// A key held down, or a fast typist on a slow computer: every letter arrives, one keystroke never sets off another update after
// it ("Maximum update depth exceeded", when 50 of those pile up).
test("Typing faster than the page can draw", async () => {
  const page = await visit("#guides", { viewport: { width: 1280, height: 860 } });
  await page.locator(".guide-card").first().click();
  await page.getByRole("heading", { name: "Greetings", exact: true }).waitFor();
  await page.keyboard.press("Alt+KeyN");
  const box = page.getByRole("dialog", { name: "New Note" }).getByRole("textbox", { name: "Note" });
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note");
  const slow = await page.context().newCDPSession(page);
  await slow.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  const typed = "the quick brown fox jumps over the lazy dog ".repeat(6).trim();
  // Without waiting for one letter to show before the next.
  await Promise.all([...typed].map((letter) => page.keyboard.press(letter === " " ? "Space" : letter)));
  await slow.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  await page.waitForFunction((all) => document.activeElement?.textContent.replace(/\u00a0/g, " ") === all, typed, { timeout: 20_000 });
  check((await box.innerText()).trim().length === typed.length, `all ${typed.length} letters are in the note`);
  await page.getByRole("button", { name: "Save Note" }).click();
  await page.waitForTimeout(500);
  check(db.user_notes.some((n) => n.body.replace(/\u00a0/g, " ") === typed), "and in what's saved");
});

// Alt+N: a new note from anywhere (inside a guide, for that guide). My Notes never turns the notes panel into a
// centre modal. Selects: the arrow sits as far in from the right as the text from the left.
test("Alt+N: a new note from anywhere", async () => {
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#today`);
  await page.getByRole("heading", { name: /Welcome/ }).waitFor({ timeout: 15000 });
  await page.keyboard.press("Alt+KeyN");
  const newNote = page.getByRole("dialog", { name: "New Note" });
  await newNote.waitFor({ timeout: 5000 });
  check(new URL(page.url()).hash === "#guides", "Alt+N on Today goes to Guides and opens a new note");
  // The cursor goes into the note a moment after it shows; Escape closes it from there.
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
  await page.keyboard.press("Escape");
  await newNote.waitFor({ state: "detached" });
  await page.locator(".guide-card").first().click();
  await page.getByRole("heading", { name: "Greetings", exact: true }).waitFor();
  await page.keyboard.press("Alt+KeyN");
  await newNote.waitFor();
  check(await newNote.locator("select").first().inputValue() === GUIDE, "Alt+N inside a guide starts a note for that guide");
  // The editor shows formatting, not markers: a title, a bullet typed as "- ", Tab for a level, Enter on an empty
  // item to come back out, Backspace to end the list, and "1. " for a numbered list that Enter carries on.
  const box = newNote.getByRole("textbox", { name: "Note" });
  // A new note puts the cursor in the editor; type once it has.
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
  await page.keyboard.type("Particles");
  await newNote.getByRole("button", { name: "Title" }).click();
  check(await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed") === "true", "Title shows it's on");
  await page.keyboard.press("Control+Alt+Digit1");
  const titleOff = await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed");
  await page.keyboard.press("Control+Alt+Digit1");
  check(titleOff === "false" && await newNote.getByRole("button", { name: "Title" }).getAttribute("aria-pressed") === "true", "Ctrl+Alt+1 turns Title off and on");
  const tips = await newNote.locator(".note-tool").evaluateAll((tools) => tools.map((b) => b.title));
  check(tips.join(" ") === "Ctrl+Alt+1 Ctrl+B Ctrl+U Ctrl+Shift+8 Ctrl+Shift+7 Shift+Tab Tab", `pointing at a button shows its shortcut (${tips.join(" ")})`);
  await page.keyboard.press("Enter");
  await page.keyboard.type("- 에서 for places");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  await page.keyboard.type("집에서 at home");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Backspace");
  await page.keyboard.type("1. first");
  await page.keyboard.press("Enter");
  await page.keyboard.type("second");
  const shown = await box.locator(".ne-line").evaluateAll((lines) => lines.map((l) =>
    [l.dataset.style, l.dataset.level ?? "", l.dataset.n ?? "", l.textContent, getComputedStyle(l, "::before").content].join("|")));
  check(JSON.stringify(shown) === JSON.stringify(["title|||Particles|none", 'bullet|1||에서 for places|"•"', 'bullet|2||집에서 at home|"◦"',
    'numbered|1|1|first|"1."', 'numbered|1|2|second|"2."']), `the editor shows a title, bullets by level and numbers (${JSON.stringify(shown)})`);
  await page.keyboard.type(" ");
  await page.keyboard.press("Control+b");
  check(await newNote.getByRole("button", { name: "Bold" }).getAttribute("aria-pressed") === "true", "Ctrl+B turns Bold on");
  await page.keyboard.type("big");
  await page.keyboard.press("Control+b");
  await page.keyboard.type(" ");
  await newNote.getByRole("button", { name: "Underline" }).click();
  check(await newNote.getByRole("button", { name: "Underline" }).getAttribute("aria-pressed") === "true", "the Underline button turns it on");
  await page.keyboard.type("me");
  const inline = await box.locator(".ne-line").last().evaluate((l) => ({
    b: [...l.querySelectorAll(".ne-b")].map((e) => e.textContent).join(""),
    u: [...l.querySelectorAll(".ne-u")].map((e) => e.textContent).join(""),
    shown: l.innerText, bold: l.querySelector(".ne-b") && getComputedStyle(l.querySelector(".ne-b")).fontWeight,
    line: l.querySelector(".ne-u") && getComputedStyle(l.querySelector(".ne-u")).textDecorationLine }));
  check(inline.b === "big" && inline.u === "me" && inline.shown === "second big me" && inline.bold === "700" && inline.line === "underline",
    `bold and underline show styled, with their markers hidden (${JSON.stringify(inline)})`);
  // Enter keeps underline going until it's turned off, as in a word processor, and never shows a marker.
  await page.keyboard.press("Enter");
  await page.keyboard.type("more");
  check(await newNote.getByRole("button", { name: "Underline" }).getAttribute("aria-pressed") === "true"
    && await box.locator(".ne-line").last().locator(".ne-u").textContent() === "more", "Enter in underlined text goes on underlined");
  await page.keyboard.press("Control+u");
  await page.keyboard.press("Enter");
  await page.keyboard.type("last words");
  await page.keyboard.press("Control+z");
  check(await box.locator(".ne-line").last().innerText() === "last " && await box.locator(".ne-line").last().locator(".ne-u").count() === 0,
    "Ctrl+U ends it, and Ctrl+Z takes back the last word");
  check(!/[*<>]/.test(await box.innerText()), "no marker shows in the note");
  const numbers = await box.locator(".ne-line[data-level]").first().evaluate((l) => [getComputedStyle(l, "::before").color, getComputedStyle(l).color]);
  check(numbers[0] === numbers[1], `bullets and numbers are the text's colour (${numbers.join(", ")})`);
  await shot(newNote, "note-editor");
  const before = db.user_notes.length;
  await newNote.getByRole("button", { name: "Save Note" }).click();
  await page.waitForTimeout(500);
  const saved = db.user_notes[before]?.body;
  check(saved === "## Particles\n- 에서 for places\n  - 집에서 at home\n1. first\n2. second **big** <u>me</u>\n3. <u>more</u>\n4. last", `the note is saved as the shared plain text (${JSON.stringify(saved)})`);
  db.user_notes = [];
  await page.keyboard.press("Escape");
  await newNote.waitFor({ state: "detached" });
  await page.getByRole("button", { name: "Open Notes" }).click();
  await page.getByRole("dialog", { name: "Notes" }).waitFor();
  await page.getByRole("dialog", { name: "Notes" }).getByRole("button", { name: "All Notes and Translations" }).click();
  await page.getByRole("heading", { name: "My Notes" }).waitFor();
  await page.waitForTimeout(300);
  check(await page.locator(".fab").count() === 0, "My Notes has no floating Add Note button");
  check(await page.locator('[aria-modal="true"]').count() === 0 && await page.getByRole("dialog").count() === 0,
    "going to My Notes with the notes panel open closes it (no centre modal)");
  const inset = await page.locator(".pick-rows select").first().evaluate((el) => {
    const cs = getComputedStyle(el);
    return { left: cs.paddingLeft, x: cs.backgroundPositionX };
  });
  check(inset.x.includes(inset.left) && inset.left === "12px", `the select arrow's right inset matches the text's left inset (${JSON.stringify(inset)})`);
  // On a wide screen each box has one size: that of the longest choice in its own list, whatever is picked in it or in the other.
  const boxes = () => page.locator(".pick-rows").evaluate((rows) => [...rows.querySelectorAll("select")].map((select) => {
    const box = select.getBoundingClientRect(), style = getComputedStyle(select), pen = document.createElement("canvas").getContext("2d");
    pen.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    return { width: Math.round(box.width), right: Math.round(rows.getBoundingClientRect().right - box.right), most: Math.round(rows.clientWidth * 0.65),
      longest: Math.round(Math.max(...[...select.options].map((o) => pen.measureText(o.text).width)) + parseFloat(style.paddingLeft) + parseFloat(style.paddingRight)) };
  }));
  const guideSelect = page.locator(".pick-rows select").first(), sizes = [];
  for (const value of await guideSelect.locator("option").evaluateAll((all) => all.map((o) => o.value))) {
    await guideSelect.selectOption(value);
    const daySelect = page.locator(".pick-rows select").nth(1);
    for (const day of await daySelect.count() ? await daySelect.locator("option").evaluateAll((all) => all.map((o) => o.value)) : [null]) {
      if (day) await daySelect.selectOption(day);
      sizes.push(await boxes());
    }
  }
  const widths = (n) => [...new Set(sizes.map((all) => all[n]?.width).filter(Boolean))];
  check(widths(0).length === 1 && widths(1).length === 1 && widths(1)[0] < widths(0)[0], `My Notes: the Guide and Day boxes keep their size whatever is picked, each its own (${widths(0)} and ${widths(1)} px)`);
  check(sizes.flat().every(({ width, right, longest, most }) => right === 0 && Math.abs(width - Math.min(longest, most) * ZOOM) < 8), `as wide as the longest choice (${JSON.stringify(sizes.at(-1))})`);
  await guideSelect.selectOption("all");
  await shot(page.locator(".pick-rows select").first(), "select");
});
