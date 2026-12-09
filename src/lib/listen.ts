// Listening through the browser's own speech recogniser (Chrome, Edge and Safari; free) and, for answers (Check
// Yourself, Past Form), also recording the answer for Whisper (the transcribe function, on Groq), which hears Korean
// better. Firefox has no recogniser: its microphone works only for answers, through Whisper. When Whisper can't be
// reached the browser's own guesses are used, as before.

import { supabase } from "./supabase";
import { SpeechGate } from "./speechGate";

interface RecognitionResultList { [index: number]: { length: number; [alt: number]: { transcript: string } }; length: number }
interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  phrases?: unknown[];
  start(): void;
  stop(): void;
  onresult: ((event: { results: RecognitionResultList }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const Recognizer = (): (new () => Recognition) | undefined => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};


export type Heard = { said: string[]; error?: string };

/** Tells the recogniser which answers to expect, where the browser can be told (Chrome's contextual phrases); it
 *  then hears them more readily. Elsewhere it does nothing. */
function expect(recognition: Recognition, expected: string[]) {
  const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (phrase: string, boost: number) => unknown }).SpeechRecognitionPhrase;
  if (!Phrase || !("phrases" in recognition) || expected.length === 0) return;
  try {
    recognition.phrases = expected.map((p) => new Phrase(p, 5));
  } catch {
    // An older version without contextual phrases: listen as usual.
  }
}

/** Whether the browser can record an answer for Whisper. */
const canRecord = () => typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

/** Whether there's a microphone button: the browser's recogniser, or (for answers sent to Whisper) recording. */
export const canListen = (whisper = false) => Recognizer() !== undefined || (whisper && canRecord());

/** The browser's own recogniser, once. */
function recognise(lang: "ko-KR" | "en-US", expected: string[]): { heard: Promise<Heard>; stop: () => void } {
  const R = Recognizer();
  if (!R) return { heard: Promise.resolve({ said: [], error: "unsupported" }), stop: () => {} };
  const recognition = new R();
  recognition.lang = lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 5;
  recognition.continuous = false;
  expect(recognition, expected);
  const heard = new Promise<Heard>((resolve) => {
    let said: string[] = [];
    let error: string | undefined;
    recognition.onresult = (event) => {
      const best = event.results[0];
      said = Array.from({ length: best?.length ?? 0 }, (_, i) => best[i].transcript.trim()).filter(Boolean);
    };
    recognition.onerror = (event) => { error = event.error; };
    recognition.onend = () => resolve({ said, error });
  });
  try {
    recognition.start();
  } catch {
    return { heard: Promise.resolve({ said: [], error: "busy" }), stop: () => {} };
  }
  return { heard, stop: () => recognition.stop() };
}

type Recording = { audio: Blob | null; speech: boolean; error?: string };

/** Records until the answer is over (see SpeechGate) or `stop`. `audio` is null when nothing was recorded. */
function record(): { done: Promise<Recording>; stop: () => void } {
  let stopNow = () => {};
  let stopped = false;
  const done = (async (): Promise<Recording> => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      return { audio: null, speech: false, error: (e as DOMException)?.name === "NotAllowedError" ? "not-allowed" : "audio-capture" };
    }
    const type = ["audio/webm", "audio/mp4"].find((t) => MediaRecorder.isTypeSupported?.(t)) ?? "";
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    const gate = new SpeechGate();
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 1024;
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const started = performance.now();
    return await new Promise<Recording>((resolve) => {
      let finished = false;
      let timer = 0;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearInterval(timer);
        recorder.onstop = () => {
          stream.getTracks().forEach((t) => t.stop());
          void context.close();
          const mime = (recorder.mimeType || type || "audio/webm").split(";")[0];
          resolve({ audio: chunks.length ? new Blob(chunks, { type: mime }) : null, speech: gate.heardSpeech });
        };
        if (recorder.state !== "inactive") recorder.stop(); else recorder.onstop(new Event("stop"));
      };
      stopNow = finish;
      if (stopped) { recorder.start(); finish(); return; }
      timer = window.setInterval(() => {
        analyser.getFloatTimeDomainData(samples);
        let sum = 0;
        for (const v of samples) sum += v * v;
        if (gate.feed(Math.sqrt(sum / samples.length), performance.now() - started)) finish();
      }, 100);
      recorder.start();
    });
  })();
  return { done, stop: () => { stopped = true; stopNow(); } };
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** What Whisper heard, or null when it couldn't be asked (no key, the free limit, offline): then the browser's
 *  guesses are used alone. Gives up after 8 seconds. */
async function transcribe(audio: Blob, expected: string[]): Promise<string[] | null> {
  try {
    const request = supabase.functions.invoke("transcribe", { body: { audio: await base64(audio), mime: audio.type, expected } });
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000));
    const reply = await Promise.race([request, timeout]);
    if (!reply || reply.error) return null;
    const said = (reply.data as { said?: unknown } | null)?.said;
    return Array.isArray(said) ? said.filter((s): s is string => typeof s === "string" && s.trim() !== "") : null;
  } catch {
    return null;
  }
}

/** Listens until the person stops talking. `said` holds the guesses, best first (empty if nothing was heard);
 *  `error` is set when the microphone wasn't allowed. `expected` is the answers it's likely to hear. With
 *  `whisper`, the answer is also recorded and sent to Whisper, whose text comes first. */
export function listenOnce(lang: "ko-KR" | "en-US", expected: string[] = [], whisper = false): { heard: Promise<Heard>; stop: () => void } {
  if (!whisper || !canRecord()) return recognise(lang, expected);
  const browser = Recognizer() ? recognise(lang, expected) : null;
  const recording = record();
  const heard = (async (): Promise<Heard> => {
    const rec = await recording.done;
    // A recording that couldn't start (no permission, no microphone) leaves the browser's recogniser to finish alone.
    if (!rec.error) browser?.stop();
    const own = browser ? await browser.heard : { said: [] as string[] };
    if (!rec.audio || !rec.speech) {
      return own.said.length ? own : { said: [], error: rec.error ?? own.error };
    }
    const whispered = await transcribe(rec.audio, expected);
    const said = Array.from(new Set([...(whispered ?? []), ...own.said]));
    return { said, error: said.length ? undefined : own.error };
  })();
  return { heard, stop: () => { recording.stop(); browser?.stop(); } };
}

/** What to tell the person when nothing usable came back. */
export function heardNothing(h: Heard): string {
  if (h.error === "not-allowed" || h.error === "service-not-allowed") return "Allow the microphone for this site to use this.";
  return "Didn't catch that. Try again a little closer to the microphone.";
}
