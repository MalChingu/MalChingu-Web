import { useSyncExternalStore } from "react";
import type { NoteDraft } from "../components/NoteMenu";
import { keepRound } from "./lastRound";

// The note with unsaved text, kept as it's typed: closing the Notes panel tucks it away, and the Notes button opens it
// again, also from another page or after a reload. One per account, in this browser only. Saving or discarding the
// note clears it, and so does signing out.

const keyOf = (userID: string) => `korimal.keptNote.${userID}`;
const listeners = new Set<() => void>();
let current: { userID: string; note: NoteDraft | null } | null = null;

function read(userID: string): NoteDraft | null {
  try {
    const note = JSON.parse(localStorage.getItem(keyOf(userID)) ?? "null") as NoteDraft | null;
    return typeof note?.body === "string" ? note : null;
  } catch {
    return null;
  }
}

export function keptNote(userID: string | undefined): NoteDraft | null {
  if (!userID) return null;
  if (current?.userID !== userID) current = { userID, note: read(userID) };
  return current.note;
}

export function keepNote(userID: string | undefined, note: NoteDraft | null) {
  if (!userID || (!note && !keptNote(userID))) return;
  current = { userID, note };
  try {
    if (note) localStorage.setItem(keyOf(userID), JSON.stringify(note));
    else localStorage.removeItem(keyOf(userID));
  } catch { /* storage is blocked: it's kept until the page is closed */ }
  listeners.forEach((changed) => changed());
}

/** The account leaves this browser (signed out, deleted or suspended): what only this browser keeps for it goes, the
 *  unsaved note, the last round and the connector link's key. */
export function forgetAccount(userID: string | undefined) {
  keepNote(userID, null);
  keepRound(userID, null);
  try { localStorage.removeItem(`malchingu.connectorKey.${userID}`); } catch { /* storage is blocked: nothing was kept */ }
}

const subscribe = (changed: () => void) => { listeners.add(changed); return () => { listeners.delete(changed); }; };

export const useKeptNote = (userID: string | undefined): NoteDraft | null =>
  useSyncExternalStore(subscribe, () => keptNote(userID), () => null);
