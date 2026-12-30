// The two sidebars on a computer: the menu on the left, which can shrink to its icons, and a guide's Translate and Days on the right, which can be
// closed. Each stays as it was left, in this browser only. (Without React, as every page loads this: useSidebar.ts is for the app.)

export type Sidebar = "menu" | "guide";
const KEYS: Record<Sidebar, string> = { menu: "korimal.menu", guide: "korimal.guideSide" };
export const SIDEBARS_EVENT = "korimal:sidebars";

/** What was chosen since the page was opened: storage can be blocked. */
const chosen: Partial<Record<Sidebar, boolean>> = {};
export function sidebarOpen(side: Sidebar): boolean {
  if (chosen[side] !== undefined) return chosen[side];
  try { return localStorage.getItem(KEYS[side]) !== "closed"; } catch { return true; }
}

/** The styles know that the menu is only its icons by the root's data-rail (from the start, before anything shows: main.tsx). */
export function applyMenu() {
  const { dataset } = document.documentElement;
  if (sidebarOpen("menu")) delete dataset.rail; else dataset.rail = "";
}

/** Opens or closes one. */
export function toggleSidebar(side: Sidebar) {
  const open = !sidebarOpen(side);
  chosen[side] = open;
  try { if (open) localStorage.removeItem(KEYS[side]); else localStorage.setItem(KEYS[side], "closed"); } catch { /* It still applies until the page closes. */ }
  applyMenu();
  window.dispatchEvent(new Event(SIDEBARS_EVENT));
}
