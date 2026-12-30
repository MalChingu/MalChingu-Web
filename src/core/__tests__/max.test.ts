// Suites: max, billing
import { describe, expect, it } from "vitest";
import { PRICES, cancelMessage, checkoutLabel, deleteNotice, NO_SUBSCRIPTION, paidPlan, readSubscription, subscriptionEnded, subscriptionLine,
  subscriptionPrice, welcomeMessage, yearlySaving, type Subscription } from "../../lib/subscription";

// Korimal Max's texts and prices. Only on the website for now: subscription.cases.json is what the phone apps share, and
// they show Max as Pro.

const MAX: Subscription = { ...NO_SUBSCRIPTION, source: "stripe", status: "active", interval: "month", renewsAt: "2026-12-27T12:00:00Z", trialAvailable: false, max: true };
const PRO: Subscription = { ...MAX, max: undefined };

describe("Korimal Max", () => {
  it("is read from my_plan(), and an ended one still says it was Max", () => {
    expect(paidPlan(readSubscription({ plan: "pro", max: true, source: "stripe", status: "active" }))).toBe("max");
    expect(paidPlan(readSubscription({ plan: "pro", max: false, source: "stripe", status: "active" }))).toBe("pro");
    expect(readSubscription({ plan: "pro", max: false })).not.toHaveProperty("max");
    const ended = readSubscription({ plan: "free", max: true, source: "stripe", status: "canceled", renews_at: "2026-12-04T12:00:00Z" });
    expect([paidPlan(ended), subscriptionEnded(ended), subscriptionLine(ended, null)]).toEqual(["max", true, "Ended Dec 4."]);
    expect(paidPlan(null)).toBe("pro");
  });

  it("has its own prices, with 2 months free on yearly like Pro", () => {
    expect([subscriptionPrice(MAX), subscriptionPrice({ ...MAX, interval: "year" })]).toEqual(["$9.99/month", "$99.99/year"]);
    expect([subscriptionPrice(PRO), subscriptionPrice({ ...PRO, interval: "year" })]).toEqual(["$5.99/month", "$59.99/year"]);
    expect([subscriptionPrice({ ...PRO, source: "apple" }), subscriptionPrice({ ...MAX, source: "manual" }), subscriptionPrice({ ...MAX, interval: null })])
      .toEqual([null, null, null]);
    for (const { month, year } of Object.values(PRICES)) expect(yearlySaving(month.value, year.value)).toBe("2 months free");
  });

  it("goes by its name", () => {
    expect([checkoutLabel(false, "max"), checkoutLabel(true, "max"), checkoutLabel(false)]).toEqual(["Upgrade to Max", "Start Free Trial", "Upgrade to Pro"]);
    expect(subscriptionLine(MAX, subscriptionPrice(MAX))).toBe("$9.99/month, renews Dec 27.");
    expect(cancelMessage(MAX)).toBe("You keep Max until Dec 27, then your account goes back to free. You won't be charged again. Your other languages are put away then, not deleted, and come back with Max.");
    expect(deleteNotice(MAX)).toBe("Your Korimal Max subscription is cancelled straight away, and you won't be charged again.");
    expect(welcomeMessage(MAX, "$9.99/month")).toBe("You're on Korimal Max. Thank you!");
    expect(welcomeMessage({ ...MAX, status: "trialing", trialEnd: "2026-12-04T12:00:00Z" }, "$9.99/month"))
      .toBe("Your 7-day free trial has started. It ends Dec 4, then $9.99/month.");
  });
});
