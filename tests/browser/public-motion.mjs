// Suites: public, ui
// What moves on korimal.com's pages for everyone (DESIGN.md, section 13): the notes that turn into the plan, a verb that goes into the past,
// one page that becomes another, and the small things. It all ends as the page was built, and doesn't move with Reduce Motion.
import { COMPUTER, PHONE, check, shot, signedIn, signedOut, site, test } from "./lib/korimal.mjs";

const LANGUAGES = ["", "it", "es", "zh", "ja", "ko"];
/** Counts the copies of the notes' lines that take off, from the start of each page. */
const countFlights = (context) => context.addInitScript(() => {
  window.flights = 0;
  new MutationObserver((changes) => changes.forEach((c) => c.addedNodes.forEach((n) => { if (n.classList?.contains("flying-line")) window.flights++; }))).observe(document, { subtree: true, childList: true });
});
const plan = (page) => page.evaluate(() => ({ flights: window.flights, left: document.querySelectorAll(".flying-line").length, waiting: document.documentElement.classList.contains("plan-waiting"),
  clear: [...document.querySelectorAll(".hero .day-item-text")].every((d) => getComputedStyle(d).opacity === "1") }));
const landed = (page) => page.waitForFunction(() => window.flights > 0 && !document.querySelector(".flying-line") && !document.documentElement.classList.contains("plan-waiting"), null, { timeout: 8000 });
/** What can be read of the verb: the pieces that show, from left to right. */
const readVerb = (page) => page.locator(".past-word:visible").evaluate((w) => [...w.querySelectorAll("span")].filter((s) => !s.children.length && +getComputedStyle(s).opacity > 0.9).map((s) => s.textContent).join(""));
const settled = ({ left, waiting, clear }) => !left && !waiting && clear;

test("The notes turn into the plan, once a visit", async () => {
  const context = await signedOut({ viewport: COMPUTER, locale: "en-US" }), page = await context.newPage();
  await countFlights(context);
  await page.goto(site);
  const title = page.locator(".hero h1"), before = await title.boundingBox(), start = page.locator(".hero").getByRole("link", { name: "Start Free" });
  await page.locator(".flying-line").first().waitFor({ state: "attached" });
  check(await page.locator('.flying-line:not([aria-hidden="true"])').count() === 0, "a screen reader doesn't hear the lines twice");
  await shot(page, "notes-to-plan");
  await landed(page);
  const after = await title.boundingBox(), done = await plan(page);
  check(done.flights === 4 && settled(done), `four lines fly to their days, and nothing's left of it (${JSON.stringify(done)})`);
  check(JSON.stringify(before) === JSON.stringify(after) && await start.isVisible(), "the title doesn't move");
  await page.reload();
  await page.waitForTimeout(700);
  const again = await plan(page);
  check(again.flights === 0 && settled(again), "the next time the plan is simply there");
  // The arrow between them plays it again, also while it's playing.
  const arrow = page.getByRole("button", { name: "Play Again" });
  await arrow.click();
  await page.waitForTimeout(500);
  check((await plan(page)).waiting && await page.locator(".flying-line").count() === 4, "the arrow plays it from the start");
  await arrow.click();
  check(await page.locator(".flying-line").count() === 4, "pressed again halfway, it starts over, without two at once");
  await landed(page);
  const replayed = await plan(page);
  check(replayed.flights === 8 && settled(replayed), `and it ends as it should (${JSON.stringify(replayed)})`);
});

test("On a phone the plan waits until it's in sight", async () => {
  const context = await signedOut({ viewport: PHONE, hasTouch: true, isMobile: true, locale: "en-US" }), page = await context.newPage();
  await countFlights(context);
  await page.goto(site);
  await page.waitForTimeout(3300);   // longer than early.ts waits for the page's code
  const early = await plan(page);
  check(early.flights === 0 && early.waiting, "nothing flies while the plan is further down");
  await page.locator(".hero .day-item").nth(3).scrollIntoViewIfNeeded();
  await landed(page);
  check(settled(await plan(page)), "it's all there once it has been in sight");
});

test("Nothing waits or moves with Reduce Motion, or without the page's code", async () => {
  const context = await signedOut({ viewport: COMPUTER, reducedMotion: "reduce", locale: "en-US" }), page = await context.newPage();
  await countFlights(context);
  await page.goto(site);
  check(settled(await plan(page)), "with Reduce Motion the plan is there at once");
  check(await page.getByRole("button", { name: "Play Again" }).isDisabled(), "and the arrow is only an arrow");
  await page.locator("[data-past-form][data-live]").waitFor();
  await page.getByRole("button", { name: "Another Verb" }).click();
  check(await page.evaluate(() => window.flights === 0 && document.getAnimations().length === 0), "and nothing moves, not even another verb");

  const slow = await signedOut({ viewport: COMPUTER, locale: "en-US" }), lost = await slow.newPage();
  await countFlights(slow);
  await lost.route("**/assets/*.js", (route) => route.abort());
  await lost.goto(site);
  await lost.waitForFunction(() => !document.documentElement.classList.contains("plan-waiting"), null, { timeout: 5000 });
  check(settled(await plan(lost)), "if its code never comes, the plan stops waiting for it");

  const none = await (await signedOut({ viewport: COMPUTER, javaScriptEnabled: false })).newPage();
  await none.goto(site);
  check(await none.locator(".hero .day-item-text").first().evaluate((d) => getComputedStyle(d).opacity) === "1" && await readVerb(none) === "갔어요"
    && !await none.getByRole("button", { name: "Another Verb" }).isVisible(), "without scripts there's the plan and the finished verb, and no button that does nothing");
});

