import { useEffect, useState } from "react";
import { t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { currentLanguage, rememberLanguage } from "../lib/language";
import { signInWith, takeReason, type Provider } from "../lib/signIn";
import { supabase } from "../lib/supabase";

/** What they came to sign in for: ?plan=pro opens Upgrade to Pro once they're in, ?plan=max Upgrade to Max. */
export const WANTS_KEY = "korimal.wants";

function rememberWish() {
  try {
    const plan = new URLSearchParams(window.location.search).get("plan");
    if (plan === "pro" || (MAX_ON_SALE && plan === "max")) localStorage.setItem(WANTS_KEY, plan);
    else localStorage.removeItem(WANTS_KEY);
  } catch { /* they can still find it in the app */ }
}

/** The sign-in page's buttons (site/Login.tsx has the rest of it). */
export function SignIn() {
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setError(takeReason());
    // Signed in already (from Try Pro, or this page was opened by hand): on to the app.
    void supabase.auth.getSession().then(({ data }) => { if (data.session) { rememberWish(); window.location.replace("/"); } });
  }, []);
  const signIn = async (provider: Provider) => {
    // The app opens in the language of this page, and a new account takes it.
    rememberLanguage(currentLanguage().code);
    rememberWish();
    setError(await signInWith(provider));
  };
  return (
    <div className="sign-in-bottom">
      <ProviderButtons onApple={() => void signIn("apple")} onGoogle={() => void signIn("google")} />
      {error && <p className="error small" role="alert">{error}</p>}
    </div>
  );
}

/** Sign in with Apple and Sign in with Google (the sign-in page and the Delete Account page). */
export function ProviderButtons({ onApple, onGoogle }: { onApple: () => void; onGoogle: () => void }) {
  return (
    <>
    <button type="button" className="apple-button" onClick={onApple}>
      <svg width="18" height="22" viewBox="0 0 17 21" aria-hidden="true" fill="currentColor">
        <path d="M14.1 11.1c0-2.4 2-3.6 2.1-3.7-1.2-1.7-3-1.9-3.6-2-1.5-.2-3 .9-3.8.9-.8 0-2-.9-3.3-.9-1.7 0-3.3 1-4.2 2.5-1.8 3.1-.5 7.7 1.3 10.2.9 1.2 1.9 2.6 3.2 2.6 1.3-.1 1.8-.8 3.3-.8 1.6 0 2 .8 3.4.8 1.4 0 2.3-1.3 3.1-2.5 1-1.4 1.4-2.8 1.4-2.9 0 0-2.8-1-2.9-4.2zM11.6 3.6c.7-.8 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" />
      </svg>
      {t("Sign in with Apple")}
    </button>
    <button type="button" className="google-button" onClick={onGoogle}>
      <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
        <path fill="#FBBC05" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z" />
        <path fill="#EA4335" d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z" />
        <path fill="#34A853" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z" />
        <path fill="#4285F4" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z" />
      </svg>
      {t("Sign in with Google")}
    </button>
    </>
  );
}
