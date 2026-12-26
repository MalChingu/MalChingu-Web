import { useEffect, useState, useSyncExternalStore } from "react";
import { chooseZoom, COMPACT_EVENT, readZoom, type Zoom } from "./zoom";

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
  const [zoom, setZoom] = useState<Zoom>(readZoom);
  useEffect(() => {
    const changed = () => setZoom(readZoom());
    window.addEventListener(ZOOM_EVENT, changed);
    return () => window.removeEventListener(ZOOM_EVENT, changed);
  }, []);
  const update = (next: Zoom) => {
    chooseZoom(next);
    setZoom(next);
    window.dispatchEvent(new Event(ZOOM_EVENT));
  };
  return [zoom, update];
}