test("A verb goes into the past, in every language", async () => {
  await Promise.all(LANGUAGES.map(async (path) => {
    const page = await (await signedOut({ viewport: { width: 360, height: 780 }, locale: { zh: "zh-CN", "": "en-US" }[path] ?? path })).newPage();
    await page.goto(site + path);
    const card = page.locator("[data-past-form]"), next = card.getByRole("button");
    const ended = () => page.waitForFunction(() => document.querySelector("[data-past-form]").getAnimations({ subtree: true }).length === 0, null, { timeout: 5000 });
    await card.scrollIntoViewIfNeeded();
    await ended();
    const seen = [await readVerb(page)], count = path === "ko" ? 2 : 3;
    for (let n = 1; n < count; n++) { await next.click(); await ended(); seen.push(await readVerb(page)); }
    check(seen.join() === (path === "ko" ? "worked,studied" : "갔어요,먹었어요,했어요"), `/${path}: ${seen.join(", ")}`);
    await next.click();
    check((await card.locator("p.strong:visible").innerText()).endsWith(seen[0]), `/${path}: and then the first one again`);
    await ended();
    const wide = await page.evaluate(() => document.documentElement.scrollWidth), fits = await card.evaluate((c) => [...c.querySelectorAll(":scope *")].every((el) => { const b = el.getBoundingClientRect(), at = c.getBoundingClientRect(); return !b.width || (b.left >= at.left && b.right <= at.right); }));
    check(wide === 360 && fits, `/${path}: it fits a small phone`);
    await shot(card, `past-${path || "en"}`);
  }));
});

test("One page becomes the next", async () => {
  const names = (page) => page.evaluate(() => window.travelled);
  const note = (context) => context.addInitScript(() => addEventListener("pagereveal", (e) => {
    window.travelled = null;
    e.viewTransition?.ready.then(() => { window.travelled = [...new Set(document.getAnimations().map((a) => /\((.+)\)/.exec(a.effect.pseudoElement ?? "")?.[1]).filter(Boolean))].sort(); }, () => {});
  }));
  const context = await signedOut({ viewport: COMPUTER, locale: "en-US" }), page = await context.newPage();
  await note(context);
  await page.goto(site);
  await page.locator(".hero").getByRole("link", { name: "Open a Sample Guide" }).click();
  await page.waitForURL(`${site}sample-guide`);
  await page.waitForFunction(() => window.travelled);
  check((await names(page)).join() === "paper,root,site-bar", `the header stays, and the tutor's paper goes along (${await names(page)})`);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await page.locator(".site-footer").getByRole("link", { name: "Pricing" }).click();
  await page.waitForURL(`${site}pricing`);
  await page.waitForFunction(() => window.travelled);
  check(!(await names(page)).includes("paper"), "a paper that's out of sight doesn't fly in from there");

  const learner = await signedIn({ viewport: COMPUTER }), app = await learner.newPage();
  await note(learner);
  await app.goto(`${site}pricing`);
  await app.locator(".site-bar").getByRole("link", { name: "Open Korimal" }).click();
  await app.getByRole("heading", { name: /^Welcome Back/ }).waitFor();
  check(!(await names(app))?.length, `the app opens as it always did${await names(app) ?? ""}`);
});

