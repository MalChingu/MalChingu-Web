// Suites: billing, pro
// What a subscription says at every stage.
import { describe, expect, it } from "vitest";
import {
  NO_SUBSCRIPTION,cancelMessage,checkoutLabel,checkoutLead,checkoutNote,deleteNotice,hasSubscription,
  readSubscription,
  subscriptionEnded,
  subscriptionLine, welcomeMessage, yearlySaving, type Subscription
} from "../subscription";
import subscriptionCases from "./subscription.cases.json";

describe("subscription (shared cases)", () => {
  const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : null);
  it.each(subscriptionCases.read)("reads $raw", (c) => {
    const sub = readSubscription(JSON.parse(c.raw));
    expect({ ...sub, renewsAt: ms(sub.renewsAt), trialEnd: ms(sub.trialEnd) })
      .toEqual({ ...c.expect, renewsAt: ms(c.expect.renewsAt), trialEnd: ms(c.expect.trialEnd) });
  });
  it.each(subscriptionCases.lines)("line for $sub.source $sub.status", (c) => {
    const sub: Subscription = { ...NO_SUBSCRIPTION, ...(c.sub as Partial<Subscription>) };
    expect(subscriptionLine(sub, c.price)).toBe(c.expect);
  });
  it.each(subscriptionCases.terms)("terms with trial $trial", (c) => {
    expect(checkoutLead(c.trial)).toBe(c.before);
    expect(checkoutNote(c.trial)).toBe(c.after);
  });
  it.each(subscriptionCases.labels)("label with trial $trial", (c) => { expect(checkoutLabel(c.trial)).toBe(c.expect); });
  it.each(subscriptionCases.saving)("saving $monthly / $yearly", (c) => { expect(yearlySaving(c.monthly, c.yearly)).toBe(c.expect); });
  const sub = (c: { sub: unknown }): Subscription => ({ ...NO_SUBSCRIPTION, ...(c.sub as Partial<Subscription>) });
  it.each(subscriptionCases.cancel)("cancel message for $sub.status", (c) => { expect(cancelMessage(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.delete)("delete notice for $sub.source $sub.status", (c) => { expect(deleteNotice(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.shown)("shown for $sub.source $sub.status", (c) => { expect(hasSubscription(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.ended)("ended for $sub.source $sub.status", (c) => { expect(subscriptionEnded(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.welcome)("welcome for $sub.source $sub.status", (c) => { expect(welcomeMessage(sub(c), c.price)).toBe(c.expect); });
});
