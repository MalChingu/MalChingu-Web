import { describe, expect, it } from "vitest";
import { isGoneUserResponse, isMissingUserError } from "./accountGone";

describe("a deleted account", () => {
  it("is told apart from other auth answers", () => {
    expect(isGoneUserResponse({ status: 403, code: "user_not_found", message: "User from sub claim in JWT does not exist" })).toBe(true);
    expect(isGoneUserResponse({ status: 403, code: "session_not_found", message: "Session from session_id claim in JWT does not exist" })).toBe(true);
    expect(isGoneUserResponse({ status: 404, message: "User not found" })).toBe(true);
    expect(isGoneUserResponse(null)).toBe(false);
    expect(isGoneUserResponse({ status: 0, message: "Failed to fetch" })).toBe(false);
    expect(isGoneUserResponse({ status: 401, code: "bad_jwt", message: "invalid JWT" })).toBe(false);
  });

  it("is behind a save refused by a foreign key on user_id, and nothing else", () => {
    expect(isMissingUserError({ code: "23503", message: 'insert or update on table "daily_quiz" violates foreign key constraint "daily_quiz_user_id_fkey"' })).toBe(true);
    expect(isMissingUserError({ code: "23503", message: 'violates foreign key constraint "guide_tasks_session_id_fkey"' })).toBe(false);
    expect(isMissingUserError({ code: "23505", message: "duplicate key value" })).toBe(false);
    expect(isMissingUserError(undefined)).toBe(false);
  });
});
