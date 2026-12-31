// Suites: public, account, billing, max
// Also: closed
// How korimal.com's pages for everyone work: the home page, the language a page opens in, someone who's signed in already, back from
// signing in, Try Pro, and the header, menu and buttons they all have. (What's in each page's HTML: public-html.mjs.)
import { readFileSync } from "node:fs";
import { COMPUTER, LEARNING, MAX_ON_SALE, PHONE, answer, check, server, session, shot, signedIn, signedOut, site, test } from "./lib/korimal.mjs";

const code = readFileSync(new URL("../../src/lib/subscription.ts", import.meta.url), "utf8");
const PRICES = (MAX_ON_SALE ? ["pro", "max"] : ["pro"]).flatMap((plan) => new RegExp(`${plan}: \\{ month: \\{ amount: "([^"]+)".*?year: \\{ amount: "([^"]+)"`).exec(code).slice(1));
/** Whether there's more than Korean to learn, so Korean speakers have all the pages too. */
const OPEN = !!LEARNING[1];

/** Goes to an address, which may go on to another one before it shows. */
async function open(page, path) {
  await page.goto(site + path).catch(() => {});   // the first address may be left before it has loaded
  await page.waitForFunction(() => document.readyState === "complete" && getComputedStyle(document.documentElement).visibility === "visible");
  const { pathname, hash, search } = new URL(page.url());
  return { at: pathname + search + hash, language: await page.evaluate(() => document.documentElement.lang) };
}
/** Notes whether a public page shows, even for one frame. */
const watch = (page) => page.addInitScript(() => {
  const look = () => { if (document.querySelector(".site-main")?.checkVisibility({ visibilityProperty: true })) sessionStorage.setItem("saw", "a public page"); requestAnimationFrame(look); };
  requestAnimationFrame(look);
});
const saw = (page) => page.evaluate(() => { const seen = sessionStorage.getItem("saw"); sessionStorage.removeItem("saw"); return seen; });
/** Google's sign-in page, which says yes at once and comes back with a code, as Supabase does. Says what it was asked. */
async function google(context) {
  const asked = [];
  await context.route(/\/auth\/v1\/authorize/, (route) => {
    const url = new URL(route.request().url()), back = new URL(url.searchParams.get("redirect_to"));
    asked.push(url);
    back.searchParams.set("code", "a-code");
    return route.fulfill({ contentType: "text/html", body: `<script>location.replace(${JSON.stringify(back.href)})</script>` });
  });
  return asked;
}
/** The stand-in server, which gives the session for that code, once. */
const knows = (route) => {
  const { pathname, searchParams } = new URL(route.request().url());
  if (pathname !== "/auth/v1/token" || searchParams.get("grant_type") !== "pkce") return answer(route);
  const right = route.request().postDataJSON().auth_code === "a-code" && route.request().postDataJSON().code_verifier;
  return route.fulfill({ status: right ? 200 : 400, contentType: "application/json", body: JSON.stringify(right ? session : { error_code: "bad_code" }) });
};

test("The home page", async () => {
  const context = await signedOut({ viewport: COMPUTER }), asked = [], page = await context.newPage();
  context.on("request", (r) => asked.push(r.url()));
  await open(page, "");
  check(await page.getByRole("heading", { level: 1 }).innerText() === "Turn Your Tutor's Notes Into a Study Plan", "it says first what Korimal is for");
  check(await page.locator(".hero .paper").isVisible() && await page.locator(".hero .day-item").count() === 6, "with an example beside it: the tutor's notes, and the plan they became");
  const { height } = COMPUTER, start = page.locator(".hero").getByRole("link", { name: "Start Free" }), sample = page.locator(".hero").getByRole("link", { name: "Open a Sample Guide" });
  check((await start.boundingBox()).y < height && (await sample.boundingBox()).y < height, "Start Free and Open a Sample Guide are there without scrolling");
  const text = await page.locator("main").innerText(), prices = ["$0", ...PRICES];
  check(prices.length === (MAX_ON_SALE ? 5 : 3) && prices.every((price) => text.includes(price)), `what it costs (${prices.join(", ")})`);
  await page.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 400) { scrollTo(0, y); await new Promise((next) => setTimeout(next, 60)); } });
  await page.waitForLoadState("networkidle");
  const pictures = await page.evaluate(() => [...document.images].map((i) => ({ src: new URL(i.currentSrc).pathname, loaded: i.complete && i.naturalWidth > 0 })));
  check(pictures.length === 3 && pictures.every((p) => p.loaded), `and what it looks like: ${pictures.length} pictures of the app (${pictures.map((p) => p.src.split("/").pop()).join(", ")})`);
  await shot(page, "home", { fullPage: true });
  const elsewhere = asked.filter((url) => !url.startsWith(site) && !/^data:|^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(url));
  check(!elsewhere.length, `a visitor's browser asks nobody but korimal.com for anything, and Google for the letters${elsewhere.length ? ` (${elsewhere.slice(0, 3)})` : ""}`);
  check(!asked.some((url) => /startApp|supabase|react-/.test(url)), "and doesn't download the app");
  await start.click();
  await page.waitForURL(`${site}login`);
  await page.getByRole("button", { name: "Sign in with Google" }).waitFor();
  check(true, "Start Free goes to signing in");
});

