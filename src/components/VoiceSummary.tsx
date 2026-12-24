import { useEffect, useRef, useState } from "react";
import type { GuideSessionRow } from "../core/models";
import { OTHER_SOUND } from "../lib/speech";
import { useStore } from "../lib/store";
import { upgradeToPro } from "../lib/upgrade";
import { SILENCE, voiceSummaryURL } from "../lib/voiceSummary";
import { Icon } from "./Icon";
import { VOICE_SUMMARIES } from "../lib/features";
import { t } from "../core/text";

// Pro voice summaries: a guide day as a spoken lesson (an English and a Korean voice), to study by listening and
// answering out loud on a walk or a drive. Claude writes the script when it saves a Pro guide; the voice-summary
// function turns it into audio once. Free accounts see a locked Listen button that opens Upgrade to Pro.

const SKIP = 10;

/** 75 → "1:15". */
export function clock(seconds: number): string {
  const s = Number.isFinite(seconds) && seconds > 0 ? Math.floor(seconds) : 0;
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** The voice summary row on a guide day: the player on Pro (when the day has one), Listen with a Pro tag on free. */
export function VoiceSummary({ session, guideTitle }: { session: GuideSessionRow; guideTitle: string }) {
  const store = useStore();
  if (!VOICE_SUMMARIES) return null;
  if (store.plan === "free") {
    return (
      <button type="button" className="button compact voice-locked" aria-label={t("Listen: a voice summary of this day, with Pro")}
        onClick={(e) => upgradeToPro(e.currentTarget)}>
        <Icon name="headphones" size={18} /> {t("Listen")} <span className="voice-pro">{t("Pro")}</span>
      </button>
    );
  }
  if (store.plan !== "pro" || !session.voice_summary) return null;
  return <VoicePlayer session={session} guideTitle={guideTitle} />;
}

/** The one summary playing at a time: starting another pauses it. */
let playing: HTMLAudioElement | null = null;

function VoicePlayer({ session, guideTitle }: { session: GuideSessionRow; guideTitle: string }) {
  const audio = useRef<HTMLAudioElement>(null);
  const link = useRef<string | null>(null);
  const [state, setState] = useState<"idle" | "loading" | "playing" | "paused">("idle");
  const [failed, setFailed] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const title = `${t("Day {day}", { day: session.day_number })} · ${session.title}`;

  // A new script (Claude changed the day) needs a new link.
  useEffect(() => { link.current = null; }, [session.voice_summary]);

  // Other sound (a Listen button, the mic) pauses the summary.
  useEffect(() => {
    const pause = () => audio.current?.pause();
    window.addEventListener(OTHER_SOUND, pause);
    return () => window.removeEventListener(OTHER_SOUND, pause);
  }, []);

  // Leaving the page stops it, and gives up the lock screen controls.
  useEffect(() => () => {
    const el = audio.current;
    el?.pause();
    if (el && playing === el) {
      playing = null;
      if ("mediaSession" in navigator) {
        navigator.mediaSession.metadata = null;
        for (const action of ["play", "pause", "seekbackward", "seekforward", "seekto"] as MediaSessionAction[]) {
          try { navigator.mediaSession.setActionHandler(action, null); } catch { /* not supported */ }
        }
      }
    }
  }, []);

  const skip = (by: number) => {
    const el = audio.current;
    if (!el || !link.current) return;
    const end = Number.isFinite(el.duration) ? el.duration : duration;
    el.currentTime = Math.max(0, Math.min(end || 0, el.currentTime + by));
    setTime(el.currentTime);
  };

  const lockScreen = () => {
    if (!("mediaSession" in navigator)) return;
    const media = navigator.mediaSession;
    try {
      media.metadata = new MediaMetadata({
        title, artist: "Korimal", album: guideTitle,
        artwork: [{ src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
      });
    } catch { /* MediaMetadata missing */ }
    const on = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
      try { media.setActionHandler(action, handler); } catch { /* not supported */ }
    };
    on("play", () => void audio.current?.play());
    on("pause", () => audio.current?.pause());
    on("seekbackward", () => skip(-SKIP));
    on("seekforward", () => skip(SKIP));
    on("seekto", (d) => { if (audio.current && d.seekTime != null) audio.current.currentTime = d.seekTime; });
  };

  async function play() {
    const el = audio.current;
    if (!el) return;
    setFailed(false);
    window.speechSynthesis?.cancel();
    if (playing && playing !== el) playing.pause();
    playing = el;
    if (!link.current) {
      setState("loading");
      // Played from the tap, so the browser allows the real audio once its link arrives.
      el.src = SILENCE;
      el.play().catch(() => undefined);
      const answer = await voiceSummaryURL(session.id);
      if ("error" in answer) {
        setState("idle");
        setFailed(true);
        return;
      }
      link.current = answer.url;
      el.src = answer.url;
    }
    try {
      await el.play();
    } catch {
      setState(link.current ? "paused" : "idle");
    }
  }

  const real = () => !!link.current && audio.current?.src === link.current;
  const busy = state === "loading";
  return (
    <div className="voice-summary" aria-label={t("Voice Summary")} role="group">
      <div className="voice-head">
        <span className="section-title"><Icon name="headphones" size={16} /> {t("Voice Summary")}</span>
        <span className="small muted voice-time" aria-live="off">{clock(time)} / {clock(duration)}</span>
      </div>
      <div className="voice-controls">
        <button type="button" className="voice-skip" aria-label={t("Back 10 Seconds")} title={t("Back 10 Seconds")}
          disabled={!link.current} onClick={() => skip(-SKIP)}>
          <Icon name="back10" size={22} /><span aria-hidden="true">10</span>
        </button>
        <button type="button" className={`round-button accent voice-play ${busy ? "busy" : ""}`}
          aria-label={state === "playing" ? t("Pause") : busy ? t("Getting the audio") : t("Play")} disabled={busy}
          onClick={() => (state === "playing" ? audio.current?.pause() : void play())}>
          {busy ? <span className="spinner" aria-hidden="true" />
            : <Icon name={state === "playing" ? "pause" : "play"} size={20} strokeWidth={2.6} />}
        </button>
        <button type="button" className="voice-skip" aria-label={t("Forward 10 Seconds")} title={t("Forward 10 Seconds")}
          disabled={!link.current} onClick={() => skip(SKIP)}>
          <Icon name="forward10" size={22} /><span aria-hidden="true">10</span>
        </button>
        <input type="range" className="voice-seek" aria-label={t("Position")} min={0} max={Math.max(1, Math.floor(duration))}
          step={1} value={Math.min(Math.floor(time), Math.max(1, Math.floor(duration)))} disabled={!duration}
          onChange={(e) => {
            const el = audio.current;
            if (el && link.current) { el.currentTime = Number(e.target.value); setTime(el.currentTime); }
          }} />
      </div>
      {failed && <p className="small muted">{t("Audio isn't ready yet. Try again in a moment.")}</p>}
      <audio ref={audio} preload="none"
        onPlay={() => { if (real()) { setState("playing"); lockScreen(); } }}
        onPause={() => { if (real()) setState("paused"); }}
        onEnded={() => { if (real()) setState("paused"); }}
        onTimeUpdate={(e) => { if (real()) setTime(e.currentTarget.currentTime); }}
        onDurationChange={(e) => { if (real() && Number.isFinite(e.currentTarget.duration)) setDuration(e.currentTarget.duration); }}
        onError={() => {
          // The link may have run out (6 hours): the next play asks for a new one.
          if (real()) { link.current = null; setState("idle"); setFailed(true); }
        }} />
    </div>
  );
}
