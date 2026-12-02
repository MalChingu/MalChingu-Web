import { describe, expect, it } from "vitest";
import { cardExpiry, cardName, money, readManage, readSession, switchNote } from "./billing";

const reply = {
  interval: "month", status: "active", trial_end: null, current_period_end: "2026-12-27T10:00:00.000Z",
  cancel_at_period_end: false,
  prices: { month: { amount: 499, currency: "usd" }, year: { amount: 4999, currency: "usd" } },
  card: { brand: "visa", last4: "4242", exp_month: 4, exp_year: 2029 },
  payments: [
    { id: "in_1", date: "2026-11-27T10:00:00.000Z", amount: 499, currency: "usd", status: "paid", receipt_url: "https://invoice.stripe.com/i/1" },
    { id: "in_2", date: null, amount: 499, currency: "usd", status: "weird", receipt_url: null },
    { amount: 1 },
  ],
};

describe("billing", () => {
  it("reads billing/manage", () => {
    const d = readManage(reply)!;
    expect(d.interval).toBe("month");
    expect(d.prices.year).toEqual({ amount: 4999, currency: "usd" });
    expect(d.card).toEqual({ brand: "visa", last4: "4242", expMonth: 4, expYear: 2029 });
    expect(d.payments.map((p) => p.status)).toEqual(["paid", "failed"]);
    expect(d.payments[0].receiptURL).toContain("invoice.stripe.com");
    expect(readManage({ interval: "week" })).toBeNull();
    expect(readManage(null)).toBeNull();
  });

  it("reads a Stripe.js session only with a publishable key", () => {
    expect(readSession({ client_secret: "cs_1", publishable_key: "pk_test_1" })).toEqual({ clientSecret: "cs_1", publishableKey: "pk_test_1" });
    expect(readSession({ client_secret: "cs_1", publishable_key: "sk_test_1" })).toBeNull();
    expect(readSession({ url: "https://checkout.stripe.com/x" })).toBeNull();
  });

  it("formats money and cards", () => {
    expect(money({ amount: 4999, currency: "usd" })).toBe("$49.99");
    expect(money({ amount: 699, currency: "cad" })).toBe("CA$6.99");
    const card = readManage(reply)!.card!;
    expect(cardName(card)).toBe("Visa •••• 4242");
    expect(cardExpiry(card)).toBe("Expires 04/29");
    expect(cardName({ ...card, brand: "something" })).toBe("Card •••• 4242");
  });

  it("says what switching does", () => {
    const d = readManage(reply)!;
    expect(switchNote(d, "year")).toBe("Yearly starts today: you pay $49.99 now, less what's left of this month.");
    expect(switchNote({ ...d, interval: "year" }, "month")).toMatch(/^Monthly starts today\./);
    const trial = { ...d, status: "trialing", trialEnd: "2026-12-08T12:00:00.000Z" };
    expect(switchNote(trial, "year")).toBe("Your free trial carries on, then it's $49.99/year from Dec 8.");
  });
});
