import { isLanguage, rememberPicked } from "../lib/languages";
import { countStart } from "./count";
import { startMoves } from "./inSight";
import { startPlan } from "./notesToPlan";
import { startPastForm } from "./pastPieces";

/** What works on a public page: the list of languages, the menu, what moves, and the part that's the app's own code. */
export function startPage() {
  // Opened from one of the apps (early.ts), the logo doesn't lead home. A tap does nothing before this, either (styles.css).
  if (document.documentElement.classList.contains("from-app")) document.querySelector(".site-brand")?.removeAttribute("href");

  // The menu, and the lists of languages: they close with a press elsewhere, with Escape, and when another one opens.
  const lists = [...document.querySelectorAll<HTMLDetailsElement>(".site-menu, .language-list")];
  // Back from another page, the browser may still have one open.
  window.addEventListener("pageshow", () => lists.forEach((list) => { list.open = false; }));
  document.addEventListener("click", (e) => {
    const target = e.target as Element;
    lists.forEach((list) => { if (list.open && !list.contains(target)) list.open = false; });
    // Another language is another address, of the same place in the page. The account they sign in to takes the one they picked.
    const link = target.closest<HTMLAnchorElement>("a[data-language]");
    if (!link || !isLanguage(link.dataset.language)) return;
    rememberPicked(link.dataset.language);
    link.search = window.location.search;
    link.hash = window.location.hash;
  });
  document.addEventListener("keydown", (e) => {
    const at = document.activeElement, open = lists.filter((list) => list.open);
    // The innermost one first: the languages are in the menu on a phone.
    const list = open.reverse().find((l) => l.contains(at)) ?? open[0];
    if (e.key === "Escape" && list) {
      list.open = false;
      list.querySelector("summary")?.focus();
    }
    const languages = at?.closest<HTMLDetailsElement>(".language-list");
    if (!languages || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    languages.open = true;
    const links = [...languages.querySelectorAll("a")], now = links.indexOf(at as HTMLAnchorElement), down = e.key === "ArrowDown";
    const next = e.key === "Home" ? 0 : e.key === "End" ? links.length - 1 : now < 0 ? links.findIndex((a) => a.ariaCurrent) : (now + (down ? 1 : links.length - 1)) % links.length;
    links[Math.max(next, 0)].focus();
  });

  // /faq#cancel opens that question.
  const open = () => { const at = document.getElementById(window.location.hash.slice(1)); if (at instanceof HTMLDetailsElement) at.open = true; };
  window.addEventListener("hashchange", open);
  open();

  // The page may have been built last year.
  const year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  // What moves (DESIGN.md, section 13).
  startMoves();
  startPlan();
  startPastForm();

  countStart();

  // What's pressed there before its code is here is pressed again once it is.
  const island = document.querySelector<HTMLElement>("[data-island]");
  if (!island) return;
  const buttons = () => [...island.querySelectorAll("button")];
  let pressed = -1;
  const press = (e: Event) => {
    pressed = buttons().indexOf((e.target as Element).closest("button")!);
    if (pressed >= 0) island.setAttribute("aria-busy", "true");
  };
  island.addEventListener("click", press);
  void import("../islands").then(({ mount }) => mount(island)).then(() => {
    island.removeEventListener("click", press);
    island.removeAttribute("aria-busy");
    buttons()[pressed]?.click();
  });
}
