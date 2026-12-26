import type { LastRound } from "../core/rounds";

// The last round of flashcards, for Repeat Last Round: one per account, in this browser only. Signing out forgets it.

const keyOf = (userID: string) => `korimal.lastRound.${userID}`;
/** Also kept here, as storage can be blocked: then it's there until the page is closed. */
let current: { userID: string; round: LastRound | null } | null = null;

export function lastRound(userID: string | undefined): LastRound | null {
  if (!userID) return null;
  if (current?.userID !== userID) {
    let round: LastRound | null = null;
    try { round = JSON.parse(localStorage.getItem(keyOf(userID)) ?? "null") as LastRound | null; } catch { /* storage is blocked, or it can't be read */ }
    current = { userID, round: Array.isArray(round?.cards) ? round : null };
  }
  return current.round;
}

export function keepRound(userID: string | undefined, round: LastRound | null) {
  if (!userID) return;
  current = { userID, round };
  try {
    if (round) localStorage.setItem(keyOf(userID), JSON.stringify(round));
    else localStorage.removeItem(keyOf(userID));
  } catch { /* storage is blocked */ }
}
