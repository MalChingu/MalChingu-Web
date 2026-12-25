import { useEffect, useId, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode, type TouchEvent as ReactTouchEvent, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import { posLabel, type DisplayMode, type Example, type PartOfSpeech, type Word } from "../core/models";
import type { HintWord } from "../core/hints";
import { attempts, isKnown, isMastered, type WordProgress } from "../core/progress";
import { displayRomanization, romanize } from "../core/romanizer";
import { speak, useKoreanVoice } from "../lib/speech";
import { useStore } from "../lib/store";
import { streakHeat } from "../core/streak";
import { Icon, type IconName } from "./Icon";
import { pageZoom } from "../lib/zoom";
import { t, textLanguage, tn } from "../core/text";


export function Card({ children, className = "", padding = 18, id }: { children: ReactNode; className?: string; padding?: number; id?: string }) {
  return <div id={id} className={`glass card ${className}`} style={{ padding }}>{children}</div>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <div className="section-title">{children}</div>;
}

export function PosTag({ pos }: { pos: PartOfSpeech }) {
  return <span className="pos-tag">{t(posLabel[pos]).toUpperCase()}</span>;
}

/** The Korean side of a word, honouring the Korean / Romanization / Both setting. Here, in lists and in sentences, a word
 *  of a language in our alphabet (Spanish) is written as it's read, so it has no reading under it. */
export function KoreanHeadline({ word, mode = "both", size = 52 }: { word: Word; mode?: DisplayMode; size?: number }) {
  const reading = displayRomanization(word);
  return (
    <div className="headline">
      {/* Smaller on a narrow phone, so a long word or phrase fits without breaking inside a word. */}
      {mode !== "romanization" && <div className="headline-hangul" style={{ fontSize: `min(${size}px, ${(size * 0.22).toFixed(1)}vw)` }} lang="ko">{word.hangul}</div>}
      {(mode === "romanization" || (mode === "both" && reading !== word.hangul)) && (
        <div className={mode === "romanization" ? "headline-hangul" : "headline-roman"}
          style={mode === "romanization" ? { fontSize: `min(${size * 0.8}px, ${(size * 0.18).toFixed(1)}vw)` } : undefined}>
          {reading}
        </div>
      )}
    </div>
  );
}

/** A speaker icon that reads Korean aloud. Hidden when the browser has no Korean voice. */
export function SpeakButton({ text, size = 20 }: { text: string; size?: number }) {
  const voice = useKoreanVoice();
  if (!voice) return null;
  return (
    <button type="button" className="icon-button" aria-label={t("Listen")} onClick={(e) => { e.stopPropagation(); speak(text); }}>
      <Icon name="speaker" size={size} />
    </button>
  );
}

/** A hint sentence with each word's English underneath (the asked-about word, and words the app doesn't know, have
 *  none). See core/hints. */
export function GlossedKorean({ words }: { words: HintWord[] }) {
  return (
    <span className="glossed" lang="ko">
      {words.map((w, i) => (
        <span key={i} className={`glossed-word ${w.target ? "target" : ""}`}>
          <span>{w.text}</span>
          <span className="glossed-english" lang={textLanguage()}>{w.english ?? "\u00a0"}</span>
        </span>
      ))}
    </span>
  );
}

/** One example sentence. `showEnglish` is off when it's used as a quiz hint; `glossed` (a hint at a level that gets
 *  English) shows each word's English under it. */
export function ExampleView({ example, showEnglish = true, glossed }: { example: Example; showEnglish?: boolean; glossed?: HintWord[] | null }) {
  const reading = example.romanization || romanize(example.korean);
  return (
    // Hangul, then romanization, then the English, with Listen on the right, in line with them (like a tense's row).
    <div className="example">
      <div className="example-text">
        {glossed ? <div className="example-korean"><GlossedKorean words={glossed} /></div>
          : <div className="example-korean" lang="ko">{example.korean}</div>}
        {reading !== example.korean && <div className="muted">{reading}</div>}
        {showEnglish && <div>{example.english}</div>}
      </div>
      <SpeakButton text={example.korean} />
    </div>
  );
}

/** A word in a list, with its streak badge. `change` (Round Complete) shows what the round did to the streak: a green
 *  flame when it went up, a red one when it went down; without it, the badge is grey, orange once known, or a seal. */
export function WordRow({ word, progress, onClick, change }: {
  word: Word; progress?: WordProgress; onClick?: () => void; change?: "up" | "down";
}) {
  const reading = displayRomanization(word);
  return (
    <button type="button" className="word-row" onClick={onClick}>
      <span className="word-row-left">
        <span className="word-row-hangul" lang="ko">{word.hangul}</span>
        {reading !== word.hangul && <span className="muted small">{reading}</span>}
      </span>
      <span className="word-row-right">
        <span className="word-row-meaning">{word.meanings[0]}</span>
        {progress && attempts(progress) > 0 && (
          change ? (
            <span className={`small streak-change ${change === "up" ? "good" : "bad"}`}
              aria-label={change === "up" ? t("Streak up to {n}", { n: progress.streak }) : t("Streak down to {n}", { n: progress.streak })}>
              <Icon name="flame" size={13} /> {progress.streak}
            </span>
          ) : (
            <span className={`small ${isMastered(progress) ? "good" : isKnown(progress) ? "orange" : "muted"}`} aria-label={t("Streak {n}", { n: progress.streak })}>
              <Icon name={isMastered(progress) ? "seal" : "flame"} size={13} /> {progress.streak}
            </span>
          )
        )}
      </span>
    </button>
  );
}

/** The daily streak: an outlined star (orange once there's a streak) with the number of days inside. */
export function StreakStar({ days, size = 70 }: { days: number; size?: number }) {
  const label = tn(days, "{n}-day streak", "{n}-day streak");
  const heat = streakHeat(days);
  return (
    <span className={`streak-star heat-${heat}`} role="img" aria-label={label} title={label} style={{ width: size, height: size }}>
      <Icon name="star" size={size} strokeWidth={1.6} className="streak-star-outline" />
      {/* Pointed at, a light sweeps along the outline and across the number (like the Pro badge). */}
      <span className="streak-shine" aria-hidden="true" />
      <span className="streak-star-count" style={{ fontSize: size * (days > 99 ? 0.15 : 0.19) }}>{days}</span>
      {/* While the streak is alive, little sparkles twinkle around it. */}
      {heat !== "none" && (
        <span className="streak-sparkles" aria-hidden="true">
          {[0, 1, 2].map((i) => (
            <svg key={i} className={`sparkle s${i}`} viewBox="0 0 24 24"><path d="M12 1.5 14.2 9.8 22.5 12l-8.3 2.2L12 22.5l-2.2-8.3L1.5 12l8.3-2.2z" /></svg>
          ))}
        </span>
      )}
    </span>
  );
}

/** `tone` colours the icon (e.g. "orange", "red"); the accent colour when left out. */
export function StatTile({ title, value, icon, tone = "accent" }: { title: string; value: string; icon: IconName; tone?: string }) {
  return (
    <div className="glass card stat-tile">
      <Icon name={icon} size={22} className={`tone-${tone}`} />
      <div className="stat-value">{value}</div>
      <div className="muted small">{title}</div>
    </div>
  );
}

type ButtonKind = "prominent" | "glass" | "danger" | "destructive";

export function Button({ children, icon, kind = "glass", onClick, disabled, full, type = "button", large, compact, expanded }: {
  children: ReactNode; icon?: IconName; kind?: ButtonKind; onClick?: (e: ReactMouseEvent<HTMLButtonElement>) => void; disabled?: boolean; full?: boolean;
  type?: "button" | "submit"; large?: boolean; compact?: boolean; expanded?: boolean;
}) {
  return (
    <button type={type} className={`button ${kind} ${full ? "full" : ""} ${large ? "large" : ""} ${compact ? "compact" : ""}`} onClick={onClick} disabled={disabled}
      aria-expanded={expanded}>
      {icon && <Icon name={icon} size={18} />}
      <span>{children}</span>
    </button>
  );
}

/** Round button: red X, green check, accent arrow. */
export function RoundButton({ icon, tint, label, onClick, disabled, size = 44, pressed }: {
  icon: IconName; tint: "red" | "green" | "yellow" | "accent" | "glass"; label: string; onClick: () => void; disabled?: boolean; size?: number;
  /** A toggle (Practice's ✓ / ✗ marks): faded until pressed. */
  pressed?: boolean;
}) {
  return (
    <button type="button" className={`round-button ${tint}${pressed === undefined ? "" : pressed ? " pressed" : " unpressed"}`}
      style={{ width: size, height: size }} aria-label={label} aria-pressed={pressed}
      title={label} onClick={onClick} disabled={disabled}>
      <Icon name={icon} size={size * 0.42} strokeWidth={2.6} />
    </button>
  );
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="row toggle-row">
      <span>{label}</span>
      <input type="checkbox" role="switch" className="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** A modal sheet: centred on wide screens, sliding up from the bottom on phones. It's drawn at the end of the page, so
 *  it covers the window even when opened from inside a card (a glass card's blur would otherwise hold it). */
export function Sheet({ title, onClose, children, trailing, leading }: {
  title: string; onClose: () => void; children: ReactNode; trailing?: ReactNode; leading?: ReactNode;
  /** Unused: a sheet's own backdrop closes it, and it's as tall as it needs to be (here so a sheet and a FloatingPanel
   *  take the same props). */
  onOutside?: () => void; stretch?: string;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  // Runs once per opening (not on every re-render), so typing in the sheet doesn't replay its setup.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    panel.current?.focus({ preventScroll: true });
    const { overflow, paddingRight } = document.body.style;
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    document.body.style.overflow = "hidden";
    if (scrollbar > 0) document.body.style.paddingRight = `${scrollbar}px`;   // no jump when the scrollbar hides
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      document.body.style.paddingRight = paddingRight;
    };
  }, []);
  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={panel}>
        <div className="sheet-header">
          {leading ?? <RoundButton icon="x" tint="glass" label={t("Close")} onClick={onClose} size={36} />}
          <h2>{title}</h2>
          <div className="sheet-trailing">{trailing}</div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** A sideways swipe on a touch screen: right to left calls `next`, left to right `previous`. Spread the result
 *  on the element (or a `display: contents` wrapper). Mostly-vertical swipes are left to scrolling. */
export function useSwipe(previous: () => void, next: () => void) {
  const start = useRef<{ x: number; y: number } | null>(null);
  return {
    onTouchStart: (e: ReactTouchEvent) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e: ReactTouchEvent) => {
      const from = start.current;
      start.current = null;
      if (!from) return;
      const dx = e.changedTouches[0].clientX - from.x;
      const dy = e.changedTouches[0].clientY - from.y;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) (dx < 0 ? next : previous)();
    },
  };
}

