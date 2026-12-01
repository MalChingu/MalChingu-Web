// A deleted account (Delete Account on another device) keeps its sign-in on this one for a while: reads come back
// empty and saves fail. These tell that apart from an ordinary failure, so the app signs out instead of showing
// onboarding or an error. The iPhone/Mac and Android apps use the same rules.

/** Supabase Auth's answer to "who am I?" (GET auth/v1/user) for an account or session that no longer exists. */
export function isGoneUserResponse(error: { status?: number; code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === "user_not_found" || error.code === "session_not_found") return true;
  return (error.status === 403 || error.status === 404) && /does not exist|not found/i.test(error.message ?? "");
}

/** A save refused because its row points at a user that's gone (a foreign key on user_id, Postgres 23503). */
export function isMissingUserError(error: { code?: string; message?: string } | null | undefined): boolean {
  return !!error && error.code === "23503" && /user_id/i.test(error.message ?? "");
}
