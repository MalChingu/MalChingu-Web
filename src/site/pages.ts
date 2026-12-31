import { msg } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { firstToLearn, LANGUAGES, type LanguageCode } from "../lib/languages";
import addresses from "./addresses.json";
import { SAMPLE_LANGUAGES } from "./sample/guide";

// korimal.com's public pages: the address of each one in each language, and what a search engine shows of it. The build makes a real
// page of every one (tools/pages.mjs), so they show before any script runs and can be found by searching.
//
// English is at /pricing, Italian at /it/pricing. The app itself is at /, for someone who's signed in (site/early.ts).

export const ADDRESS = "https://www.korimal.com";

export type PageName = "home" | "sample-guide" | "pricing" | "faq" | "contact" | "start" | "login" | "privacy" | "terms" | "delete-account";

interface PageInfo {
  /** The tab's title and a search result's, up to about 60 letters in English, and the lines under it, up to about 160. */
  title: string;
  description: string;
  /** The Privacy Policy and the Terms: in English for everyone, in a page of the reader's language that says so. */
  english?: boolean;
  /** In every language, Korean too: someone who can't be shown the other pages still needs this one. */
  everyone?: boolean;
  /** Not for searching: it says what the home page says. */
  unlisted?: boolean;
}

export const PAGES: Record<PageName, PageInfo> = {
  home: {
    title: msg("Korimal: Turn Your Korean Tutor's Notes Into a Study Plan"),
    description: msg("Give Claude or ChatGPT the notes from your Korean lesson and get a study guide for each day, with the grammar explained, practice and flashcards. Free to start."),
  },
  "sample-guide": {
    title: msg("A Sample Korean Study Guide: Talking About Your Weekend"),
    description: msg("Open a week of Korean made from one lesson's notes: 에 and 에서, the past tense, practice with answers and flashcards. You don't need an account."),
  },
  pricing: MAX_ON_SALE ? {
    title: msg("Korimal Pricing: Free, Pro at $5.99 or Max at $9.99 a Month"),
    description: msg("Free holds 2 study guides and 50 of your own words. Pro takes the limits off for $5.99 a month, and Max adds more languages for $9.99. The first 7 days are free."),
  } : {
    title: msg("Korimal Pricing: Free, or Pro for $5.99 a Month"),
    description: msg("Free holds 2 study guides and 50 of your own words. Pro takes the limits off for $5.99 a month or $59.99 a year, with a 7-day free trial."),
  },
  faq: {
    title: msg("Questions About Korimal: Guides, Plans and Your Data"),
    description: msg("How Korimal makes a Korean study guide from your notes, whether you need a tutor, which AI it works with, what Pro costs and how to cancel."),
  },
  contact: {
    title: msg("Contact Korimal"),
    description: msg("Write to Korimal about your account, a payment, an idea or something that isn't working."),
  },
  // Where links in posts, ads and emails lead.
  start: {
    title: msg("Korimal: Your Korean Lesson, Turned Into a Week of Study"),
    description: msg("Give Claude or ChatGPT the notes from your Korean lesson and get a plan for each day, with practice that checks you and flashcards. Free to start."),
    unlisted: true,
  },
  login: {
    title: msg("Sign In to Korimal"),
    description: msg("Sign in to Korimal with Apple or Google. If you're new, that makes your free account."),
    everyone: true,
  },
  privacy: {
    title: msg("Korimal Privacy Policy"),
    description: msg("What Korimal stores about you, why, who receives it, and how to delete it."),
    english: true, everyone: true,
  },
  terms: {
    title: msg("Korimal Terms of Service"),
    description: msg("The agreement between you and RezPoint Inc. for using Korimal, with what a subscription costs and how it ends."),
    english: true, everyone: true,
  },
  "delete-account": {
    title: msg("Delete Your Korimal Account"),
    description: msg("How to delete your Korimal account and everything in it, in the app or here on the web."),
    everyone: true,
  },
};
export const PAGE_NAMES = Object.keys(PAGES) as PageName[];

/** The part of an address that says the language. */
const PREFIX: Record<LanguageCode, string> = addresses;

/** The languages a page is in. One that leaves its speaker nothing to learn yet (Korean) has only the pages that everyone needs. */
export const languagesOf = (page: PageName): LanguageCode[] =>
  LANGUAGES.map((l) => l.code).filter((code) => PAGES[page].everyone || (SAMPLE_LANGUAGES.includes(code) && !!firstToLearn(code)));

/** The ones for search engines. */
export const searchedIn = (page: PageName): LanguageCode[] => (PAGES[page].unlisted ? [] : languagesOf(page).filter((code) => firstToLearn(code)));

/** A page's address in a language; the English one where it isn't in that language. */
export function pathFor(page: PageName, language: LanguageCode): string {
  const parts = [languagesOf(page).includes(language) ? PREFIX[language] : "", page === "home" ? "" : page];
  return `/${parts.filter(Boolean).join("/")}`;
}

/** Where picking a language on a page goes: the page in that language, or its sign-in page where there's none. */
export const pathInstead = (page: PageName | null, language: LanguageCode): string =>
  pathFor(languagesOf(page ?? "home").includes(language) ? page ?? "home" : "login", language);

/** The page and language at an address, or null. */
export function pageAt(path: string): { page: PageName; language: LanguageCode } | null {
  const plain = path.replace(/\/+$/, "") || "/";
  for (const page of PAGE_NAMES) for (const language of languagesOf(page)) if (pathFor(page, language) === plain) return { page, language };
  return null;
}
