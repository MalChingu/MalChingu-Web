// Takes the pictures of the app that korimal.com shows, in every language of the public pages, with a made-up account that has the
// sample guide: public/pictures/<language>/. Run it when the look of what's in them has changed, and look at them before they go in:
//
//   node tests/pictures.mjs            all of them
//   node tests/pictures.mjs it         one language's
//
// On the home page they're beside texts that say what they show (src/site/Home.tsx). card.jpg is what a chat shows for a link.
process.env.KORIMAL_TODAY ??= "2027-01-13T10:00";   // the same day, and the same words, every time
process.env.KORIMAL_CHANCE ??= "6";
const { mkdirSync, readFileSync, writeFileSync } = await import("node:fs");
const { db, dayOf, server, signedIn, signedOut, site, stamp, test, USER, ZOOM } = await import("./browser/lib/korimal.mjs");
const { lessonIn, SAMPLE_LANGUAGES, sampleGuide } = await import("../src/site/sample/guide.ts");

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const wanted = process.argv.slice(2), ago = (n) => dayOf(new Date(Date.now() - n * 86_400_000));
const made = { user_id: USER, created_at: stamp, updated_at: stamp };
/** The built-in words of a language, those for beginners. */
const beginners = (learning) => (learning === "ko" ? json("../src/core/words.json").filter((w) => w.level === "beginner").map((w) => w.id)
  : json(`../src/core/learn/${learning}.json`).words.map((line) => line.split("¦")).filter(([, , level]) => level === "beginner").map(([word]) => `b-${learning}:${word}`));

/** Someone two weeks in: the sample guide's second day, a streak, and some words known well. */
function fill(language) {
  const lesson = lessonIn(language), { learning } = lesson, row = { ...made, learning };
  const { guide, sessions, tasks } = sampleGuide(json(`../src/site/sample/${language}.json`), lesson, ago(1));
  Object.assign(db, {
    profiles: [{ ...row, name: "Alex", avatar: "Astro", language, display: "both", tour_done: true, deck_size: 10, flashcard_types: ["verb"], flashcard_levels: ["beginner"], flashcard_hints: true }],
    public_profiles: [{ user_id: USER, username: "alex", level: "beginner", updated_at: stamp }],
    study_guides: [{ ...row, ...guide }], guide_sessions: sessions.map((s) => ({ ...row, ...s })),
    guide_tasks: tasks.map((t) => ({ ...row, ...t, done: t.session_id === "sample-1" || (t.session_id === "sample-2" && t.position === 0) })),
    custom_words: [], user_notes: [], saved_translations: [], daily_quiz: [], practice_attempts: [], connector_tokens: [{ user_id: USER, token: "kt_picture" }],
    word_progress: beginners(learning).slice(40, 132).map((word_id, n) => ({ ...row, word_id, streak: [5, 4, 3, 1, 2, 0, 6][n % 7], best_streak: [6, 4, 3, 2, 2, 1, 7][n % 7],
      correct: 3 + (n % 5), wrong: n % 3, dont_know: n % 4 ? 0 : 1, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp })),
    study_days: [18, 24, 31, 12, 27, 35, 22, 16, 29, 33, 20, 26, 38].map((reviews, n) => ({ ...row, day: ago(n + 1), reviews, correct: Math.round(reviews * (0.72 + (n % 4) * 0.05)),
      quiz_answers: 1, flashcard_answers: reviews - 1, dont_know: n % 3, hints_used: 1 })).concat({ ...row, day: ago(0), reviews: 9, correct: 8, quiz_answers: 0, flashcard_answers: 9, dont_know: 0, hints_used: 0 }),
  });
  server.plan = "pro";
  server.others = {};
}

for (const language of SAMPLE_LANGUAGES.filter((l) => !wanted.length || wanted.includes(l))) test(`The pictures in ${language}`, async () => {
  fill(language);
  const t = language === "en" ? (key) => key : ((texts) => (key) => texts[key])(json(`../src/core/languages/${language}.json`));
  const folder = new URL(`../public/pictures/${language}/`, import.meta.url);
  mkdirSync(folder, { recursive: true });
  const options = { reducedMotion: "reduce", locale: language };
  /** A page with the app in it, `at` a tab. */
  const open = async (width, height, at, scale = 2) => {
    const context = await signedIn({ ...options, viewport: { width, height }, deviceScaleFactor: scale, hasTouch: width < 600, isMobile: width < 600 });
    const page = await context.newPage();
    await page.goto(site + at);
    await page.locator(".tabs").waitFor();
    return page;
  };
  /** Keeps what's on the page as WebP, which the browser itself can write. */
  const keep = async (page, name) => {
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(400);
    const png = (await page.screenshot()).toString("base64"), blank = await page.context().newPage();
    const webp = await blank.evaluate(async (data) => {
      const image = new Image();
      image.src = `data:image/png;base64,${data}`;
      await image.decode();
      const canvas = new OffscreenCanvas(image.width, image.height);
      canvas.getContext("2d").drawImage(image, 0, 0);
      const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/webp", quality: 0.82 })).arrayBuffer());
      return btoa(bytes.reduce((text, byte) => text + String.fromCharCode(byte), ""));
    }, png);
    writeFileSync(new URL(`${name}.webp`, folder), Buffer.from(webp, "base64"));
    await blank.close();
  };
  /** The guide's second day, its notes open. */
  const day = async (page) => {
    await page.locator(".guide-card").click();
    await page.locator(".day-card").getByRole("button", { name: t("Notes"), exact: true }).click();
    await page.waitForTimeout(400);
  };

  // On a computer the app is at 125%: a window with as much more room has all three columns.
  const computer = await open(1280 * ZOOM, 800 * ZOOM, "#guides", 1.5 / ZOOM);
  await day(computer);
  await computer.locator(".day-switcher").evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 24));
  await keep(computer, "guide");

  const phone = await open(390, 760, "#guides");
  await day(phone);
  await phone.locator(".day-card .guide-section").first().evaluate((el) => scrollTo(0, el.getBoundingClientRect().top + scrollY - 14));
  await keep(phone, "guide-phone");

  const today = await open(390, 620, "#today");
  await today.locator(".hint-closed").first().click();
  await keep(today, "today");

  const card = await open(390, 620, "#flashcards");
  await card.getByRole("button", { name: t("Start"), exact: true }).click();
  await card.locator(".flashcard").waitFor();
  await card.evaluate(() => scrollTo(0, 0));
  await keep(card, "flashcard");

  const stats = await open(390, 620, "#stats");
  await stats.locator(".bar-column").first().waitFor();
  await keep(stats, "stats");

  // The card of a link: the top of the home page without its buttons.
  const link = await (await signedOut({ ...options, viewport: { width: 1200, height: 630 } })).newPage();
  await link.goto(site + (language === "en" ? "" : json("../src/site/addresses.json")[language]));
  await link.addStyleTag({ content: ".site-bar, .hero-buttons, .hero-text > .small, .site-main > :not(.hero), .site-footer { display: none !important; } .site { min-height: 630px; gap: 0; } .site-main { justify-content: center; } .hero { padding: 0 24px; } .day-list .small { display: none; } .day-list .day-item { padding: 7px 8px; }" });
  await link.evaluate(() => document.fonts.ready);
  await link.waitForTimeout(300);
  await link.screenshot({ path: new URL("card.jpg", folder).pathname, type: "jpeg", quality: 84 });
});
