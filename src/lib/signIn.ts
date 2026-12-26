import { t } from "../core/text";
import { supabase } from "./supabase";

export type Provider = "apple" | "google";

const REASON_KEY = "korimal.signInError";
/** Why the app sends someone to the sign-in page, which says it once: the account was suspended. Before they're signed out: the page
 *  can be there a moment later. */
export function giveReason(reason: string): void {
  try { sessionStorage.setItem(REASON_KEY, reason); } catch { /* the page opens without it */ }
}
export function takeReason(): string | null {
  try {
    const reason = sessionStorage.getItem(REASON_KEY);
    sessionStorage.removeItem(REASON_KEY);
    return reason;
  } catch { return null; }
}

/** Goes to Apple's or Google's sign-in page, which comes back to `to` on this site. An error message when it couldn't open. For
 *  one person, both are the same account when they share a verified email address. */
export async function signInWith(provider: Provider, to = ""): Promise<string | null> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider, options: { redirectTo: window.location.origin + to, ...(provider === "apple" ? { scopes: "name email" } : {}) },
  });
  if (!error) return null;
  console.warn("Korimal: sign-in", error);
  return t("Sign-in didn't work. Please try again.");
}
