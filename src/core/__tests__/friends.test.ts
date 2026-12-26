// Suites: friends
// Friends, duels and challenges.
import { describe, expect, it } from "vitest";
import { challengePlayable, challengeTitle, duelRulesLine, readChallengeSettings, writeChallengeSettings } from "../challengeSettings";
import {
  challengeNeedsMe, daysBetween, duelPlaces, duelWinner, friendCaption, isValidUsername, looksLikeEmail, namesLine, normalizeUsername,
  orderFriends, percent, pickDuelWords, recordLine, usernameBase, usernameCandidates, weekPlaces, weekStatus, weekWinner,
  type FriendRow
} from "../friends";
import { BUILT_IN } from "../wordBank";
import challengeCases from "./challengeSettings.cases.json";
import friendsCases from "./friends.cases.json";

describe("friends (same cases as the iPhone and Android apps)", () => {
  it("suggests a username from a name", () => {
    for (const c of friendsCases.usernameBase) expect(usernameBase(c.name), c.name).toBe(c.base);
  });
  it("normalizes and checks usernames", () => {
    for (const c of friendsCases.usernames) {
      expect(normalizeUsername(c.typed), c.typed).toBe(c.normalized);
      expect(isValidUsername(normalizeUsername(c.typed)), c.typed).toBe(c.valid);
    }
  });
  it("tells emails from usernames", () => {
    for (const c of friendsCases.emails) expect(looksLikeEmail(c.typed), c.typed).toBe(c.email);
  });
  it("works out percentages and winners", () => {
    for (const c of friendsCases.percent) expect(percent(c.correct, c.total)).toBe(c.percent);
    for (const c of friendsCases.weekWinner) {
      expect(weekWinner(c.mine[0], c.mine[1], c.theirs[0], c.theirs[1]), JSON.stringify(c)).toBe(c.winner);
    }
    for (const c of friendsCases.duelWinner) expect(duelWinner(c.mine, c.theirs)).toBe(c.winner);
  });
  it("places players in a group duel or challenge, ties sharing a place", () => {
    for (const c of friendsCases.duelPlaces) expect(duelPlaces(c.scores), JSON.stringify(c)).toEqual(c.places);
    for (const c of friendsCases.weekPlaces) {
      expect(weekPlaces(c.results.map(([correct, total]) => ({ correct, total }))), JSON.stringify(c)).toEqual(c.places);
    }
    for (const c of friendsCases.names) expect(namesLine(c.names)).toBe(c.line);
  });
  it("fits a friend's caption", () => {
    for (const c of friendsCases.captions) expect(friendCaption(c.label), c.label).toEqual({ text: c.text, size: c.size });
  });
  it("writes a record together", () => {
    for (const c of friendsCases.record) expect(recordLine(c.wins, c.losses, c.ties)).toBe(c.line);
  });
  it("counts a 7-Day Challenge's days left", () => {
    for (const c of friendsCases.weekStatus) {
      const status = weekStatus(c.end, c.today, (c as { days?: number }).days);
      expect(status.kind === "running" ? status.daysLeft : null, `${c.today} → ${c.end}`).toBe(c.daysLeft);
    }
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);   // across a clock change
  });
  it("suggests distinct usernames, with digits after the first", () => {
    const names = usernameCandidates("Sam Lee", 6);
    expect(names[0]).toBe("samlee");
    expect(new Set(names).size).toBe(names.length);
    for (const n of names.slice(1)) expect(n).toMatch(/^samlee\d\d$/);
    expect(usernameCandidates("Jo", 3).every((n) => /^learner\d\d$/.test(n))).toBe(true);
  });
  it("picks 10 different built-in words for a duel", () => {
    const words = pickDuelWords(BUILT_IN);
    expect(words).toHaveLength(10);
    expect(new Set(words.map((w) => w.id)).size).toBe(10);
    expect(words.every((w) => w.id.startsWith("b-"))).toBe(true);
  });
  it("knows what's waiting on you", () => {
    expect(challengeNeedsMe({ kind: "duel", status: "active", sent: false, my_done: false })).toBe(true);
    expect(challengeNeedsMe({ kind: "duel", status: "active", sent: true, my_done: true })).toBe(false);
    expect(challengeNeedsMe({ kind: "week", status: "pending", sent: false, my_done: false })).toBe(true);
    expect(challengeNeedsMe({ kind: "week", status: "pending", sent: true, my_done: false })).toBe(false);
    expect(challengeNeedsMe({ kind: "week", status: "active", sent: false, my_done: false })).toBe(false);
  });
  it("puts requests to you first and requests you sent last", () => {
    const row = (id: string, direction: FriendRow["direction"], status: FriendRow["status"], created_at: string) =>
      ({ id, direction, status, created_at });
    const ordered = orderFriends([row("sent", "outgoing", "pending", "1"), row("b", "incoming", "accepted", "3"),
      row("a", "outgoing", "accepted", "2"), row("asks", "incoming", "pending", "4")]);
    expect(ordered.map((f) => f.id)).toEqual(["asks", "a", "b", "sent"]);
  });
});

describe("challenge settings (same cases as the iPhone and Android apps)", () => {
  it("reads and writes settings", () => {
    for (const c of challengeCases.read) expect(readChallengeSettings(c.stored), JSON.stringify(c.stored)).toEqual(c.settings);
    for (const c of challengeCases.write) expect(writeChallengeSettings(c.settings)).toEqual(c.stored);
  });
  it("knows which rules it can play by", () => {
    for (const c of challengeCases.playable) expect(challengePlayable(c.settings), JSON.stringify(c.settings)).toBe(c.playable);
  });
  it("labels duels and challenges", () => {
    for (const c of challengeCases.duelLine) expect(duelRulesLine(c.settings)).toBe(c.line);
    for (const c of challengeCases.title) expect(challengeTitle(c.days)).toBe(c.title);
  });
});
