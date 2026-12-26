import { Icon } from "../components/Icon";
import { FREE_GUIDE_DAYS, FREE_GUIDES, FREE_WORDS } from "../core/plan";
import { TRIAL_DAYS, yearlySaving } from "../core/subscription";
import { msg, t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { PER, PRICES } from "../lib/subscription";
import { BENEFITS } from "../lib/upgrade";
import { Question, QUESTIONS } from "./Faq";
import { pathFor } from "./pages";

// /pricing: the two plans, what's in each, and what people ask about paying. The numbers are the app's own.

const FREE_LINES = [msg("{guides} study guides at a time, up to {days} days each"), msg("{words} words of your own in My Words"), msg("Word of the day, and flashcards with 1,000 built-in words"),
  msg("Practice, notes, Translate and stats"), msg("Duels and challenges with friends")];

/** The two plans side by side, on the home page (under a title of their own) and here, where their names come right after the page's. */
export function Plans({ language, name: Name = "h3" }: { language: LanguageCode; name?: "h2" | "h3" }) {
  const numbers = { guides: FREE_GUIDES, days: FREE_GUIDE_DAYS, words: FREE_WORDS };
  const lines = (list: readonly string[]) => (
    <ul className="plan-lines">
      {list.map((line) => <li key={line}><Icon name="checkCircle" size={20} className="good" /> <span>{t(line, numbers)}</span></li>)}
    </ul>
  );
  const { month, year } = PRICES.pro;
  return (
    <div className="site-plans">
      <div className="glass card">
        <Name>{t("Free|the plan")}</Name>
        <p className="plan-price"><strong>$0</strong></p>
        <p className="muted">{t("For as long as you like.")}</p>
        {lines(FREE_LINES)}
        <a className="button large when-out" href={pathFor("login", language)}>{t("Start Free")}</a>
        <a className="button large when-in" href="/">{t("Open Korimal")}</a>
      </div>
      <div className="glass card">
        <Name>Korimal Pro</Name>
        <p className="plan-price"><strong>{month.amount}</strong> / {t(PER.month.long)}</p>
        <p className="muted">{t("Or {price} a year: {saving}.", { price: year.amount, saving: yearlySaving(month.value, year.value) ?? "" })}</p>
        <p className="plan-all">{t("Everything in Free, and:")}</p>
        {lines(BENEFITS.pro)}
        <a className="button prominent large" href={`${pathFor("login", language)}?plan=pro`}><Icon name="bolt" size={18} /> {t("Try Pro Free for {n} Days", { n: TRIAL_DAYS })}</a>
      </div>
    </div>
  );
}

const YES = true, NO = false;
/** What each plan has: a text, a number, or whether it's there at all. */
type Has = string | number | boolean;
const TABLE: [string, Has, Has][] = [
  [msg("Study guides at a time"), FREE_GUIDES, msg("Unlimited")],
  [msg("Days in one guide"), msg("Up to {days}"), msg("As many as you need")],
  [msg("Notes in each day"), msg("Up to 400 words"), msg("Up to 2,000 words")],
  [msg("Words in My Words"), FREE_WORDS, msg("Unlimited")],
  [msg("Built-in words"), msg("1,000"), msg("1,000")],
  [msg("Word of the day, flashcards, Practice and stats"), YES, YES],
  [msg("Your own notes and Translate"), YES, YES],
  [msg("Duels and challenges with friends"), YES, YES],
  [msg("Your own photo as your picture"), NO, YES],
  [msg("Studying offline in the apps"), NO, YES],
];

export function Pricing({ language }: { language: LanguageCode }) {
  const cell = (value: Has) => value === YES ? <><Icon name="check" size={20} className="good" /><span className="sr-only">{t("Yes")}</span></>
    : value === NO ? <><span aria-hidden="true">–</span><span className="sr-only">{t("No")}</span></> : typeof value === "string" ? t(value, { days: FREE_GUIDE_DAYS }) : value;
  return (
    <>
      <header className="site-head">
        <h1>{t("Free to Start, Pro for More")}</h1>
        <p className="lead">{t("Study with the free plan for as long as you like. Pro is for longer guides, more of them, and every word you meet.")}</p>
      </header>
      <Plans language={language} name="h2" />
      <section className="site-section">
        <h2>{t("Compare the Plans")}</h2>
        <div className="glass card plan-table">
          <table>
            <thead><tr><td /><th scope="col">{t("Free|the plan")}</th><th scope="col">{t("Pro")}</th></tr></thead>
            <tbody>
              {TABLE.map(([what, free, pro]) => <tr key={what}><th scope="row">{t(what)}</th><td>{cell(free)}</td><td>{cell(pro)}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <section className="site-section">
        <h2>{t("About Paying")}</h2>
        <div className="glass card questions">
          {(["trial", "cancel", "ends", "refund"] as const).map((id) => <Question key={id} language={language} question={QUESTIONS.find((q) => q.id === id)!} />)}
        </div>
        <p className="small muted center">{t("Prices are in US dollars. Stripe takes the payment, so Korimal never sees your card.")}</p>
      </section>
      <section className="glass card site-end">
        <h2>{t("See What a Guide Looks Like First")}</h2>
        <p className="lead">{t("The sample guide is a whole week, and you don't need an account.")}</p>
        <a className="button large" href={pathFor("sample-guide", language)}>{t("Open the Sample Guide")}</a>
      </section>
    </>
  );
}
