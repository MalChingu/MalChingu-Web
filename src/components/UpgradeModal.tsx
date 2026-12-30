import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useStore } from "../lib/store";
import { PER, PLAN_NAMES, PRICES, TRIAL_DAYS, checkoutLabel, checkoutLead, checkoutNote, yearlySaving,
  type Interval } from "../lib/subscription";
import { BENEFITS, INCLUDED, setUpgradeOpener, type UpgradeRequest } from "../lib/upgrade";
import { pageZoom } from "../lib/zoom";
import { Icon } from "./Icon";
import { Segmented } from "./ui";
import { t } from "../core/text";

/** Opened anywhere but the sidebar: wide enough for the longest line of what a plan adds. */
const WIDTH = 316;
const GAP = 10;
/** Inside the sidebar: this far in from its edges. */
const INSET = 8;

/** Upgrade to Pro (or Max): what the plan adds and the price, floating up from the control that opened it (above it when
 *  there's room, otherwise below), inside the sidebar when opened from it. Closes with a click outside or Esc.
 *  - Pointed at (an Upgrade button): what the plan adds, the two prices and the free trial, nothing to press.
 *  - Clicked open: the same, then the terms around the price, Start Free Trial (Stripe's checkout), and monthly or
 *    yearly at the bottom.
 *  - The badge of an account that has the plan: just all it has.
 *  Mounted once in App. */
