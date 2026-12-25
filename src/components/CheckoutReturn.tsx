import { useEffect, useState } from "react";
import { useStore } from "../lib/store";
import { PLAN_NAMES, subscriptionPrice, welcomeMessage, type PaidPlan } from "../lib/subscription";
import { BENEFITS } from "../lib/upgrade";
import { BenefitList } from "./UpgradeModal";
import { Button, Card, LoadingSpinner, Sheet } from "./ui";
import { t } from "../core/text";

/** What was bought, when Stripe's checkout page (or its page for changing to Max) sent them back: ?checkout=success, with
 *  plan=max for Max. Null when it was cancelled, or for any other visit. Read once and then taken out of the address. */
function takePurchase(): PaidPlan | null {
  const url = new URL(window.location.href);
  const result = url.searchParams.get("checkout");
  if (!result) return null;
  const plan = url.searchParams.get("plan") === "max" ? "max" : "pro";
  url.searchParams.delete("checkout");
  url.searchParams.delete("plan");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  return result === "success" ? plan : null;
}

/** Back from Stripe's checkout: "Welcome to Korimal Pro" (or Max). Stripe tells the server a moment later (its webhook), so
 *  the plan is reloaded every 2 seconds until it's the one they bought (up to 30 seconds). A cancelled checkout shows
 *  nothing. */
export function CheckoutReturn() {
  const store = useStore();
  const [bought] = useState(takePurchase);
  const [open, setOpen] = useState(bought !== null);
  const [waited, setWaited] = useState(false);
  const ready = store.plan === "pro" && (bought !== "max" || store.max);

  useEffect(() => {
    if (!open || ready || !store.session) return;
    let tries = 0;
    const timer = window.setInterval(async () => {
      tries += 1;
      await store.refreshPlan();
      if (tries >= 15) { window.clearInterval(timer); setWaited(true); }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [open, ready, store.session]);   // eslint-disable-line react-hooks/exhaustive-deps

  if (!open || !bought) return null;
  const sub = store.subscription;
  const plan = PLAN_NAMES[bought];
  return (
    <Sheet title={t("Welcome to Korimal {plan}", { plan })} onClose={() => setOpen(false)}>
      <Card className="checkout-welcome">
        {ready ? (
          <>
            {sub && <p className="checkout-welcome-lead">{welcomeMessage(sub, subscriptionPrice(sub))}</p>}
            <BenefitList lines={BENEFITS[bought]} />
            <p className="small muted">{t("{plan} works in every Korimal app. Manage or cancel it anytime in Profile.", { plan })}</p>
          </>
        ) : waited ? (
          <p>
            {t("Your payment went through, and {plan} is still being set up. It usually takes a moment: check Profile again soon, or email us if it doesn't appear.", { plan })}
          </p>
        ) : (
          <div className="checkout-waiting"><LoadingSpinner /><span className="muted">{t("Setting up {plan}…", { plan })}</span></div>
        )}
      </Card>
      <Button kind="prominent" large full onClick={() => setOpen(false)}>{t("Done")}</Button>
    </Sheet>
  );
}
