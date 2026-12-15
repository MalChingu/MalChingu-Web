import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cleanForm, gloss } from "../core/gloss";
import type { CheckItem, NoteSection, Word } from "../core/models";
import { expectedSpeech, saidRight } from "../core/koreanWords";
import { selectingIn } from "../pages/Today";
import { KoreanText, koreanToSay, MicButton, heardNothing } from "./KoreanText";
import type { Heard } from "../lib/listen";
import { useNoteMenu } from "./NoteMenu";
import { noteBlocks, noteLineParts, noteRomanization, type NoteBlock, type NoteSpan } from "../core/noteMarkup";
import { romanize } from "../core/romanizer";
import { activeCustomWords, BUILT_IN } from "../core/wordBank";
import { useStore } from "../lib/store";
import { pageZoom } from "../lib/zoom";
import { translate, translateAI, type AITranslation } from "../lib/translator";
import { Icon, type IconName } from "./Icon";
import { SpeakButton } from "./ui";

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;

/** The learner's words for explanations: guide words and My Words first, then the built-in ones. */
export function useKnownWords(): Word[] {
  const { data } = useStore();
  return useMemo(() => [...activeCustomWords(data.customWords), ...BUILT_IN], [data.customWords]);
}

/** `line` is the note line the form is in, so the AI translates it as used there. */
interface Tip { form: string; rect: DOMRect; pinned: boolean; line: string }
interface TipControls { hover: (form: string, el: HTMLElement) => void; leave: () => void; toggle: (form: string, el: HTMLElement) => void }
const TipContext = createContext<TipControls | null>(null);

function Spans({ spans }: { spans: NoteSpan[] }) {
  const tips = useContext(TipContext);
  return (
    <>
      {spans.map((s, i) => {
        if (s.kind === "bold") {
          // Short key forms such as -았어요 stay on one line.
          const wrap = [s.text.length <= 14 ? "nowrap" : "", s.underline ? "note-u" : ""].filter(Boolean).join(" ");
          if (!HANGUL.test(s.text) || !tips) return <strong key={i} className={wrap || undefined}>{s.text}</strong>;
          // Purple Korean: hover, focus or tap shows what it means.
          return (
            // An inline span acting as a button, so the text around it wraps naturally.
            <strong key={i} role="button" tabIndex={0} lang="ko" className={`note-key ${wrap}`} aria-describedby="gloss-tip"
              onMouseEnter={(e) => tips.hover(s.text, e.currentTarget)} onMouseLeave={tips.leave}
              onFocus={(e) => tips.hover(s.text, e.currentTarget)} onBlur={tips.leave}
              onClick={(e) => tips.toggle(s.text, e.currentTarget)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tips.toggle(s.text, e.currentTarget); } }}>
              <KoreanText text={s.text} />
            </strong>
          );
        }
        if (s.kind === "pron") return <span key={i} className="note-pron" title="Pronunciation">{s.text}</span>;
        if (s.underline) return <u key={i} className="note-u"><KoreanText text={s.text} /></u>;
        return <Fragment key={i}><KoreanText text={s.text} /></Fragment>;
      })}
    </>
  );
}

/** Under an AI translation: the dictionary form and its meaning, what the ending adds, and that it's from AI (so
 *  learners know it can now and then be wrong). */
export function AIExtras({ ai }: { ai: AITranslation }) {
  return (
    <div className="ai-extras">
      {ai.dictionaryForm && (
        <span className="small">
          <span className="muted">Dictionary form: </span><strong lang="ko">{ai.dictionaryForm}</strong>
          {ai.dictionaryMeaning && <span className="muted"> · {ai.dictionaryMeaning}</span>}
        </span>
      )}
      {ai.note && <span className="small muted">{ai.note}</span>}
      <span className="ai-label">AI translation</span>
    </div>
  );
}

/** The text of the note line (bullet or paragraph) an element is in. */
function lineOf(el: HTMLElement): string {
  const line = el.closest("li, p, td");
  // A bullet shows its Korean, romanization and English on separate lines: only the Korean is the sentence.
  const text = line?.querySelector(".note-korean")?.textContent ?? line?.textContent ?? "";
  return text.replace(/\s+/g, " ").trim().slice(0, 400);
}