test("A page that one of the apps opened", async () => {
  // They show it in a browser of their own, as /privacy?from=app.
  const page = await (await signedOut({ viewport: PHONE, hasTouch: true })).newPage(), bar = page.locator(".site-bar");
  const plain = async () => {
    await page.waitForFunction(() => !document.querySelector(".site-brand").hasAttribute("href"));
    return (await bar.innerText()).trim() === "Korimal" && await bar.locator("a[href], button, summary").filter({ visible: true }).count() === 0;
  };
  await page.goto(`${site}privacy?from=app`);
  check(await plain(), "its header is only the logo and Korimal, which lead nowhere");
  await page.locator(".legal-links").getByRole("link", { name: "Delete Account" }).tap();
  await page.waitForURL(`${site}delete-account`);
  check(await plain(), "and so is the next page's");
});

test("The page that links in posts, ads and emails lead to", async () => {
  const page = await (await signedOut({ viewport: PHONE })).newPage(), bar = page.locator(".site-bar");
  const told = async (n) => { for (let waited = 0; waited < 10_000 && server.amplitude.length < n; waited += 200) await page.waitForTimeout(200); return server.amplitude.map((e) => [e.event_type, e.event_properties.source, e.event_properties.campaign].join(" ")).join(", "); };
  await page.goto(`${site}start?utm_source=instagram&utm_campaign=new-year`);
  check(await bar.locator(".language-globe").isVisible() && await bar.locator(".site-nav, .site-menu, .button:not(.language-globe)").count() === 0, "its header is only the logo and the language");
  await told(1);
  await page.locator(".hero").getByRole("link", { name: "Start Free" }).click();
  await page.waitForURL(`${site}login`);
  const all = await told(2);
  check(all === "Landing Page Opened instagram new-year, Start Free Pressed instagram new-year", `opening it and pressing Start Free are counted once each, with the link they came from (${all || "nothing"})`);
});

test("Pictures keep their place while they load", async () => {
  for (const [name, viewport] of [["computer", COMPUTER], ["tablet", { width: 768, height: 1024 }], ["phone", PHONE]]) {
    const page = await (await signedOut({ viewport })).newPage();
    let send, asked = 0;
    const later = new Promise((done) => { send = done; });
    await page.route("**/pictures/**", async (route) => { asked++; await later; await route.continue(); });
    await page.goto(site, { waitUntil: "domcontentloaded" });
    const frames = page.locator(".device"), sizes = () => frames.evaluateAll((all) => all.map((f) => [f.offsetWidth, f.offsetHeight].join("×")));
    await page.evaluate(() => document.fonts.ready);   // the letters change the height too
    await page.waitForTimeout(300);
    const before = await sizes(), height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let i = 0; i < await frames.count(); i++) await frames.nth(i).scrollIntoViewIfNeeded();
    send();
    await page.waitForFunction(() => [...document.querySelectorAll(".device img")].every((i) => i.complete && i.naturalWidth));
    const after = await sizes();
    check(asked > 0 && before.length === 3 && before.join() === after.join() && height === await page.evaluate(() => document.documentElement.scrollHeight),
      `${name}: nothing on the home page moves when they come (${before.join(", ")}, then ${after.join(", ")})`);
  }
});

