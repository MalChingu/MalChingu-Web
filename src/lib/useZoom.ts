import { useSyncExternalStore } from "react";
import { chooseZoom, LAYOUT_EVENT, readZoom, ZOOM_EVENT, type Zoom } from "./zoom";

const follow = (event: string) => (changed: () => void) => { window.addEventListener(event, changed); return () => window.removeEventListener(event, changed); };
const layout = follow(LAYOUT_EVENT), size = follow(ZOOM_EVENT);

/** Whether the page is compact (see isCompact), following window resizes and Text Size changes. */
export const useCompact = (): boolean => useSyncExternalStore(layout, () => "compact" in document.documentElement.dataset, () => false);
/** Whether a guide's right column doesn't fit beside it because the page is zoomed in. */
export const useNarrow = (): boolean => useSyncExternalStore(layout, () => "narrow" in document.documentElement.dataset, () => false);

/** The size in use and a way to change it. Every user (the sidebar's Text Size, the compact layout's button) follows a change made by any. */
export const useZoom = (): [Zoom | 1, (next: Zoom) => void] => [useSyncExternalStore(size, readZoom, () => 1), chooseZoom];
