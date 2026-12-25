// Upgrade to Pro: every Upgrade button, the Guides and My Words notes, the photo upload tile and the longer Create
// Guide lengths open one modal, floating up from the control that was tapped (see components/UpgradeModal). Upgrade to Max,
// in Settings, opens the same modal for Max. The badge of an account that has a plan shows it too, just what the plan adds,
// while the pointer is over it.

import type { PaidPlan } from "../core/subscription";
import { msg } from "../core/text";
import { VOICE_SUMMARIES } from "./features";

/** What each plan adds: one line each, with a green ✓. */
export const BENEFITS: Record<PaidPlan, readonly string[]> = {
  pro: [msg("Unlimited Study Guides"), msg("Unlimited Guide Timeframes"), msg("Unlimited “My Words”"),
    ...(VOICE_SUMMARIES ? [msg("Voice Summaries of Each Day")] : []), msg("Offline Mode (iPhone & Android)"), msg("Custom Profile Photo")],
  max: [msg("Learn Several Languages"), msg("My Words in Every Language"), msg("Everything in Pro")],
};

/** "upgrade": what the plan adds and its price (and, clicked open, checkout). "badge": the badge of an account that has it,
 *  just what it adds. */
export type UpgradeMode = "upgrade" | "badge";
export interface UpgradeRequest {
  plan: PaidPlan;
  mode: UpgradeMode;
  /** The control's rect; without one the modal is centred. */
  anchor: DOMRect | null;
  /** The sidebar's rect when the control is in it: the modal then fits inside the sidebar. */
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

/** What a plan adds, from its Upgrade button ("upgrade": with the price and checkout) or its badge ("badge"). With `hover`,
 *  the control is only pointed at: it shows until the pointer leaves (see hidePlan), with nothing to press. */
export function showPlan(from: EventTarget | null | undefined, plan: PaidPlan, mode: UpgradeMode, hover = false): void {
  const el = from instanceof Element ? from : null;
  opener?.({ plan, mode, hover, anchor: el?.getBoundingClientRect() ?? null, sidebar: el?.closest(".tabs")?.getBoundingClientRect() ?? null });
}

/** The pointer left the button or the badge: what the plan adds goes, if it was showing for the hover. */
export function hidePlan(): void {
  hoverCloser?.();
}