test("A page opens in the reader's language", async () => {
  const reads = async (locale, path) => { const context = await signedOut({ viewport: COMPUTER, locale }), page = await context.newPage(); return { page, ...await open(page, path) }; };
  for (const [locale, path, at, language] of [["it-CH", "pricing", "/it/pricing", "it"], ["es-MX", "", "/es", "es"], ["zh-CN", "contact", "/zh/contact", "zh-Hans"], ["ja-JP", "sample-guide", "/ja/sample-guide", "ja"],
    ["zh-TW", "", "/", "en"], ["fr-FR", "faq", "/faq", "en"], ["ko-KR", "login", ...(OPEN ? ["/ko/login", "ko"] : ["/login", "en"])], ["ko-KR", "", ...(OPEN ? ["/ko", "ko"] : ["/", "en"])], ["it-IT", "privacy", "/it/privacy", "it"]]) {
    const found = await reads(locale, path);
    check(found.at === at && found.language === language, `a browser in ${locale}: /${path} is ${found.at}, in ${found.language}`);
  }
  const { page, at } = await reads("es-ES", "faq#cancel");
  check(at === "/es/faq#cancel" && await page.locator("#cancel").evaluate((d) => d.open), `a link to a question goes on to it in the other language, and opens it (${at})`);
  check((await open(page, "ja/pricing")).language === "ja", "an address with a language stays in it, whatever the browser's");

  // Picking another one goes to its address, and is remembered.
  const english = await reads("en-US", "faq#cancel"), top = english.page.locator(".site-bar > .language-list"), bottom = english.page.locator(".site-footer .language-list");
  const globe = top.locator("summary"), signIn = english.page.locator(".site-bar").getByRole("link", { name: "Sign In" });
  const round = await globe.boundingBox(), beside = await signIn.boundingBox(), looks = (el) => el.evaluate((e) => { const s = getComputedStyle(e); return [s.backgroundColor, s.borderRadius, s.borderColor, s.boxShadow].join(); });
  check(await globe.locator("svg").isVisible() && !(await globe.innerText()).trim() && round.width === round.height && round.height === beside.height && await looks(globe) === await looks(signIn),
    "the language is a globe on a button like Sign In, without a text beside it");
  check(await globe.getAttribute("aria-label") === "Your Language: English" && (await bottom.locator("summary").innerText()).trim() === "English", "a screen reader hears what it's for, and at the bottom of the page it's a box that says English");
  const names = "English,Italiano,Español,简体中文,日本語,한국어";
  for (const [where, list] of [["at the top", top], ["at the bottom", bottom]]) {
    const button = list.locator("summary"), panel = list.locator("ul");
    check(!await panel.isVisible(), `${where} the list is closed`);
    await button.click();
    await english.page.waitForTimeout(300);
    const box = await panel.boundingBox(), { width, height } = english.page.viewportSize();
    check((await panel.locator("a").allInnerTexts()).map((n) => n.trim()).join() === names && await panel.locator('[aria-current="true"]').innerText() === "English"
      && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height, `${where} it opens inside the window, with every language and this one marked`);
    check(await button.evaluate((b) => getComputedStyle(b).outlineStyle) === "none", `${where} there's no ring after a press`);
    await english.page.mouse.click(5, height / 2);
    check(!await panel.isVisible(), `${where} a press beside it closes it`);
    // With the keyboard alone.
    await button.focus();
    await english.page.keyboard.press("ArrowDown");
    await english.page.keyboard.press("ArrowDown");
    check(await panel.locator("a:focus").innerText() === "Italiano", `${where} the arrow keys go through it`);
    await english.page.keyboard.press("Escape");
    check(!await panel.isVisible() && await button.evaluate((b) => b === document.activeElement), `${where} Escape closes it and goes back to its button`);
  }
  const pick = async (list, name) => { await list.locator("summary").click(); await list.getByRole("link", { name }).click(); };
  await pick(top, "Italiano");
  await english.page.waitForURL(`${site}it/faq#cancel`);
  check(true, "picking Italiano opens the same page in Italian");
  check((await open(english.page, "contact")).at === "/it/contact", "and the next page opens in Italian too");
  await pick(bottom, "English");
  await english.page.waitForURL(`${site}contact`);
  check((await open(english.page, "pricing")).at === "/pricing", "until English is picked again, here at the bottom of the page");
  await pick(top, "한국어");
  if (OPEN) {
    await english.page.waitForURL(`${site}ko/pricing`);
    check(await english.page.evaluate(() => document.documentElement.lang) === "ko" && (await open(english.page, "faq")).at === "/ko/faq", "한국어 opens the page in Korean, and is remembered");
    return;
  }
  // Only the pages that everyone needs are in Korean, so elsewhere it opens the sign-in page.
  await english.page.waitForURL(`${site}ko/login`);
  await english.page.getByRole("heading", { name: "Korimal에 로그인", exact: true }).waitFor();
  await shot(english.page, "korean");
  check(await english.page.evaluate(() => document.documentElement.lang) === "ko" && (await open(english.page, "login")).at === "/ko/login" && (await open(english.page, "pricing")).at === "/pricing", "한국어 opens the sign-in page in Korean, and is remembered where there's a page in it");
});