/** Whether a media query matches now. Follows resizes. */
export function useMediaQuery(query: string): boolean {
  const [matches, setMatches] = useState(() => typeof window.matchMedia === "function" && window.matchMedia(query).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query]);
  return matches;
}

/** Whether the window is desktop-wide (the sidebar layout, 900 px and up). Follows resizes. */
export const useWide = (): boolean => useMediaQuery("(min-width: 900px)");

/** A small window floating above the bottom-right button, with the same header as a sheet. It doesn't block the
 *  page: you can still scroll, click and select behind it. Escape closes it while you're in it. */
export function FloatingPanel({ title, onClose, children, trailing, leading, onOutside, stretch }: {
  title: string; onClose: () => void; children: ReactNode; trailing?: ReactNode; leading?: ReactNode;
  /** The box inside (a selector) that gets taller when the panel's top edge is dragged up, or moved with ↑ and ↓, until the
   *  panel reaches the window's top. */
  stretch?: string;
  /** A click anywhere else on the page: not in this panel, a floating button (which opens or closes it itself), a
   *  dialog or sheet above it, the word pop-up or the right-click menu. */
  onOutside?: () => void;
}) {
  const latest = useRef(onOutside);
  latest.current = onOutside;
  useEffect(() => {
    const down = (e: PointerEvent) => {
      if (e.button !== 0 || !latest.current) return;
      const target = e.target as Element | null;
      if (target?.closest('.floating-panel, .fab, [role="dialog"], [role="alertdialog"], .note-menu, #gloss-tip, .toast')) return;
      latest.current();
    };
    document.addEventListener("pointerdown", down);
    return () => document.removeEventListener("pointerdown", down);
  }, []);
  const panel = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState(0);
  /** The box and its height: now, the least, and the most that keeps the whole panel in the window. */
  const boxSizes = () => {
    const outer = panel.current!, box = outer.querySelector<HTMLElement>(stretch!)!;
    const px = (value: string) => parseFloat(value) || 0;
    const now = px(getComputedStyle(box).height);
    // Everything else in the panel, with what's scrolled out of sight.
    const rest = px(getComputedStyle(outer).height) + outer.scrollHeight - outer.clientHeight - now;
    box.style.minHeight = "";   // the height it had last time (see NoteEditor)
    const least = px(getComputedStyle(box).minHeight), most = px(getComputedStyle(outer).maxHeight) - rest;
    return { box, now: Math.min(now, most), least, most };
  };
  const stretchTo = (wanted: number, { box, least, most }: ReturnType<typeof boxSizes>) => {
    const next = Math.round(Math.min(most, Math.max(least, wanted)));
    box.style.height = `${next}px`;
    setHeight(next);
  };
  const drag = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();   // no text selected on the way
    const grip = e.currentTarget, from = e.clientY;
    let start: ReturnType<typeof boxSizes> | null = null;
    grip.setPointerCapture(e.pointerId);
    const move = (m: PointerEvent) => {
      if (!start && Math.abs(m.clientY - from) < 3) return;   // only a click
      start ??= boxSizes();
      // The pointer moves in screen pixels, the box's height is in page pixels.
      stretchTo(start.now + (from - m.clientY) / pageZoom(), start);
    };
    const end = () => {
      grip.removeEventListener("pointermove", move);
      grip.removeEventListener("pointerup", end);
      grip.removeEventListener("pointercancel", end);
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", end);
    grip.addEventListener("pointercancel", end);
  };
  return (
    <div ref={panel} className="floating-panel glass" role="dialog" aria-label={title}
      onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }}>
      <div className="sheet-header">
        {leading ?? <RoundButton icon="x" tint="glass" label={t("Close")} onClick={onClose} size={36} />}
        <h2>{title}</h2>
        <div className="sheet-trailing">{trailing}</div>
        {stretch && (
          <div className="panel-grip" role="separator" aria-orientation="horizontal" aria-label={t("Height")} aria-valuenow={height}
            aria-valuetext={height ? t("{n} pixels", { n: height }) : t("Fits the text")} tabIndex={0} title={t("Drag to make it taller")} onPointerDown={drag}
            onKeyDown={(e) => {
              if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
              e.preventDefault();
              const sizes = boxSizes();
              stretchTo(sizes.now + (e.key === "ArrowUp" ? 40 : -40), sizes);
            }} />
        )}
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  );
}

