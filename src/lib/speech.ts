import { useEffect, useState } from "react";

// Reads Korean aloud with the browser's built-in speech, and other languages to learn. Like the app, it only speaks
// when there's a real voice for the language, so the pronunciation is right.

/** Whether a voice is one for a language. Traditional Chinese voices speak otherwise. */
const speaks = (voice: SpeechSynthesisVoice, lang: string) => {
  const its = voice.lang.toLowerCase().replace("_", "-");
  return lang === "zh-Hans" ? /^(zh|cmn)(-hans)?(-cn|-sg)?$/.test(its) : its.split("-")[0] === lang;
};

function voices(lang: string): SpeechSynthesisVoice[] {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return [];
  return window.speechSynthesis.getVoices().filter((v) => speaks(v, lang));
}

/** Better-sounding voices first: Premium/Enhanced (Apple), then neural/online ones, then the rest. */
function rank(v: SpeechSynthesisVoice): number {
  const name = v.name.toLowerCase();
  if (name.includes("premium")) return 5;
  if (name.includes("enhanced")) return 4;
  if (name.includes("natural") || name.includes("neural")) return 3;
  if (name.includes("google") || name.includes("online")) return 2;
  return v.localService ? 1 : 0;
}

export function bestVoice(lang = "ko"): SpeechSynthesisVoice | null {
  return voices(lang).sort((a, b) => rank(b) - rank(a))[0] ?? null;
}

/** Other sound is about to play (a Listen button, the mic): a voice summary that's playing pauses. */
export const OTHER_SOUND = "korimal-other-sound";
export function otherSoundStarting() {
  window.dispatchEvent(new Event(OTHER_SOUND));
}

export function speak(text: string, lang = "ko") {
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

/** The voice in use for a language, Korean's when none is given, updating when the browser finishes loading its voices. */
export function useVoice(lang = "ko"): SpeechSynthesisVoice | null {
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
