// Suites: public, release
// Also: closed
// The public pages as search engines and chats get them: before any script runs. Every page, in every language: a title and a
// description of its own, its addresses in the other languages, facts that can be read, links and pictures that are there; the
// sitemap; and what the site answers at other addresses.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { LEARNING, MAX_ON_SALE, check, signedOut, site, test } from "./lib/korimal.mjs";
import { answerAt, built } from "./lib/site.mjs";

const HOME = "https://www.korimal.com", folder = await built(), read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const { SAMPLE_LANGUAGES } = await import("../../src/site/sample/guide.ts"), PREFIX = JSON.parse(read("src/site/addresses.json"));
/** Pages in each language, and the two documents, which are in English for everyone. */
const PAGES = ["", "sample-guide", "pricing", "faq", "contact", "start", "login", "delete-account"], DOCUMENTS = ["privacy", "terms"];
/** Where links in posts, ads and emails lead. It says what the home page says, so it isn't for searching. */
const UNLISTED = ["start"], LISTED = PAGES.filter((page) => !UNLISTED.includes(page));
/** The languages with all the pages: Korean only once its speakers have something to learn. */
const SPOKEN = SAMPLE_LANGUAGES.filter((l) => l !== "ko" || LEARNING[1]);
/** How much room a text takes: a Chinese, Japanese or Korean letter that of two. */
const room = (text) => [...text].reduce((sum, letter) => sum + (/[\u3000-\u30ff\u4e00-\u9fff\uac00-\ud7a3\uff00-\uffef]/.test(letter) ? 2 : 1), 0);
const at = (page, language) => `/${[PREFIX[language], page].filter(Boolean).join("/")}`;
const all = SPOKEN.flatMap((language) => [...PAGES, ...DOCUMENTS].map((page) => ({ page, language, path: at(page, language) })));

