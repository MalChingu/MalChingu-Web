// Suites: guides
// A guide day's Practice: tables, picks, tiles, spoken and open answers.
import { readFileSync } from "node:fs";
import { check, db, shot, signedIn, site, test } from "./lib/korimal.mjs";

// Tables and Practice on a phone (380 px), light and dark: Homework 16 (the connector's fixture, the same file) with
// its ㅣ + 어 = ㅕ chart and its six parts, plus a seventh with a spoken item and an older typed one. A wide table
// scrolls inside its box, never the page. Nothing needs typing: a pick is checked and locks, tiles are tapped in
// order, a spoken answer is checked with spaces ignored, a revealed answer is marked ✓ or ✗, open writing can be
// said and goes to Translate, and the scores add up.
test("Tables and Practice on a phone", async () => {
  const hw = JSON.parse(readFileSync(new URL("./fixtures/homework16-day13.json", import.meta.url), "utf8")).day;
  const day = db.guide_sessions[0];
  const saved = { notes: day.grammar_notes, title: day.title };
  day.grammar_notes = hw.grammar_notes + "\n\n| Form | Meaning | Example | Romanization | Note | Dropped |\n|---|---|---|---|---|---|\n" +
    "| 마셔서 | because (I) drank | 커피를 너무 많이 마셔서 잠을 못 잤어요. | keopireul neomu mani masyeoseo jameul mot jasseoyo. | a long cell that keeps going so the table is wide | x |";
  day.practice = [...hw.practice, { title: "Part 7: Say it", items: [
    { prompt: "Because a friend came, I was busy.", mode: "speak", answers: ["친구가 와서 바빴어요."] },
    { prompt: "그래서 (so)", mode: "type", answers: ["그래서"] },
  ] }];
  day.notes_format = 2;
  db.practice_attempts = [];
  const attempt = (key) => db.practice_attempts.find((x) => x.item_key === key);
  for (const scheme of ["light", "dark"]) {
    const context = await signedIn({ viewport: { width: 380, height: 800 }, colorScheme: scheme });
    // A stand-in recogniser that "hears" window.__say, and no microphone to record from (the recogniser alone).
    await context.addInitScript(() => {
      class FakeRecognition {
        start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
        stop() { this.onend?.(); }
      }
      window.SpeechRecognition = FakeRecognition;
      window.webkitSpeechRecognition = FakeRecognition;
      navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("none", "NotFoundError"); };
    });
    const page = await context.newPage();
    await page.goto(`${site}#guides`);
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    const card = page.locator(".day-card").first();
    await card.waitFor({ timeout: 10000 });
    await card.locator(".section-toggle", { hasText: "Notes" }).click();
    const tables = card.locator(".note-table");
    await tables.first().waitFor({ timeout: 5000 });
    await page.waitForTimeout(350);
    const chart = await tables.first().evaluate((t) => ({
      head: [...t.querySelectorAll("thead th")].map((c) => c.textContent.trim()),
      rows: t.querySelectorAll("tbody tr").length,
      cell: t.querySelector("tbody tr td:nth-child(2) .note-cell")?.firstChild?.textContent ?? "",
      under: t.querySelectorAll("tbody u").length,
      roman: t.querySelector("tbody tr td:nth-child(2) .note-roman")?.textContent ?? null,
    }));
    check(JSON.stringify(chart.head) === JSON.stringify(["Verb", "Present", "Past", "-서"]) && chart.rows === 3 && chart.under === 9
      && chart.roman === "masyeoyo", `${scheme}: the ㅣ + 어 = ㅕ chart is a table, 4 columns × 3 rows, underlined syllables, romanization under each form (${JSON.stringify(chart)})`);
    const wide = await tables.nth(1).evaluate((t) => {
      const wrap = t.parentElement;
      return { cols: t.querySelectorAll("thead th").length, inner: wrap.scrollWidth > wrap.clientWidth + 4,
        page: document.documentElement.scrollWidth - document.documentElement.clientWidth };
    });
    check(wide.cols === 5 && wide.inner && wide.page <= 0,
      `${scheme}: a 6-column table shows 5 columns and scrolls sideways inside its box; the page doesn't (${JSON.stringify(wide)})`);
    await shot(tables.first(), `notes-table-${scheme}`);

    // Practice: right after Notes, the day's only exercise section, 37 items in 7 parts.
    const order = await card.locator(".section-label").allInnerTexts();
    check(order.indexOf("Practice · 37") === order.indexOf("Notes") + 1 && !order.some((x) => x.includes("Check Yourself")),
      `${scheme}: Practice · 37 follows Notes, with no Check Yourself (${order})`);
    await card.locator(".section-toggle", { hasText: "Practice" }).click();
    const parts = card.locator(".practice-part");
    await parts.first().waitFor();
    await page.waitForTimeout(350);
    const score = (i) => parts.nth(i).locator(".practice-head .practice-score").innerText();
    const before = await score(0);
    const firstScheme = scheme === "light";
    check(await parts.count() === 7 && before === (firstScheme ? "0 / 10 correct" : "1 / 10 correct"),
      `${scheme}: 7 parts; Part 1 starts at ${before}${firstScheme ? "" : " (saved from the light run)"}`);
    const practice = card.locator(".practice");
    check(await practice.locator("input").count() === 0 && await practice.locator("textarea").count() === 3,
      `${scheme}: nothing in Practice needs typing: no text fields but the 3 open-writing boxes`);
    const row = (p, i) => parts.nth(p).locator(".practice-row").nth(i);
    const chip = (p, i, text) => row(p, i).locator(".practice-chips .practice-chip", { hasText: new RegExp(`^${text}$`) });
    if (firstScheme) {
      // Choice: the options in the same order every visit; a right pick, then a wrong one (the right one outlined).
      const options = await row(0, 1).locator(".practice-chips .practice-chip").allInnerTexts();
      check(JSON.stringify([...options].sort()) === JSON.stringify(["보서", "봐서", "봤어서"].sort()), `choice: the 3 options as chips (${options})`);
      await chip(0, 1, "봐서").click();
      await row(0, 1).locator(".practice-chip.right").waitFor({ timeout: 3000 });
      await chip(0, 2, "없었어서").click();
      await row(0, 2).locator(".practice-chip.wrong").waitFor({ timeout: 3000 });
      const after = await row(0, 2).evaluate((r) => ({
        answer: r.querySelector(".practice-chip.answer")?.dataset.menuText, enabled: [...r.querySelectorAll(".practice-chip")].filter((b) => !b.disabled).length,
      }));
      check(after.answer === "없어서" && after.enabled === 0, `a wrong pick outlines the right chip (없어서) and locks the item (${JSON.stringify(after)})`);
      await page.waitForTimeout(300);
      check(attempt("1.2")?.answer === "봐서" && attempt("1.2")?.correct === true && attempt("1.3")?.correct === false
        && db.practice_attempts.every((x) => x.session_id === day.id && x.tries === 1 && !("user_id" in x)),
        `picks are saved per item, without user_id (the server fills it in) (${JSON.stringify(db.practice_attempts.map((x) => [x.item_key, x.answer, x.correct, x.tries]))})`);
      check(await score(0) === "1 / 10 correct", `Part 1's score counts the right pick (${await score(0)})`);
      db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "1.3");

      // Right-click, as in the day's other sections: Copy and Translate what's selected, or the whole chip under the
      // pointer (a button's text can't be selected), answered or not. The writing box keeps the browser's own menu.
      const menu = page.locator(".note-menu");
      const menuItem = (name) => menu.getByRole("menuitem", { name });
      const words = row(0, 4).locator(".check-text");
      // Waits first: scrolling to it, or a sheet still closing, would close the menu.
      // Translate opens, then its box is filled in a moment later.
      const filled = async (box, text) => {
        await box.waitFor({ timeout: 5000 });
        for (let i = 0; i < 40 && await box.inputValue() !== text; i++) await page.waitForTimeout(50);
        return await box.inputValue() === text;
      };
      const rightClick = async (target, options = {}) => {
        // Clear of the phone's tab bar, which covers the bottom of the page.
        await target.evaluate((e) => e.scrollIntoView({ block: "center" }));
        await page.waitForTimeout(250);
        await target.click({ button: "right", force: true, ...options });
      };
      await rightClick(words);
      check(await menuItem("Add Note to Practice").count() === 1 && await menuItem("Translate").isDisabled(),
        "right-click in Practice opens the menu; with nothing selected, Translate waits");
      await page.keyboard.press("Escape");
      await words.dblclick({ position: { x: 8, y: 8 } });
      const picked = await page.evaluate(() => window.getSelection().toString().trim());
      await rightClick(words, { position: { x: 8, y: 8 } });
      check(picked.length > 0 && await menuItem("Translate").isEnabled(), `a prompt's words can be selected and translated (${picked})`);
      await page.keyboard.press("Escape");
      await page.evaluate(() => window.getSelection().removeAllRanges());
      for (const [name, target] of [["an unanswered chip", row(0, 4).locator(".practice-chip").first()],
        ["an answered chip", row(0, 1).locator(".practice-chip.right")], ["a tile", row(2, 0).locator(".practice-chip").first()]]) {
        const text = await target.getAttribute("data-menu-text");
        await rightClick(target);
        await menuItem("Translate").click({ timeout: 3000 });
        const box = page.locator(".translate-card textarea");
        check(await filled(box, text), `right-click → Translate on ${name} translates it (${await box.inputValue()})`);
        await page.keyboard.press("Escape");
        await box.waitFor({ state: "detached" });
      }
      check(!attempt("1.5") && !attempt("3.1"), "right-clicking a chip doesn't answer the item");
      check(await page.evaluate(() => {
        const e = new MouseEvent("contextmenu", { bubbles: true, cancelable: true });
        document.querySelector(".practice-free").dispatchEvent(e);
        return !e.defaultPrevented;
      }) && await menu.count() === 0, "the writing box keeps the browser's own menu (Paste, spelling)");
      // Add Note to Practice: a new note tagged with the day and Practice.
      await rightClick(words);
      await menuItem("Add Note to Practice").click();
      const note = page.getByRole("dialog", { name: "New Note" });
      await note.waitFor({ timeout: 5000 });
      await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label") === "Note", null, { timeout: 5000 });
      await page.keyboard.type("봐서 comes from 보다");
      await note.getByRole("button", { name: "Save Note" }).click();
      const list = page.getByRole("dialog", { name: "Notes" });
      await list.locator(".note-row").waitFor({ timeout: 5000 });
      const tagged = await list.locator(".note-row").innerText();
      await page.waitForTimeout(300);
      check(db.user_notes.at(-1)?.section === "practice" && db.user_notes.at(-1)?.day_number === 1 && tagged.includes("Day 1 · Practice"),
        `Add Note to Practice saves a note for the day's Practice (${JSON.stringify(tagged)})`);
      await page.keyboard.press("Escape");
      await list.waitFor({ state: "detached" });
      db.user_notes = [];

      // Tiles: ✓ is faded until a tile is placed; tapping a placed tile puts it back; the right order is right even
      // with the trap left over.
      const tiles = (p, i, words) => words.reduce((done, w) => done.then(() => chip(p, i, w).click()), Promise.resolve());
      const check3 = row(2, 0).getByRole("button", { name: "Check" });
      check(await check3.isDisabled(), "tiles: ✓ (Check) waits for a tile");
      await tiles(2, 0, ["냉장고에"]);
      await row(2, 0).locator(".practice-line .practice-chip.placed").click();
      check(await row(2, 0).locator(".practice-line .practice-chip.placed").count() === 0, "tapping a placed tile puts it back");
      await tiles(2, 0, ["냉장고에", "음식이", "없어서", "장을", "봤어요"]);
      await check3.click();
      await row(2, 0).locator(".practice-line.right").waitFor({ timeout: 3000 });
      await page.waitForTimeout(200);
      check(attempt("3.1")?.answer === "냉장고에 음식이 없어서 장을 봤어요" && attempt("3.1")?.correct === true,
        `tiles in the right order are right, the trap (없었어서) left over (${JSON.stringify(attempt("3.1"))})`);
      // A trap placed is wrong: the answer shows, and Try Again clears the line for a second try.
      await tiles(2, 1, ["파스타가", "맛있었어서", "많이", "먹었어요"]);
      await row(2, 1).getByRole("button", { name: "Check" }).click();
      await row(2, 1).locator(".practice-line.wrong").waitFor({ timeout: 3000 });
      check((await row(2, 1).locator(".check-a").innerText()).includes("파스타가 맛있어서 많이 먹었어요"), "a wrong order shows the answer");
      await row(2, 1).getByRole("button", { name: "Try Again" }).click();
      await tiles(2, 1, ["파스타가", "맛있어서", "많이", "먹었어요"]);
      await row(2, 1).getByRole("button", { name: "Check" }).click();
      await row(2, 1).locator(".practice-line.right").waitFor({ timeout: 3000 });
      await page.waitForTimeout(200);
      check(attempt("3.2")?.correct === true && attempt("3.2")?.tries === 2 && await score(2) === "2 / 5 correct",
        `Try Again replaces the attempt and counts the try (${JSON.stringify(attempt("3.2"))}); Part 3 is ${await score(2)}`);
      db.practice_attempts = db.practice_attempts.filter((x) => !x.item_key.startsWith("3."));

      // Reveal: Tap to Show Answer, then the round ✓ (Got It); either mark can be changed.
      await row(4, 0).getByRole("button", { name: "Tap to Show Answer" }).click();
      const marks = await row(4, 0).locator(".practice-marks .round-button").evaluateAll((b) => b.map((x) => getComputedStyle(x).opacity));
      check(marks.length === 2 && marks.every((o) => Number(o) < 0.5), `reveal: ✓ and ✗ are faded until one is chosen (${marks})`);
      await row(4, 0).getByRole("button", { name: "Got It" }).click();
      await page.waitForTimeout(200);
      check(attempt("5.1")?.correct === true && await score(4) === "1 / 4 correct"
        && await row(4, 0).getByRole("button", { name: "Got It" }).getAttribute("aria-pressed") === "true",
        `a revealed answer marked ✓ is saved and counted (${await score(4)})`);
      await row(4, 0).getByRole("button", { name: "Missed" }).click();
      await page.waitForTimeout(200);
      check(attempt("5.1")?.correct === false && await score(4) === "0 / 4 correct", "the mark can be changed to ✗");
      db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "5.1");

      // Say it: what's heard is compared with spaces and punctuation ignored; an older typed item is said too.
      await page.evaluate(() => { window.__say = "친구가와서 바빴어요"; });
      await row(6, 0).getByRole("button", { name: "Say It" }).click();
      await row(6, 0).locator(".practice-say.right").waitFor({ timeout: 5000 });
      check((await row(6, 0).innerText()).includes("You said: 친구가와서 바빴어요") && attempt("7.1")?.correct === true,
        "speak: 친구가와서 바빴어요 (spacing off, no full stop) is right, and saved");
      await page.evaluate(() => { window.__say = "친구가 왔어서 바빴어요"; });
      await row(6, 0).getByRole("button", { name: "Say It" }).click();
      await row(6, 0).locator(".practice-say.wrong").waitFor({ timeout: 5000 });
      check((await row(6, 0).locator(".check-a").innerText()).includes("친구가 와서 바빴어요") && attempt("7.1")?.correct === false
        && attempt("7.1")?.tries === 2, "a wrong spoken answer shows the answer; saying it again is a second try");
      check(await row(6, 1).getByRole("button", { name: "Say It" }).count() === 1, "an older typed item (mode type) is said instead");
      db.practice_attempts = db.practice_attempts.filter((x) => !x.item_key.startsWith("7."));

      // Free writing: no score; the microphone fills the box; Check in Translate opens Translate with the text and
      // marks it Checked.
      check(await parts.nth(5).locator(".practice-head .practice-score").count() === 0, "Part 6 (free writing) has no score");
      await page.evaluate(() => { window.__say = "네, 요리가 재미있어서 자주 해요."; });
      await row(5, 0).getByRole("button", { name: "Say Your Answer" }).click();
      await page.waitForFunction(() => document.querySelectorAll(".practice-free")[0]?.value.length > 0, null, { timeout: 5000 });
      check(await row(5, 0).locator("textarea").inputValue() === "네, 요리가 재미있어서 자주 해요.", "free: the microphone fills the box");
      await row(5, 0).getByRole("button", { name: "Check in Translate" }).click();
      const sheet = page.locator(".translate-card textarea");
      const opened = await filled(sheet, "네, 요리가 재미있어서 자주 해요.");
      for (let i = 0; i < 40 && !attempt("6.1"); i++) await page.waitForTimeout(50);   // until it's saved
      check(opened && await row(5, 0).locator(".practice-checked").count() === 1
        && attempt("6.1")?.correct === null,
        "Check in Translate opens Translate with the answer, marks it Checked and saves it unscored");
      await page.keyboard.press("Escape");
      db.practice_attempts = db.practice_attempts.filter((x) => x.item_key !== "6.1");
    } else {
      const saved = await row(0, 1).evaluate((r) => ({
        right: r.querySelector(".practice-chip.right")?.dataset.menuText, enabled: [...r.querySelectorAll(".practice-chip")].filter((b) => !b.disabled).length,
      }));
      check(saved.right === "봐서" && saved.enabled === 0, `dark: the saved pick shows where the learner left off (${JSON.stringify(saved)})`);
    }
    // The longest answer line, filled, still fits the phone.
    await ["날씨가", "추워서", "러닝을", "안", "했어요", "춥어서"].reduce((done, w) => done.then(() => chip(2, 2, w).click()), Promise.resolve());
    await row(4, 2).getByRole("button", { name: "Tap to Show Answer" }).click();
    await page.waitForTimeout(100);
    const width = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(width <= 0, `${scheme}: Practice fits the phone's width (${width})`);
    await shot(parts.first(), `practice-${scheme}`);
    await shot(parts.nth(2), `practice-tiles-${scheme}`);
    await shot(parts.nth(4), `practice-reveal-${scheme}`);
    await shot(parts.nth(6), `practice-speak-${scheme}`);
    await context.close();
  }
  // Tiles' ✓ is the accent colour; with Show Romanization off, prompts drop their romanization; and where the
  // browser can't listen, a spoken item works like a revealed one (and open writing has no microphone).
  {
    const guide = db.study_guides[0];
    const context = await signedIn({ viewport: { width: 380, height: 800 } });
    await context.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; delete window.MediaRecorder; });
    const page = await context.newPage();
    const first = async () => {
      await page.goto("about:blank");
      await page.goto(`${site}#guides`);
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      const card = page.locator(".day-card").first();
      await card.waitFor({ timeout: 10000 });
      await card.locator(".section-toggle", { hasText: "Practice" }).click();
      const parts = card.locator(".practice-part");
      await parts.first().locator(".practice-row").first().waitFor();
      return (p, i) => parts.nth(p).locator(".practice-row").nth(i);
    };
    let row = await first();
    check((await row(0, 0).innerText()).includes("많다 (manta)") && await row(2, 0).locator(".round-button.accent").count() === 1
      && await row(2, 0).locator(".round-button.green").count() === 0, "Practice: the prompt shows its romanization, and tiles' ✓ is the accent colour");
    check(await row(6, 0).getByRole("button", { name: "Tap to Show Answer" }).count() === 1 && await row(6, 0).getByRole("button", { name: "Say It" }).count() === 0
      && await row(5, 0).getByRole("button", { name: "Say Your Answer" }).count() === 0,
      "without speech, a spoken item shows Tap to Show Answer, and open writing has no microphone");
    guide.show_romanization = false;
    row = await first();
    const prompt = await row(0, 0).innerText();
    const hint = day.practice[0].items[0].hint;
    day.practice[0].items[0].hint = "많다 (manta), 적다 (to be few)";
    row = await first();
    await row(0, 0).getByRole("button", { name: "Hint" }).click();
    const shown = (await row(0, 0).locator(".practice-hint").innerText()).trim();
    day.practice[0].items[0].hint = hint;
    check(prompt.includes("많다") && !prompt.includes("manta") && shown === "많다, 적다 (to be few)",
      `Show Romanization off: Practice prompts and hints drop their romanization and keep a meaning in brackets (${JSON.stringify([prompt, shown])})`);
    delete guide.show_romanization;
    await context.close();
  }
  // An older day (no practice) shows no Practice section.
  check(!db.guide_sessions[1].practice, "the second day has no practice (it shows none)");
  day.grammar_notes = saved.notes;
  delete day.practice;
  delete day.notes_format;
  db.practice_attempts = [];
});

