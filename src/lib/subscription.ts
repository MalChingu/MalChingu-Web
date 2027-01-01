// Korimal Pro and Max on the web: Stripe's prices. Checkout and the customer portal are Stripe's own pages, opened through
// the billing edge function (supabase/functions/billing in the iPhone/iPad repository). The shared rules (the line under
// the plan, the checkout words) are in core/subscription, the same as the iPhone/iPad app.

import { paidPlan, type Interval, type PaidPlan, type Subscription } from "../core/subscription";
import { msg, t } from "../core/text";

export * from "../core/subscription";

/** The same as the Stripe prices (lookup keys korimal_pro_monthly, korimal_pro_yearly, korimal_max_monthly and
 *  korimal_max_yearly). */
export const PRICES: Record<PaidPlan, Record<Interval, { amount: string; value: number }>> = {
  pro: { month: { amount: "$5.99", value: 5.99 }, year: { amount: "$59.99", value: 59.99 } },
  max: { month: { amount: "$9.99", value: 9.99 }, year: { amount: "$99.99", value: 99.99 } },
};
/** After the price: "/month", or "/mo" with both prices on one line. */
export const PER: Record<Interval, { long: string; short: string }> = {
  month: { long: msg("month|price per"), short: msg("mo|price per") },
  year: { long: msg("year|price per"), short: msg("yr|price per") },
};

/** What a website subscription costs each period ("$5.99/month"). Null for one from a phone's store, which charges in each
 *  country's own currency, and for a plan given by hand. */
export const subscriptionPrice = (sub: Subscription): string | null =>
  sub.source === "stripe" && sub.interval ? `${PRICES[paidPlan(sub)][sub.interval].amount}/${t(PER[sub.interval].long)}` : null;
