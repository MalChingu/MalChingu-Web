import { useEffect, useState, type FormEvent } from "react";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";
import type { StripeElementsOptionsClientSecret } from "@stripe/stripe-js";
import { cardExpiry, cardName, money, paymentStatus, planPrice, stripeFor, switchNote, type ManageDetails, type StripeSession } from "../lib/billing";
import { useStore } from "../lib/store";
import { shortDate, type Interval } from "../lib/subscription";
import { Icon } from "./Icon";
import { Button, Card, LoadingSpinner, SectionTitle, Sheet } from "./ui";

/** Manage (Settings → Account, a website subscription): Korimal's own sheet, since Stripe's portal can't sit inside a
 *  page. Top to bottom:
 *  - Plan: the price with "Your plan · Yearly", and Switch to Monthly / Yearly on the right. Pressing it keeps the
 *    plan in view and asks under it ("Switch to Monthly?", what changes, Cancel / Switch to Monthly).
 *  - Payment Method: the card that's charged ("Visa •••• 4242", its expiry) and Update, which opens Stripe's card form
 *    in place (Stripe.js; card details never touch Korimal), then Save Card.
 *  - Payments: each charge's date, amount and Paid / Due / Failed, with Receipt (Stripe's page, in a new tab).
 *  Cancel and Resume stay on the Settings row. */
export function ManageSubscription({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [details, setDetails] = useState<ManageDetails | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    store.manageDetails().then((result) => {
      if (!live) return;
      if (typeof result === "string") setError(result);
      else setDetails(result);
    });
    return () => { live = false; };
  }, [attempt]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Sheet title="Manage Subscription" onClose={onClose} wide>
      {details ? (
        <>
          {/* Side by side on a wide screen, Payments under them. */}
          <div className="manage-grid">
            <PlanSection details={details} onChange={setDetails} />
            <CardSection details={details} onChange={setDetails} />
          </div>
          <PaymentsSection details={details} />
        </>
      ) : error ? (
        <Card className="manage-empty">
          <p className="small error" role="alert">{error}</p>
          <Button compact onClick={() => setAttempt((n) => n + 1)}>Try Again</Button>
        </Card>
      ) : (
        <div className="manage-loading"><LoadingSpinner /></div>
      )}
    </Sheet>
  );
}

const PLAN_NAMES: Record<Interval, string> = { month: "Monthly", year: "Yearly" };

function PlanSection({ details, onChange }: { details: ManageDetails; onChange: (d: ManageDetails) => void }) {
  const store = useStore();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const other: Interval = details.interval === "month" ? "year" : "month";
  const price = planPrice(details.prices[details.interval], details.interval);
  const label = `Switch to ${PLAN_NAMES[other]}`;
  const confirm = async () => {
    setBusy(true);
    setError(null);
    const result = await store.switchPlan(other);
    setBusy(false);
    if (typeof result === "string") setError(result);
    else { setConfirming(false); onChange(result); }
  };
  return (
    <Card className="manage-card manage-plan">
      <SectionTitle>Plan</SectionTitle>
      {/* The plan it's on stays in view; Switch asks underneath (after a trial switching charges straight away). */}
      <div className="manage-row">
        <div className="manage-row-text">
          <strong className="manage-plan-price">{price ?? PLAN_NAMES[details.interval]}</strong>
          <span className="small muted">Your plan · {PLAN_NAMES[details.interval]}</span>
        </div>
        {!confirming && <Button compact onClick={() => setConfirming(true)}>{label}</Button>}
      </div>
      {confirming && (
        <div className="manage-confirm">
          <strong>{label}?</strong>
          <p className="small muted manage-note">{switchNote(details, other)}</p>
          <div className="manage-card-buttons">
            <Button compact disabled={busy} onClick={() => { setConfirming(false); setError(null); }}>Cancel</Button>
            <Button kind="prominent" compact disabled={busy} onClick={confirm}>{busy ? "Switching…" : label}</Button>
          </div>
        </div>
      )}
      {error && <p className="small error" role="alert">{error}</p>}
    </Card>
  );
}