// Quick picks (a past guide's Check Yourself, now its Practice): short options are chips; sentences and options with
// romanization are rows across the card, the romanization on a line of its own. A wrong pick marks the right row green
// with Listen at its end, and Try Again opens the item for another pick, which replaces the saved one. With Show
// Romanization off the romanization goes, and options short enough become chips. A note filed under Check Yourself by
// an older app shows as Practice's.
test("Quick picks", async () => {
  const day = db.guide_sessions[0];
  const guide = db.study_guides.find((g) => g.id === day.guide_id);
  day.practice = [{ title: "Quick Pick", items: [
    { prompt: "지금 집__ 있어요.", mode: "choice", options: ["에", "에서"], answer: "에" },
    { prompt: "Translate: I rested at home.", mode: "choice", answer: "집에서 쉬었어요.\n(jibeseo swieosseoyo.)",
      options: ["집에서 쉬었어요.\n(jibeseo swieosseoyo.)", "집에 쉬었어요.\n(jibe swieosseoyo.)"] },
    { prompt: "Join them: 친구를 만나다 + 영화를 보다", mode: "choice", answer: "친구를 만나고 영화를 봤어요.",
      options: ["친구를 만나고 영화를 봤어요.", "친구를 만났고 영화를 봤어요."] },
    { prompt: "재미 + 없어요", mode: "reveal", answer: "재미없어요" },
  ] }];
  db.practice_attempts = [];
  db.user_notes = [{ id: "77777777-7777-4777-8777-777777777777", body: "Ask about 에 and 에서", guide_id: guide.id, day_number: day.day_number,
    section: "check", created_at: "2026-12-01T10:00:00Z", updated_at: "2026-12-01T10:00:00Z" }];
  const attempt = (key) => db.practice_attempts.find((x) => x.item_key === key);
  for (const [name, viewport] of [["wide", { width: 1280, height: 860 }], ["phone", { width: 360, height: 780 }]]) {
    const context = await signedIn({ viewport, permissions: ["clipboard-read", "clipboard-write"] });
    // A Korean voice (the test browser has none), so Listen shows.
    await context.addInitScript(() => {
      const voice = { lang: "ko-KR", name: "Test Korean", localService: true, default: false, voiceURI: "test-ko" };
      window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      Object.defineProperty(window, "speechSynthesis", { value: {
        getVoices: () => [voice], cancel() {}, speak() {}, addEventListener() {}, removeEventListener() {},
      } });
    });
    const page = await context.newPage();
    const open = async () => {
      await page.goto(`${site}#guides`);
      await page.reload();
      await page.getByRole("button", { name: /Travel Basics/ }).click();
      await page.locator(".section-toggle", { hasText: "Practice · 4" }).click();
      await page.locator(".practice-row").first().waitFor({ timeout: 5000 });
      await page.waitForTimeout(350);
    };
    await open();
    const row = (i) => page.locator(".practice-row").nth(i);
    const pick = (i, text) => row(i).locator(".practice-pick", { hasText: text });
    const look = (i) => row(i).evaluate((r) => ({
      chips: [...r.querySelectorAll(".practice-chip")].map((c) => c.textContent),
      rows: [...r.querySelectorAll(".practice-choice")].map((c) => ({
        state: c.className.replace("practice-choice", "").trim(), text: c.querySelector("[lang=ko]").textContent.replace(c.querySelector(".practice-roman")?.textContent ?? "", ""),
        roman: c.querySelector(".practice-roman")?.textContent ?? null, listen: c.querySelectorAll("button").length - 1,
        free: !c.querySelector(".practice-pick").disabled,
        // How far the row reaches across the card, and whether the romanization is under the Korean.
        left: Math.round(c.getBoundingClientRect().left - r.getBoundingClientRect().left), right: Math.round(r.getBoundingClientRect().right - c.getBoundingClientRect().right),
        under: c.querySelector(".practice-roman") ? c.querySelector(".practice-roman").getBoundingClientRect().top > c.querySelector("[lang=ko]").getBoundingClientRect().top + 12 : null,
      })),
    }));
    const sideways = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    const first = name === "wide";
    if (first) {
      const [blank, translated, joined] = [await look(0), await look(1), await look(2)];
      check(JSON.stringify([...blank.chips].sort()) === JSON.stringify(["에", "에서"]) && blank.rows.length === 0
        && translated.chips.length === 0 && translated.rows.length === 2 && translated.rows.every((r) => r.roman && r.under && r.listen === 0)
        && translated.rows.map((r) => r.roman).sort().join() === "jibe swieosseoyo.,jibeseo swieosseoyo."
        && joined.rows.length === 2 && joined.rows.every((r) => r.roman === null),
        `quick picks: short options are chips, sentences and options with romanization are rows, the romanization under the Korean (${JSON.stringify([blank, translated, joined])})`);
      // A wrong pick, then Try Again.
      await pick(1, "집에 쉬었어요.").click();
      await row(1).locator(".practice-choice.wrong").waitFor({ timeout: 3000 });
      const wrong = await look(1);
      const listenRight = await row(1).locator(".practice-choice.answer").evaluate((c) => Math.round(c.getBoundingClientRect().right - c.lastElementChild.getBoundingClientRect().right));
      check(wrong.rows.map((r) => [r.text, r.state, r.listen].join()).sort().join(" ") === "집에 쉬었어요.,wrong,0 집에서 쉬었어요.,answer,1"
        && wrong.rows.every((r) => !r.free) && listenRight < 16,
        `a wrong pick turns red, the right row green with Listen at its right end, and the item locks (${JSON.stringify(wrong.rows)}, ${listenRight}px)`);
      await shot(row(1), "quick-pick-wrong");
      await page.waitForTimeout(250);
      check(attempt("1.2")?.correct === false && attempt("1.2")?.tries === 1, `the wrong pick is saved (${JSON.stringify(attempt("1.2"))})`);
      await row(1).getByRole("button", { name: "Try Again" }).click();
      check((await look(1)).rows.every((r) => r.state === "" && r.free) && await row(1).getByRole("button", { name: "Try Again" }).count() === 0
        && attempt("1.2")?.correct === false, "Try Again opens the item for another pick; the saved one stays until then");
      await pick(1, "집에서 쉬었어요.").click();
      await row(1).locator(".practice-choice.right").waitFor({ timeout: 3000 });
      await page.waitForTimeout(250);
      const right = await look(1);
      check(attempt("1.2")?.correct === true && attempt("1.2")?.tries === 2 && attempt("1.2")?.answer === "집에서 쉬었어요.\n(jibeseo swieosseoyo.)"
        && right.rows.map((r) => r.state).sort().join() === "faded,right" && await row(1).getByRole("button", { name: "Try Again" }).count() === 0,
        `the right pick replaces it, counts the try and stays (${JSON.stringify(attempt("1.2"))})`);
      // A blank's wrong chip: Try Again empties the blank.
      await row(0).locator(".practice-chip", { hasText: /^에서$/ }).click();
      await row(0).locator(".practice-chip.wrong").waitFor({ timeout: 3000 });
      const filled = await row(0).locator(".practice-blank").innerText();
      await row(0).getByRole("button", { name: "Try Again" }).click();
      check(filled === "에서" && (await row(0).locator(".practice-blank").innerText()).trim() === "" && await row(0).locator(".practice-chip:disabled").count() === 0,
        `a wrong chip fills the blank, and Try Again empties it (${filled})`);
      await row(0).locator(".practice-chip", { hasText: /^에$/ }).click();
      await page.waitForTimeout(250);
      check((await page.locator(".practice-head .practice-score").innerText()) === "2 / 4 correct", "the part's score counts both");
      // Right-click a row: Copy takes its Korean.
      await pick(2, "친구를 만나고").click({ button: "right" });
      await page.getByRole("menuitem", { name: "Copy" }).or(page.getByRole("button", { name: "Copy", exact: true })).first().click();
      const copied = await page.evaluate(() => navigator.clipboard.readText());
      check(copied === "친구를 만나고 영화를 봤어요.", `right-click on a row copies its Korean (${JSON.stringify(copied)})`);
    } else {
      const saved = await look(1);
      check(saved.rows.map((r) => r.state).sort().join() === "faded,right" && saved.rows.every((r) => r.left <= 14 && r.right <= 14) && await sideways() <= 0,
        `phone: the saved pick is back, and rows use the card's whole width with no sideways scrolling (${JSON.stringify(saved.rows.map((r) => [r.left, r.right]))})`);
      await shot(page.locator(".practice-part").first(), "quick-pick-phone");
      guide.show_romanization = false;
      await open();
      const off = await look(1);
      check(off.rows.length === 0 && [...off.chips].sort().join() === "집에 쉬었어요.,집에서 쉬었어요., the right answer" && await page.locator(".practice-roman").count() === 0
        && (await look(2)).rows.length === 2, `Show Romanization off: options lose their romanization, and short ones become chips (${JSON.stringify(off.chips)})`);
      delete guide.show_romanization;
      // An older app's note under Check Yourself is Practice's now.
      await page.goto(`${site}#guides`);
      await page.reload();
      await page.getByRole("button", { name: /My Notes/ }).click({ timeout: 15000 });
      const note = await page.locator(".notebook-item").first().innerText();
      check(note.includes("Ask about 에 and 에서") && note.includes("Practice") && !note.includes("Check Yourself"),
        `a note filed under Check Yourself shows as Practice's (${JSON.stringify(note)})`);
    }
    await context.close();
  }
  delete day.practice;
  db.practice_attempts = [];
});

