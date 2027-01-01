// Korimal Pro's and Max's subscription: what my_plan() says about it, the line under the plan in Profile, and the checkout
// words. Shared with the iPhone/iPad (Shared/Subscription.swift) and Android (core/Subscription.kt) apps, checked by
// subscription.cases.json. A subscription comes from Stripe (the website), Apple (the iPhone and iPad app) or Google Play (the
// Android app); prices are passed in as text ("$4.99/month"), because the phones' stores show each country its own.

import { msg, sentences, t, textLanguage, textLocale, tn } from "./text";

export type Interval = "month" | "year";

/** The plans people pay for. Max is Pro and learning several languages. */
export type PaidPlan = "pro" | "max";
/** What they're called, the same in every language. */
export const PLAN_NAMES: Record<PaidPlan, string> = { pro: "Pro", max: "Max" };

export const TRIAL_DAYS = 7;

/** The subscription, as my_plan() returns it. */
export interface Subscription {
  /** "stripe" (the website), "apple" (the App Store), "google" (Google Play), "manual" (Pro given by hand), or null. */
  source: string | null;
  /** trialing, active, past_due, canceled, ... */
  status: string | null;
  interval: Interval | null;
  /** When it renews, or ends if cancelled (ISO). */
  renewsAt: string | null;
  trialEnd: string | null;
  cancelAtPeriodEnd: boolean;
  /** A free account that hasn't had its trial on the website yet. */
  trialAvailable: boolean;
  /** It's for Korimal Max, or was, once it has ended. Left out for Pro. */
  max?: boolean;
}

export const NO_SUBSCRIPTION: Subscription = {
  source: null, status: null, interval: null, renewsAt: null, trialEnd: null, cancelAtPeriodEnd: false, trialAvailable: true,
};

const string = (v: unknown) => (typeof v === "string" && v ? v : null);

export function readSubscription(raw: unknown): Subscription {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    source: string(r.source),
    status: string(r.status),
    interval: r.interval === "month" || r.interval === "year" ? r.interval : null,
    renewsAt: string(r.renews_at),
    trialEnd: string(r.trial_end),
    cancelAtPeriodEnd: r.cancel_at_period_end === true,
    trialAvailable: r.trial_available !== false,
    ...(r.max === true && { max: true }),
  };
}

/** The plan a subscription is for, or was. */
export const paidPlan = (sub: Subscription | null): PaidPlan => (sub?.max ? "max" : "pro");
const planName = (sub: Subscription) => PLAN_NAMES[paidPlan(sub)];

/** "Dec 4", in the device's own time zone and the learner's language. */
export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString(textLanguage() === "en" ? "en-US" : textLocale(), { month: "short", day: "numeric" });

/** The statuses of a subscription that is over (cancelled to the end, or never paid). */
const ENDED = new Set(["canceled", "unpaid", "incomplete_expired"]);
/** Where subscriptions are bought. A plan given by hand isn't one. */
const SOLD = new Set(["stripe", "apple", "google"]);
const isBought = (sub: Subscription) => SOLD.has(sub.source ?? "");

/** The line under the plan in Profile and in Settings: the trial, renewal or end date, a failed payment, or when it ended.
 *  `price` is what it costs each period ("$4.99/month"), or null when it isn't known. Null for a plan given by hand. */
export function subscriptionLine(sub: Subscription, price: string | null): string | null {
  if (!isBought(sub)) return null;
  if (subscriptionEnded(sub)) return sub.renewsAt ? t("Ended {date}.", { date: shortDate(sub.renewsAt) }) : t("Your subscription has ended.");
  if (sub.status === "past_due") {
    return sub.source === "apple"
      ? t("Your last payment didn't go through. Update your payment method in your Apple Account settings.")
      : sub.source === "google" ? t("Your last payment didn't go through. Update your payment method in Google Play.")
      : t("Your last payment didn't go through. Update your card in Manage Subscription.");
  }
  if (sub.status === "trialing" && sub.trialEnd) {
    const end = shortDate(sub.trialEnd);
    if (sub.cancelAtPeriodEnd) return t("Free trial, ends {date}. It won't renew.", { date: end });
    return price ? t("Free trial until {date}, then {price}.", { date: end, price }) : t("Free trial until {date}.", { date: end });
  }
  if (sub.renewsAt) {
    const date = shortDate(sub.renewsAt);
    if (sub.cancelAtPeriodEnd) return t("Ends {date}. It won't renew.", { date });
    return price ? t("{price}, renews {date}.", { price, date }) : t("Renews {date}.", { date });
  }
  return null;
}