export function UpgradeModal() {
  const store = useStore();
  const [request, setRequest] = useState<UpgradeRequest | null>(null);
  /** Showing only while the pointer is over the control: no backdrop, and it doesn't catch the pointer. */
  const hoverRef = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<CSSProperties>({ visibility: "hidden" });
  const [billing, setBilling] = useState<Interval>("month");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setUpgradeOpener(
      (next) => { hoverRef.current = next.hover; setRequest(next); },
      () => { if (hoverRef.current) { hoverRef.current = false; setRequest(null); } },
    );
    return () => setUpgradeOpener(null);
  }, []);

  const open = request !== null;
  useEffect(() => {
    if (!open) return;
    // Esc closes just this, not a sheet it was opened from (sheets listen on window, after document).
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); hoverRef.current = false; setRequest(null); } };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [open]);

  // Place it by the control (page units, which the Text Size zoom scales), kept inside the window. The width is set
  // first, so the height is measured at the width it will show at.
  useLayoutEffect(() => {
    const el = card.current;
    if (!request || !el) return;
    const { anchor, sidebar } = request;
    const z = pageZoom();
    const vw = window.innerWidth / z;
    const vh = window.innerHeight / z;
    // From the sidebar: inside it, edge to edge less a small inset, or beside it when it's shrunk to its icons. Anywhere else: a little wider, by
    // the control.
    const shrunk = !!sidebar && sidebar.width / z < 200;
    const inSide = anchor && sidebar && !shrunk ? { left: sidebar.left / z + INSET, width: sidebar.width / z - 2 * INSET } : null;
    const w = inSide ? inSide.width : Math.min(WIDTH, vw - 32);
    el.style.width = `${w}px`;
    const height = el.offsetHeight;
    if (!anchor) {
      setPlace({ width: w, left: (vw - w) / 2, top: Math.max(16, (vh - height) / 2), transformOrigin: "50% 100%" });
      return;
    }
    const r = { left: anchor.left / z, right: anchor.right / z, top: anchor.top / z, bottom: anchor.bottom / z };
    if (sidebar && shrunk) {
      const top = Math.min(Math.max(16, r.bottom - height), vh - height - 16);
      setPlace({ width: w, left: sidebar.right / z + GAP, top, transformOrigin: `0% ${(r.top + r.bottom) / 2 - top}px` });
      return;
    }
    const centre = (r.left + r.right) / 2;
    const left = inSide ? inSide.left : Math.min(Math.max(16, centre - w / 2), vw - w - 16);
    const above = r.top - GAP - height >= 16;
    const top = above ? r.top - GAP - height : Math.min(r.bottom + GAP, vh - height - 16);
    setPlace({ width: w, left, top, transformOrigin: `${centre - left}px ${above ? "100%" : "0%"}` });
  }, [request, error]);

  // Each opening starts fresh.
  useEffect(() => { if (open) { setError(null); setBusy(false); } }, [open]);

  if (!request) return null;
  const { plan, hover } = request;
  const close = () => setRequest(null);
  const buying = request.mode === "upgrade";
  const prices = PRICES[plan];
  const trial = store.subscription?.trialAvailable !== false;
  const saving = yearlySaving(prices.month.value, prices.year.value);
  const checkout = async () => {
    setBusy(true);
    setError(null);
    const message = await store.startCheckout(plan, billing);
    // On success the browser is already on its way to Stripe.
    if (message) { setError(message); setBusy(false); }
  };
  const body = (
      <div ref={card} className={`upgrade-modal glass ${hover ? "hovering" : ""}`} role="dialog" aria-modal={hover ? undefined : true}
        aria-label={buying ? t("Upgrade to {plan}", { plan: PLAN_NAMES[plan] }) : `Korimal ${PLAN_NAMES[plan]}`} style={place}>
        {/* What the plan adds first, then the price at the bottom. The badge shows just the list, of all the account has. */}
        <BenefitList lines={buying ? BENEFITS[plan] : INCLUDED[plan]} />
        {buying && hover && (
          // Pointed at: both prices and the trial, nothing to press (it goes as the pointer leaves).
          <div className="upgrade-price-block">
            <div className="upgrade-price">
              <strong>{prices.month.amount}</strong><span className="muted">/{t(PER.month.short)}</span>
              <span className="muted upgrade-or">{t("or")}</span>
              <strong>{prices.year.amount}</strong><span className="muted">/{t(PER.year.short)}</span>
            </div>
            {trial && <div className="small muted upgrade-trial">{t("{n}-day free trial", { n: TRIAL_DAYS })}</div>}
          </div>
        )}
        {buying && !hover && (
          // Clicked open: the terms around the price ("Free for 7 days, then" / the price / "2 months free" on Yearly /
          // "Cancel anytime."), the button to Stripe's checkout, then monthly or yearly at the bottom. The saving keeps
          // its line on Monthly too, so switching doesn't change the card's height.
          <div className="upgrade-checkout">
            <div className="upgrade-offer">
              {checkoutLead(trial) && <p className="small muted upgrade-lead">{checkoutLead(trial)}</p>}
              <div className="upgrade-price">
                <strong>{prices[billing].amount}</strong><span className="muted">/{t(PER[billing].long)}</span>
              </div>
              {saving && (
                <span className="upgrade-saving" style={billing === "year" ? undefined : { visibility: "hidden" }}>{saving}</span>
              )}
              <p className="small muted upgrade-terms">{checkoutNote(trial)}</p>
            </div>
            <button type="button" className="button prominent compact upgrade-button upgrade-cta" disabled={busy} onClick={checkout}>
              <Icon name="bolt" size={16} /><span>{busy ? t("Opening Checkout…") : checkoutLabel(trial, plan)}</span>
            </button>
            <Segmented label={t("Billing")} value={billing} onChange={(v) => setBilling(v)}
              options={[{ value: "month", label: t("Monthly") }, { value: "year", label: t("Yearly") }]} />
            {error && <p className="small error upgrade-error" role="alert">{error}</p>}
          </div>
        )}
      </div>
  );
  // While hovering: just the card. Otherwise a backdrop, and a click on it closes the modal.
  return createPortal(hover ? body : (
    <div className="upgrade-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>{body}</div>
  ), document.body);
}

/** A plan's features: a green ✓ and the feature, one per line. */
export const BenefitList = ({ lines }: { lines: readonly string[] }) => (
  <ul className="upgrade-benefits">
    {lines.map((b) => (
      <li key={b}><Icon name="checkCircle" size={20} className="upgrade-check" /><span>{t(b)}</span></li>
    ))}
  </ul>
);