// An answer without who did it is right: people leave that out in Korean. The whole sentence shows then, also after coming back.
test("Tiles without who did it", async () => {
  const day = db.guide_sessions[0], us = { prompt: "We drank a lot of alcohol and talked.", mode: "tiles", answer: "우리 술 많이 마시고 이야기했어요." };
  day.practice = [{ title: "Build it", items: [us, { ...us, prompt: "I'm going to our house.", answer: "우리 집에 가요." }] }];
  const page = await (await signedIn({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })).newPage();
  const open = async () => {
    await page.goto(`${site}#guides`);
    await page.locator(".guide-card").first().click();
    await page.locator(".day-card .section-toggle", { hasText: "Practice" }).click();
    await page.locator(".practice-row").first().waitFor();
  };
  await open();
  const row = page.locator(".practice-row").first(), other = page.locator(".practice-row").nth(1);
  for (const tile of ["술", "많이", "마시고", "이야기했어요"]) await row.getByRole("button", { name: tile, exact: true }).click();
  await row.getByRole("button", { name: "Check" }).click();
  const said = async () => [await row.locator(".practice-line.right").count(), (await row.locator(".check-a").innerText()).replace(/\s+/g, " ").trim(), await row.locator(".practice-again").count()];
  check(JSON.stringify(await said()) === JSON.stringify([1, "Answer: 우리 술 많이 마시고 이야기했어요.", 0]), `without 우리 it's right, and the whole sentence shows (${JSON.stringify(await said())})`);
  await shot(row, "tiles-without-who");
  await page.reload();
  await open();
  check(JSON.stringify(await said()) === JSON.stringify([1, "Answer: 우리 술 많이 마시고 이야기했어요.", 0]), "and it's still right after coming back");
  for (const tile of ["집에", "가요"]) await other.getByRole("button", { name: tile, exact: true }).click();
  await other.getByRole("button", { name: "Check" }).click();
  check(await other.locator(".practice-line.wrong").count() === 1, "\"our house\" needs its 우리");
});