/** The checkout button: Start Free Trial while the trial is there, otherwise Upgrade to Pro (or Max). */
export const checkoutLabel = (trial: boolean, plan: PaidPlan = "pro") =>
  (trial ? t("Start Free Trial") : t("Upgrade to {plan}", { plan: PLAN_NAMES[plan] }));

/** Checkout's terms, around the price: above it, the free trial ("Free for 7 days, then"), or nothing once the trial
 *  has been used. */
export const checkoutLead = (trial: boolean): string | null => (trial ? t("Free for {n} days, then", { n: TRIAL_DAYS }) : null);

/** Checkout's terms, under the price: that it can be cancelled, and without a trial that it renews. */
export const checkoutNote = (trial: boolean) => (trial ? t("Cancel anytime.") : t("Renews automatically. Cancel anytime."));

/** What paying yearly saves, in months ("2 months free": $49.99 a year against $4.99 a month), or null when it saves
 *  less than about a month. */
export function yearlySaving(monthly: number, yearly: number): string | null {
  if (!(monthly > 0) || !(yearly > 0)) return null;
  const months = Math.round(12 - yearly / monthly);
  return months >= 1 ? tn(months, "{n} month free", "{n} months free") : null;
}

/** A subscription that's running: bought on the website or in a phone's store, and not ended. */
export const hasSubscription = (sub: Subscription | null): sub is Subscription => !!sub && isBought(sub) && !ENDED.has(sub.status ?? "");

/** A subscription (or free trial) that has ended: Settings still shows it, with Resume (which starts a new one). */
export const subscriptionEnded = (sub: Subscription | null): boolean => !!sub && isBought(sub) && ENDED.has(sub.status ?? "");

/** Cancel Subscription's confirmation: when the plan ends, that nothing more is charged, and on Max what happens to the other languages. */
export const cancelMessage = (sub: Subscription): string =>
  sentences(endMessage(sub), paidPlan(sub) === "max" && t("Your other languages are put away then, not deleted, and come back with Max."));

function endMessage(sub: Subscription): string {
  if (sub.status === "trialing" && sub.trialEnd) return t("Your free trial ends {date} and you won't be charged.", { date: shortDate(sub.trialEnd) });
  if (sub.renewsAt) {
    return t("You keep {plan} until {date}, then your account goes back to free. You won't be charged again.",
      { plan: planName(sub), date: shortDate(sub.renewsAt) });
  }
  return t("Your subscription ends and you won't be charged again.");
}

/** Delete Account: what happens to the subscription. One from the website or Google Play is cancelled with the account; an App
 *  Store one isn't (only the person can cancel it, in Apple's settings), so it says so while it's still set to renew. */
export function deleteNotice(sub: Subscription | null): string | null {
  if (!hasSubscription(sub)) return null;
  if (sub.source !== "apple") {
    return t("Your Korimal {plan} subscription is cancelled straight away, and you won't be charged again.", { plan: planName(sub) });
  }
  return sub.cancelAtPeriodEnd
    ? null
    : t("Deleting your account doesn't cancel your App Store subscription or free trial. Apple keeps billing until you cancel it.");
}

/** Welcome to Korimal Pro (or Max), once the plan says so: when the free trial ends (and what it costs after), or a thank-you.
 *  `price` is what one period costs, or null when it isn't known. */
export function welcomeMessage(sub: Subscription, price: string | null): string {
  if (sub.status === "trialing" && sub.trialEnd) {
    const date = shortDate(sub.trialEnd);
    return price ? t("Your {n}-day free trial has started. It ends {date}, then {price}.", { n: TRIAL_DAYS, date, price })
      : t("Your {n}-day free trial has started. It ends {date}.", { n: TRIAL_DAYS, date });
  }
  return t("You're on Korimal {plan}. Thank you!", { plan: planName(sub) });
}

/** Where an App Store subscription is managed or cancelled (shown on the web and Android; Apple devices have a Manage
 *  button instead). */
export const APPLE_CANCEL_STEPS = msg("Manage through Apple Account");
/** The same for a Google Play one (shown on the web and the iPhone; the Android app has a Manage button instead). */
export const GOOGLE_CANCEL_STEPS = msg("Manage through Google Play");