test("Someone who's signed in goes straight to the app", async () => {
  const page = await (await signedIn({ viewport: COMPUTER })).newPage(), welcome = page.getByRole("heading", { name: /^Welcome Back/ });
  await watch(page);
  for (const path of ["", "it", "#stats"]) {
    await page.goto("about:blank");
    await page.goto(site + path).catch(() => {});
    await (path === "#stats" ? page.getByRole("heading", { name: "Stats" }) : welcome).waitFor();
    check(new URL(page.url()).pathname === "/" && !await saw(page), `/${path} is the app, and the home page never shows first`);
  }
  await open(page, "pricing");
  const bar = page.locator(".site-bar");
  check(await bar.getByRole("link", { name: "Open Korimal" }).isVisible() && !await bar.getByRole("link", { name: "Sign In" }).isVisible(), "the other pages stay open, with Open Korimal instead of Sign In");
  await bar.getByRole("link", { name: "Open Korimal" }).click();
  await welcome.waitFor();
  await page.goto(`${site}login`).catch(() => {});
  await welcome.waitFor();
  check(true, "signing in again isn't needed: /login goes on to the app");
});

test("Signing in, and back", async () => {
  const context = await signedOut({ viewport: COMPUTER, server: knows, locale: "it-IT" }), page = await context.newPage(), asked = await google(context);
  await watch(page);
  await open(page, "login");
  await page.getByRole("button", { name: "Accedi con Google" }).click();
  await page.getByRole("heading", { name: /^Welcome Back/ }).waitFor();   // the account is in English
  check(asked.length === 1 && asked[0].searchParams.get("provider") === "google" && new URL(asked[0].searchParams.get("redirect_to")).pathname === "/" && asked[0].searchParams.get("code_challenge"), "Sign in with Google goes to Google once, and comes back to /");
  check(!/code=/.test(page.url()), "the code isn't left in the address");
  // The same address again, from a restored tab: they're signed in, and the code has been used.
  for (const path of ["?code=a-code#guides", "?code=another&flow=1#guides"]) {
    await page.goto("about:blank");
    await page.goto(site + path);
    await page.getByRole("heading", { name: "Study Guides" }).waitFor();
    await page.waitForFunction(() => !/code=/.test(location.href), null, { timeout: 5000 }).catch(() => {});
    check(page.url() === `${site}${path.includes("flow") ? "?flow=1" : ""}#guides`, `opened again with a used code, it's gone too, and nothing else is (${page.url().replace(site, "/")})`);
  }

  // Pressed before its code is there: it's pressed again once it is.
  const slow = await signedOut({ viewport: COMPUTER, server: knows }), early = await slow.newPage(), later = await google(slow);
  await slow.route(/\/assets\/islands/, async (route) => { await new Promise((next) => setTimeout(next, 900)); return route.continue(); });
  await early.goto(`${site}login`, { waitUntil: "commit" });
  await early.getByRole("button", { name: "Sign in with Apple" }).click();
  await early.waitForTimeout(100);
  check(!later.length && await early.locator("[data-island]").getAttribute("aria-busy") === "true", "a button pressed on a slow connection waits");
  await early.getByRole("heading", { name: /^Welcome Back/ }).waitFor();
  check(later.length === 1 && later[0].searchParams.get("provider") === "apple", "and does its work, once, when it can");

  // Google or Apple said no: the sign-in page again, never the home page.
  const refused = await (await signedOut({ viewport: COMPUTER })).newPage();
  await watch(refused);
  await refused.goto(`${site}?error=access_denied&error_code=provider_error&error_description=Cancelled`).catch(() => {});
  await refused.waitForURL(/\/login/);
  await refused.getByRole("button", { name: "Sign in with Google" }).waitFor();
  check(!refused.url().includes("error"), `after a refusal it's the sign-in page, with a tidy address (${new URL(refused.url()).pathname})`);
});