/** A row of options where one is chosen (the selected one is dark with light text). Four are in two pairs, so they take
 *  two rows of two where one row is too narrow for their labels.
 *  `onChange` also gets the tapped option's button (e.g. to open the Upgrade modal from it). */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: string }[]; value: T; onChange: (value: T, from: HTMLButtonElement) => void; label: string;
}) {
  const button = (o: { value: T; label: string }) => (
    <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={value === o.value ? "on" : ""}
      onClick={(e) => onChange(o.value, e.currentTarget)}>{o.label}</button>
  );
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.length === 4
        ? [options.slice(0, 2), options.slice(2)].map((pair) => <span key={pair[0].value} className="segmented-pair">{pair.map(button)}</span>)
        : options.map(button)}
    </div>
  );
}

export function Stepper({ onMinus, onPlus, minusLabel, plusLabel, minusDisabled, plusDisabled }: {
  onMinus: () => void; onPlus: (from: HTMLButtonElement) => void; minusLabel: string; plusLabel: string; minusDisabled?: boolean; plusDisabled?: boolean;
}) {
  return (
    <div className="stepper">
      <button type="button" aria-label={minusLabel} disabled={minusDisabled} onClick={onMinus}><Icon name="minus" size={18} /></button>
      <button type="button" aria-label={plusLabel} disabled={plusDisabled} onClick={(e) => onPlus(e.currentTarget)}><Icon name="plus" size={18} /></button>
    </div>
  );
}

