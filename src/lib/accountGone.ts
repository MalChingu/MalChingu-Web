// A deleted account (Delete Account on another device) keeps its sign-in on this one for a while: reads come back
// empty and saves fail. These tell that apart from an ordinary failure, so the app signs out instead of showing
// onboarding or an error. The iPhone/iPad and Android apps use the same rules.

import { msg } from "../core/text";

/** Supabase Auth's answer to "who am I?" (GET auth/v1/user) for an account or session that no longer exists. */
export function isGoneUserResponse(error: { status?: number; code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "user_not_found" || error.code === "session_not_found") return true;
  return (error.status === 403 || error.status === 404) && /does not exist|not found/i.test(error.message ?? "");
}

/** What a suspended account sees on the sign-in page: 3 different friends reported it, and it's locked out until
 *  it's reviewed. The iPhone/iPad and Android apps say the same. */
export const SUSPENDED_MESSAGE = msg("Your account is suspended while we review reports about it.");

/** Supabase Auth refusing a suspended account's sign-in (its sign-in is banned until it's reviewed). */
export function isBannedResponse(error: { status?: number; code?: string; message?: string } | null | undefined): boolean {
  return !!error && (error.code === "user_banned" || /\bbanned\b/i.test(error.message ?? ""));
}

/** A sign-in that came back to the website with Supabase's error (?error_code=user_banned, in the query or the hash). */
export function bannedRedirect(url: string): boolean {
  const at = new URL(url);
  const params = [at.searchParams, new URLSearchParams(at.hash.replace(/^#/, ""))];
  return params.some((p) => p.get("error_code") === "user_banned" || /\bbanned\b/i.test(p.get("error_description") ?? ""));
}

/** A save refused because its row points at a user that's gone (a foreign key on user_id, Postgres 23503). */
export function isMissingUserError(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === "23503" && /user_id/i.test(error.message ?? "");
}
