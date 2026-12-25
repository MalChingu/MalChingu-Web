import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { KoreanText } from "../components/KoreanText";
import { DeleteSubscriptionNotice } from "../components/Plan";
import { Rich } from "../components/Rich";
import { Button } from "../components/ui";
import { forgetAccount } from "../lib/keptNote";
import { readSubscription, type Subscription } from "../lib/subscription";
import { supabase } from "../lib/supabase";
import { serverText, t } from "../core/text";
import { ProviderButtons } from "./SignIn";

/** Signing in from the Delete Account page comes back to it (see main.tsx, if sign-in lands on the home page). */
export const AFTER_SIGN_IN_KEY = "korimal.afterSignIn";
export const CONTACT = "atinderpaulk@rezpoint.xyz";

/** A part of one of the plain pages (Legal.tsx). */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="legal-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export const Contact = ({ lead }: { lead: string }) => (
  <p>{lead} <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
);

/** Deleting your account without the app (Google Play asks every app with accounts for a page like this): the steps
 *  in the app, and here on the web, signed in with Apple or Google, the same typed confirmation as in Profile. */
export function DeleteAccount() {
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** The account's subscription, so the page can say what deleting does to it. */
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  useEffect(() => {
    if (!session) { setSubscription(null); return; }
    let current = true;
    supabase.rpc("my_plan").then(({ data, error: failed }) => { if (current && !failed) setSubscription(readSubscription(data)); });
    return () => { current = false; };
  }, [session]);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);
  const signIn = async (provider: "apple" | "google") => {
    try { localStorage.setItem(AFTER_SIGN_IN_KEY, "/delete-account"); } catch { /* still signs in */ }
    const { error } = await supabase.auth.signInWithOAuth({
      provider, options: { redirectTo: `${window.location.origin}/delete-account`, ...(provider === "apple" ? { scopes: "name email" } : {}) },
    });
    if (error) { console.warn("Korimal: sign-in", error); setError(t("Sign-in didn't work. Please try again.")); }
  };
  const phrase = t("delete my account");
  const confirmed = typed.trim().toLowerCase() === phrase;
  const remove = async () => {
    if (!confirmed || deleting || !session) return;
    setDeleting(true);
    setError(null);
    const userID = session.user.id;
    const { data: result, error } = await supabase.functions.invoke("delete-account", { method: "POST" });
    if (error || !(result as { deleted?: boolean } | null)?.deleted) {
      let message = t("Your account couldn't be deleted. Please try again, or email us.");
      try { message = serverText((await (error as { context?: Response })?.context?.json())?.error ?? message); } catch { /* keep the default */ }
      setError(message);
      setDeleting(false);
      return;
    }
    forgetAccount(userID);
    await supabase.auth.signOut({ scope: "local" });
    setDeleting(false);
    setDeleted(true);
  };
  const button = <strong>{t("Delete Account")}</strong>;
  return (
    <>
      <p><KoreanText text={t("This page is for deleting your account in Korimal (코리말), the Korean study app made by RezPoint Inc., on the web, iPhone, iPad and Android. Deleting your account removes it and all of its data for good, on every device.")} /></p>
      <Section title={t("In the App")}>
        <ol className="legal-steps">
          <li><Rich text={t("Open {profile}, then {settings}.")} parts={{ profile: <strong>{t("Profile")}</strong>, settings: <strong>{t("Settings")}</strong> }} /></li>
          <li><Rich text={t("Under {account}, tap {button}.")} parts={{ account: <strong>{t("Account")}</strong>, button }} /></li>
          <li><Rich text={t("Type {phrase} and tap {button}.")} parts={{ phrase: <strong>{phrase}</strong>, button }} /></li>
        </ol>
      </Section>
      <Section title={t("Here on the Web")}>
        {deleted ? (
          <p className="strong" role="status">{t("Your Korimal account and all of its data have been deleted.")}</p>
        ) : session === undefined ? null : session ? (
          <form className="stack delete-account-form" onSubmit={(e) => { e.preventDefault(); remove(); }}>
            <p>{session.user.email
              ? <Rich text={t("Signed in as {email}. This can't be undone.")} parts={{ email: <strong>{session.user.email}</strong> }} />
              : t("Signed in. This can't be undone.")}</p>
            <DeleteSubscriptionNotice sub={subscription} />
            <label className="stack tiny-gap">
              <span><Rich text={t("Type {phrase} to continue.")} parts={{ phrase: <strong>{phrase}</strong> }} /></span>
              <input className="text-input" value={typed} placeholder={phrase} aria-label={t("Type {phrase}", { phrase })}
                autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setTyped(e.target.value)} />
            </label>
            <Button type="submit" kind="destructive" full disabled={!confirmed || deleting}>{deleting ? t("Deleting…") : t("Delete My Account")}</Button>
          </form>
        ) : (
          <div className="stack delete-account-form">
            <p>{t("Sign in with the account you use in Korimal, then confirm here.")}</p>
            <div className="provider-row">
              <ProviderButtons onApple={() => signIn("apple")} onGoogle={() => signIn("google")} />
            </div>
          </div>
        )}
        {error && <p className="error small" role="alert">{error}</p>}
      </Section>
      <Section title={t("Can't Sign In?")}>
        <Contact lead={t("Email us from the address your account uses, and we will delete it within 30 days:")} />
      </Section>
      <Section title={t("What's Deleted")}>
        <ul>
          <li>{t("Your account and its Apple or Google sign-in, your name, username and profile picture.")}</li>
          <li>{t("Your words, progress, stats, quiz and Practice answers, study guides and their tasks, notes and saved translations.")}</li>
          <li>{t("Your connector link, friends, friend requests, blocks and challenges, and the reports you made or that were made about you.")}</li>
        </ul>
        <p>{t("They are removed from our servers straight away. Nothing linked to your account is kept. Feedback you've sent stays, without your name or account.")}</p>
      </Section>
    </>
  );
}
