import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { setHintTexts } from "../core/hints";
import { PLAN_NAMES } from "../core/subscription";
import { setLearned, type LearnPack, type LearnTexts } from "../core/learned";
import { setTexts, t, type Texts } from "../core/text";
import { setLearnedWords, setWordTexts, type WordText } from "../core/wordBank";
import { CONTACT } from "../lib/contact";
import { taughtTo, type LanguageCode } from "../lib/languages";
import { PRICES } from "../lib/subscription";
import { DeleteAccount } from "../pages/DeleteAccount";
import { SampleGuide } from "../pages/SampleGuide";
import { SignIn } from "../pages/SignIn";
import { Contact } from "./Contact";
import { DeletePage, Document } from "./Documents";
import { Faq, plainAnswer, QUESTIONS } from "./Faq";
import { Frame } from "./Frame";
import { Home } from "./Home";
import { Login } from "./Login";
import { NotFound } from "./NotFound";
import { ADDRESS, languagesOf, PAGE_NAMES, PAGES, pageAt, pathFor, searchedIn, type PageName } from "./pages";
import { PAID, Pricing } from "./Pricing";
import { SamplePage } from "./SamplePage";
import type { SampleText } from "./sample/guide";
import { Start } from "./Start";

// Draws the public pages as HTML, one for each language, when the site is built (tools/pages.mjs). It runs on the computer that builds
// the site, never in a browser.

const appTexts = import.meta.glob<Texts>(["../core/languages/*.json", "!../core/languages/*.words.json"], { import: "default", eager: true });
const siteTexts = import.meta.glob<Texts>("./texts/*.json", { import: "default", eager: true });
const words = import.meta.glob<{ words: Record<string, WordText>; hints: Record<string, string> }>("../core/languages/*.words.json", { import: "default", eager: true });
/** English, for the pages in Korean. */
const packs = import.meta.glob<unknown>(["../core/learn/en.json", "../core/learn/en.ko.json"], { import: "default", eager: true });
const samples = import.meta.glob<SampleText>("./sample/*.json", { import: "default", eager: true });
const sampleIn = (language: LanguageCode) => samples[`./sample/${language}.json`] ?? samples["./sample/en.json"];

function show(language: LanguageCode) {
  setTexts(language, { ...appTexts[`../core/languages/${language}.json`], ...siteTexts[`./texts/${language}.json`] }, language === "en" ? "en-US" : language);
  const own = words[`../core/languages/${language}.words.json`];
  setWordTexts(own?.words ?? null);
  setHintTexts(own?.hints ?? null);
  const taught = taughtTo(language);
  setLearnedWords(taught === "ko" ? setLearned("ko", null, null) : setLearned(taught, packs[`../core/learn/${taught}.json`] as LearnPack, packs[`../core/learn/${taught}.${language}.json`] as LearnTexts));
}

/** A part the page's own code takes over once it's loaded (islands.tsx). Until then it looks the same, but for what depends on the
 *  day it's opened (styles.css, [data-island]). */
const island = (name: Island, first: ReactNode) => <div data-island={name} dangerouslySetInnerHTML={{ __html: renderToStaticMarkup(first) }} />;
type Island = "sign-in" | "delete-account" | "sample-guide";
const ISLANDS: Partial<Record<PageName, Island>> = { login: "sign-in", "delete-account": "delete-account", "sample-guide": "sample-guide" };
/** The files each part needs, by their names in this build. */
type Files = Partial<Record<Island, string[]>>;

function content(page: PageName, language: LanguageCode): ReactNode {
  switch (page) {
    case "home": return <Home language={language} sample={sampleIn(language)} />;
    case "sample-guide": return <SamplePage language={language} sample={sampleIn(language)} guide={island("sample-guide", <SampleGuide text={sampleIn(language)} />)} />;
    case "pricing": return <Pricing language={language} />;
    case "faq": return <Faq language={language} />;
    case "contact": return <Contact language={language} />;
    case "start": return <Start language={language} sample={sampleIn(language)} />;
    case "login": return <Login language={language} buttons={island("sign-in", <SignIn />)} />;
    case "privacy": case "terms": return <Document kind={page} />;
    case "delete-account": return <DeletePage>{island("delete-account", <DeleteAccount />)}</DeletePage>;
  }
}

// ---------------------------------------------------------------- what search engines and chats read

const url = (page: PageName, language: LanguageCode) => ADDRESS + pathFor(page, language);
const MAKER = { "@type": "Organization", "@id": `${ADDRESS}/#maker`, name: "RezPoint Inc.", url: "https://rezpoint.xyz/", email: CONTACT };

/** Korimal and what it costs, as schema.org says it. */
const app = (language: LanguageCode) => ({
  "@type": "WebApplication", "@id": `${ADDRESS}/#app`, name: "Korimal", alternateName: "코리말", url: url("home", language), inLanguage: language,
  description: t(PAGES.home.description), applicationCategory: "EducationalApplication", operatingSystem: "Any", image: `${ADDRESS}/icon-512.png`, publisher: { "@id": MAKER["@id"] },
  // Free, and each plan by the month and by the year.
  offers: [["Korimal", 0], ...PAID.flatMap((plan) => [[`Korimal ${PLAN_NAMES[plan]}`, PRICES[plan].month.value, "P1M"], [`Korimal ${PLAN_NAMES[plan]}`, PRICES[plan].year.value, "P1Y"]])].map(([name, amount, every]) => {
    const price = { price: String(amount), priceCurrency: "USD" };
    return { "@type": "Offer", name, ...price, url: url("pricing", language), ...(every && { priceSpecification: { "@type": "UnitPriceSpecification", ...price, billingDuration: every } }) };
  }),
});