test("What comes into sight moves once, on every page", async () => {
  const rest = (page) => page.evaluate(() => [...document.querySelectorAll("[data-moves]")].filter((el) => !el.classList.contains("moves") || el.getAnimations({ subtree: true }).some((a) => a.playState === "running")).length);
  const through = (page) => page.evaluate(async () => { for (let y = 0; y <= document.documentElement.scrollHeight; y += 300) { scrollTo(0, y); await new Promise((next) => setTimeout(next, 50)); } });
  for (const [name, viewport] of [["computer", COMPUTER], ["phone", { width: 360, height: 780 }]]) {
    const context = await signedOut({ viewport, locale: "en-US" }), still = await signedOut({ viewport, locale: "en-US", reducedMotion: "reduce" });
    await Promise.all(["", "pricing", "faq", "contact", "sample-guide", "start"].map(async (path) => {
      const [page, plain] = [await context.newPage(), await still.newPage()];
      await Promise.all([page.goto(site + path), plain.goto(site + path)]);
      const marked = await page.locator("[data-moves]").count(), waits = await page.locator("[data-moves]:not(.moves)").count();
      check(marked > 0 && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}, /${path}: ${marked} things move, ${waits} of them further down, and none reaches past the edge while it waits`);
      await through(page);
      await page.waitForFunction(() => [...document.querySelectorAll("[data-moves]")].every((el) => el.classList.contains("moves") && !el.getAnimations({ subtree: true }).some((a) => a.playState === "running")), null, { timeout: 12000 }).catch(() => {});
      check(await rest(page) === 0, `${name}, /${path}: they've all come and stopped`);
      // Every icon is drawn to its end, as where nothing moves.
      const icons = page.locator(".drawn"), ink = (p) => p.locator(".drawn").evaluateAll((all) => all.map((svg) => { const s = getComputedStyle(svg.firstElementChild); return s.strokeDasharray === "none" || parseFloat(s.strokeDashoffset) === 0; }));
      const drawn = await ink(page);
      check(drawn.every(Boolean) && await ink(plain).then((all) => all.length === drawn.length && all.every(Boolean)), `${name}, /${path}: all ${await icons.count()} icons are drawn (${drawn.filter((d) => !d).length} aren't)`);
      // Afterwards each is where it is without any motion.
      const places = (p) => p.evaluate(() => [...document.querySelectorAll("[data-moves], [data-moves] .device, .letters > span")].map((el) => { const { width, height, x } = el.getBoundingClientRect(); return [x, width, height].map(Math.round).join() + "," + getComputedStyle(el).opacity; }).join(" "));
      await Promise.all([page, plain].map((p) => p.evaluate(() => document.fonts.ready)));
      const [moved, never] = (await Promise.all([places(page), places(plain)])).map((all) => all.split(" ")), numbers = (place) => place.split(",").map(Number);
      // (Rounded: a letter may be measured a pixel off.)
      const other = moved.filter((place, n) => !never[n] || numbers(place).some((value, i) => Math.abs(value - numbers(never[n])[i]) > 1.01));
      check(!other.length && await plain.evaluate(() => document.getAnimations().length === 0), `${name}, /${path}: as they are with Reduce Motion, where nothing moved${other.length ? ` (${other.slice(0, 4).join(" | ")})` : ""}`);
    }));
  }
});

test("Korimal Pro stands out", async () => {
  for (const path of ["", "pricing"]) {
    const page = await (await signedOut({ viewport: COMPUTER, locale: "en-US", reducedMotion: "reduce" })).newPage();
    await page.goto(site + path);
    const popular = page.locator(".plan", { hasText: "Most Popular" }), boxes = await page.locator(".plan").evaluateAll((all) => all.map((p) => p.getBoundingClientRect().height));
    check(await popular.count() === 1 && /Korimal Pro/.test(await popular.innerText()) && (boxes.length < 3 || boxes[1] > boxes[0] && boxes[1] > boxes[2]), `/${path}: Pro is the most popular, and higher than the others`);
    check((await page.locator(".plan-price strong").allInnerTexts()).every((price) => /^\$\d+(\.\d\d)?$/.test(price)), `/${path}: a price is still one text`);
  }
});

test("Buttons, questions and the menu", async () => {
  const page = await (await signedOut({ viewport: COMPUTER, locale: "en-US" })).newPage();
  const eyes = () => page.locator(".site-brand .logo-eye").evaluateAll((all) => all.map((eye) => eye.getAnimations().map((a) => a.animationName + a.effect.getTiming().iterations).join()).join());
  await page.goto(site);
  check(await eyes() === ",", "the logo's eyes are still");
  await page.locator(".site-brand .brand-logo").hover();
  check(await eyes() === "logo-blink-once1,logo-blink-once1", "and blink once when it's pointed at");
  await page.goto(`${site}faq`);
  const question = page.locator(".question").first(), height = () => question.evaluate((q) => q.getBoundingClientRect().height), closed = await height();
  const heights = await question.evaluate(async (q) => {
    const seen = [];
    q.querySelector("summary").click();
    for (const began = performance.now(); performance.now() - began < 500;) { await new Promise(requestAnimationFrame); seen.push(q.getBoundingClientRect().height); }
    return seen;
  });
  const full = heights.at(-1);
  check(full > closed + 20 && heights.some((h) => h > closed + 4 && h < full - 4), `an answer unfolds (${closed} to ${full} px)`);
  await page.goto(`${site}pricing`);
  await page.waitForTimeout(2200);   // the plans have come
  const button = page.locator(".site-plans .prominent");
  await button.scrollIntoViewIfNeeded();
  const box = await button.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(250);
  const pressed = await button.boundingBox();
  check(Math.abs(pressed.width / box.width - 0.97) < 0.005, `a pressed button gives (${(pressed.width / box.width).toFixed(3)})`);
  await page.mouse.move(5, 5);
  await page.mouse.up();
});
