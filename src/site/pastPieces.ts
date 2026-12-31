import { placeOf } from "../lib/zoom";

// How the verb on the home page goes into the past (PastForm.tsx draws it finished).
//
// Timeline, ms after it's in sight, or after another verb is asked for:
//     0  the word as it is now, in the middle
//   450  its ending drops off
//   620  what stays moves over to make room
//   700  ㅆ slides under the last letter that stays, which becomes one with it at 930 (English has no such letter: what's added comes sooner)
//  1060  the new ending joins, letter by letter
const AT = { drop: 450, room: 620, slide: 700, one: 930, join: { withSlide: 1060, alone: 760 } };
const DROP = { duration: 280, fall: "0.55em", turn: 14 };
const ROOM = { duration: 380 };
const SLIDE = { duration: 260, from: "0.7em" };
const ONE = { duration: 180, blur: "4px" };
const JOIN = { duration: 300, from: "0.35em", gap: 70 };

export function startPastForm() {
  const card = document.querySelector<HTMLElement>("[data-past-form]");
  if (!card) return;
  const verbs = [...card.querySelectorAll<HTMLElement>("[data-verb]")], still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let at = 0, running: Animation[] = [];
  const show = () => {
    running.forEach((a) => a.cancel());
    running = still.matches ? [] : pieces(verbs[at].querySelector<HTMLElement>(".past-word")!);
  };
  card.querySelector("button")!.addEventListener("click", () => {
    seen.disconnect();
    at = (at + 1) % verbs.length;
    verbs.forEach((verb, n) => { verb.hidden = n !== at; });
    show();
  });
  card.dataset.live = "";
  // It waits as the word is now until all of it is in sight.
  const seen = new IntersectionObserver((found) => {
    if (!found.some((f) => f.isIntersecting)) return;
    seen.disconnect();
    running.forEach((a) => a.play());
  }, { threshold: 0.9 });
  show();
  running.forEach((a) => a.pause());
  seen.observe(card);
}

function pieces(word: HTMLElement): Animation[] {
  const style = getComputedStyle(document.documentElement), out = style.getPropertyValue("--ease-out"), inOut = style.getPropertyValue("--ease-in-out");
  const running: Animation[] = [], part = (name: string) => word.querySelector<HTMLElement>(`.${name}`);
  // What starts later is as it was until then, and what's over is as the page has it.
  const move = (el: Element | null, frames: PropertyIndexedKeyframes, delay: number, duration: number, easing: string) => {
    if (el) running.push(el.animate(frames, { delay, duration, easing, fill: "backwards" }));
  };
  const joins = part("joins")!, slides = part("slides"), drops = part("drops"), letters = [...joins.querySelectorAll(":scope > span:not(.drops)")];
  /** How much wider the finished word is than what it starts as: half of that is how far it moves over. */
  const wider = placeOf(joins).width - (drops ? placeOf(drops).width : 0);

  move(drops, { opacity: [1, 0], transform: ["none", `translateY(${DROP.fall}) rotate(${DROP.turn}deg)`] }, AT.drop, DROP.duration, "ease-in");
  move(word, { transform: [`translateX(${wider / 2}px)`, "none"] }, AT.room, ROOM.duration, inOut);
  if (slides) {
    move(slides, { opacity: [0, 1, 1], transform: [`translateY(${SLIDE.from})`, "none", "none"] }, AT.slide, SLIDE.duration + ONE.duration / 2, out);
    move(part("was"), { opacity: [1, 0], filter: ["blur(0)", `blur(${ONE.blur})`] }, AT.one, ONE.duration, "ease");
    move(part("is"), { opacity: [0, 1], filter: [`blur(${ONE.blur})`, "blur(0)"] }, AT.one, ONE.duration, "ease");
  }
  letters.forEach((letter, n) => move(letter, { opacity: [0, 1], transform: [`translateX(${JOIN.from})`, "none"] },
    (slides ? AT.join.withSlide : AT.join.alone) + n * JOIN.gap, JOIN.duration, out));
  return running;
}