test("Every page is there before any script runs", async () => {
  const context = await signedOut({ javaScriptEnabled: false }), page = await context.newPage(), titles = new Map(), about = new Map();
  for (const { page: name, language, path } of all) {
    const answer = await page.goto(site.slice(0, -1) + path), english = DOCUMENTS.includes(name);
    const seen = await page.evaluate(() => {
      const attribute = (selector, name) => document.querySelector(selector)?.getAttribute(name) ?? null;
      return { lang: document.documentElement.lang, title: document.title, robots: attribute("meta[name=robots]", "content"), description: attribute("meta[name=description]", "content"), canonical: attribute("link[rel=canonical]", "href"),
        others: Object.fromEntries([...document.querySelectorAll("link[hreflang]")].map((l) => [l.hreflang, l.href])),
        card: attribute('meta[property="og:image"]', "content"), said: [attribute('meta[property="og:title"]', "content"), attribute('meta[property="og:description"]', "content"), attribute('meta[property="og:url"]', "content")],
        h1: [...document.querySelectorAll("h1")].map((h) => h.innerText), levels: [...document.querySelectorAll("h1, h2, h3, h4, h5, h6")].map((h) => +h.tagName[1]), text: document.querySelector("main").innerText, facts: [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => s.textContent),
        links: [...document.querySelectorAll("a[href]")].map((a) => a.getAttribute("href")), pictures: [...document.images].map((i) => ({ src: i.getAttribute("src"), alt: i.alt, width: i.width })),
        sources: [...document.querySelectorAll("source")].map((s) => s.getAttribute("srcset")) };
    });
    const problems = [], wrong = (is, what) => { if (!is) problems.push(what); };
    const wide = room(seen.title) > seen.title.length;
    wrong(answer.status() === 200, `answers ${answer.status()}`);
    wrong(seen.lang === language, `says it's in ${seen.lang}`);
    wrong(seen.title.length >= 8 && room(seen.title) <= 65, `a title with room for ${room(seen.title)} letters: ${seen.title}`);
    wrong(room(seen.description ?? "") >= 50 && room(seen.description) <= (wide ? 200 : 175), `a description with room for ${room(seen.description ?? "")} letters`);
    wrong(!titles.has(seen.title) , `the same title as ${titles.get(seen.title)}`);
    wrong(!about.has(seen.description), `the same description as ${about.get(seen.description)}`);
    titles.set(seen.title, path); about.set(seen.description, path);
    wrong(seen.h1.length === 1 && seen.h1[0].trim(), `${seen.h1.length} main titles`);
    wrong(seen.levels.every((level, i) => level <= (seen.levels[i - 1] ?? 0) + 1), `titles that skip a level: ${seen.levels.join(" ")}`);
    wrong(seen.canonical === HOME + at(name, english ? "en" : language), `its address is given as ${seen.canonical}`);
    wrong(JSON.stringify(seen.said) === JSON.stringify([seen.title, seen.description, seen.canonical]), "a link's preview says something else");
    wrong(seen.card?.startsWith(`${HOME}/pictures/${language}/`) && existsSync(join(folder, new URL(seen.card).pathname)), `the preview's picture is ${seen.card}`);
    if (UNLISTED.includes(name)) wrong(seen.robots === "noindex", "it's for searching");
    const others = english || UNLISTED.includes(name) ? {} : { ...Object.fromEntries(SPOKEN.map((l) => [l, HOME + at(name, l)])), "x-default": HOME + at(name, "en") };
    wrong(JSON.stringify(Object.entries(seen.others).map(([l, a]) => [l, a.replace(/\/$/, "")]).sort()) === JSON.stringify(Object.entries(others).map(([l, a]) => [l, a.replace(/\/$/, "")]).sort()), `other languages: ${JSON.stringify(seen.others)}`);
    // Nothing's left to fill in, and nobody hears of Max before it's on sale.
    const left = /\{\w+\}|undefined|\[object|NaN/.exec(`${seen.title} ${seen.description} ${seen.text}`);
    wrong(!left, `“${left?.[0]}” in its text`);
    wrong(MAX_ON_SALE || !/\bMax\b/.test(seen.title + seen.description + seen.text), "it says Max");
    wrong(seen.text.length > (name === "login" ? 40 : name === "contact" ? (wide ? 80 : 180) : wide ? 180 : 300), `only ${seen.text.length} letters of text`);
    for (const link of new Set(seen.links)) {
      if (/^(https:|mailto:)/.test(link)) continue;
      const [to, part] = link.split("#"), target = to.split("?")[0];
      const file = target ? answerAt(folder, target) : { status: 200, file: `${path}/index.html` };
      wrong(file.status === 200, `${link} answers ${file.status}`);
      if (part && file.status === 200) wrong(readFileSync(join(folder, file.file), "utf8").includes(`id="${part}"`), `${link} has nowhere to go`);
    }
    for (const { src, alt, width } of seen.pictures) wrong(existsSync(join(folder, src)) && alt.length > 8 && width > 0, `the picture ${src} (${alt})`);
    for (const src of seen.sources) wrong(existsSync(join(folder, src)), `the picture ${src}`);
    try {
      for (const text of seen.facts) wrong(JSON.parse(text)["@context"] === "https://schema.org" && !/undefined|:null|\{\w+\}/.test(text), "facts with something missing");
    } catch (error) { problems.push(`facts that can't be read: ${error.message}`); }
    wrong(["", "pricing", "faq", "sample-guide", "contact"].includes(name) === seen.facts.length > 0, `${seen.facts.length} sets of facts`);
    check(!problems.length, `${path}${problems.length ? `: ${problems.join("; ")}` : ""}`);
  }
});

test("What a search engine is told about Korimal", async () => {
  const facts = async (path) => JSON.parse(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(await (await fetch(site.slice(0, -1) + path)).text())[1])["@graph"];
  const app = (await facts("/")).find((f) => f["@type"] === "WebApplication"), code = read("src/lib/subscription.ts");
  const prices = (MAX_ON_SALE ? ["pro", "max"] : ["pro"]).flatMap((plan) => new RegExp(`${plan}: \\{ month: \\{ amount: "\\$([\\d.]+)".*?year: \\{ amount: "\\$([\\d.]+)"`).exec(code).slice(1));
  check(app.name === "Korimal" && app.offers.map((o) => o.price).join() === ["0", ...prices].join(), `what it is, and what it costs (${app.offers.map((o) => o.price).join(", ")})`);
  const page = await (await signedOut()).newPage();
  await page.goto(`${site}faq`);
  const asked = (await facts("/faq")).find((f) => f["@type"] === "FAQPage").mainEntity, shown = await page.locator(".question summary").allInnerTexts();
  check(asked.length >= 12 && asked.map((q) => q.name).join() === shown.map((s) => s.trim()).join() && asked.every((q) => q.acceptedAnswer.text.length > 30 && !/[{}<>]/.test(q.acceptedAnswer.text)), `every question of the page, with its answer (${asked.length})`);
});

test("The sitemap, robots.txt, and other addresses", async () => {
  const sitemap = await (await fetch(`${site}sitemap.xml`)).text(), robots = await (await fetch(`${site}robots.txt`)).text();
  const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/\/$/, "")).sort();
  const wanted = [...SPOKEN.flatMap((l) => LISTED.map((p) => HOME + at(p, l))), ...DOCUMENTS.map((p) => `${HOME}/${p}`)].map((a) => a.replace(/\/$/, "")).sort();
  check(JSON.stringify(listed) === JSON.stringify(wanted), `the sitemap has every page in every language, and nothing else (${listed.length})`);
  check((sitemap.match(/hreflang=/g) ?? []).length === SPOKEN.length ** 2 * LISTED.length, "each with its addresses in the other languages");
  check(robots.includes("Sitemap: https://www.korimal.com/sitemap.xml") && /Disallow: \/mcp/.test(robots) && !/Disallow: \/\s/.test(robots), "robots.txt points to it, and keeps only the connector to itself");
  check(![sitemap, robots, readFileSync(join(folder, "index.html"), "utf8")].some((t) => t.includes("vercel.app")), "nothing names the address the site is built at");
  const missing = await fetch(`${site}no-such-page`), text = await missing.text();
  check(missing.status === 404 && text.includes('content="noindex"') && text.includes("There&#x27;s Nothing Here"), "an address there's nothing at says so, and isn't for searching");
  const slash = await fetch(`${site}it/pricing/`, { redirect: "manual" });
  check(slash.status === 308 && slash.headers.get("location") === "/it/pricing", "an address with a / at its end goes on to the one without");
  const korean = await fetch(`${site}ko/login`);
  check(korean.status === 200 && (await korean.text()).includes('content="noindex"') === !LEARNING[1], "the sign-in page is in Korean too, but isn't for searching while Korean is the only one to learn");
  check((await fetch(site)).headers.get("x-frame-options") === "DENY", "the pages are sent with their safety headers");
});
