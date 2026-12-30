import { Fragment, useState, type ReactNode } from "react";
import { koreanWordGaps } from "../core/koreanWords";
import { learnedCode, learnedToSay, learnedUnspaced } from "../core/learned";
import { canListen, heardNothing, listenOnce, type Heard } from "../lib/listen";
import { learnedLanguage } from "../lib/language";
import { Icon } from "./Icon";
import { t, unspaced } from "../core/text";

/** Text with a faint dot in the gaps between Korean words (주말에 · 뭐 · 했어요?), for someone who learns Korean. The dot is drawn
 *  by CSS, so it isn't part of the text: copying gives plain spaces. */
export function KoreanText({ text }: { text: string }) {
  const gaps = learnedCode() === "ko" ? koreanWordGaps(text) : [];
  if (gaps.length === 0) return <>{wholeWords(text)}</>;
  const parts: ReactNode[] = [];
  let from = 0;
  gaps.forEach((gap, i) => {
    parts.push(<Fragment key={`text${i}`}>{wholeWords(text.slice(from, gap))}</Fragment>, <span key={i} className="kw-gap"> </span>);
    from = gap + 1;
  });
  parts.push(<Fragment key="end">{wholeWords(text.slice(from))}</Fragment>);
  return <>{parts}</>;
}

/** Chinese and Japanese wrap anywhere, so the Korean words in them are marked, to stay in one piece (styles.css), and so is an ending with
 *  its hyphen in any language (-이었어요). In a page in another writing, the Chinese or Japanese someone learns is marked, for its own font. */
function wholeWords(text: string): ReactNode {
  if (!unspaced()) {
    if (!learnedUnspaced()) {
      const parts = text.split(/(-[가-힣]+)/);
      return parts.length === 1 ? text : parts.map((part, i) => (i % 2 ? <span key={i} className="ending">{part}</span> : part));
    }
    return text.split(/((?:[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々]|(?<=[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー])[。、，？！])+)/u)
      .map((part, i) => (i % 2 ? <span key={i} lang={learnedCode()}>{part}</span> : part));
  }
  return text.split(/(\p{Script=Hangul}+)/u).map((part, i) => (i % 2 ? <span key={i} className="korean-word">{part}</span> : part));
}

/** A title or a name with words of the language they learn in it: marked as those, without the dots between Korean words. */
export const NamedText = ({ text }: { text: string }) => <>{wholeWords(text)}</>;

/** Only the Korean in an answer, or whichever language they learn, for reading it aloud: "갔어요 (gasseoyo)" → "갔어요". */
export function koreanToSay(text: string): string {
  if (learnedCode() !== "ko") return learnedToSay(text);
  const plain = text.replace(/[(（][^)）]*[)）]/g, " ").replace(/\[[^\]]*\]/g, " ");
  const runs = plain.match(/[ᄀ-ᇿ㄰-㆏가-힯][ᄀ-ᇿ㄰-㆏가-힯\s.,?!…~]*/g) ?? [];
  return runs.map((r) => r.trim()).filter(Boolean).join(", ");
}

/** A microphone button: listens once and hands back what was heard. Hidden where the browser can't listen. */
export function MicButton({ lang = learnedLanguage().speech, label, onHeard, size = 20, expected = [], whisper = false }: {
  /** What it listens for: the language they learn, unless it's their own (lib/language.ts). */
  lang?: string; label: string; onHeard: (heard: Heard) => void; size?: number;
  /** The answers it's likely to hear, to help the recogniser. */
  expected?: string[];
  /** An answer (a Past Form card): also recorded and sent to Whisper, which hears Korean better. */
  whisper?: boolean;
}) {
  const [listening, setListening] = useState<{ stop: () => void } | null>(null);
  if (!canListen(whisper)) return null;
  const start = async () => {
    if (listening) { listening.stop(); return; }
    const session = listenOnce(lang, expected, whisper);
    setListening(session);
    const heard = await session.heard;
    setListening(null);
    onHeard(heard);
  };
  return (
    <button type="button" className={`icon-button mic ${listening ? "listening" : ""}`} aria-label={listening ? t("Stop listening") : label}
      title={listening ? t("Listening… tap to stop") : label} aria-pressed={!!listening}
      onClick={(e) => { e.stopPropagation(); void start(); }}>
      <Icon name="mic" size={size} />
    </button>
  );
}

export { heardNothing };
