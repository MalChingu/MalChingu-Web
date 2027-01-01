import { useState, type AnimationEvent, type CSSProperties } from "react";
import { planLimit } from "../core/plan";
import { MAX_ON_SALE } from "../lib/features";
import { useStore } from "../lib/store";
import { APPLE_CANCEL_STEPS, GOOGLE_CANCEL_STEPS, PLAN_NAMES, cancelMessage, deleteNotice, hasSubscription, paidPlan, subscriptionEnded, subscriptionLine, subscriptionPrice,
  type PaidPlan, type Subscription } from "../lib/subscription";
import { hidePlan, showPlan } from "../lib/upgrade";
import { Icon } from "./Icon";
import { Button, ConfirmDialog } from "./ui";
import { t } from "../core/text";

// Free accounts hold 2 study guides at a time; Pro has no limit. Wide screens show the plan at the bottom of the
// sidebar, phones in Profile → About, and free accounts also on the Guides page.

/** Pro and Max show a badge and where the subscription stands (trial, renewal or end date); a subscription bought in a
 *  phone app adds where it's managed. Its controls are in Settings (SubscriptionSettings). A free account
 *  shows its guide count and Upgrade to Pro. Nothing until the plan has loaded. */
export function PlanCard({ className = "" }: { className?: string }) {
  const store = useStore();
  if (!store.plan) return null;
  if (store.plan === "pro") {
    const sub = store.subscription;
    return (
      <div className={`glass card plan-card pro ${className}`}>
        <div className="plan-card-text">
          <PlanBadge />
          <span className="small muted">{(sub && subscriptionLine(sub, subscriptionPrice(sub))) ?? t("No limit on study guides.")}</span>
          {sub?.source === "apple" && (
            <span className="small muted">{t("Subscribed through the App Store. Manage it on your iPhone or iPad.")}</span>
          )}
          {sub?.source === "google" && <span className="small muted">{t("Subscribed through Google Play. Manage it in the Play Store.")}</span>}
        </div>
      </div>
    );
  }
  const limit = planLimit(store.plan, store.data.guides.length);
  return (
    <div className={`glass card plan-card ${className}`}>
      <div className="plan-card-text">
        <strong>{t("Free")}</strong>
        <span className="small muted">{limit.message ?? limit.label}</span>
      </div>
      <UpgradeButton full={false} />
    </div>
  );
}

const random = (from: number, to: number) => from + Math.random() * (to - from);
/** A campfire's reds and oranges. */
const GLOW = ["#ff3d1f", "#ff5a1c", "#ff7a1a", "#ff9d2b"];
/** One spark's way up: where along the bottom it starts, how far it gets, how much it sways, its size and its colour. */
const wayUp = () => ({ "--x": `${random(1, 98).toFixed(1)}%`, "--far": `${random(20, 58).toFixed(1)}px`, "--sway": `${random(-7, 7).toFixed(1)}px`,
  "--size": `${random(1.6, 3.6).toFixed(1)}px`, "--glow": GLOW[Math.floor(random(0, GLOW.length))] });

/** The sparks behind Max's badge, which is like a window onto a campfire: small glowing specks that drift up from the bottom, each at
 *  its own pace, and take a new way every time, all of it random. */
function Sparks() {
  const [sparks] = useState(() => Array.from({ length: 30 }, () => {
    const every = random(1.7, 3.8);
    return { ...wayUp(), "--every": `${every.toFixed(2)}s`, "--wait": `${(-random(0, every)).toFixed(2)}s` } as CSSProperties;
  }));
  const again = (e: AnimationEvent<HTMLElement>) => {
    for (const [name, value] of Object.entries(wayUp())) (e.target as HTMLElement).style.setProperty(name, value);
  };
  return <span className="sparks" aria-hidden="true" onAnimationIteration={again}>{sparks.map((style, i) => <i key={i} style={style} />)}</span>;
}

