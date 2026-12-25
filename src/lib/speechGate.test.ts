// Suites: voice
import { describe, expect, it } from "vitest";
import { SpeechGate } from "./speechGate";

/** Feeds readings every 100 ms; the time (ms) the gate said the answer was over, or -1. */
function endsAt(levels: number[]): { at: number; speech: boolean } {
  const gate = new SpeechGate();
  for (let i = 0; i < levels.length; i++) {
    if (gate.feed(levels[i], (i + 1) * 100)) return { at: (i + 1) * 100, speech: gate.heardSpeech };
  }
  return { at: -1, speech: gate.heardSpeech };
}

describe("when a recorded answer is over", () => {
  it("ends 1.2 s after speech stops", () => {
    const levels = [...Array(5).fill(0), ...Array(8).fill(0.1), ...Array(30).fill(0)];
    expect(endsAt(levels)).toEqual({ at: 2600, speech: true });
  });
  it("gives up after 5 s with no speech, and a single click isn't speech", () => {
    const levels = [0, 0, 0.3, ...Array(60).fill(0)];
    expect(endsAt(levels)).toEqual({ at: 5000, speech: false });
  });
  it("never records more than 10 s", () => {
    expect(endsAt(Array(200).fill(0.1))).toEqual({ at: 10_000, speech: true });
  });
  it("a short pause mid-answer doesn't end it", () => {
    const levels = [...Array(5).fill(0.1), ...Array(8).fill(0), ...Array(5).fill(0.1), ...Array(20).fill(0)];
    expect(endsAt(levels).at).toBe(3100);
  });
});
