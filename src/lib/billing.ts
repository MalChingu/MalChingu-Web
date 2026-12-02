// The website's own Stripe screens: checkout embedded in Korimal (Stripe.js) and the Manage sheet (plan, card,
// payments). The billing edge function (supabase/functions/billing in the iPhone/Mac repository) answers with what's
// read here. Web only: Android opens Stripe's pages in a browser tab, and the Apple apps use the App Store.

import { loadStripe, type Stripe } from "@stripe/stripe-js";
import { shortDate, type Interval } from "../core/subscription";

/** What Stripe.js needs to show checkout or the card form inside the page. */
export interface StripeSession { clientSecret: string; publishableKey: string }

export interface Money { amount: number; currency: string }
export interface Card { brand: string; last4: string; expMonth: number; expYear: number }
export interface Payment { id: string; date: string | null; amount: number; currency: string; status: "paid" | "due" | "failed"; receiptURL: string | null }

/** billing/manage: the subscription's plan, both prices, the card that's charged and the payments so far. */
export interface ManageDetails {
  interval: Interval;
  status: string;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  prices: Record<Interval, Money | null>;
  card: Card | null;
  payments: Payment[];
}

const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

function readMoney(raw: unknown): Money | null {
  const r = raw as { amount?: unknown; currency?: unknown } | null;
  return r && typeof r.amount === "number" && text(r.currency) ? { amount: r.amount, currency: r.currency as string } : null;
}

/** billing/manage's reply, or null when it isn't one. */
export function readManage(raw: unknown): ManageDetails | null {
  const r = raw as Record<string, any> | null;   // eslint-disable-line @typescript-eslint/no-explicit-any
  if (!r || (r.interval !== "month" && r.interval !== "year")) return null;
  const card = r.card && text(r.card.last4)
    ? { brand: text(r.card.brand) ?? "card", last4: r.card.last4, expMonth: num(r.card.exp_month), expYear: num(r.card.exp_year) }
    : null;
  const payments: Payment[] = Array.isArray(r.payments) ? r.payments.flatMap((p: Record<string, unknown>) => {
    const id = text(p?.id);
    const currency = text(p?.currency);
    if (!id || !currency) return [];
    const status = p.status === "paid" || p.status === "due" ? p.status : "failed";
    return [{ id, date: text(p.date), amount: num(p.amount), currency, status, receiptURL: text(p.receipt_url) }];
  }) : [];
  return {
    interval: r.interval,
    status: text(r.status) ?? "active",
    trialEnd: text(r.trial_end),
    currentPeriodEnd: text(r.current_period_end),
    cancelAtPeriodEnd: r.cancel_at_period_end === true,
    prices: { month: readMoney(r.prices?.month), year: readMoney(r.prices?.year) },
    card,
    payments,
  };
}

/** A client secret and publishable key from billing/checkout or billing/card, or null (no key set: Stripe's pages). */
export function readSession(raw: unknown): StripeSession | null {
  const r = raw as { client_secret?: unknown; publishable_key?: unknown } | null;
  const clientSecret = text(r?.client_secret);
  const publishableKey = text(r?.publishable_key);
  return clientSecret && publishableKey && /^pk_(test|live)_/.test(publishableKey) ? { clientSecret, publishableKey } : null;
}

/** "$49.99", "CA$6.99": Stripe's amounts are in cents. */
export function money(m: Money): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: m.currency.toUpperCase() }).format(m.amount / 100);
  } catch {
    return `${(m.amount / 100).toFixed(2)} ${m.currency.toUpperCase()}`;
  }
}

/** "$49.99/year". */
export const planPrice = (m: Money | null, interval: Interval) => (m ? `${money(m)}/${interval}` : null);

const BRANDS: Record<string, string> = {
  visa: "Visa", mastercard: "Mastercard", amex: "American Express", discover: "Discover", jcb: "JCB",
  diners: "Diners Club", unionpay: "UnionPay", cartes_bancaires: "Cartes Bancaires", interac: "Interac",
};

/** "Visa •••• 4242". */
export const cardName = (c: Card) => `${BRANDS[c.brand] ?? "Card"} •••• ${c.last4}`;
/** "Expires 04/29". */
export const cardExpiry = (c: Card) =>
  c.expMonth && c.expYear ? `Expires ${String(c.expMonth).padStart(2, "0")}/${String(c.expYear % 100).padStart(2, "0")}` : "";

/** What switching to `to` does, shown before Switch. During a trial it only changes what the trial turns into; after
 *  that the new plan starts now, charged less what's left of the old one (Stripe's proration). */
export function switchNote(d: ManageDetails, to: Interval): string {
  const price = planPrice(d.prices[to], to) ?? (to === "year" ? "the yearly price" : "the monthly price");
  if (d.status === "trialing") {
    return d.trialEnd ? `Your free trial carries on, then it's ${price} from ${shortDate(d.trialEnd)}.`
      : `Your free trial carries on, then it's ${price}.`;
  }
  return to === "year"
    ? `Yearly starts today: you pay ${price.replace("/year", "")} now, less what's left of this month.`
    : `Monthly starts today. What's left of your year is kept as credit toward your monthly payments.`;
}

/** "Paid", "Due", "Failed". */
export const paymentStatus = (p: Payment) => (p.status === "paid" ? "Paid" : p.status === "due" ? "Due" : "Failed");

/** One Stripe.js per publishable key (it loads js.stripe.com once). */
const loaded = new Map<string, Promise<Stripe | null>>();
export function stripeFor(publishableKey: string): Promise<Stripe | null> {
  let promise = loaded.get(publishableKey);
  if (!promise) {
    promise = loadStripe(publishableKey).catch(() => null);
    loaded.set(publishableKey, promise);
  }
  return promise;
}
