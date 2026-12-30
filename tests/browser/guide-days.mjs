// Suites: guides, dates
// Days: 2026-12-31T23:40, 2028-02-29T10:00, Europe/Rome 2027-03-28T01:50, America/New_York 2027-11-07T00:30
// What a day of a guide shows: lessons, examples, dialogues and callouts.
import { check, db, shot, signedIn, site, test } from "./lib/korimal.mjs";

// Newer guide days (notes_format 2) on a phone: a lesson day with its tutor and minutes, a line teaching two sentences
// split one example at a time with Listen, a dialogue as bubbles, the three callouts, and Show Romanization off in
// Edit Guide. The same notes on an older day keep the older layout; long notes fold into their sections.
test("Newer guide days, and the same notes on an older one", async () => {
  const day = db.guide_sessions[0];
  const guide = db.study_guides[0];
  const saved = { notes: day.grammar_notes };
  day.grammar_notes = [
    "## Two sentences",
    "- 버스가 안 왔어요. (beoseuga an wasseoyo.) 그래서 늦었어요. (geuraeseo neujeosseoyo.) — The bus didn't come, so I was late.",
    ":::dialogue",
    "A: 어제 뭐 했어요? (eoje mwo haesseoyo?) — What did you do yesterday?",
    "지호: 영화를 봤어요. (yeonghwareul bwasseoyo.) — I watched a movie.",
    ":::",
    "> [!tip] Remember",
    "> - 가요 (gayo) — I go.",
    "> [!mistake]",
    "> 카페에서 가요 is wrong: use **에** with 가다.",
    "> [!irregular] ㅂ verbs",
    "> | Verb | -어요 |",
    "> |---|---|",
    "> | 덥다 (deopda) | 더워요 (deowoyo) |",
    "> | 춥다 (to be cold) | 추워요 (chuwoyo) |",
  ].join("\n");
  day.notes_format = 2;
  day.day_type = "lesson";
  day.minutes = 60;
  guide.tutor = "Jihoo";
  const context = await signedIn({ viewport: { width: 380, height: 800 } });
  await context.addInitScript(() => {
    window.__spoken = [];
    const voice = { lang: "ko-KR", name: "Test Korean", localService: true, default: false, voiceURI: "test-ko" };
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { value: {
      getVoices: () => [voice], cancel() {}, speak: (u) => window.__spoken.push(u.text),
      addEventListener() {}, removeEventListener() {},
    } });
  });
  const page = await context.newPage();
  const open = async () => {
    await page.goto("about:blank");
    await page.goto(`${site}#guides`);
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    const card = page.locator(".day-card").first();
    await card.waitFor({ timeout: 10000 });
    await card.locator(".section-toggle", { hasText: "Notes" }).click();
    await page.waitForTimeout(350);
    return card;
  };
  let card = await open();
  const top = await card.evaluate((c) => ({
    tag: c.querySelector(".day-tag")?.textContent ?? null, minutes: c.querySelector("h2 .day-minutes")?.textContent ?? null,
    lesson: c.querySelector(".lesson-card")?.textContent.replace(/\s+/g, " ").trim() ?? null,
  }));
  check(top.tag === "LESSON" && top.minutes === " · 60 min" && top.lesson === "Lesson with Jihoo · 60 min",
    `a lesson day shows LESSON, its minutes after the title and "Lesson with Jihoo" (${JSON.stringify(top)})`);
  const two = await card.locator(".notes-panel li").first().evaluate((li) => [...li.querySelectorAll(".note-example")].map((e) => ({
    korean: e.querySelector(".note-korean")?.textContent.trim(), listen: e.querySelectorAll(".note-korean button[aria-label='Listen']").length,
    roman: e.querySelector(".note-roman")?.textContent ?? null, english: e.querySelector(".note-english")?.textContent ?? null,
  })));
  check(two.length === 2 && two[0].korean === "버스가 안 왔어요." && two[0].roman === "beoseuga an wasseoyo." && two[0].english === null
    && two[1].korean === "그래서 늦었어요." && two[1].english === "The bus didn't come, so I was late." && two.every((e) => e.listen === 1),
    `a line teaching two sentences shows two examples, each Korean with Listen, its romanization and English (${JSON.stringify(two)})`);
  await card.locator(".note-example").first().getByRole("button", { name: "Listen" }).click();
  const spoken = await page.evaluate(() => window.__spoken);
  check(spoken.length === 1 && spoken[0].startsWith("버스가 안 왔어요"), `Listen says that example's Korean (${JSON.stringify(spoken)})`);
  const talk = await card.locator(".note-dialogue").evaluate((d) => ({
    turns: [...d.querySelectorAll(".note-turn")].map((t) => ({ side: t.classList.contains("right") ? "right" : "left",
      speaker: t.querySelector(".note-speaker")?.textContent, korean: t.querySelector(".note-korean")?.textContent.trim(),
      wide: t.querySelector(".note-bubble").getBoundingClientRect().width / d.getBoundingClientRect().width })),
  }));
  check(talk.turns.length === 2 && talk.turns[0].side === "left" && talk.turns[1].side === "right" && talk.turns[0].speaker === "A"
    && talk.turns[1].speaker === "지호" && talk.turns[1].korean === "영화를 봤어요." && talk.turns.every((t) => t.wide <= 0.81),
    `a dialogue is bubbles: A on the left, 지호 on the right, each at most 80% wide (${JSON.stringify(talk)})`);
  const callouts = await card.locator(".note-callout").evaluateAll((list) => list.map((c) => ({
    tone: [...c.classList].find((x) => x !== "note-callout"), title: c.querySelector(".note-callout-title")?.textContent.trim(),
    table: !!c.querySelector(".note-table"), color: getComputedStyle(c.querySelector(".note-callout-title svg")).color,
  })));
  check(callouts.length === 3 && callouts[0].tone === "tip" && callouts[0].title === "Remember" && callouts[1].tone === "mistake"
    && callouts[1].title === "Common Mistake" && callouts[2].tone === "irregular" && callouts[2].table
    && new Set(callouts.map((c) => c.color)).size === 3,
    `the tip, mistake and irregular callouts show with their titles and three colours (${JSON.stringify(callouts)})`);
  check(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth) <= 0,
    "newer notes: the page doesn't scroll sideways at 380 px");
  await shot(card.locator(".notes-panel"), "notes-newer");
  // Show Romanization off in Edit Guide: saved on the guide, and the notes' romanization goes. (Back at the top first,
  // so the menu doesn't close as the page scrolls to its button.)
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "Guide Options" }).click();
  await page.getByRole("menuitem", { name: "Edit Guide" }).click();
  const editSheet = page.getByRole("dialog", { name: "Edit Guide" });
  await editSheet.waitFor();
  const toggle = editSheet.getByRole("switch", { name: "Show Romanization" });
  check(await toggle.isChecked(), "Edit Guide: Show Romanization starts on");
  await toggle.uncheck();
  await editSheet.getByRole("button", { name: "Save" }).click();
  await editSheet.waitFor({ state: "detached" });
  await page.waitForTimeout(300);
  const hidden = await card.locator(".notes-panel").evaluate((p) => ({
    roman: p.querySelectorAll(".note-roman").length, text: p.textContent.includes("deopda") || p.textContent.includes("gayo"),
    meanings: [...p.querySelectorAll(".note-cell")].filter((c) => c.querySelector(".note-meaning")).map((c) => c.innerText.replace(/\s+/g, " ").trim()),
  }));
  check(guide.show_romanization === false && hidden.roman === 0 && !hidden.text && hidden.meanings.join() === "춥다 to be cold",
    `Show Romanization off is saved and hides the notes' romanization, tables and callouts included, and keeps a meaning in brackets (${guide.show_romanization}, ${JSON.stringify(hidden)})`);
  await shot(card.locator(".note-callout.irregular"), "notes-romanization-off");
  guide.show_romanization = true;
  // A whole example in a table cell shows like any other: the Korean with Listen, its romanization and the translation, one under another.
  const notesBefore = day.grammar_notes;
  day.grammar_notes = "| | When to use it | Example |\n|---|---|---|\n| **우리** (uri) | casual, everyday | 우리 게임했어요. (uri geimhaesseoyo.) — We played games. |\n"
    + "| **저희** (jeohui) | polite and humble: your own group, not including the listener | 거기는 저희 자리예요. (geogineun jeohui jariyeyo.) — Those are our seats. |";
  card = await open();
  const cells = await card.locator(".note-table tbody td:last-child .note-cell").evaluateAll((all) => all.map((c) => {
    const parts = [...c.querySelectorAll(".note-korean, .note-roman, .note-english")], tops = parts.map((p) => p.getBoundingClientRect());
    return { lines: parts.map((p) => p.innerText.trim()), under: tops.every((r, i) => !i || r.top >= tops[i - 1].bottom - 1) };
  }));
  check(JSON.stringify(cells) === JSON.stringify([{ lines: ["우리 게임했어요.", "uri geimhaesseoyo.", "We played games."], under: true },
    { lines: ["거기는 저희 자리예요.", "geogineun jeohui jariyeyo.", "Those are our seats."], under: true }]),
    `an example in a table has its Korean, romanization and translation on lines of their own (${JSON.stringify(cells)})`);
  await shot(card.locator(".note-table-wrap"), "notes-table-examples");
  day.grammar_notes = notesBefore;
  // The same notes on an older day: the examples look the same there, only without Listen.
  day.notes_format = null;
  card = await open();
  const older = card.locator(".notes-panel li").first();
  check(await older.locator(".note-example").count() > 0 && await older.getByRole("button", { name: /^Listen/ }).count() === 0,
    "an older day shows its examples the same way, only without Listen");
  // Long notes on a newer day fold into their sections; on an older day they don't.
  const long = Array.from({ length: 6 }, (_, i) => `## Part ${i + 1}\n` +
    Array.from({ length: 8 }, () => "- 학교에 가요. (hakgyoe gayo.) — I go to school every day with my friends.").join("\n")).join("\n");
  day.grammar_notes = "This day's notes are long.\n" + long;
  day.notes_format = 2;
  card = await open();
  const folds = await card.locator(".note-fold").count();
  const openBodies = await card.locator(".note-fold-body").count();
  await card.locator(".note-fold-head button").first().click();
  const afterClick = await card.locator(".note-fold-body").count();
  check(folds === 6 && openBodies === 0 && afterClick === 1 && await card.locator(".notes-panel > .note-p").count() === 1,
    `long notes fold into their 6 sections, the lead stays open, and a heading opens its section (${folds}, ${openBodies}, ${afterClick})`);
  day.notes_format = null;
  card = await open();
  check(await card.locator(".note-fold").count() === 0, "an older day's long notes don't fold");
  await context.close();
  day.grammar_notes = saved.notes;
  delete day.notes_format;
  delete day.day_type;
  delete day.minutes;
  delete guide.tutor;
  delete guide.show_romanization;
});

