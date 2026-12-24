// Korimal Pro on the web: Stripe's prices. Checkout and the customer portal are Stripe's own pages, opened through the
// billing edge function (supabase/functions/billing in the iPhone/iPad repository). The shared rules (the line under
// Pro, the checkout words) are in core/subscription, the same as the iPhone/iPad app.

import type { Interval } from "../core/subscription";
import { msg, t } from "../core/text";

export * from "../core/subscription";

/** The same as the Stripe prices (lookup keys korimal_pro_monthly and korimal_pro_yearly). */
export const PRICES: Record<Interval, { amount: string; value: number; per: string; short: string }> = {
  month: { amount: "$5.99", value: 5.99, per: msg("month|price per"), short: msg("mo|price per") },
  year: { amount: "$59.99", value: 59.99, per: msg("year|price per"), short: msg("yr|price per") },
};

/** "$5.99/month". */
export const priceText = (interval: Interval) => `${PRICES[interval].amount}/${t(PRICES[interval].per)}`;
