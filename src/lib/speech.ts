import { useEffect, useState } from "react";
import { learnedCode } from "../core/learned";
import { TAUGHT } from "./languages";

// Reads the language someone learns aloud with the browser's built-in speech (or another one, `lang`: a word of a duel). Like the app, it
// only speaks when there's a real voice for the language, so the pronunciation is right.

/** Whether a voice is one for a language. Traditional Chinese voices speak otherwise. */
const speaks = (voice: SpeechSynthesisVoice, lang: string) => {
  const its = voice.lang.toLowerCase().replace("_", "-");
  return lang === "zh-Hans" ? /^(zh|cmn)(-hans)?(-cn|-sg)?$/.test(its) : its.split("-")[0] === lang;
};

function voices(lang: string): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => speaks(v, lang));
}

/** Apple's joke voices and its robotic ones, which come before the real ones in the list ("Albert", "Eddy (Spanish (Mexico))"). */
const ODD = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|junior|kathy|organ|ralph|superstar|trinoids|whisper|wobble|zarvox|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley)\b/;

/** Better-sounding voices first: Premium/Enhanced (Apple), then neural/online ones, then the rest. */
function rank(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  if (ODD.test(name)) return -1;
  if (name.includes("premium")) return 5;
  if (name.includes("enhanced")) return 4;
  if (name.includes("natural") || name.includes("neural")) return 3;
  if (name.includes("google") || name.includes("online")) return 2;
  return v.localService ? 1 : 0;
}

/** The voice for a language. One from where its words are from comes first: Spanish is Latin America's here, and English the United States'. */
export function bestVoice(lang: string = learnedCode()): SpeechSynthesisVoice | null {
  const place = TAUGHT.find((l) => l.code === lang)?.speech.toLowerCase(), its = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const near = (v: SpeechSynthesisVoice) => (rank(v) < 0 ? 0 : its(v) === place ? 2 : lang === "es" && !/^es(-es)?$/.test(its(v)) ? 1 : 0);
  return voices(lang).sort((a, b) => near(b) - near(a) || rank(b) - rank(a) || Number(b.default) - Number(a.default))[0] ?? null;
}

/** Other sound is about to play (a Listen button, the mic): a voice summary that's playing pauses. */
export const OTHER_SOUND = "korimal-other-sound";
export function otherSoundStarting() {
  window.dispatchEvent(new Event(OTHER_SOUND));
}

export function speak(text: string, lang: string = learnedCode()) {
  const voice = bestVoice(lang);
  const trimmed = text.trim();
  if (!voice || !trimmed) return;
  otherSoundStarting();
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(trimmed);
  utterance.voice = voice;
  utterance.lang = voice.lang;
  utterance.rate = 0.85;   // a little slower, for learners
  window.speechSynthesis.speak(utterance);
}

/** The voice in use for a language, the learned one's when none is given, updating when the browser finishes loading its voices. */
export function useVoice(lang: string = learnedCode()): SpeechSynthesisVoice | null {
  const [voice, setVoice] = useState(() => bestVoice(lang));
  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const update = () => setVoice(bestVoice(lang));
    window.speechSynthesis.addEventListener("voiceschanged", update);
    update();
    return () => window.speechSynthesis.removeEventListener("voiceschanged", update);
  }, [lang]);
  return voice;
}
