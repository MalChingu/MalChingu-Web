import { placeOf } from "../lib/zoom";
import { PLAN_SEEN } from "./moving";

// The home page's first picture: the tutor's notes turn into the plan, once a visit and whenever the arrow between them is pressed. early.ts
// makes the days wait before anything shows, and which line became which day is in sample/guide.ts.
//
// Timeline, ms after the plan is in sight:
//     0  a marker goes over the first line
//   200  a copy of it lifts off and flies to its day, on an arc
//   720  it lands, and the day fills in
//   380  the next line starts, and so on
//  1920  the days that come from no line settle, one after the other
const AT = { mark: 0, fly: 200, land: 720, next: 380, rest: 1920, restGap: 90 };
const MARK = { duration: 260 };
/** `down` is ahead of the sideways curve (--ease-in-out), which bends the way there. */
const FLIGHT = { duration: 560, grows: 1.05, lands: 0.82, down: "cubic-bezier(0.4, 0, 0.1, 1)" };
const DAY = { duration: 300, rise: 6, waiting: 0.14 };
/** The day's number answers when its line lands. */
const NUMBER = { duration: 420, grows: 1.18, colour: "color-mix(in srgb, var(--accent-fill) 40%, var(--field))" };

export function startPlan() {
  const root = document.documentElement, hero = document.querySelector<HTMLElement>(".from-notes");
  if (!hero || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const days = [...hero.querySelectorAll<HTMLElement>(".day-item")], arrow = hero.querySelector<HTMLButtonElement>(".from-notes-arrow")!;
  let stop = () => {};
  /** From the start, also while it's still playing. */
  const start = () => {
    stop();
    root.classList.add("plan-waiting", "plan-ready");
    const now = play(hero, days);
    stop = now.stop;
    now.over.then(() => root.classList.remove("plan-waiting", "plan-ready"), () => { /* it was started again */ });
  };
  arrow.disabled = false;
  arrow.addEventListener("click", () => { seen.disconnect(); start(); });
  // Once some of the days are in sight: on a phone they're further down.
  const seen = new IntersectionObserver((found) => {
    if (!found.some((f) => f.isIntersecting)) return;
    seen.disconnect();
    try { sessionStorage.setItem(PLAN_SEEN, "1"); } catch { /* no storage */ }
    // The letters may still be on their way, and the lines are as long as they make them.
    let pressed = false;
    arrow.addEventListener("click", () => { pressed = true; }, { once: true });
    void Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 800))]).then(() => { if (!pressed) start(); });
  });
  if (!root.classList.contains("plan-waiting")) return;
  root.classList.add("plan-ready");
  seen.observe(days[2] ?? hero);
}

function play(hero: HTMLElement, days: HTMLElement[]): { over: Promise<void>; stop: () => void } {
  const style = getComputedStyle(document.documentElement), out = style.getPropertyValue("--ease-out"), inOut = style.getPropertyValue("--ease-in-out");
  const place = placeOf(hero), running: Animation[] = [], flying: HTMLElement[] = [];
  const move = (el: Element, frames: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => { running.push(el.animate(frames, { fill: "both", ...options })); };
  const fillIn = (day: HTMLElement, delay: number) => move(day.querySelector(".day-item-text")!,
    { opacity: [DAY.waiting, 1], transform: [`translateY(${DAY.rise}px)`, "none"] }, { duration: DAY.duration, delay, easing: out });

  const lines = [...hero.querySelectorAll<HTMLElement>("[data-became]")]
    .map((line) => ({ words: line.firstElementChild as HTMLElement, day: days.find((d) => d.dataset.day === line.dataset.became) }))
    .filter((l): l is { words: HTMLElement; day: HTMLElement } => !!l.day).sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day));

  // Everything is measured before anything is put in.
  const flights = lines.map(({ words, day }) => {
    const from = placeOf(words), title = placeOf(day.querySelector(".day-item-title")!);
    return { words, day, x: from.x - place.x - 10, y: from.y - place.y - 2, width: from.width, toX: title.x - place.x - 10, toY: title.y - place.y - 2 };
  });
  flights.forEach(({ words, day, x, y, width, toX, toY }, n) => {
    const start = n * AT.next, delay = start + AT.fly;
    move(words, { backgroundSize: ["0 100%", "100% 100%"] }, { duration: MARK.duration, delay: start + AT.mark, easing: out });
    // Sideways and down are on two elements with a curve each, which bends the way between them.
    const line = document.createElement("div"), paper = document.createElement("span");
    line.className = "flying-line";
    line.setAttribute("aria-hidden", "true");
    line.style.width = `${width + 20}px`;
    paper.append(...[...words.childNodes].map((node) => node.cloneNode(true)));
    line.append(paper);
    hero.append(line);
    flying.push(line);
    move(line, { transform: [`translateX(${x}px)`, `translateX(${toX}px)`] }, { duration: FLIGHT.duration, delay, easing: inOut });
    paper.style.transformOrigin = "0 0";
    move(paper, [{ transform: `translateY(${y}px) rotate(-1.5deg)` }, { transform: `translateY(${y + (toY - y) * 0.35}px) scale(${FLIGHT.grows})`, offset: 0.4 },
      { transform: `translateY(${toY}px) scale(${FLIGHT.lands})` }], { duration: FLIGHT.duration, delay, easing: FLIGHT.down });
    move(line, [{ opacity: 0 }, { opacity: 1, offset: 0.08 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration: FLIGHT.duration + 40, delay });
    const landed = start + AT.land;
    fillIn(day, landed);
    move(day.querySelector(".day-number")!, [{ transform: "none" }, { transform: `scale(${NUMBER.grows})`, background: NUMBER.colour, offset: 0.3 }, { transform: "none" }],
      { duration: NUMBER.duration, delay: landed, easing: "ease", fill: "none" });
  });
  days.filter((day) => !lines.some((l) => l.day === day)).forEach((day, n) => fillIn(day, AT.rest + n * AT.restGap));

  const clear = () => { flying.forEach((line) => line.remove()); running.forEach((a) => a.cancel()); };
  const over = Promise.all(running.map((a) => a.finished)).then(() => {
    clear();
    // The marker goes again, so the notes are as they were.
    lines.forEach(({ words }) => words.animate({ backgroundSize: ["100% 100%", "0 100%"] }, { duration: MARK.duration, easing: out }));
  });
  return { over, stop: clear };
}
