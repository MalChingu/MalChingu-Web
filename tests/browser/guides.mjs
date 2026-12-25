// Suites: guides
// A guide's page: its days, tasks and options, the side column on a computer, and the Overview that folds.
import { ACCOUNTS, COMPUTER, SIZES, USER, check, db, visit, shot, signedIn, site, stamp, test, today } from "./lib/korimal.mjs";

for (const [label, viewport] of SIZES) {
  test(`A guide on a ${label}`, async () => {
    const page = await visit("#today", { viewport });
    await page.getByRole("button", { name: "Guides", exact: true }).click();
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.getByText("Vocabulary · 1").first().waitFor();
    check(await page.locator(".guide-main .card h3").count() === 1, `${label}: guide shows one day at a time`);
    const titleFit = await page.locator("h1.fit-title").evaluate((h1) => ({
      lines: h1.scrollHeight / parseFloat(getComputedStyle(h1).lineHeight), cut: h1.scrollWidth > h1.clientWidth,
      size: parseFloat(getComputedStyle(h1).fontSize) }));
    check(titleFit.lines <= 2.1 && !titleFit.cut, `${label}: long guide title fits in two lines, not cut off (${JSON.stringify(titleFit)})`);
    check(await page.locator(".points li").count() === 3, `${label}: overview shows as points`);
    await page.getByRole("button", { name: "Next day" }).click();
    check(await page.getByRole("heading", { name: "Directions", exact: true }).isVisible(), `${label}: next-day button switches day`);
    await page.locator(".day-item").first().click();
    check(await page.getByRole("heading", { name: "Greetings", exact: true }).isVisible(), `${label}: day list switches day`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    const menuItems = await page.getByRole("menuitem").allInnerTexts();
    check(JSON.stringify(menuItems.map((t) => t.trim())) === JSON.stringify(["Edit Guide", "Delete Guide"]),
      `${label}: the ⋯ menu is Edit Guide and Delete Guide (${JSON.stringify(menuItems)})`);
    // Edit Guide: the title and the start date in one sheet, with no explanation; the length stays.
    await page.getByRole("menuitem", { name: "Edit Guide" }).click();
    const editSheet = page.getByRole("dialog", { name: "Edit Guide" });
    await editSheet.waitFor();
    const originalTitle = db.study_guides[0].title;
    const nextWeek = new Date(Date.parse(today + "T12:00:00Z") + 7 * 86_400_000).toISOString().slice(0, 10);
    check(await editSheet.getByLabel("Guide title").inputValue() === originalTitle && await editSheet.getByLabel("Start date").inputValue() === today,
      `${label}: Edit Guide starts with the guide's title and start date`);
    check(await editSheet.getByRole("button", { name: "Save" }).isDisabled(), `${label}: Save waits for a change`);
    check(!/stays|move with it|–/.test(await editSheet.innerText()), `${label}: Edit Guide has no explanation text`);
    await editSheet.getByLabel("Guide title").fill("Travel Basics Edited");
    await editSheet.getByLabel("Start date").fill(nextWeek);
    await editSheet.getByRole("button", { name: "Save" }).click();
    await editSheet.waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    check(db.study_guides[0].title === "Travel Basics Edited" && db.study_guides[0].start_date === nextWeek && db.study_guides[0].total_days === 2
      && await page.getByRole("heading", { name: "Travel Basics Edited" }).isVisible(),
      `${label}: Save changes the title and the start together, and the guide stays 2 days (${db.study_guides[0].title}, ${db.study_guides[0].start_date}, ${db.study_guides[0].total_days})`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    await page.getByRole("menuitem", { name: "Edit Guide" }).click();
    await editSheet.waitFor();
    await editSheet.getByLabel("Guide title").fill(originalTitle);
    await editSheet.getByLabel("Start date").fill(today);
    await editSheet.getByRole("button", { name: "Save" }).click();
    await editSheet.waitFor({ state: "detached" });
    await page.waitForTimeout(300);
    check(db.study_guides[0].title === originalTitle && db.study_guides[0].start_date === today, `${label}: and back again`);
    await page.getByRole("button", { name: "Guide Options" }).click();
    await page.getByRole("menuitem", { name: "Delete Guide" }).click();
    check(await page.getByRole("alertdialog", { name: "Delete This Guide?" }).isVisible(), `${label}: deleting a guide asks first`);
    await page.getByRole("button", { name: "Cancel" }).click();
    check(await page.getByRole("alertdialog").count() === 0 && db.study_guides.length === 1, `${label}: cancel keeps the guide`);
  });

  // Remove Task: the trash at the end of a task (on hover with a mouse, faint on a touch screen) asks, then removes
  // just that task.
  test(`Removing a task on a ${label}`, async () => {
    db.guide_tasks = ACCOUNTS.new().guide_tasks;
    const page = await visit("#guides", { viewport });
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    const practiceRow = page.locator(".guide-main .task", { hasText: "Practice the vocabulary" });
    const trash = practiceRow.getByRole("button", { name: "Remove task: Practice the vocabulary" });
    const touchScreen = await page.evaluate(() => matchMedia("(hover: none)").matches);
    if (touchScreen) {
      check(Number(await trash.evaluate((el) => getComputedStyle(el).opacity)) > 0.3, `${label}: a task's trash shows on a touch screen`);
    } else {
      check(await trash.evaluate((el) => getComputedStyle(el).opacity) === "0", `${label}: a task's trash is hidden until hover`);
      await practiceRow.hover();
      await page.waitForTimeout(250);
      check(await trash.evaluate((el) => getComputedStyle(el).opacity) === "1", `${label}: hovering a task shows its trash`);
    }
    if (label === "desktop") {
      await trash.click();
      const ask = page.getByRole("alertdialog", { name: "Remove This Task?" });
      check(await ask.getByText("“Practice the vocabulary” is removed from this day", { exact: false }).isVisible(), "removing a task asks first, naming it");
      await ask.getByRole("button", { name: "Cancel" }).click();
      check(await practiceRow.count() === 1 && db.guide_tasks.length === 3, "cancel keeps the task");
      await trash.click();
      await ask.getByRole("button", { name: "Remove" }).click();
      await practiceRow.waitFor({ state: "detached" });
      await page.waitForTimeout(300);
      check(db.guide_tasks.length === 2 && !db.guide_tasks.some((t) => t.text === "Practice the vocabulary")
        && await page.getByRole("checkbox", { name: "Read the greetings list" }).count() > 0,
        `Remove takes the task off the day and the server, and keeps the others (${db.guide_tasks.map((t) => t.text)})`);
    }
    await shot(page, `guide-${label}`, { fullPage: true });
  });
}

test("The side column on a computer", async () => {
  const page = await visit("#guides", { viewport: COMPUTER });
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  // The side column (Days, Translate) stays beside the page while it scrolls, whatever its height.
  const aside = page.locator(".guide-side");
  check(await aside.evaluate((el) => getComputedStyle(el).position) === "sticky", "desktop: the side column is sticky");
  check(await aside.evaluate((el) => getComputedStyle(el).overflowY) === "visible", "desktop: it doesn't cut off its cards' shadows");
  // Translate on top, then Days; the column always ends 32px above the window's bottom (at rest under the title,
  // and stuck at the top once scrolled), doesn't scroll itself, and Days fills it to the bottom.
  const column = () => aside.evaluate((el) => {
    const days = el.querySelector(".day-list").getBoundingClientRect(), box = el.getBoundingClientRect();
    return { first: el.firstElementChild?.className ?? "", top: Math.round(box.top), bottom: Math.round(box.bottom),
      window: window.innerHeight, scrolls: el.scrollHeight > el.clientHeight + 1, gap: Math.round(box.bottom - days.bottom) };
  });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  const resting = await column();
  check(resting.first.includes("translate-card") && Math.abs(resting.bottom - (resting.window - 32)) <= 2 && !resting.scrolls
    && resting.gap <= 1, `desktop: Translate on top; at rest the column ends 32px above the window's bottom, Days fills it (${JSON.stringify(resting)})`);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);
  const restingTop = (await aside.boundingBox()).y;
  await page.evaluate(() => window.scrollBy(0, 600));
  await page.waitForTimeout(200);
  const scrolled = await page.evaluate(() => window.scrollY);
  const asideTop = (await aside.boundingBox()).y;
  // Scrolled less than the column's distance to its sticky top, it simply moves up with the page.
  const expectedTop = Math.max(32, restingTop - scrolled);
  check(scrolled === 0 || (asideTop >= 0 && asideTop <= 40) || Math.abs(asideTop - expectedTop) <= 2,
    `desktop: scrolled ${scrolled}px, the side column stays in view (top ${Math.round(asideTop)})`);
  await page.waitForTimeout(150);
  const stuck = await column();
  check(Math.abs(stuck.bottom - (stuck.window - 32)) <= 2 && !stuck.scrolls,
    `desktop: scrolled, the column still ends 32px above the window's bottom (${JSON.stringify(stuck)})`);
  // In a short window the page scrolls far enough for the column to stick: then it runs from 32px under the
  // window's top to 32px above its bottom, and Days still fills it.
  const size = page.viewportSize();
  await page.setViewportSize({ width: size.width, height: 560 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForTimeout(250);
  const short = { ...(await column()), scrolled: await page.evaluate(() => window.scrollY) };
  check(short.scrolled > 0 && Math.abs(short.top - 32) <= 2 && Math.abs(short.bottom - (short.window - 32)) <= 2
    && !short.scrolls && short.gap <= 1,
    `desktop, a short window scrolled down: the column sticks 32px from the top and ends 32px above the bottom (${JSON.stringify(short)})`);
  await page.setViewportSize(size);
  await page.evaluate(() => window.scrollTo(0, 0));
});

// A guide's Overview folds: open on the guide's first day, closed after it, with the progress and the flashcards button
// always there. Closing a section leaves no empty page below, however many Practice answers and days there are.
test("The Overview folds after the first day", async () => {
  const guide = db.study_guides[0];
  const day = db.guide_sessions[0];
  const [guideBefore, sessionsBefore] = [{ ...guide }, db.guide_sessions];
  const shift = (days) => { const d = new Date(`${today}T12:00:00`); d.setDate(d.getDate() + days); const p = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`; };
  day.practice = [{ title: "Choose", items: Array.from({ length: 12 }, (_, i) => ({ prompt: `집__ 가요. (${i + 1})`, mode: "choice", options: ["에", "에서"], answer: "에" })) }];
  db.practice_attempts = day.practice[0].items.map((_, i) => ({ user_id: USER, session_id: day.id, item_key: `1.${i + 1}`,
    answer: i % 2 ? "에서" : "에", correct: i % 2 === 0, tries: 1, updated_at: stamp }));
  const context = await signedIn({ viewport: { width: 1512, height: 827 } });
  const page = await context.newPage();
  const open = async () => {
    await page.goto(`${site}#guides`);
    await page.reload();
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".day-card").first().waitFor({ timeout: 10000 });
  };
  const overview = page.getByRole("button", { name: "Overview", exact: true });
  const height = () => page.locator(".points").evaluate((ul) => Math.round(ul.closest(".collapsible").getBoundingClientRect().height));
  for (const [name, start, expanded] of [["before it starts", shift(3), true], ["on its first day", today, true], ["on Day 2", shift(-1), false]]) {
    guide.start_date = start;
    await open();
    check(await overview.getAttribute("aria-expanded") === String(expanded) && (await height() > 40) === expanded,
      `a guide's Overview is ${expanded ? "open" : "closed"} ${name}`);
    check(await page.locator(".guide-main progress").first().isVisible() && await page.getByText(/^\d+ of \d+ tasks · \d+ words?$/).isVisible()
      && await page.getByRole("button", { name: "All Vocabulary Flashcards" }).isVisible(), `the progress and the flashcards button show ${name}`);
  }
  await overview.click();
  await page.waitForFunction(() => document.querySelector(".points").closest(".collapsible").getBoundingClientRect().height > 40);
  check(await overview.getAttribute("aria-expanded") === "true", "a click opens it");
  /** How far the page scrolls past its content, in pixels. */
  const past = () => page.evaluate(() => Math.round(document.documentElement.scrollHeight
    - Math.max(window.innerHeight, document.querySelector(".app").getBoundingClientRect().bottom + window.scrollY)));
  guide.start_date = today;
  for (const days of [2, 28]) {
    guide.total_days = days;
    db.guide_sessions = [...sessionsBefore, ...Array.from({ length: days - 2 }, (_, i) => ({ ...sessionsBefore[1],
      id: `66666666-6666-4666-8666-${String(700000000000 + i)}`, day_number: i + 3, title: `Day ${i + 3}` }))];
    await open();
    const closed = await past();
    const practice = page.getByRole("button", { name: /^Practice · 12/ });
    await practice.click();
    await page.waitForTimeout(400);
    const opened = await past();
    await practice.click();
    await page.waitForTimeout(400);
    check(closed <= 1 && opened <= 1 && await past() <= 1,
      `a ${days}-day guide with 12 saved answers has no empty page below it (closed ${closed}, open ${opened}, closed again ${await past()})`);
  }
  await context.close();
  Object.assign(guide, guideBefore);
  db.guide_sessions = sessionsBefore;
  delete day.practice;
  db.practice_attempts = [];
});