// A note example after a lead-in ("하고 works after any noun: …") and one with a particle in brackets (게임(을)) split
// like any other: the lead-in on its own line, then the Korean, its romanization and the English.
test("An example after a lead-in, and one with a particle in brackets", async () => {
  const day = db.guide_sessions[0];
  const notes = day.grammar_notes;
  day.grammar_notes = "- **하고** works after any noun: 동생**하고** 식당에 갔어요. (dongsaenghago sikdange gasseoyo.) — I went to a restaurant with my younger sibling.\n- 저는 집**에서** 게임(을) 했어요. — I played games at home.";
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.locator(".section-toggle", { hasText: "Notes" }).first().click();
  const items = page.locator(".day-card").first().locator("li").filter({ has: page.locator(".note-korean") });
  await items.first().waitFor({ timeout: 5000 });
  const parts = await items.evaluateAll((lis) => lis.map((li) => [".note-lead", ".note-korean", ".note-roman", ".note-english"]
    .map((c) => li.querySelector(c)?.textContent?.trim() ?? null)));
  const tops = await items.first().evaluate((li) => [".note-lead", ".note-korean", ".note-roman", ".note-english"]
    .map((c) => li.querySelector(c).getBoundingClientRect().top));
  check(JSON.stringify(parts) === JSON.stringify([
    ["하고 works after any noun:", "동생하고 식당에 갔어요.", "dongsaenghago sikdange gasseoyo.", "I went to a restaurant with my younger sibling."],
    [null, "저는 집에서 게임(을) 했어요.", "jeoneun jibeseo geim(eul) haesseoyo.", "I played games at home."]])
    && tops.every((t, i) => i === 0 || t > tops[i - 1]),
    `notes: a lead-in sits on its own line above the Korean, romanization and English, and 게임(을) splits too (${JSON.stringify(parts)})`);
  await shot(items.first(), "note-lead-line");
  day.grammar_notes = notes;
});