/** What a purple form means: from the learner's words first, else the AI translation, else the browser's translator. */
function GlossTip({ tip, words, keep, leave }: { tip: Tip; words: Word[]; keep: () => void; leave: () => void }) {
  const known = useMemo(() => gloss(tip.form, words), [tip.form, words]);
  const [translation, setTranslation] = useState<string | null>(null);
  const [ai, setAI] = useState<AITranslation | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const form = known?.form ?? cleanForm(tip.form);
  const spoken = form.replace(/^-/, "");
  // Above the word, or below it near the top of the window; kept inside the window sideways. With Text Size above
  // 100% the page is zoomed: the word's screen position is divided by the zoom to place the (zoomed) popup.
  const z = pageZoom();
  const rect = { top: tip.rect.top / z, bottom: tip.rect.bottom / z, left: tip.rect.left / z, width: tip.rect.width / z };
  const width = window.innerWidth / z;
  const below = rect.top < 150;
  const half = Math.min(150, width / 2 - 16);
  const x = Math.min(Math.max(rect.left + rect.width / 2, half + 16), width - half - 16);
  const run = async () => {
    setState("pending");
    const answer = await translateAI(spoken, "ko", tip.line);
    setAI(answer);
    const result = answer?.translation ?? await translate(spoken, "ko", "en");
    setTranslation(result);
    setState(result ? "idle" : "failed");
  };
  return createPortal(
    <div id="gloss-tip" role="tooltip" className={`gloss-tip ${below ? "below" : ""}`} onMouseEnter={keep} onMouseLeave={leave}
      style={{ left: x, top: below ? rect.bottom + 8 : rect.top - 8 }}>
      <div className="row gloss-head">
        <strong lang="ko" className="gloss-form grow">{form}</strong>
        <SpeakButton text={spoken} size={18} />
      </div>
      <span className="small muted">{known?.romanization ?? romanize(spoken)}</span>
      {known && <span className="gloss-meaning">{known.meaning}</span>}
      {!known && translation && <span className="gloss-meaning">{translation}</span>}
      {!known && translation && ai && <AIExtras ai={ai} />}
      {!known && !translation && (
        <>
          <span className="small muted">Not in your words.</span>
          {state === "idle" && <button type="button" className="link small gloss-translate" onClick={run}>Translate</button>}
          {state === "pending" && <span className="small muted">Translating…</span>}
          {state === "failed" && <span className="small muted">Couldn't translate this right now.</span>}
        </>
      )}
    </div>,
    document.body,
  );
}

/** Shows one explanation at a time for the purple forms inside it. Hovering shows it; a click or tap
 *  keeps it until you click elsewhere, press Escape or scroll. */
function GlossTips({ children }: { children: ReactNode }) {
  const words = useKnownWords();
  const [tip, setTip] = useState<Tip | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const keep = () => window.clearTimeout(timer.current);
  const leave = () => {
    keep();
    timer.current = window.setTimeout(() => setTip((t) => (t?.pinned ? t : null)), 180);
  };
  const controls = useMemo<TipControls>(() => ({
    hover: (form, el) => { window.clearTimeout(timer.current); setTip((t) => (t?.pinned ? t : { form, rect: el.getBoundingClientRect(), pinned: false, line: lineOf(el) })); },
    leave,
    toggle: (form, el) => setTip((t) => (t?.pinned && t.form === form ? null : { form, rect: el.getBoundingClientRect(), pinned: true, line: lineOf(el) })),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), []);
  useEffect(() => {
    if (!tip) return;
    const close = () => setTip(null);
    const outside = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (!target?.closest(".gloss-tip, .note-key")) close();
    };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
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
  }, [tip]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return (
    <TipContext.Provider value={controls}>
      {children}
      {tip && <GlossTip key={tip.form} tip={tip} words={words} keep={keep} leave={leave} />}
    </TipContext.Provider>
  );
}

/** A line's own text. In guide notes, a line teaching a Korean sentence shows the Korean, its romanization and its
 *  English each on a line of their own, under any lead-in ("하고 works after any noun:"); other Korean that came
 *  without a romanization gets one under it. */
function Line({ block, romanized }: { block: NoteBlock; romanized: boolean }) {
  const parts = romanized ? noteLineParts(block, romanize) : null;
  if (parts) {
    return (
      <>
        {parts.lead && <span className="note-lead"><Spans spans={parts.lead} /></span>}
        <span className="note-korean"><Spans spans={parts.korean} /></span>
        <span className="note-roman">{parts.romanization}</span>
        {parts.english && <span className="note-english"><Spans spans={parts.english} /></span>}
      </>
    );
  }
  const roman = romanized ? noteRomanization(block, romanize) : null;
  return <><Spans spans={block.spans} />{roman && <span className="note-roman">{roman}</span>}</>;
}

/** The glyph a bullet shows at each level, as in a word processor. */
export const BULLETS = ["•", "◦", "▪"];

/** A run of list items as lists: items at one level and of one kind make a list, and deeper items nest inside the
 *  item above them (bullets ●, ○, ■ by level; numbers count each list on its own). */
function listTree(run: NoteBlock[], romanized: boolean): ReactNode[] {
  let i = 0;
  let key = 0;
  const depth = (b: NoteBlock) => b.level ?? 1;
  const walk = (level: number): ReactNode[] => {
    const out: ReactNode[] = [];
    while (i < run.length && depth(run[i]) >= level) {
      // An item deeper than the one before it with nothing to nest under: a list of its own.
      if (depth(run[i]) > level) { out.push(...walk(level + 1)); continue; }
      const kind = run[i].kind;
      const items: ReactNode[] = [];
      while (i < run.length && depth(run[i]) === level && run[i].kind === kind) {
        const b = run[i++];
        const nested = i < run.length && depth(run[i]) > level ? walk(level + 1) : null;
        items.push(<li key={items.length} value={b.number}><Line block={b} romanized={romanized} />{nested}</li>);
      }
      const className = `note-list level-${Math.min(level, 3)}`;
      out.push(kind === "bullet" ? <ul key={key++} className={className}>{items}</ul> : <ol key={key++} className={className}>{items}</ol>);
    }
    return out;
  };
  return walk(1);
}

/** Runs of bullets or numbered items become lists. */
function renderBlocks(blocks: NoteBlock[], romanized: boolean): ReactNode[] {
  const out: ReactNode[] = [];
  for (let i = 0; i < blocks.length;) {
    const block = blocks[i];
    if (block.kind === "bullet" || block.kind === "numbered") {
      const run: NoteBlock[] = [];
      while (i < blocks.length && (blocks[i].kind === "bullet" || blocks[i].kind === "numbered")) run.push(blocks[i++]);
      out.push(<div key={out.length} className="note-lists">{listTree(run, romanized)}</div>);
      continue;
    }
    out.push(block.kind === "heading"
      ? <h4 key={out.length} className="note-heading"><Spans spans={block.spans} /></h4>
      : <p key={out.length} className="note-p"><Line block={block} romanized={romanized} /></p>);
    i++;
  }
  return out;
}

/** Text in the notes' simple Markdown (titles, bullets, plain lines), formatted: a guide day's notes, or the
 *  learner's own. Bold Korean shows its meaning on hover or tap. */
export function NoteText({ text, romanized = false }: { text: string; romanized?: boolean }) {
  const blocks = useMemo(() => noteBlocks(text), [text]);
  return <GlossTips><div className="note-text">{renderBlocks(blocks, romanized)}</div></GlossTips>;
}

/** A note's first lines in a list (inside a button, so only inline text): titles bold, bullets with a dot. */
export function NotePreview({ text }: { text: string }) {
  const blocks = useMemo(() => noteBlocks(text), [text]);
  return (
    <>
      {blocks.map((b, i) => (
        <span key={i} className={`note-preview-line ${b.kind === "heading" ? "heading" : ""}`}
          style={b.level ? { paddingLeft: `${(b.level - 1) * 1.1}em` } : undefined}>
          {b.kind === "bullet" && <span className="note-dot" aria-hidden="true">{BULLETS[(b.level ?? 1) - 1]} </span>}
          {b.kind === "numbered" && `${b.number}. `}
          <Spans spans={b.spans} />
        </span>
      ))}
    </>
  );
}

/** A guide day's section: an icon and title that open and close it, the section's own actions, and an
 *  arrow at the right that turns down when it opens. Closed by default; the content slides open. */
export function GuideSection({ icon, title, actions, below, section, children }: {
  icon: IconName; title: string; actions?: (open: boolean) => ReactNode;
  /** Always shown under the header, open or closed (Vocabulary's flashcard buttons). */
  below?: ReactNode;
  /** Which part of the day it is, for "Add Note Here" on right-click. */
  section?: NoteSection;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const toggle = () => setOpen(!open);
  const menu = useNoteMenu();
  return (
    <section className="guide-section top-rule" onContextMenu={section && menu ? (e) => menu.open(e, section) : undefined}>
      <div className="row">
        <button type="button" className="section-toggle grow" aria-expanded={open} onClick={toggle}>
          <Icon name={icon} size={18} className="accent" />
          <strong className="section-label">{title}</strong>
        </button>
        {actions?.(open)}
        {/* The title is the keyboard stop; the arrow is a second, larger target for the pointer. */}
        <button type="button" className="chev-button" tabIndex={-1} aria-hidden="true" onClick={toggle}>
          <Icon name="chevron" size={18} className={`chev ${open ? "open" : ""}`} />
        </button>
      </div>
      {below}
      <div className={`collapsible ${open ? "open" : ""}`} inert={!open}>
        <div>{children}</div>
      </div>
    </section>
  );
}

/** The day's notes from Claude, formatted from their simple Markdown. */
export function GuideNotes({ text }: { text: string }) {
  const blocks = useMemo(() => noteBlocks(text), [text]);
  return (
    <GuideSection icon="book" title="Notes" section="notes">
      <GlossTips><div className="notes-panel">{renderBlocks(blocks, true)}</div></GlossTips>
    </GuideSection>
  );
}

/** Quick questions on the notes; each answer stays hidden until its row is tapped, or until it's said right. */
export function CheckYourself({ items }: { items: CheckItem[] }) {
  const [shown, setShown] = useState<ReadonlySet<number>>(new Set());
  const all = shown.size === items.length;
  const set = (i: number, open: boolean) => {
    const next = new Set(shown);
    if (open) next.add(i); else next.delete(i);
    setShown(next);
  };
  return (
    <GuideSection icon="question" title={`Check Yourself · ${items.length}`} section="check" actions={(open) => open && (
      <button type="button" className="link small" onClick={() => setShown(all ? new Set() : new Set(items.map((_, i) => i)))}>
        {all ? "Hide All" : "Show All"}
      </button>
    )}>
      <div className="check-list">
        {items.map((item, i) => (
          <CheckRow key={i} n={i + 1} item={item} open={shown.has(i)} setOpen={(open) => set(i, open)} />
        ))}
      </div>
    </GuideSection>
  );
}

/** How a wrong answer sounded, after it: “샀어요” (sasseoyo). Nothing for one typed in English letters. */
const heardSound = (text: string) => (/[가-힣]/.test(text) ? ` (${romanize(text).toLowerCase()})` : "");

type Said = { text: string; right: boolean; typed: boolean } | { problem: string };

/** One question. Clicking the row shows or hides the answer (dragging selects the text instead); 🎤 checks a
 *  spoken answer without opening it (an answer can have two parts), ⌨ checks a typed one (in Hangul or English
 *  letters), and 🔊 reads the answer aloud. A wrong answer shows how it sounded, to see why it didn't count. */
function CheckRow({ n, item, open, setOpen }: { n: number; item: CheckItem; open: boolean; setOpen: (open: boolean) => void }) {
  const [said, setSaid] = useState<Said | null>(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState("");
  const expected = useMemo(() => expectedSpeech(item.question, item.answer), [item.question, item.answer]);
  const onHeard = (heard: Heard) => {
    const right = heard.said.find((s) => saidRight(s, item.answer, item.question));
    if (right) setSaid({ text: right, right: true, typed: false });
    else if (heard.said[0]) setSaid({ text: heard.said[0], right: false, typed: false });
    else setSaid({ problem: heardNothing(heard) });
  };
  const checkTyped = () => {
    if (!typed.trim()) return;
    setSaid({ text: typed.trim(), right: saidRight(typed, item.answer, item.question), typed: true });
  };
  return (
    <div className={`check-row ${open ? "open" : ""}`} onClick={(e) => { if (!selectingIn(e.currentTarget)) setOpen(!open); }}>
      <div className="check-q">
        <span className="check-n">{n}</span>
        <span className="check-text"><KoreanText text={item.question} /></span>
        <MicButton lang="ko-KR" label="Say Your Answer" size={18} onHeard={onHeard} expected={expected} whisper />
        <button type="button" className="icon-button" aria-label="Type Your Answer" title="Type Your Answer"
          aria-pressed={typing} onClick={(e) => { e.stopPropagation(); setTyping(!typing); }}>
          <Icon name="keyboard" size={18} />
        </button>
      </div>
      {typing && (
        <form className="check-type" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); checkTyped(); }}>
          <input className="text-input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus placeholder="In Korean or English letters"
            aria-label={`Answer to question ${n}`} autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done" />
          <button type="submit" className="button compact prominent" disabled={!typed.trim()}>Check</button>
        </form>
      )}
      {said && ("problem" in said
        ? <span className="check-said muted">{said.problem}</span>
        : <span className={`check-said ${said.right ? "good" : "bad"}`}>
            {said.right ? (said.typed ? "✓ " : "✓ You said ") : (said.typed ? "" : "You said ")}<span lang="ko">“{said.text}”</span>
            {said.right ? "" : <>{heardSound(said.text)} · not quite. Tap to see the answer.</>}
          </span>)}
      {open ? (
        <div className="check-a">
          <span className="grow"><KoreanText text={item.answer} /></span>
          <span onClick={(e) => e.stopPropagation()}><SpeakButton text={koreanToSay(item.answer)} size={18} /></span>
        </div>
      ) : (
        <button type="button" className="check-hint" aria-expanded={false} onClick={(e) => { e.stopPropagation(); setOpen(true); }}>
          Tap to Show Answer
        </button>
      )}
    </div>
  );
}
