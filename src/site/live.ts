import { copyText } from "../lib/clipboard";
import { isLanguage, rememberPicked } from "../lib/languages";
import { onlyInSight } from "./moving";
import { startPlan } from "./notesToPlan";
import { startPastForm } from "./pastPieces";

/** What works on a public page: the language select, the menu, copying the address, and the part that's the app's own code. */
export function startPage() {
  const root = document.documentElement;

  // Another language is another address. The account they sign in to takes the one they picked.
  const pick = (code: string | undefined) => { if (isLanguage(code)) rememberPicked(code); };
  document.addEventListener("change", (e) => {
    const select = (e.target as Element).closest<HTMLSelectElement>("select[data-languages]");
    if (!select) return;
    pick(select.value);
    window.location.assign(select.selectedOptions[0].dataset.path! + window.location.search + window.location.hash);
  });
  // Back from another page, the browser may still show what was picked there.
  window.addEventListener("pageshow", () => document.querySelectorAll<HTMLSelectElement>("select[data-languages]").forEach((s) => { s.value = root.lang; }));

  const menu = document.querySelector<HTMLDetailsElement>(".site-menu");
  document.addEventListener("click", (e) => {
    const target = e.target as Element;
    pick(target.closest<HTMLElement>("a[data-language]")?.dataset.language);
    if (menu?.open && !menu.contains(target)) menu.open = false;
    const copy = target.closest<HTMLElement>("[data-copy]");
    if (copy) void copyText(copy.dataset.copy!)?.then(() => { copy.textContent = copy.dataset.copied!; });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape" || !menu?.open) return;
    menu.open = false;
    menu.querySelector("summary")?.focus();
  });

  // /faq#cancel opens that question.
  const open = () => { const at = document.getElementById(window.location.hash.slice(1)); if (at instanceof HTMLDetailsElement) at.open = true; };
  window.addEventListener("hashchange", open);
  open();

  // The page may have been built last year.
  const year = document.querySelector("[data-year]");
  if (year) year.textContent = String(new Date().getFullYear());

  // What moves (DESIGN.md, section 13).
  window.addEventListener("pageswap", (e) => { if ((e as PageSwapEvent).viewTransition) onlyInSight(); });
  startPlan();
  startPastForm();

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