/** A guide's first day with these exercises, open on a page this wide. */
async function practising(items, viewport, attempts = []) {
  Object.assign(db.guide_sessions[0], { practice: [{ title: "Part 1: Past of 이다", items }], notes_format: 2 });
  db.practice_attempts = attempts;
  const context = await signedIn({ viewport }), page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  const card = page.locator(".day-card").first(), open = card.getByRole("button", { name: /^Practice · / });
  await open.waitFor();
  if (await open.getAttribute("aria-expanded") !== "true") await open.click();
  await card.locator(".practice-row").first().waitFor();
  return { page, card, row: (n) => card.locator(".practice-row").nth(n) };
}

// Two answers that mean the same, and only one of them right: how would anyone know?
test("A wrong pick says why", async () => {
  const items = [
    { prompt: "생일 파티이다 (It was a birthday party.)", mode: "choice", options: ["생일 파티었어요", "생일 파티예요", "생일 파티였어요"], answer: "생일 파티였어요" },
    { prompt: "토요일이다 (It was Saturday.)", mode: "choice", options: ["토요일였어요", "토요일이에요", "토요일이었어요"], answer: "토요일이었어요" },
    { prompt: "오다 (to come) → -서", mode: "choice", options: ["오아서", "와서"], answer: "와서", why: "오 and 아 join: 와." },
    { prompt: "비가 왔어요. 그래서 우산을 샀어요.", mode: "tiles", answer: "비가 와서 우산을 샀어요.", distractors: ["왔어서"] },
    { prompt: "가다 → past", mode: "choice", options: ["갔어요", "가써요"], answer: "갔어요" },
  ];
  const { page, card, row } = await practising(items, { width: 390, height: 844 }), pick = (n, name) => row(n).getByRole("button", { name, exact: true }).click(), why = (n) => row(n).getByRole("note");
  check(await card.getByRole("note").count() === 0, "nothing is explained before an answer");
  check(await row(0).getByRole("button", { name: "생일 파티었어요", exact: true }).count() === 1, "an option is called what it says, without the dot between its words");
  await pick(0, "생일 파티었어요");
  check(await why(0).innerText() === "파티 ends in a vowel, so it's -였어요. After a consonant it's -이었어요.", `a misspelled ending: the rule (${await why(0).innerText()})`);
  await pick(1, "토요일이에요");
  check((await why(1).innerText()).replace(/\s+/g, " ") === "토요일이에요 토요일 · Saturday + -이에요 (is) 토요일이었어요 토요일 · Saturday + -이었어요 (was)", `another tense: what each means (${await why(1).innerText()})`);
  await pick(2, "오아서");
  check(await why(2).innerText() === "오 and 아 join: 와.", "the guide's own reason comes first");
  for (const tile of ["비가", "왔어서", "우산을", "샀어요"]) await pick(3, tile);
  await row(3).getByRole("button", { name: "Check", exact: true }).click();
  check(await why(3).innerText() === "No past before -서. The past comes at the end of the sentence.", "tiles with a trap tile: why not that one");
  await pick(4, "가써요");
  check(await why(4).count() === 0 && await row(4).getByRole("button", { name: "Try Again" }).isVisible(), "where the app isn't sure it says nothing");
  const layout = await row(0).evaluate((el) => { const top = (q) => el.querySelector(q).getBoundingClientRect().top; return top(".practice-chips") < top(".practice-why") && top(".practice-why") < top(".practice-again"); });
  check(layout && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "it's between the options and Try Again, and nothing sticks out");
  await shot(card.locator(".practice"), "why");
  await row(0).getByRole("button", { name: "Try Again" }).click();
  await pick(0, "생일 파티였어요");
  check(await why(0).count() === 0, "the right answer needs no reason");
});

