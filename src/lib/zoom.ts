// Text size for computers: the whole page at 100%, 125%, 150% or 200%. It's at 100% until someone picks another, with the Text Size button or
// Shift and + or −, which is remembered in this browser only. Only in windows wide enough for the sidebar: phones always show the page at 100%.
export type Zoom = 1 | 1.25 | 1.5 | 2;
export const ZOOMS: Zoom[] = [1, 1.25, 1.5, 2];
const KEY = "malchingu.zoom";

/** The room, in page pixels, for the sidebar beside the page, and for a guide's right column too (the same widths as in styles.css). */
const WITH_SIDEBAR = 900, ROOMY = 1140;
/** How wide the page is at a size, in its own pixels. */
const pageWidth = (zoom: number) => window.innerWidth / zoom;

/** The size picked since the page was opened: storage can be blocked. */
let picked: Zoom | null = null;
function remembered(): Zoom | null {
  try {
    const saved = Number(localStorage.getItem(KEY));
    return (ZOOMS as number[]).includes(saved) ? (saved as Zoom) : null;
  } catch {
    return null;
  }
}

/** The size picked in this browser, or 100%. */
export const readZoom = (): Zoom => picked ?? remembered() ?? 1;

/** The next size for the Text Size button: 100% → 125% → 150% → 200% → back to 100%. */
export const nextZoom = (zoom: Zoom): Zoom => ZOOMS[(ZOOMS.findIndex((size) => size === zoom) + 1) % ZOOMS.length];

/** The same width as the sidebar layout in styles.css. */
const isWide = () => window.innerWidth >= WITH_SIDEBAR;

/** The size in use (100% on narrow screens). */
let current: Zoom = 1;
let watching = false;

/** The page's zoom, for code that turns the window's size, or where the pointer is in it, into the page's own pixels. */
export const pageZoom = () => current;

/** Where something is in the window, in the page's own pixels, for what opens beside it. Chrome and Firefox measure a zoomed page in the window's
 *  pixels, but Safari has divided by the zoom already (WebKit bug 77998): how wide the body says it is tells which. */
export function placeOf(el: Element): DOMRect {
  const box = el.getBoundingClientRect(), { body } = document;
  if (current === 1 || !body.offsetWidth || Math.abs(body.getBoundingClientRect().width / body.offsetWidth - 1) < 0.05) return box;
  return new DOMRect(box.x / current, box.y / current, box.width / current, box.height / current);
}

export const LAYOUT_EVENT = "korimal:layout";

/** Zoomed in so far that there's no sidebar (it opens from ☰) and no side column on a guide. At 150% and 200% that's a window too small for
 *  both, e.g. a laptop; at 125% the sidebar stays as long as it fits (from 1125 px). */
export const isCompact = () => current > 1 && pageWidth(current) < (current < 1.5 ? WITH_SIDEBAR : ROOMY);
/** Zoomed in so far that a guide's right column doesn't fit beside it. */
const isNarrow = () => current > 1 && pageWidth(current) < ROOMY;

/** The content column's widest (1440 px, as in styles.css), zoomed: the floating buttons go beside it when the window
 *  is wider than that by enough for them (20 px from the content, 48 px wide, and at least 20 px from the window's
 *  edge), i.e. 1910 px and up at 125%. */
const MAX_CONTENT = 1440;
const roomBeside = () => !isCompact() && isWide() && window.innerWidth >= (MAX_CONTENT + 56) * current + 40;

/** What the styles need to know of it; a media query measures the window, whatever the page's size. */
function markLayout() {
  const { dataset } = document.documentElement;
  let changed = false;
  for (const [name, on] of Object.entries({ beside: roomBeside(), compact: isCompact(), narrow: isNarrow() })) {
    if (on === (name in dataset)) continue;
    if (on) dataset[name] = ""; else delete dataset[name];
    changed = true;
  }
  if (changed) window.dispatchEvent(new Event(LAYOUT_EVENT));
}

export const ZOOM_EVENT = "korimal:zoom";

/** When a page opens: the app, or one of the public pages. */
export function startZoom() {
  applyZoom();
  window.addEventListener("keydown", zoomWithKeys);
}

/** Shift and + is the next size up, Shift and − the next one down, and they stop at the last. Not where someone types, as + and _ are letters there. */
function zoomWithKeys(e: KeyboardEvent) {
  if (!e.shiftKey || e.ctrlKey || e.metaKey || e.altKey || !isWide()) return;
  // By what it writes, or by its place: a keyboard's number pad writes nothing else with Shift, and some layouts have + without it.
  const by = e.key === "+" || e.code === "Equal" || e.code === "NumpadAdd" ? 1 : e.key === "_" || e.key === "-" || e.code === "Minus" || e.code === "NumpadSubtract" ? -1 : 0;
  if (!by || (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]:not([contenteditable=false])"))) return;
  e.preventDefault();
  const next = ZOOMS[ZOOMS.indexOf(readZoom()) + by];
  if (next) chooseZoom(next);
}

function applyZoom() {
  const before = current;
  current = isWide() ? readZoom() : 1;
  const root = document.documentElement;
  if (current === 1) root.style.removeProperty("zoom");
  else root.style.setProperty("zoom", String(current));
  root.style.setProperty("--zoom", String(current));
  markLayout();
  if (current !== before) window.dispatchEvent(new Event(ZOOM_EVENT));
  // Narrowing the window to phone width goes back to 100%; widening it again brings the size back.
  if (!watching) {
    watching = true;
    window.addEventListener("resize", applyZoom);
  }
}

/** Shows the page at a size and remembers it in this browser. */
export function chooseZoom(next: Zoom) {
  picked = next;
  try { localStorage.setItem(KEY, String(next)); } catch { /* Private browsing can refuse storage; it still applies until the page closes. */ }
  applyZoom();
}