/** A screen. `back` puts a round back button on the title line; long titles get a smaller size. */
/** Three dots that light up one at a time, shown while content loads from the server. */
/** Something on its way (the account's data, today's word): a circular spinner in the accent colour, centred. */
export function LoadingSpinner() {
  return (
    <div className="loading-spinner" role="status" aria-label={t("Loading")}>
      <span />
    </div>
  );
}

/** `waiting` replaces the content with loading dots; by default, until the account's data has first loaded. */
export function Page({ title, children, actions, centered, back, waiting, className = "" }: {
  title: string; children: ReactNode; actions?: ReactNode; centered?: boolean; back?: { label: string; onClick: () => void };
  waiting?: boolean; className?: string;
}) {
  const store = useStore();
  const showDots = waiting ?? !store.loaded;
  return (
    <div className={`page ${className}`}>
      <header className={`page-header ${centered ? "centered" : ""}`}>
        {back && <RoundButton icon="chevronLeft" tint="glass" label={back.label} onClick={back.onClick} size={40} />}
        <FitTitle text={title} />
        {actions && <div className="page-actions">{actions}</div>}
      </header>
      <div className="page-content">{showDots ? <LoadingSpinner /> : children}</div>
    </div>
  );
}

/** A page title. It gets smaller to stay on one line, down to 60%; a longer one takes two lines and gets smaller (down to 40%)
 *  rather than being cut off or breaking a word. */
