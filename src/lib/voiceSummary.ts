// Pro voice summaries: the link to a guide day's audio, made by the voice-summary function with Google Cloud
// Text-to-Speech (once, then kept). See supabase/functions/voice-summary in the iPhone/Mac repo.

import { supabase } from "./supabase";

/** Why there's no link: the account isn't Pro, or the audio can't be had right now (being made, no key, offline). */
export type VoiceSummaryError = "pro" | "unavailable";

/** The day's audio (a signed link, valid for 6 hours), or why not. Making it can take a while the first time. */
export async function voiceSummaryURL(sessionId: string): Promise<{ url: string } | { error: VoiceSummaryError }> {
  try {
    const { data, error } = await supabase.functions.invoke("voice-summary", { body: { session_id: sessionId } });
    if (error) {
      const status = (error as { context?: Response }).context?.status;
      return { error: status === 403 ? "pro" : "unavailable" };
    }
    const url = (data as { url?: unknown } | null)?.url;
    return typeof url === "string" && url ? { url } : { error: "unavailable" };
  } catch {
    return { error: "unavailable" };
  }
}

/** A moment of silence, played straight from the tap so the browser lets the audio play once its link arrives
 *  (Safari only allows playback that starts from a tap). */
export const SILENCE = "data:audio/mpeg;base64,//NExAAAAANIAAAAAExBTUUzLjEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExFMAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVTEFNRTMu//NExKYAAANIAAAAADEwMFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV//NExKwAAANIAAAAAFVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