test("Try Pro on the pricing page", async () => {
  const context = await signedOut({ viewport: COMPUTER, server: knows }), page = await context.newPage(), upgrade = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await google(context);
  await open(page, "pricing");
  await page.getByRole("link", { name: /Try Pro Free for 7 Days/ }).click();
  await page.waitForURL(`${site}login?plan=pro`);
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await upgrade.waitFor();
  check(true, "signing in from there opens Upgrade to Pro");
  await page.keyboard.press("Escape");
  await upgrade.waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: /^Welcome Back/ }).waitFor();
  await page.waitForTimeout(600);
  check(await upgrade.count() === 0, "once: not again the next time");
  await open(page, "pricing");
  await page.getByRole("link", { name: /Try Pro Free for 7 Days/ }).click();
  await upgrade.waitFor();
  check(true, "someone who's signed in gets there without signing in again");

  // Someone who has Pro is just in the app.
  server.plan = "pro";
  await open(page, "pricing");
  await page.getByRole("link", { name: /Try Pro Free for 7 Days/ }).click();
  await page.getByRole("heading", { name: /^Welcome Back/ }).waitFor();
  await page.waitForTimeout(600);
  check(await upgrade.count() === 0, "on Pro already, nothing's offered");
});

test("Try Max on the pricing page", { skip: !MAX_ON_SALE && "Max isn't on sale" }, async () => {
  const context = await signedOut({ viewport: COMPUTER, server: knows }), page = await context.newPage(), upgrade = page.getByRole("dialog", { name: "Upgrade to Max" });
  await google(context);
  await open(page, "pricing");
  const names = await page.locator(".site-plans h2").allInnerTexts();
  check(names.join() === "Free,Korimal Pro,Korimal Max" && await page.locator(".site-plans .prominent").count() === 1, `three plans side by side, one of them the main one (${names.join(", ")})`);
  await page.getByRole("link", { name: /Try Max Free for 7 Days/ }).click();
  await page.waitForURL(`${site}login?plan=max`);
  await page.getByRole("button", { name: "Sign in with Google" }).click();
  await upgrade.waitFor();
  check(true, "signing in from there opens Upgrade to Max");
  await page.keyboard.press("Escape");
  await upgrade.waitFor({ state: "detached" });
  for (const [plan, offered] of [["pro", true], ["max", false]]) {
    server.plan = plan;
    await open(page, "pricing");
    await page.getByRole("link", { name: /Try Max Free for 7 Days/ }).click();
    await page.getByRole("heading", { name: /^Welcome Back/ }).waitFor();
    await (offered ? upgrade.waitFor() : page.waitForTimeout(600));
    check(await upgrade.count() === +offered, offered ? "someone on Pro is offered it too" : "on Max already, nothing's offered");
  }
});

test("The ticks in the plans' table are bold", async () => {
  const page = await (await signedOut({ viewport: { width: 1280, height: 860 }, locale: "en-US", reducedMotion: "reduce" })).newPage();
  await open(page, "pricing");
  const ticks = await page.locator(".plan-table td svg").evaluateAll((all) => all.map((svg) => `${svg.getAttribute("width")}/${svg.getAttribute("stroke-width")}`));
  check(ticks.length > 5 && new Set(ticks).size === 1 && ticks[0] === "22/3", `${ticks.length} ticks, each ${ticks[0]}`);
});