function CardSection({ details, onChange }: { details: ManageDetails; onChange: (d: ManageDetails) => void }) {
  const store = useStore();
  const [session, setSession] = useState<StripeSession | null>(null);
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const card = details.card;
  const open = async () => {
    setOpening(true);
    setError(null);
    const result = await store.cardSetup();
    setOpening(false);
    if (typeof result === "string") setError(result);
    // Null: on its way to Stripe's portal.
    else if (result) setSession(result);
    else setOpening(true);
  };
  return (
    <Card className="manage-card manage-payment-method">
      <SectionTitle>Payment Method</SectionTitle>
      {session ? (
        <CardForm session={session} onCancel={() => setSession(null)}
          onSaved={(d) => { setSession(null); onChange(d); }} />
      ) : (
        <div className="manage-row">
          <Icon name="lock" size={20} className="accent" />
          <div className="manage-row-text">
            <span>{card ? cardName(card) : "No card on file"}</span>
            {card && cardExpiry(card) && <span className="small muted">{cardExpiry(card)}</span>}
          </div>
          <Button compact disabled={opening} onClick={open}>{opening ? "Opening…" : "Update"}</Button>
        </div>
      )}
      {error && <p className="small error" role="alert">{error}</p>}
    </Card>
  );
}

/** Stripe's card form (the Payment Element, cards only), in Korimal's colours. */
function CardForm({ session, onCancel, onSaved }: {
  session: StripeSession; onCancel: () => void; onSaved: (d: ManageDetails) => void;
}) {
  const [stripe] = useState(() => stripeFor(session.publishableKey));
  const [options] = useState<StripeElementsOptionsClientSecret>(() => {
    const css = getComputedStyle(document.documentElement);
    const accent = css.getPropertyValue("--accent").trim() || "#4338ca";
    return {
      clientSecret: session.clientSecret,
      appearance: { theme: "stripe", variables: { colorPrimary: accent, borderRadius: "12px" } },
    };
  });
  return (
    <Elements stripe={stripe} options={options}>
      <CardFormFields onCancel={onCancel} onSaved={onSaved} />
    </Elements>
  );
}

function CardFormFields({ onCancel, onSaved }: { onCancel: () => void; onSaved: (d: ManageDetails) => void }) {
  const store = useStore();
  const stripe = useStripe();
  const elements = useElements();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;
    setBusy(true);
    setError(null);
    const { setupIntent, error: failed } = await stripe.confirmSetup({
      elements, redirect: "if_required", confirmParams: { return_url: `${window.location.origin}/#profile` },
    });
    if (failed || !setupIntent || setupIntent.status !== "succeeded") {
      // Stripe's own sentence for the card ("Your card was declined."); anything else, ours.
      setError(failed?.type === "card_error" || failed?.type === "validation_error" ? failed.message ?? "That card couldn't be saved."
        : "That card couldn't be saved. Please try again.");
      setBusy(false);
      return;
    }
    const result = await store.cardSaved(setupIntent.id);
    setBusy(false);
    if (typeof result === "string") setError(result);
    else onSaved(result);
  };
  return (
    <form className="manage-card-form" onSubmit={save}>
      <PaymentElement options={{ layout: "tabs" }} />
      {error && <p className="small error" role="alert">{error}</p>}
      <div className="manage-card-buttons">
        <Button compact disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button kind="prominent" compact type="submit" disabled={busy || !stripe}>{busy ? "Saving…" : "Save Card"}</Button>
      </div>
    </form>
  );
}

function PaymentsSection({ details }: { details: ManageDetails }) {
  return (
    <Card className="manage-card manage-payments">
      <SectionTitle>Payments</SectionTitle>
      {details.payments.length === 0 ? (
        <p className="small muted manage-none">
          {details.status === "trialing" && details.trialEnd ? `No payments yet. The first is on ${shortDate(details.trialEnd)}.` : "No payments yet."}
        </p>
      ) : (
        <ul className="manage-payment-list">
          {details.payments.map((p) => (
            <li key={p.id} className="manage-payment">
              <div className="manage-row-text">
                <span>{money(p)}</span>
                <span className="small muted">{p.date ? shortDate(p.date) : ""}{p.date ? " · " : ""}
                  <span className={p.status === "paid" ? "" : "error"}>{paymentStatus(p)}</span>
                </span>
              </div>
              {p.receiptURL && (
                <a className="button glass compact" href={p.receiptURL} target="_blank" rel="noreferrer">
                  <span>Receipt</span><Icon name="external" size={14} />
                </a>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
