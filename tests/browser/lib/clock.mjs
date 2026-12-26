// The day the tests run on. Normally it's today. KORIMAL_TODAY moves the clock of the tests and of the site together, so the
// same tests can run on days that go wrong more easily (the `dates` suite does):
//
//   KORIMAL_TODAY=2028-02-29T10:00 node tests/browser/today.mjs
//   TZ=Europe/Rome KORIMAL_TODAY=2027-03-28T01:50 node tests/browser/today.mjs      (the clocks change at 2:00)
//
// The clock keeps running from there. Imported before anything that asks what day it is.
const wanted = process.env.KORIMAL_TODAY;
/** How far the clock is moved, in milliseconds. */
export const MOVED = wanted ? new Date(wanted).getTime() - Date.now() : 0;
if (Number.isNaN(MOVED)) throw new Error(`KORIMAL_TODAY isn't a date: ${wanted}`);

/** Moves the clock where it runs. Sent to the site's pages as it is, so it can use nothing from outside. */
export function moveClock(ms) {
  const Real = Date;
  globalThis.Date = class extends Real {
    constructor(...args) { if (args.length) super(...args); else super(Real.now() + ms); }
    static now() { return Real.now() + ms; }
  };
}
if (MOVED) moveClock(MOVED);

/** What chance picks (the cards of a round, a suggested picture) is the same in every run, so a failure can be repeated.
 *  KORIMAL_CHANCE=2 picks something else, the same every time too. */
export const CHANCE = Number(process.env.KORIMAL_CHANCE ?? 1);
/** Replaces Math.random where it runs (mulberry32). Sent to the site's pages as it is, like moveClock. */
export function fixChance(seed) {
  let state = seed * 0x9e3779b9;
  Math.random = () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