test("Open writing: Check in Translate stays on the right, and Checked comes under it", async () => {
  const items = [{ prompt: "주말에 뭐 했어요? (What did you do on the weekend?)", hint: "Say where you went.", mode: "free", answers: ["친구를 만났어요."] }];
  for (const width of [1280, 768, 390, 360]) {
    const { page, card, row } = await practising(items, { width, height: 900 });
    const button = row(0).getByRole("button", { name: "Check in Translate" }), place = () => row(0).evaluate((el) => {
      const box = (q) => el.querySelector(q)?.getBoundingClientRect(), b = box(".practice-free-row .button"), c = box(".practice-checked"), t = box("textarea"), mic = box(".practice-free-row .icon-button, .practice-free-row button");
      return { right: Math.round(t.right - b.right), beside: b.top < mic.bottom, top: Math.round(b.top - t.top), checked: c && { under: c.top >= b.bottom, right: Math.round(t.right - c.right) } };
    });
    await row(0).locator("textarea").fill("gajokae haenduphoneu sasseoyo");
    const before = await place();
    await button.click();
    // Translate opens with the text; the exercise is marked behind it.
    await page.keyboard.press("Escape");
    await row(0).getByText("Checked").waitFor();
    const after = await place();
    check(before.right <= 1 && after.right <= 1 && after.top === before.top && (width < 600 || after.beside), `${width} px: the button stays where it is, at the right edge (${JSON.stringify(after)})`);
    check(after.checked.under && after.checked.right <= 1, `${width} px: Checked is under it, at the right edge too`);
    await shot(card.locator(".practice"), `checked-${width}`);
  }
});
