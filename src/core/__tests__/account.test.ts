// Suites: account, friends
// Names, usernames and profile pictures.
import { describe, expect, it } from "vitest";
import { AVATAR_PRESETS, DEFAULT_AVATAR, pickAvatarPreset, shownAvatar, toAvatarPreset } from "../avatars";
import { ANYWHERE_WORDS, WHOLE_WORDS, nameAllowed } from "../names";
import avatarCases from "./avatars.cases.json";
import nameCases from "./names.cases.json";

describe("profile picture presets (shared cases)", () => {
  it("match the shared list", () => {
    expect([...AVATAR_PRESETS]).toEqual(avatarCases.presets);
    expect(DEFAULT_AVATAR).toBe(avatarCases.fallback);
  });
  it.each(avatarCases.toPreset)("preset for $value", (c) => { expect(toAvatarPreset(c.value)).toBe(c.expect); });
  it.each(avatarCases.shown)("shows $expect for $value", (c) => { expect(shownAvatar(c.value)).toBe(c.expect); });
  it.each(avatarCases.pick)("pick replacing $exclude at $random", (c) => {
    expect(pickAvatarPreset(c.exclude, c.random)).toBe(c.expect);
  });
});

describe("name and username word filter (shared cases)", () => {
  it("uses the shared lists", () => {
    expect(ANYWHERE_WORDS).toEqual(nameCases.anywhere);
    expect(WHOLE_WORDS).toEqual(nameCases.whole);
  });
  it.each(nameCases.cases)("$text → $allowed", ({ text, allowed }) => {
    expect(nameAllowed(text)).toBe(allowed);
  });
});