/** A pointer that can hover (a mouse or trackpad), as opposed to a touch screen. */
const canHover = () => window.matchMedia?.("(hover: hover)").matches ?? true;

/** The badge of an account on Pro or Max: pointed at (or focused), it shines and lists all the account has (on Max, Pro's
 *  lines too), which goes when the pointer leaves. On a touch screen a tap shows it instead. No price, nothing to buy.
 *  Max's is like a window with sparks behind it, so the two aren't taken for each other. */
export function PlanBadge({ onDoubleClick }: { onDoubleClick?: () => void }) {
  const plan: PaidPlan = useStore().max ? "max" : "pro";
  const name = PLAN_NAMES[plan];
  return (
    <button type="button" className={`pro-badge ${plan}`} aria-label={t("Korimal {plan}: what {plan} adds", { plan: name })}
      onMouseEnter={(e) => showPlan(e.currentTarget, plan, "badge", true)} onMouseLeave={hidePlan}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) showPlan(e.currentTarget, plan, "badge", true); }} onBlur={hidePlan}
      onClick={(e) => { if (!canHover()) showPlan(e.currentTarget, plan, "badge"); }} onDoubleClick={onDoubleClick}>
      <Icon name="seal" size={16} /> <span>{name}</span>
      {plan === "max" && <Sparks />}
    </button>
  );
}

/** Upgrade to Pro (the sidebar and the limit notes; no page headers on the web), or to Max (LearnSeveral). Pointed at or
 *  focused, it shows what the plan adds and the price, which goes when the pointer leaves. Clicking (or tapping) opens it
 *  to stay, with monthly or yearly and Start Free Trial (Stripe's checkout). `compact`: the size of Start Free Trial (the
 *  sidebar's). */
export function UpgradeButton({ plan = "pro", full = true, compact = false }: { plan?: PaidPlan; full?: boolean; compact?: boolean }) {
  return (
    <button type="button" className={`button prominent upgrade-button ${full ? "full" : ""} ${compact ? "compact" : ""}`}
      onMouseEnter={(e) => showPlan(e.currentTarget, plan, "upgrade", true)} onMouseLeave={hidePlan}
      onFocus={(e) => { if (e.currentTarget.matches(":focus-visible")) showPlan(e.currentTarget, plan, "upgrade", true); }} onBlur={hidePlan}
      onClick={(e) => showPlan(e.currentTarget, plan, "upgrade")}>
      <Icon name="bolt" size={compact ? 16 : 18} /><span>{t("Upgrade to {plan}", { plan: PLAN_NAMES[plan] })}</span>
    </button>
  );
}

/** Settings → Languages, for an account that isn't on Max: Learn several languages, and Upgrade to Max beside it, or under
 *  it on phones. Not there until Max is on sale. */
export function LearnSeveral() {
  const store = useStore();
  if (!MAX_ON_SALE || !store.plan || store.max) return null;
  return (
    <div className="learn-several">
      <span>{t("Learn several languages")}</span>
      <UpgradeButton plan="max" full={false} />
    </div>
  );
}

/** A free account's limit on Guides or My Words: the count and what it means, with Upgrade to Pro beside it on wide
 *  screens and under it on phones. `full` outlines it once the limit is reached. */
export function LimitNote({ label, message, full }: { label: string; message: string; full: boolean }) {
  return (
    <div className={`glass card guide-limit ${full ? "full" : ""}`}>
      <div className="guide-limit-text">
        <strong>{label}</strong>
        <span className="small muted">{message}</span>
      </div>
      <UpgradeButton full={false} />
    </div>
  );
}

/** Settings → Account, between Blocked and Delete Account: the subscription, where it stands, and its controls. A
 *  website subscription has Manage (Stripe's portal: card, invoices, monthly or yearly) and Cancel (it ends with the
 *  paid period), or Resume once it's set to end. One from a phone's store is managed there, so it says so.
 *  Once one has ended (a trial too), it stays: "Ended Dec 4.", with Manage for a website one and Resume, which opens
 *  checkout for a new one. Nothing without a subscription. */
