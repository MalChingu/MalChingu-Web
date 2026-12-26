// Suites: account, sync
import { describe, expect, it } from "vitest";
import { bannedRedirect, isBannedResponse, isGoneUserResponse, isMissingUserError } from "./accountGone";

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

describe("a suspended account", () => {
  it("knows Supabase Auth refusing a banned sign-in", () => {
    expect(isBannedResponse({ status: 400, code: "user_banned", message: "User is banned" })).toBe(true);
    expect(isBannedResponse({ status: 400, message: "User is banned" })).toBe(true);
    expect(isBannedResponse({ status: 400, code: "invalid_grant", message: "Invalid Refresh Token" })).toBe(false);
    expect(isBannedResponse(null)).toBe(false);
  });

  it("knows the sign-in redirect that came back banned", () => {
    expect(bannedRedirect("https://www.korimal.com/?error=access_denied&error_code=user_banned&error_description=User+is+banned")).toBe(true);
    expect(bannedRedirect("https://www.korimal.com/#error=access_denied&error_description=User%20is%20banned")).toBe(true);
    expect(bannedRedirect("https://www.korimal.com/?error=access_denied&error_description=cancelled")).toBe(false);
    expect(bannedRedirect("https://www.korimal.com/#today")).toBe(false);
  });
});