function FitTitle({ text }: { text: string }) {
  const ref = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const h1 = ref.current;
    if (!h1) return;
    const fit = () => {
      h1.style.fontSize = "";
      h1.style.overflowWrap = "normal"; // a word that doesn't fit makes the title too wide…
      const base = parseFloat(getComputedStyle(h1).fontSize);
      const fits = (lines: number) => h1.scrollHeight <= parseFloat(getComputedStyle(h1).lineHeight) * lines + 2 && h1.scrollWidth <= h1.clientWidth;
      for (const [lines, smallest] of [[1, 12], [2, 8]]) {
        for (let step = 20; step >= smallest; step--) {
          h1.style.fontSize = step === 20 ? "" : `${(base * step) / 20}px`;
          if (fits(lines)) return;
        }
      }
      h1.style.overflowWrap = ""; // …and breaks only when even the smallest size is too big
    };
    fit();
    // Montserrat is wider than the fallback font: measure again once it has loaded.
    let live = true;
    document.fonts?.ready.then(() => { if (live) fit(); });
    const observer = new ResizeObserver(fit);
    observer.observe(h1.parentElement ?? h1);
    return () => { live = false; observer.disconnect(); };
  }, [text]);
  return <h1 ref={ref} className="fit-title">{text}</h1>;
}