export function SubscriptionSettings() {
  const store = useStore();
  const [busy, setBusy] = useState<"manage" | "cancel" | "resume" | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const sub = store.subscription;
  const ended = subscriptionEnded(sub);
  if (!ended && (store.plan !== "pro" || !hasSubscription(sub))) return null;
  if (!sub) return null;
  const run = async (what: "manage" | "cancel" | "resume", action: () => Promise<string | null>) => {
    setBusy(what);
    setError(null);
    const message = await action();
    if (message) setError(message);
    // Manage Subscription leaves the page on success.
    if (message || what !== "manage") setBusy(null);
  };
  const stripe = sub.source === "stripe";
  const plan = PLAN_NAMES[paidPlan(sub)];
  return (
    <div className="subscription-settings" aria-label={t("Subscription")}>
      <Icon name="repeat" size={20} className="accent subscription-icon" />
      {/* The title, with what the subscription is doing under it, lined up with the title's text. */}
      <div className="subscription-text">
        <span className="subscription-title">{t("Subscription")}</span>
        <p className="small muted subscription-line">{subscriptionLine(sub, subscriptionPrice(sub))}</p>
        {/* One from a phone's store is managed (or resumed) there, also once it's set to end. */}
        {!stripe && <p className="small muted subscription-store">{t(sub.source === "google" ? GOOGLE_CANCEL_STEPS : APPLE_CANCEL_STEPS)}</p>}
        {error && <p className="small error" role="alert">{error}</p>}
      </div>
      {/* Beside the text on a wide screen, centred under it on a phone. */}
      {ended ? (
        <div className="subscription-buttons">
          {stripe && (
            <Button compact disabled={busy !== null} onClick={() => run("manage", store.manageSubscription)}>
              {busy === "manage" ? t("Opening…") : t("Manage")}
            </Button>
          )}
          {/* A new subscription to the same plan, at the same price; checkout leaves the page on success. */}
          <Button compact disabled={busy !== null} onClick={() => run("manage", () => store.startCheckout(paidPlan(sub), sub.interval ?? "month"))}>
            {busy === "manage" ? t("Opening…") : t("Resume")}
          </Button>
        </div>
      ) : stripe && (
        <div className="subscription-buttons">
          <Button compact disabled={busy !== null} onClick={() => run("manage", store.manageSubscription)}>
            {busy === "manage" ? t("Opening…") : t("Manage")}
          </Button>
          {sub.cancelAtPeriodEnd ? (
            <Button compact disabled={busy !== null} onClick={() => run("resume", store.resumeSubscription)}>
              {busy === "resume" ? t("Resuming…") : t("Resume")}
            </Button>
          ) : (
            <Button compact disabled={busy !== null} onClick={() => setConfirming(true)}>
              {busy === "cancel" ? t("Cancelling…") : t("Cancel")}
            </Button>
          )}
        </div>
      )}
      {confirming && (
        <ConfirmDialog title={t("Cancel Korimal {plan}?", { plan })} message={cancelMessage(sub)}
          confirmLabel={t("Cancel {plan}", { plan })} cancelLabel={t("Keep {plan}", { plan })}
          onCancel={() => setConfirming(false)}
          onConfirm={() => { setConfirming(false); run("cancel", store.cancelSubscription); }} />
      )}
    </div>
  );
}

/** Delete Account: what happens to the subscription. It's cancelled with the account, but for an App Store one, which
 *  keeps billing until it's cancelled in Apple's settings, so that says where. Nothing to say: nothing shown. */
export function DeleteSubscriptionNotice({ sub }: { sub: Subscription | null }) {
  const notice = deleteNotice(sub);
  if (!notice) return null;
  return (
    <div className="delete-subscription-notice" role="note">
      <p className="strong">{notice}</p>
      {sub?.source === "apple" && <p className="small muted">{t(APPLE_CANCEL_STEPS)}</p>}
    </div>
  );
}
