// When a recorded answer is over: the same rule on the web, Android and iPhone/iPad. Speech is a level above
// SPEECH_LEVEL for at least 2 readings in a row; once there has been speech, 1.2 s of quiet ends it. Nothing is ever
// longer than 10 s, and with no speech at all it gives up after 5 s.

export const SPEECH_LEVEL = 0.02;
export const QUIET_MS = 1200;
export const MAX_MS = 10_000;
export const NO_SPEECH_MS = 5000;

export class SpeechGate {
  private loud = 0;
  private quietSince = -1;
  /** Whether anyone spoke: without speech, nothing is sent to be transcribed. */
  heardSpeech = false;

  /** A level reading (RMS, 0–1) at `at` ms since recording started: true once the answer is over. */
  feed(level: number, at: number): boolean {
    if (level >= SPEECH_LEVEL) {
      this.loud += 1;
      if (this.loud >= 2) this.heardSpeech = true;
      this.quietSince = -1;
    } else {
      this.loud = 0;
      if (this.quietSince < 0) this.quietSince = at;
    }
    if (at >= MAX_MS) return true;
    if (!this.heardSpeech) return at >= NO_SPEECH_MS;
    return this.quietSince >= 0 && at - this.quietSince >= QUIET_MS;
  }
}
