// Listening through the browser's own speech recogniser (Chrome, Edge and Safari; free) and, for answers (Practice,
// Past Form), also recording the answer for Whisper (the transcribe function, on Groq), which hears learners
// better. Firefox has no recogniser: its microphone works only for answers, through Whisper. When Whisper can't be
// reached the browser's own guesses are used, as before.

import { account } from "./account";
import { supabase } from "./supabase";
import { SpeechGate } from "./speechGate";
import { otherSoundStarting } from "./speech";
import { learnedCode } from "../core/learned";
import { t } from "../core/text";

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

/** Set once the browser has said it can't take expected answers (Chrome's online recogniser: "phrases-not-supported",
 *  which ends listening at once): from then on it isn't told. */
let phrasesRefused = false;

/** Tells the recogniser which answers to expect, where the browser can be told (Chrome's contextual phrases); it
 *  then hears them more readily. Elsewhere it does nothing. */
function expect(recognition: Recognition, expected: string[]) {
  const Phrase = (window as unknown as { SpeechRecognitionPhrase?: new (phrase: string, boost: number) => unknown }).SpeechRecognitionPhrase;
  if (phrasesRefused || !Phrase || !("phrases" in recognition) || expected.length === 0) return;
  try {
    recognition.phrases = expected.map((p) => new Phrase(p, 5));
  } catch {
    // An older version without contextual phrases: listen as usual.
  }
}

/** Whether the browser can record an answer for Whisper, which needs an account. */
const canRecord = () => account.exists && typeof navigator !== "undefined" && !!navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== "undefined";

/** Whether there's a microphone button: the browser's recogniser, or (for answers sent to Whisper) recording. */
export const canListen = (whisper = false) => Recognizer() !== undefined || (whisper && canRecord());

/** The browser's own recogniser, once. If it refuses the expected answers, it starts again without them. */
function recognise(lang: string, expected: string[]): { heard: Promise<Heard>; stop: () => void } {
  const R = Recognizer();
  if (!R) return { heard: Promise.resolve({ said: [], error: "unsupported" }), stop: () => {} };
  let current: Recognition | null = null;
  let stopped = false;
  const once = (): Promise<Heard> => new Promise<Heard>((resolve) => {
    const recognition = new R();
    current = recognition;
    recognition.lang = lang;
    recognition.interimResults = false;
    recognition.maxAlternatives = 5;
    recognition.continuous = false;
    expect(recognition, expected);
    let said: string[] = [];
    let error: string | undefined;
    recognition.onresult = (event) => {
      const best = event.results[0];
      said = Array.from({ length: best?.length ?? 0 }, (_, i) => best[i].transcript.trim()).filter(Boolean);
    };
    recognition.onerror = (event) => { error = event.error; };
    recognition.onend = () => resolve({ said, error });
    try {
      recognition.start();
    } catch {
      resolve({ said: [], error: "busy" });
    }
  });
  const heard = (async () => {
    const first = await once();
    if (first.error !== "phrases-not-supported" || stopped) return first;
    phrasesRefused = true;
    return await once();
  })();
  return { heard, stop: () => { stopped = true; current?.stop(); } };
}

type Recording = { audio: Blob | null; speech: boolean; error?: string };

/** Records until the answer is over (see SpeechGate) or `stop`. `audio` is null when nothing was recorded.
 *  `context` is made in the tap itself: Safari only lets sound be measured from one made then. */
function record(context: AudioContext | null): { done: Promise<Recording>; stop: () => void } {
  let stopNow = () => {};
  let stopped = false;
  const done = (async (): Promise<Recording> => {
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      void context?.close();
      return { audio: null, speech: false, error: (e as DOMException)?.name === "NotAllowedError" ? "not-allowed" : "audio-capture" };
    }
    const type = ["audio/webm", "audio/mp4"].find((type) => MediaRecorder.isTypeSupported?.(type)) ?? "";
    const recorder = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    const gate = new SpeechGate();
    // Where sound can't be measured (no AudioContext, or one the browser keeps paused), the levels read as silence:
    // the answer then ends after NO_SPEECH_MS and is sent all the same (see listenOnce).
    let analyser: AnalyserNode | null = null;
    try {
      if (context) {
        await context.resume().catch(() => {});
        analyser = context.createAnalyser();
        analyser.fftSize = 1024;
        context.createMediaStreamSource(stream).connect(analyser);
      }
    } catch {
      analyser = null;
    }
    const samples = new Float32Array(1024);
    const started = performance.now();
    return await new Promise<Recording>((resolve) => {
      let finished = false;
      let timer = 0;
      const finish = () => {
        if (finished) return;
        finished = true;
        window.clearInterval(timer);
        recorder.onstop = () => {
          stream.getTracks().forEach((track) => track.stop());
          void context?.close();
          const mime = (recorder.mimeType || type || "audio/webm").split(";")[0];
          resolve({ audio: chunks.length ? new Blob(chunks, { type: mime }) : null, speech: gate.heardSpeech });
        };
        if (recorder.state !== "inactive") recorder.stop(); else recorder.onstop(new Event("stop"));
      };
      stopNow = finish;
      if (stopped) { recorder.start(); finish(); return; }
      timer = window.setInterval(() => {
        let sum = 0;
        if (analyser && context?.state === "running") {
          analyser.getFloatTimeDomainData(samples);
          for (const v of samples) sum += v * v;
        }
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
    const learning = learnedCode();
    const request = supabase.functions.invoke("transcribe", { body: { audio: await base64(audio), mime: audio.type, expected, ...(learning !== "ko" && { learning }) } });
    const timeout = new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 8000));
    const reply = await Promise.race([request, timeout]);
    if (!reply || reply.error) return null;
    const said = (reply.data as { said?: unknown } | null)?.said;
    return Array.isArray(said) ? said.filter((s): s is string => typeof s === "string" && s.trim() !== "") : null;
  } catch {
    return null;
  }
}

/** Listens until the person stops talking, in `lang` ("ko-KR"; an answer for Whisper is always in the language they learn). `said` holds the guesses, best first (empty if nothing was heard);
 *  `error` is set when the microphone wasn't allowed. `expected` is the answers it's likely to hear. With
 *  `whisper`, the answer is also recorded and sent to Whisper, whose text comes first. */
export function listenOnce(lang: string, expected: string[] = [], whisper = false): { heard: Promise<Heard>; stop: () => void } {
  otherSoundStarting();
  if (!whisper || !canRecord()) return recognise(lang, expected);
  const browser = Recognizer() ? recognise(lang, expected) : null;
  let context: AudioContext | null = null;
  try {
    context = new AudioContext();
  } catch {
    context = null;
  }
  const recording = record(context);
  const heard = (async (): Promise<Heard> => {
    const rec = await recording.done;
    // A recording that couldn't start (no permission, no microphone) leaves the browser's recogniser to finish alone.
    if (!rec.error) browser?.stop();
    const own = browser ? await browser.heard : { said: [] as string[] };
    // Nothing recorded, or the browser heard it and the recording didn't pick up speech: the browser's guesses.
    // When neither heard speech, the recording is still sent (a quiet microphone): Whisper's text for silence is
    // dropped by the transcribe function.
    if (!rec.audio || (!rec.speech && own.said.length)) {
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
  if (h.error === "not-allowed" || h.error === "service-not-allowed") return t("Allow the microphone for this site to use this.");
  return t("Didn't catch that. Try again a little closer to the microphone.");
}