function facts(page: PageName, language: LanguageCode): object[] {
  const trail = { "@type": "BreadcrumbList", itemListElement: [["home", "Korimal"], [page, t(PAGES[page].title)]].map(([at, name], n) => (
    { "@type": "ListItem", position: n + 1, name, item: url(at as PageName, language) })) };
  switch (page) {
    case "home": return [MAKER, { "@type": "WebSite", name: "Korimal", alternateName: "코리말", url: url("home", language), inLanguage: language, publisher: { "@id": MAKER["@id"] } }, app(language)];
    case "pricing": return [MAKER, app(language), trail];
    case "faq": return [{ "@type": "FAQPage", inLanguage: language, mainEntity: QUESTIONS.map((q) => (
      { "@type": "Question", name: t(q.question), acceptedAnswer: { "@type": "Answer", text: plainAnswer(q, language) } })) }, trail];
    case "sample-guide": return [{ "@type": "LearningResource", name: sampleIn(language).title, description: t(PAGES[page].description), inLanguage: language, url: url(page, language),
      learningResourceType: t("Study Guides"), educationalLevel: t("Beginner"), teaches: sampleIn(language).overview.split("\n"), isAccessibleForFree: true, publisher: MAKER }, trail];
    case "contact": return [{ "@type": "ContactPage", url: url(page, language), inLanguage: language, about: MAKER }, trail];
    default: return [];
  }
}

const quote = (text: string) => text.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

function head(page: PageName | null, language: LanguageCode, early: string, files: Files): string {
  const title = page ? t(PAGES[page].title) : t("There's Nothing Here"), description = page ? t(PAGES[page].description) : "";
  // A document in English is the same page whatever language is around it.
  const english = !!page && !!PAGES[page].english, searched = page ? searchedIn(page) : [], others = english ? [] : searched;
  const meta = (name: string, content: string) => `<meta ${name.includes(":") && !name.startsWith("twitter") ? "property" : "name"}="${name}" content="${quote(content)}" />`;
  const lines = [`<title>${quote(title)}</title>`];
  if (page) {
    const address = url(page, english ? "en" : language);
    lines.push(meta("description", description), `<link rel="canonical" href="${address}" />`,
      ...others.map((code) => `<link rel="alternate" hreflang="${code}" href="${url(page, code)}" />`),
      ...(others.length ? [`<link rel="alternate" hreflang="x-default" href="${url(page, "en")}" />`] : []),
      meta("og:type", "website"), meta("og:site_name", "Korimal"), meta("og:title", title), meta("og:description", description), meta("og:url", address),
      meta("og:image", `${ADDRESS}/pictures/${`./sample/${language}.json` in samples ? language : "en"}/card.jpg`), meta("og:image:width", "1200"), meta("og:image:height", "630"),
      meta("twitter:card", "summary_large_image"));
    const said = facts(page, language);
    if (said.length) lines.push(`<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": said }).replace(/</g, "\\u003c")}</script>`);
  }
  if (!english && !searched.includes(language)) lines.push(meta("robots", "noindex"));
  // On an address without a language: where the page is in the others.
  const paths = page && language === "en" ? Object.fromEntries(languagesOf(page).filter((code) => code !== "en").map((code) => [code, pathFor(page, code)])) : null;
  // One page becomes the next (styles.css). The browser looks for this as the page begins, which can be before the stylesheet is there.
  lines.push("<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>");
  lines.push(`<script${page ? ` data-page="${page}"` : ""}${paths ? ` data-paths="${quote(JSON.stringify(paths))}"` : ""}>${early}</script>`);
  const part = page && ISLANDS[page];
  if (part) lines.push(...(files[part] ?? []).map((file) => `<link rel="modulepreload" crossorigin href="/${file}" />`));
  return lines.join("\n    ");
}

// ---------------------------------------------------------------- the files

/** `template` is index.html as the build left it; `early`, the script that runs first (early.ts). */
export function drawPage(place: { page: PageName | null; language: LanguageCode }, template: string, early: string, files: Files = {}): string {
  const { page, language } = place;
  show(language);
  const body = renderToStaticMarkup(<div id="site"><Frame place={place}>{page ? content(page, language) : <NotFound />}</Frame></div>);
  return template.replace('<html lang="en">', () => `<html lang="${language}">`).replace("<!--head-->", () => head(page, language, early, files)).replace("<!--page-->", () => body);
}

export const drawAt = (path: string, template: string, early: string) => { const place = pageAt(path); return place && drawPage(place, template, early); };

/** Every page of the site and its sitemap: file names and what's in them. */
export function drawSite(template: string, early: string, files: Files): Record<string, string> {
  const pages: Record<string, string> = { "404.html": drawPage({ page: null, language: "en" }, template, early) };
  for (const page of PAGE_NAMES) for (const language of languagesOf(page)) {
    pages[`${pathFor(page, language)}/index.html`.replace(/^\/+/, "")] = drawPage({ page, language }, template, early, files);
  }
  const places = PAGE_NAMES.flatMap((page) => (PAGES[page].english ? ["en" as const] : searchedIn(page)).map((language) => [
    "  <url>", `    <loc>${url(page, language)}</loc>`,
    ...(PAGES[page].english ? [] : searchedIn(page).map((code) => `    <xhtml:link rel="alternate" hreflang="${code}" href="${url(page, code)}" />`)), "  </url>"].join("\n")));
  pages["sitemap.xml"] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${places.join("\n")}\n</urlset>\n`;
  return pages;
}
