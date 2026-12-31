// What moves when it comes into sight: everything marked data-moves. How each looks before and on the way is in styles.css ("What moves").
// Before the page shows, early.ts lets it wait (`may-move`); without its code, or with Reduce Motion, it's all simply there.

export function startMoves() {
  const root = document.documentElement;
  if (!root.classList.contains("may-move")) return;
  root.classList.add("moves-ready");
  // A little inside the window, so that it's seen from the start.
  const seen = new IntersectionObserver((found) => found.forEach(({ isIntersecting, target }) => {
    if (!isIntersecting) return;
    seen.unobserve(target);
    target.closest("[data-moves]")!.classList.add("moves");
  }), { rootMargin: "0px 0px -18% 0px" });
  // One with a picture waits for what's under the picture (data-moves-at), so that all of it is in sight.
  document.querySelectorAll("[data-moves]").forEach((el) => seen.observe(el.querySelector("[data-moves-at]") ?? el));
  // The last ones on a page may never get that far up, and a page that all fits in the window never scrolls.
  const last = () => {
    if (window.innerHeight + window.scrollY > root.scrollHeight - 60) document.querySelectorAll("[data-moves]:not(.moves)").forEach((el) => el.classList.add("moves"));
  };
  window.addEventListener("scroll", last, { passive: true });
  last();
}