test("The pricing page says what each plan is for on a line of its own", async () => {
  for (const [path, locale] of [["", "en-US"], ["it/", "it-IT"], ["es/", "es-ES"], ["zh/", "zh-CN"], ["ja/", "ja-JP"], ...(OPEN ? [["ko/", "ko-KR"]] : [])]) {
    const page = await (await signedOut({ viewport: { width: 1280, height: 860 }, locale })).newPage();
    await open(page, `${path}pricing`);
    const lines = await page.locator(".site-head .lead > span").evaluateAll((all) => all.map((line) => { const range = document.createRange(); range.selectNodeContents(line);
      return { text: line.textContent.trim(), rows: new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size, top: line.getBoundingClientRect().top }; }));
    check(lines.length === (MAX_ON_SALE ? 3 : 2) && lines.every(({ text, rows, top }, n) => rows === 1 && /^[^.。]+[.。]$/.test(text) && (!n || top > lines[n - 1].top)), `/${path}pricing: ${lines.map((l) => l.text).join(" / ")}`);
  }
});

test("The sign-in page fills the window", async () => {
  for (const [name, viewport] of [["computer", { width: 1280, height: 860 }], ["phone", PHONE], ["small phone", { width: 320, height: 568 }]]) {
    const page = await (await signedOut({ viewport, locale: "es-ES" })).newPage();
    await open(page, "es/login");
    await page.locator("[data-island][data-live]").waitFor();
    const box = (selector) => page.locator(selector).evaluate((el) => { const { top, bottom } = el.getBoundingClientRect(); return { top, bottom }; });
    const middle = await box(".login-middle"), bar = await box(".site-bar"), consent = await box(".legal-consent");
    check(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight) && await page.locator(".site-footer").count() === 0, `${name}: it's as high as the window, without a footer`);
    check(viewport.height - consent.bottom < 40 && consent.top > middle.bottom, `${name}: what they agree to is at the bottom (${Math.round(viewport.height - consent.bottom)} px)`);
    check(Math.abs((middle.top - bar.bottom) - (consent.top - middle.bottom)) <= 42, `${name}: signing in is in the middle (${Math.round(middle.top - bar.bottom)} px above, ${Math.round(consent.top - middle.bottom)} below)`);
    await shot(page, `login-${name.replace(" ", "-")}`, { always: true });
  }
});

test("The menu, the questions, and the address to write to", async () => {
  const phone = await signedOut({ viewport: PHONE, hasTouch: true, isMobile: true }), page = await phone.newPage();
  await open(page, "contact");
  const menu = page.locator(".site-menu"), list = menu.locator("> nav"), button = menu.locator("> summary");
  check(!await page.locator(".site-bar > .site-nav").isVisible() && !await list.isVisible(), "on a phone the pages are in a menu");
  await button.tap();
  check((await list.locator("> a:visible").allInnerTexts()).join() === "Sample Guide,Pricing,FAQ,Contact" && await list.locator('[aria-current="page"]').innerText() === "Contact", "which lists them, and says which one this is");
  await shot(page, "menu");
  await page.touchscreen.tap(24, PHONE.height - 60);
  check(!await list.isVisible(), "a tap beside it closes it");
  await button.tap();
  await page.keyboard.press("Escape");
  check(!await list.isVisible() && await button.evaluate((b) => b === document.activeElement), "and so does Escape");
  const address = await page.locator(".contact-address").innerText();
  check(/^\S+@rezpoint\.xyz$/.test(address), `the address is there to read (${address})`);
  check((await page.getByRole("link", { name: "Write an Email" }).getAttribute("href")).startsWith(`mailto:${address}`), "Write an Email writes to it");
  await page.getByRole("link", { name: "How to Cancel" }).tap();
  await page.waitForURL(`${site}faq#cancel`);
  const question = page.locator("#cancel");
  check(await question.evaluate((d) => d.open) && await question.locator("summary").evaluate((s) => s.getBoundingClientRect().top >= 0 && s.getBoundingClientRect().top < innerHeight), "How to Cancel opens that question, on the screen");
  await question.locator("summary").tap();
  check(!await question.evaluate((d) => d.open), "a question closes with another tap");

  // With only a keyboard: over the header at once, and the select and links in their order.
  const keys = await (await signedOut({ viewport: COMPUTER })).newPage();
  await open(keys, "pricing");
  await keys.keyboard.press("Tab");
  const skip = keys.getByRole("link", { name: "Skip to the page" });
  check(await skip.evaluate((a) => a === document.activeElement && a.getBoundingClientRect().top >= 0), "the first Tab offers to skip the header");
  await keys.keyboard.press("Enter");
  await keys.keyboard.press("Tab");
  check(await keys.evaluate(() => !!document.activeElement.closest("main")), "which goes on in the page itself");
});