/** A small centred question with Cancel and a confirm button, used before anything is deleted or replaced. */
export function ConfirmDialog({ title, message, confirmLabel, cancelLabel = t("Cancel"), destructive = true, outlined = false, hideCancel = false, children, onConfirm, onCancel }: {
  title: string; message: string; confirmLabel: string; cancelLabel?: string; destructive?: boolean; onConfirm: () => void;
  onCancel: () => void;
  /** The confirm button is outlined in red, like Delete Account, not filled. */
  outlined?: boolean;
  /** Just the one button (a notice, like "Thanks" after a report). */
  hideCancel?: boolean;
  /** Between the message and the buttons. */
  children?: ReactNode;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  const close = useRef(onCancel);
  close.current = onCancel;
  useEffect(() => {
    cancel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return createPortal(
    <div className="sheet-backdrop confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="confirm" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-message">
        <h2 id="confirm-title">{title}</h2>
        <p id="confirm-message" className="muted">{message}</p>
        {children}
        <div className="confirm-buttons">
          {!hideCancel && <button ref={cancel} type="button" className="button full" onClick={onCancel}>{cancelLabel}</button>}
          <button ref={hideCancel ? cancel : undefined} type="button" className={`button full ${outlined ? "delete-account" : destructive ? "destructive" : "prominent"}`}
            onClick={onConfirm}>{confirmLabel}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** "© <this year> RezPoint Inc." The © is a hidden link to rezpoint.xyz: it looks and behaves like plain text. */
export function Copyright() {
  return (
    <span>
      <a className="easter-egg" href="https://rezpoint.xyz/" target="_blank" rel="noopener noreferrer">©</a>
      {` ${new Date().getFullYear()} RezPoint Inc.`}
    </span>
  );
}

/** Malchingu's logo, drawn inline so its eyes can blink. `blink="loop"` blinks every few seconds (the home page);
 *  `blink="hover"` blinks once each time the pointer moves onto it or it's tapped (the sidebar, About). */
export function Logo({ size = 120, blink, className = "logo" }: { size?: number; blink?: "loop" | "hover"; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const [blinking, setBlinking] = useState(false);
  const hover = blink === "hover";
  const classes = [className, blink === "loop" && "blink-loop", blinking && "blink-once"].filter(Boolean).join(" ");
  return (
    <svg viewBox="0 0 1024 1024" width={size} height={size} className={classes} aria-hidden="true"
      onMouseEnter={hover ? () => setBlinking(true) : undefined}
      onClick={hover ? () => setBlinking(true) : undefined}
      onAnimationEnd={hover ? () => setBlinking(false) : undefined}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#5B4FE9" /><stop offset=".5" stopColor="#7C5CF0" /><stop offset="1" stopColor="#22B8C7" />
        </linearGradient>
        <linearGradient id={`${id}ink`} gradientUnits="userSpaceOnUse" x1="280" y1="310" x2="740" y2="630">
          <stop offset="0" stopColor="#4338CA" /><stop offset="1" stopColor="#0E9AA7" />
        </linearGradient>
      </defs>
      <rect width="1024" height="1024" rx="230" fill={`url(#${id}bg)`} />
      <path fill="#FFFFFF" d="M292 200 H732 A140 140 0 0 1 872 340 V610 A140 140 0 0 1 732 750 H430 L262 872 A14 14 0 0 1 240 858 L262 742 A140 140 0 0 1 152 610 V340 A140 140 0 0 1 292 200 Z" />
      <circle className="logo-eye" cx="392" cy="548" r="62" fill="none" stroke={`url(#${id}ink)`} strokeWidth="46" />
      <circle className="logo-eye" cx="632" cy="548" r="62" fill="none" stroke={`url(#${id}ink)`} strokeWidth="46" />
    </svg>
  );
}

export function Steps({ steps }: { steps: { title?: string; text: string }[] }) {
  return (
    <ol className="steps">
      {steps.map((s, i) => (
        <li key={i}>
          <span className="step-number">{i + 1}</span>
          <span>{s.title && <strong>{s.title}<br /></strong>}<span className={s.title ? "muted" : ""}>{s.text}</span></span>
        </li>
      ))}
    </ol>
  );
}

export function copyText(text: string) {
  return navigator.clipboard?.writeText(text).catch(() => undefined);
}

/** A menu item; `icon` is left out where a menu has none (a friend's ⋯ menu). */
export interface MenuAction { label: string; icon?: IconName; onSelect: () => void; destructive?: boolean }

/** A round ⋯ button that opens a small menu under it (closes on a choice, a click outside, Escape or scrolling). */
export function ActionMenu({ label, actions, size = 40 }: { label: string; actions: MenuAction[]; size?: number }) {
  const [at, setAt] = useState<{ x: number; y: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!at) return;
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !button.current?.contains(e.target as Node)) setAt(null);
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setAt(null); button.current?.focus(); } };
    const close = () => setAt(null);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [at]);
  const toggle = () => {
    if (at) { setAt(null); return; }
    const rect = button.current!.getBoundingClientRect();
    const z = pageZoom();
    setAt({ x: Math.max(8, rect.right / z - 200), y: rect.bottom / z + 6 });
  };
  return (
    <>
      <button ref={button} type="button" className="round-button glass" style={{ width: size, height: size }} aria-label={label} title={label}
        aria-haspopup="menu" aria-expanded={at !== null} onClick={toggle}>
        <Icon name="more" size={size * 0.5} strokeWidth={3} />
      </button>
      {at && createPortal(
        <div ref={menu} className="note-menu action-menu" role="menu" aria-label={label} style={{ left: at.x, top: at.y }}>
          {actions.map((a, i) => (
            <button key={a.label} type="button" role="menuitem" autoFocus={i === 0} className={a.destructive ? "destructive" : undefined}
              onClick={() => { setAt(null); a.onSelect(); }}>
              {a.icon && <Icon name={a.icon} size={16} />} {a.label}
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  );
}
