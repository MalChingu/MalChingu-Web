import type { CSSProperties } from "react";
import { Icon } from "../components/Icon";
import { FREE_GUIDE_DAYS, FREE_GUIDES, FREE_WORDS } from "../core/plan";
import { PLAN_NAMES, TRIAL_DAYS, yearlySaving, type PaidPlan } from "../core/subscription";
import { msg, t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { LEARNING, type LanguageCode } from "../lib/languages";
import { PER, PRICES } from "../lib/subscription";
import { ADDS } from "../lib/upgrade";
import { Question, QUESTIONS } from "./Faq";
import { Letters } from "./Letters";
import { pathFor } from "./pages";

// /pricing: the plans, what's in each, and what people ask about paying. The numbers are the app's own.

const FREE_LINES = [msg("{guides} study guides at a time, up to {days} days each"), msg("{words} words of your own in My Words"), msg("Word of the day, and flashcards with 1,000 built-in words"),
  msg("Practice, notes, Translate and stats"), msg("Duels and challenges with friends")];

/** The plans to pay for, once they're on sale. */
export const PAID: readonly PaidPlan[] = MAX_ON_SALE ? ["pro", "max"] : ["pro"];
/** The one that stands out. */
const POPULAR: PaidPlan = "pro";
const BEFORE: Record<PaidPlan, string> = { pro: msg("Everything in Free, and:"), max: msg("Everything in Pro, and:") };
export const FOR_MAX = msg("Max is for learning several languages.");

/** The plans side by side and what their prices are in, on the home page (under a title of their own) and here, where their names come right after the page's. */
export function Plans({ language, name: Name = "h3" }: { language: LanguageCode; name?: "h2" | "h3" }) {
  const numbers = { guides: FREE_GUIDES, days: FREE_GUIDE_DAYS, words: FREE_WORDS };
  const lines = (list: readonly string[]) => (
    <ul className="plan-lines">
      {list.map((line, n) => <li key={line} style={{ "--n": n } as CSSProperties}><Icon name="checkCircle" size={20} className="good" drawn /> <span>{t(line, numbers)}</span></li>)}
    </ul>
  );
  return (
    <div className="plans-priced">
      <div className="site-plans" data-plans={PAID.length + 1}>
        <div className="glass card plan" data-moves>
          <Name>{t("Free|the plan")}</Name>
          <p className="plan-price"><strong><Letters text="$0" /></strong></p>
          {lines(FREE_LINES)}
          <a className="button large when-out" href={pathFor("login", language)}>{t("Start Free")}</a>
          <a className="button large when-in" href="/">{t("Open Korimal")}</a>
        </div>
        {PAID.map((plan) => {
          const { month, year } = PRICES[plan], name = PLAN_NAMES[plan];
          return (
            <div key={plan} className={`glass card plan ${plan === POPULAR ? "popular" : ""}`} data-moves>
              {plan === POPULAR && <span className="popular-badge"><Icon name="star" size={15} strokeWidth={2.4} /> {t("Most Popular")}</span>}
              <Name>Korimal {name}</Name>
              <p className="plan-price"><strong><Letters text={month.amount} /></strong> / {t(PER.month.long)}</p>
              <p className="muted">{t("Or {price} a year: {saving}.", { price: year.amount, saving: yearlySaving(month.value, year.value) ?? "" })}</p>
              <p className="plan-all">{t(BEFORE[plan])}</p>
              {lines(ADDS[plan])}
              <a className={`button large ${plan === "pro" ? "prominent" : ""}`} href={`${pathFor("login", language)}?plan=${plan}`}><Icon name="bolt" size={18} /> {t("Try {plan} Free for {n} Days", { plan: name, n: TRIAL_DAYS })}</a>
            </div>
          );
        })}
      </div>
      <p className="small muted center">{t("All prices in USD")}</p>
    </div>
  );
}

const YES = true, NO = false;
/** What each plan has: a text, a number, or whether it's there at all. */
type Has = string | number | boolean;
/** Free, Pro, and Max where it has more than Pro. */
const TABLE: [string, Has, Has, Has?][] = [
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
  ...(MAX_ON_SALE ? [
    // Every language there is but one's own.
    [msg("Languages to learn"), 1, 1, LEARNING.length - 1],
    [msg("Changing the language"), msg("Once a month"), msg("Once a month"), msg("Any time")],
    [msg("My Words in every language"), NO, NO, YES],
  ] satisfies [string, Has, Has, Has][] : []),
];

export function Pricing({ language }: { language: LanguageCode }) {
  const cell = (value: Has) => value === YES ? <><Icon name="check" size={22} strokeWidth={3} className="good" drawn /><span className="sr-only">{t("Yes")}</span></>
    : value === NO ? <><span aria-hidden="true">–</span><span className="sr-only">{t("No")}</span></> : typeof value === "string" ? t(value, { days: FREE_GUIDE_DAYS }) : value;
  return (
    <>
      <header className="site-head">
        <h1>{t("Free to Start, Pro for More")}</h1>
        {/* A plan on each line. */}
        <p className="lead lines">{[t("Study with the free plan for as long as you like."), t("Pro is for longer guides, more of them, and every word you meet."), MAX_ON_SALE && t(FOR_MAX)]
          .filter((line) => !!line).map((line) => <span key={line as string}>{line} </span>)}</p>
      </header>
      <Plans language={language} name="h2" />
      <section className="site-section">
        <h2>{t("Compare the Plans")}</h2>
        {/* On a phone each row is what it's about and its values under that (styles.css), so the roles say it's a table still. */}
        <div className="glass card plan-table" data-plans={PAID.length + 1}>
          <table role="table">
            <thead role="rowgroup"><tr role="row"><td role="cell" /><th role="columnheader" scope="col">{t("Free|the plan")}</th>{PAID.map((plan) => <th key={plan} role="columnheader" scope="col">{PLAN_NAMES[plan]}</th>)}</tr></thead>
            <tbody role="rowgroup">
              {TABLE.map(([what, free, pro, max = pro]) => (
                <tr key={what} role="row" data-moves>
                  <th role="rowheader" scope="row">{t(what)}</th>
                  <td role="cell">{cell(free)}</td>
                  {PAID.map((plan) => <td key={plan} role="cell">{cell(plan === "pro" ? pro : max)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <section className="site-section">
        <h2>{t("About Paying")}</h2>
        <div className="glass card questions" data-moves>
          {(["trial", "cancel", "ends", "refund"] as const).map((id) => <Question key={id} language={language} question={QUESTIONS.find((q) => q.id === id)!} />)}
        </div>
      </section>
      <section className="glass card site-end" data-moves>
        <h2>{t("See What a Guide Looks Like First")}</h2>
        <a className="button large" href={pathFor("sample-guide", language)}>{t("Open the Sample Guide")}</a>
      </section>
    </>
  );
}
