// Translation for text that isn't in the learner's words: first an AI model on Groq (the translate function), which
// also gives the dictionary form and what an ending adds; then the browser's own translator (Chrome and Edge on a
// computer, on-device) when Groq can't be used. Other browsers without it then show only what the app knows itself.

import { learnedCode } from "../core/learned";
import { tn } from "../core/text";
import { currentLanguage, LANGUAGES } from "./language";
import { account } from "./account";
import { supabase } from "./supabase";

/** The language they learn ("ko" stands for it, whichever it is, as in saved_translations) or their own ("en"). */
type Language = "ko" | "en";
type Availability = "unavailable" | "downloadable" | "downloading" | "available";
interface BrowserTranslator { translate(text: string): Promise<string> }
interface Pair { sourceLanguage: string; targetLanguage: string }
interface TranslatorAPI {
  availability(options: Pair): Promise<Availability>;
  create(options: Pair): Promise<BrowserTranslator>;
}
const nameOf = (language: Language) => (language === "ko" ? LANGUAGES.find((l) => l.code === learnedCode())! : currentLanguage()).translator;
const pair = (from: Language, to: Language): Pair => ({ sourceLanguage: nameOf(from), targetLanguage: nameOf(to) });

const api = (): TranslatorAPI | undefined => (globalThis as { Translator?: TranslatorAPI }).Translator;

/** Whether this browser can translate between the two languages at all (it may still need to download). */
export async function canTranslate(from: Language, to: Language): Promise<boolean> {
  const T = api();
  if (!T) return false;
  try {
    return await within(5_000, T.availability(pair(from, to))) !== "unavailable";
  } catch {
    return false;
  }
}

/** Gives up after `ms`, so a translator that never answers doesn't leave a spinner forever. */
function within<T>(ms: number, promise: Promise<T>): Promise<T> {
  return Promise.race([promise, new Promise<T>((_, reject) => setTimeout(() => reject(new Error("timed out")), ms))]);
}

const translators = new Map<string, Promise<BrowserTranslator>>();

/** Translates, or null when the browser can't. Call it from a click: the first use may download the
 *  language model, which Chrome only allows after the person does something. */
export async function translate(text: string, from: Language, to: Language): Promise<string | null> {
  const T = api();
  if (!T) return null;
  const languages = pair(from, to);
  const key = `${languages.sourceLanguage}>${languages.targetLanguage}`;
  if (!translators.has(key)) {
    translators.set(key, (async () => {
      if (await T.availability(languages) === "unavailable") throw new Error("unavailable");
      return T.create(languages);
    })());
  }
  try {
    // The first use can download the language model, so allow a while.
    return await within(60_000, (async () => (await translators.get(key)!).translate(text))());
  } catch {
    translators.delete(key);
    return null;
  }
}

/** An AI translation: the translation, plus, when useful, the text in the language they learn (`korean`, for text in their own, including
 *  romanized Korean like "haetgo"), the dictionary form with its meaning, a one-line note on what a particle or ending adds, and how a
 *  Japanese or Chinese text is read. */
export type AITranslation = {
  translation: string;
  korean: string | null;
  dictionaryForm: string | null;
  dictionaryMeaning: string | null;
  note: string | null;
  reading: string | null;
};

/** What came of asking the AI: its translation, or null when it can't be had (signed out, offline, no key). `hoursLeft` is
 *  set when this account has used up today's AI translations: how long until it gets more. */
export type AIAnswer = { ai: AITranslation | null; hoursLeft: number | null };
const NOTHING: AIAnswer = { ai: null, hoursLeft: null };

const asked = new Map<string, Promise<AIAnswer>>();

/** Asks the AI. Without a translation, callers use the browser's translator. `context` is the sentence a word is in, so
 *  it's translated as used there. Gives up after 10 seconds; translations are kept for the session. */
export function translateAI(text: string, from: Language, context = ""): Promise<AIAnswer> {
  if (!account.exists) return Promise.resolve(NOTHING);
  const language = currentLanguage().code, learning = learnedCode();
  const key = `${learning}|${language}|${from}|${text}|${context}`;
  const known = asked.get(key);
  if (known) return known;
  const answer = (async (): Promise<AIAnswer> => {
    try {
      const body: Record<string, string> = { text, from, language, ...(learning !== "ko" && { learning }) };
      if (context && context !== text) body.context = context;
      const request = supabase.functions.invoke("translate", { body });
      const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 10_000));
      const reply = await Promise.race([request, timeout]);
      if (!reply) return NOTHING;
      if (!reply.error) return { ai: readAI(reply.data), hoursLeft: null };
      return { ai: null, hoursLeft: readLimit(await (reply.error as { context?: Response }).context?.json()) };
    } catch {
      return NOTHING;
    }
  })();
  asked.set(key, answer);
  void answer.then(({ ai }) => { if (!ai) asked.delete(key); });
  return answer;
}

/** A word's translation in a popup: from the AI, else the browser's translator. */
export type FormTranslation = { translation: string; ai: AITranslation | null };
const kept = new Map<string, FormTranslation>();
const keptAs = (form: string, context = "") => `${learnedCode()}|${currentLanguage().code}|${form}|${context}`;

/** Translates a word tapped in the notes, as it's used in its line. Null when it can't be: `hoursLeft` says when today's are used up. */
export async function translateForm(form: string, context: string): Promise<{ found: FormTranslation | null; hoursLeft: number | null }> {
  const places = [keptAs(form, context), keptAs(form)], { ai, hoursLeft } = await translateAI(form, "ko", context);
  const translation = ai?.translation ?? await translate(form, "ko", "en");
  const found = translation ? { translation, ai } : null;
  if (found) for (const place of places) kept.set(place, found);
  return { found, hoursLeft };
}
/** What a word's popup found out earlier in this session, best in the same line: it still has it when it's opened again. */
export const keptTranslation = (form: string, context: string): FormTranslation | null => kept.get(keptAs(form, context)) ?? kept.get(keptAs(form)) ?? null;

/** The function's reply, or null if it isn't one. */
export function readAI(data: unknown): AITranslation | null {
  if (!data || typeof data !== "object") return null;
  const r = data as Record<string, unknown>;
  const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
  const translation = text(r.translation);
  if (!translation) return null;
  return {
    translation, korean: text(r.korean), dictionaryForm: text(r.dictionaryForm),
    dictionaryMeaning: text(r.dictionaryForm) ? text(r.dictionaryMeaning) : null, note: text(r.note), reading: text(r.reading),
  };
}

/** The hours in the function's refusal once an account has used up today's translations; null for any other refusal. */
export function readLimit(data: unknown): number | null {
  const { error, hoursLeft } = (data ?? {}) as { error?: unknown; hoursLeft?: unknown };
  return error === "limit" && typeof hoursLeft === "number" && hoursLeft >= 1 ? Math.ceil(hoursLeft) : null;
}

/** Why there's no translation, once an account has used up today's and the browser can't translate either. */
export const usedUp = (hoursLeft: number) => tn(hoursLeft,
  "You've used up today's AI translations. You'll get more in {n} hour.",
  "You've used up today's AI translations. You'll get more in {n} hours.");
