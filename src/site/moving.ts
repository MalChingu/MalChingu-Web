// What the public pages' motion shares: what runs before a page shows (early.ts, so this stays small) and what runs on it (live.ts).

/** Kept for a visit once the home page has shown the notes turning into the plan. */
export const PLAN_SEEN = "korimal.plan-seen";

/** On the way to another page, only what's in sight stays or travels: the rest would fly in from far away. */
export function onlyInSight() {
  for (const el of document.querySelectorAll<HTMLElement>(".site-bar, .site .paper")) {
    const { top, bottom } = el.getBoundingClientRect();
    if (bottom <= 0 || top >= window.innerHeight) el.style.viewTransitionName = "none";
  }
}
