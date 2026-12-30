// Upgrade to Pro: every Upgrade button, the Guides and My Words notes, the photo upload tile and the longer Create
// Guide lengths open one modal, floating up from the control that was tapped (see components/UpgradeModal). Upgrade to Max,
// in Settings, opens the same modal for Max. The badge of an account that has a plan shows it too, just what the account
// has, while the pointer is over it.

import type { PaidPlan } from "../core/subscription";
import { msg } from "../core/text";
import { VOICE_SUMMARIES } from "./features";
import { placeOf } from "./zoom";

const PRO_ADDS = [msg("Unlimited Study Guides"), msg("Unlimited Guide Timeframes"), msg("Unlimited “My Words”"),
  ...(VOICE_SUMMARIES ? [msg("Voice Summaries of Each Day")] : []), msg("Offline Mode in Apps"), msg("Custom Profile Photo")];
const MAX_ADDS = [msg("Learn Several Languages"), msg("My Words in Every Language")];

/** What each plan has that the one before it hasn't (the pricing page). */
export const ADDS: Record<PaidPlan, readonly string[]> = { pro: PRO_ADDS, max: MAX_ADDS };

/** What each plan adds, in its Upgrade popup and its welcome: one line each, with a green ✓. */
export const BENEFITS: Record<PaidPlan, readonly string[]> = { pro: PRO_ADDS, max: [...MAX_ADDS, msg("Everything in Pro")] };

/** Everything an account on a plan has, as its badge lists it: on Max, Pro's lines too, one by one. */
export const INCLUDED: Record<PaidPlan, readonly string[]> = { pro: PRO_ADDS, max: [...MAX_ADDS, ...PRO_ADDS] };

/** "upgrade": what the plan adds and its price (and, clicked open, checkout). "badge": the badge of an account that has it,
 *  just what the account has. */
export type UpgradeMode = "upgrade" | "badge";
export interface UpgradeRequest {
  plan: PaidPlan;
  mode: UpgradeMode;
  /** Where the control is (lib/zoom.ts placeOf); without one the modal is centred. */
  anchor: DOMRect | null;
  /** Where the sidebar is, when the control is in it: the modal then fits inside the sidebar. */
  sidebar: DOMRect | null;
  /** It only shows while the pointer is over the control. */
  hover: boolean;
}
let opener: ((request: UpgradeRequest) => void) | null = null;
let hoverCloser: (() => void) | null = null;

/** Called once by the modal, so the buttons can open it (and close it when the pointer leaves). */
export function setUpgradeOpener(next: typeof opener, closeHover: typeof hoverCloser = null): void {
  opener = next;
  hoverCloser = closeHover;
}

/** Opens the modal from `from` (the tapped control), or centred without one. */
export function upgradeToPro(from?: EventTarget | null): void {
  showPlan(from, "pro", "upgrade");
}

/** What a plan adds, from its Upgrade button ("upgrade": with the price and checkout), or has, from its badge ("badge"). With `hover`,
 *  the control is only pointed at: it shows until the pointer leaves (see hidePlan), with nothing to press. */
export function showPlan(from: EventTarget | null | undefined, plan: PaidPlan, mode: UpgradeMode, hover = false): void {
  const el = from instanceof Element ? from : null;
  const sidebar = el?.closest(".tabs");
  opener?.({ plan, mode, hover, anchor: el && placeOf(el), sidebar: sidebar ? placeOf(sidebar) : null });
}

/** The pointer left the button or the badge: the list goes, if it was showing for the hover. */
export function hidePlan(): void {
  hoverCloser?.();
}
