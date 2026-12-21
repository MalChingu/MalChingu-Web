import { useEffect, useState, useSyncExternalStore } from "react";

// Text size for big, sharp screens: the whole page at 100%, 150% or 200%. Remembered in this browser only, and
// only used on screens wide enough for the sidebar (where its button is); phones always show the page at 100%.
export type Zoom = 1 | 1.5 | 2;
export const ZOOMS: Zoom[] = [1, 1.5, 2];
const KEY = "malchingu.zoom";

function read(): Zoom {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return (ZOOMS as number[]).includes(saved) ? (saved as Zoom) : 1;
  } catch {
    return 1;
  }
}

/** The next size for the Text Size button: 100% → 150% → 200% → back to 100%. */
export const nextZoom = (zoom: Zoom): Zoom => ZOOMS[(ZOOMS.indexOf(zoom) + 1) % ZOOMS.length];

/** The same width as the sidebar layout in styles.css. */
const WIDE = "(min-width: 900px)";
const isWide = () => typeof window.matchMedia !== "function" || window.matchMedia(WIDE).matches;

/** The size chosen, and the one in use (100% on narrow screens). */
let chosen: Zoom = 1;
let current: Zoom = 1;
let watching = false;

/** The page's zoom, for code that turns screen positions into page positions (popups at a word). */
export const pageZoom = () => current;

/** The room the guide's side column needs, in page pixels (the 1180 px layout in styles.css). */
const ROOMY = 1180;
const COMPACT_EVENT = "korimal:compact";

/** Zoomed in (150% or 200%) on a window too small for that size, e.g. a laptop: there's no sidebar (it opens from ☰)
 *  and no side column on a guide. At 100% and on wide monitors the layout is unchanged. */
export const isCompact = () => current > 1 && window.innerWidth / current < ROOMY;

/** The content column's widest (1440 px, as in styles.css), zoomed: the floating buttons go beside it when the window
 *  is wider than that by enough for them (20 px from the content, 48 px wide, and at least 20 px from the window's
 *  edge), i.e. 1536 px and up at 100%. */
const MAX_CONTENT = 1440;
const roomBeside = () => !isCompact() && isWide() && window.innerWidth >= (MAX_CONTENT + 56) * current + 40;

function markCompact() {
  const root = document.documentElement;
  const compact = isCompact();
  if (roomBeside()) root.dataset.beside = ""; else delete root.dataset.beside;
  if (compact === ("compact" in root.dataset)) return;
  if (compact) root.dataset.compact = ""; else delete root.dataset.compact;
  window.dispatchEvent(new Event(COMPACT_EVENT));
}

export function applyZoom(zoom: Zoom = read()) {
  chosen = zoom;
  current = isWide() ? zoom : 1;
  const root = document.documentElement;
  if (current === 1) root.style.removeProperty("zoom");
  else root.style.setProperty("zoom", String(current));
  root.style.setProperty("--zoom", String(current));
  markCompact();
  // Narrowing the window to phone width goes back to 100%; widening it again brings the chosen size back.
  if (!watching && typeof window.matchMedia === "function") {
    watching = true;
    window.matchMedia(WIDE).addEventListener("change", () => applyZoom(chosen));
    window.addEventListener("resize", markCompact);
  }
}

/** Whether the page is compact (see isCompact), following window resizes and Text Size changes. */
export function useCompact(): boolean {
  return useSyncExternalStore(
    (changed) => { window.addEventListener(COMPACT_EVENT, changed); return () => window.removeEventListener(COMPACT_EVENT, changed); },
    () => "compact" in document.documentElement.dataset,
    () => false,
  );
}

const ZOOM_EVENT = "korimal:zoom";

/** The chosen size and a way to change it. Every user (the sidebar's Text Size, the compact layout's button) follows
 *  a change made by any of them. */
export function useZoom(): [Zoom, (next: Zoom) => void] {
  const [zoom, setZoom] = useState<Zoom>(read);
  useEffect(() => {
    const changed = () => setZoom(read());
    window.addEventListener(ZOOM_EVENT, changed);
    return () => window.removeEventListener(ZOOM_EVENT, changed);
  }, []);
  const update = (next: Zoom) => {
    try {
      if (next === 1) localStorage.removeItem(KEY);
      else localStorage.setItem(KEY, String(next));
    } catch {
      // Private browsing can refuse storage; it still applies until the page closes.
    }
    applyZoom(next);
    setZoom(next);
    window.dispatchEvent(new Event(ZOOM_EVENT));
  };
  return [zoom, update];
}
