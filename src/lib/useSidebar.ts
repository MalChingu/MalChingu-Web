import { useSyncExternalStore } from "react";
import { sidebarOpen, SIDEBARS_EVENT, toggleSidebar, type Sidebar } from "./sidebars";

const follow = (changed: () => void) => { window.addEventListener(SIDEBARS_EVENT, changed); return () => window.removeEventListener(SIDEBARS_EVENT, changed); };

/** Whether a sidebar is open, and what opens or closes it. */
export const useSidebar = (side: Sidebar): [boolean, () => void] => [useSyncExternalStore(follow, () => sidebarOpen(side), () => true), () => toggleSidebar(side)];
