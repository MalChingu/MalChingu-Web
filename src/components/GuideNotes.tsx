import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cleanForm, gloss } from "../core/gloss";
import type { CheckItem, NoteSection, Word } from "../core/models";
import { checkChoices } from "../core/checkChoices";
import { selectingIn } from "../pages/Today";
import { KoreanText, koreanToSay } from "./KoreanText";
import { useNoteMenu } from "./NoteMenu";
import {
  cellParts, NOTE_FOLD_WORDS, noteBlocks, noteExamples, noteLineParts, noteMeaning, noteRomanization, noteSections, noteWordCount,
  withoutRomanization, type CalloutTone, type NoteBlock, type NoteLineParts, type NoteSpan,
} from "../core/noteMarkup";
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
/** `block` is the note line too, parsed, so a whole example sentence can show the English the line already gives. */
interface Tip { form: string; rect: DOMRect; pinned: boolean; line: string; block: NoteBlock | null }
interface TipControls {
  hover: (form: string, el: HTMLElement, block: NoteBlock | null) => void; leave: () => void;
  toggle: (form: string, el: HTMLElement, block: NoteBlock | null) => void;
}
const TipContext = createContext<TipControls | null>(null);
/** The note line being drawn, for its purple forms' pop-ups. */
const BlockContext = createContext<NoteBlock | null>(null);
/** How a guide day's notes are shown. `newer`: a day the connector saved from 1.15 on (notes_format 2), whose example
 *  lines get Listen and are split one sentence at a time. `romanization`: the guide's Romanization switch in Edit Guide. */
const NoteOptions = createContext<{ newer: boolean; romanization: boolean }>({ newer: false, romanization: true });

function Spans({ spans }: { spans: NoteSpan[] }) {
  const tips = useContext(TipContext);
  const block = useContext(BlockContext);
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
              onMouseEnter={(e) => tips.hover(s.text, e.currentTarget, block)} onMouseLeave={tips.leave}
              onFocus={(e) => tips.hover(s.text, e.currentTarget, block)} onBlur={tips.leave}
              onClick={(e) => tips.toggle(s.text, e.currentTarget, block)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tips.toggle(s.text, e.currentTarget, block); } }}>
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
  const line = el.closest(".note-example, li, p, td");
  // A bullet shows its Korean, romanization and English on separate lines: only the Korean is the sentence.
  const text = line?.querySelector(".note-korean")?.textContent ?? line?.textContent ?? "";
  return text.replace(/\s+/g, " ").trim().slice(0, 400);
}

/** What a purple form means: from the learner's words first, then the English its note line already gives (when the
 *  form is the line's whole example), else the AI translation, else the browser's translator. */
function GlossTip({ tip, words, keep, leave }: { tip: Tip; words: Word[]; keep: () => void; leave: () => void }) {
  const known = useMemo(() => gloss(tip.form, words), [tip.form, words]);
  const noted = useMemo(() => (!known && tip.block ? noteMeaning(tip.form, tip.block, romanize) : null), [known, tip.form, tip.block]);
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
      {noted && <><span className="gloss-meaning">{noted}</span><span className="small muted">From the notes</span></>}
      {!known && !noted && translation && <span className="gloss-meaning">{translation}</span>}
      {!known && !noted && translation && ai && <AIExtras ai={ai} />}
      {!known && !noted && !translation && (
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
    hover: (form, el, block) => { window.clearTimeout(timer.current); setTip((t) => (t?.pinned ? t : { form, rect: el.getBoundingClientRect(), pinned: false, line: lineOf(el), block })); },
    leave,
    toggle: (form, el, block) => setTip((t) => (t?.pinned && t.form === form ? null : { form, rect: el.getBoundingClientRect(), pinned: true, line: lineOf(el), block })),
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
  return <BlockContext.Provider value={block}><LineText block={block} romanized={romanized} /></BlockContext.Provider>;
}

function LineText({ block, romanized }: { block: NoteBlock; romanized: boolean }) {
  const { newer, romanization } = useContext(NoteOptions);
  // Newer days: one example per sentence, each with Listen.
  const examples = romanized && newer ? noteExamples(block, romanize) : null;
  if (examples) return <>{examples.map((e, i) => <Example key={i} parts={e} romanization={romanization} />)}</>;
  const parts = romanized && !newer ? noteLineParts(block, romanize) : null;
  if (parts) {
    return (
      <>
        {parts.lead && <span className="note-lead"><Spans spans={parts.lead} /></span>}
        <span className="note-korean"><Spans spans={parts.korean} /></span>
        {romanization && <span className="note-roman">{parts.romanization}</span>}
        {parts.english && <span className="note-english"><Spans spans={parts.english} /></span>}
      </>
    );
  }
  const roman = romanized && romanization ? noteRomanization(block, romanize) : null;
  return <><Spans spans={romanization ? block.spans : withoutRomanization(block.spans)} />{roman && <span className="note-roman">{roman}</span>}</>;
}

/** One example on a newer day: its lead-in, the Korean with Listen at its end, the romanization (unless the guide hides
 *  it) and the English, each on a line of its own. */
function Example({ parts, romanization }: { parts: NoteLineParts; romanization: boolean }) {
  const spoken = koreanToSay(parts.korean.filter((s) => s.kind !== "pron").map((s) => s.text).join(""));
  return (
    <span className="note-example">
      {parts.lead && <span className="note-lead"><Spans spans={parts.lead} /></span>}
      <span className="note-korean"><Spans spans={parts.korean} />{spoken && <> <SpeakButton text={spoken} size={16} /></>}</span>
      {romanization && <span className="note-roman">{parts.romanization}</span>}
      {parts.english && <span className="note-english"><Spans spans={parts.english} /></span>}
    </span>
  );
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

/** A table in the notes: the header row bold on a tint, each cell's romanization (written in brackets after its
 *  Korean) small and muted under it. A wide table scrolls sideways inside its own box, never the page. */
function NoteTable({ block }: { block: NoteBlock }) {
  const { romanization } = useContext(NoteOptions);
  const [head = [], ...rows] = block.rows ?? [];
  const cell = (spans: NoteSpan[]) => {
    const parts = cellParts(spans);
    return (
      <BlockContext.Provider value={{ kind: "paragraph", spans }}>
        <span className="note-cell">
          <Spans spans={romanization ? parts.korean : withoutRomanization(parts.korean)} />
          {romanization && parts.romanization && <span className="note-roman">{parts.romanization}</span>}
        </span>
      </BlockContext.Provider>
    );
  };
  return (
    <div className="note-table-wrap" role="region" aria-label="Table" tabIndex={0}>
      <table className="note-table">
        <thead><tr>{head.map((c, i) => <th key={i} scope="col">{cell(c)}</th>)}</tr></thead>
        <tbody>{rows.map((r, j) => <tr key={j}>{r.map((c, i) => <td key={i}>{cell(c)}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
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
    out.push(block.kind === "table" ? <NoteTable key={out.length} block={block} />
      : block.kind === "dialogue" ? <NoteDialogue key={out.length} block={block} />
      : block.kind === "callout" ? <NoteCallout key={out.length} block={block} romanized={romanized} />
      : block.kind === "heading"
      ? <h4 key={out.length} className="note-heading"><Spans spans={block.spans} /></h4>
      : <p key={out.length} className="note-p"><Line block={block} romanized={romanized} /></p>);
    i++;
  }
  return out;
}

/** A dialogue as chat bubbles: the first speaker on the left, the next on the right, and so on by speaker; a line
 *  naming nobody stays on the side of the one before it. Each bubble shows its speaker above it, then its Korean with
 *  Listen, romanization and English. */
function NoteDialogue({ block }: { block: NoteBlock }) {
  const options = useContext(NoteOptions);
  const speakers: string[] = [];
  let side: "left" | "right" = "left";
  return (
    <NoteOptions.Provider value={{ ...options, newer: true }}>
      <div className="note-dialogue" role="group" aria-label="Dialogue">
        {(block.lines ?? []).map((turn, i) => {
          if (turn.speaker) {
            if (!speakers.includes(turn.speaker)) speakers.push(turn.speaker);
            side = speakers.indexOf(turn.speaker) % 2 ? "right" : "left";
          }
          return (
            <div key={i} className={`note-turn ${side}`}>
              {turn.speaker && <span className="note-speaker">{turn.speaker}</span>}
              <div className="note-bubble"><Line block={{ kind: "paragraph", spans: turn.spans }} romanized /></div>
            </div>
          );
        })}
      </div>
    </NoteOptions.Provider>
  );
}

const CALLOUTS: Record<CalloutTone, { icon: IconName; title: string }> = {
  tip: { icon: "bulb", title: "Tip" },
  mistake: { icon: "xCircle", title: "Common Mistake" },
  irregular: { icon: "flame", title: "Irregular" },
};

/** A tip, a common mistake or an irregular form, in a box tinted its colour (accent, red, orange) with its icon and
 *  title; what's inside is notes like the rest. */
function NoteCallout({ block, romanized }: { block: NoteBlock; romanized: boolean }) {
  const tone = block.tone ?? "tip";
  const { icon, title } = CALLOUTS[tone];
  return (
    <aside className={`note-callout ${tone}`} aria-label={block.spans.length ? undefined : title}>
      <div className="note-callout-title">
        <Icon name={icon} size={18} />
        <strong>{block.spans.length ? <Spans spans={block.spans} /> : title}</strong>
      </div>
      {(block.children?.length ?? 0) > 0 && <div className="note-callout-body">{renderBlocks(block.children!, romanized)}</div>}
    </aside>
  );
}

/** One section of long notes on a newer day: its heading as a button that opens and closes what's under it. */
function NoteFold({ heading, blocks }: { heading: NoteBlock; blocks: NoteBlock[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`note-fold ${open ? "open" : ""}`}>
      <h4 className="note-heading note-fold-head">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="grow"><Spans spans={heading.spans} /></span>
          <Icon name="chevron" size={16} className={`chev ${open ? "open" : ""}`} />
        </button>
      </h4>
      {open && <div className="note-fold-body">{renderBlocks(blocks, true)}</div>}
    </div>
  );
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
      {blocks.map((b, i) => b.kind === "table" ? (
        <span key={i} className="note-preview-line">{(b.rows ?? []).map((r) => r.map((c) => c.map((s) => s.text).join("")).join(" · ")).join(" / ")}</span>
      ) : (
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

/** The day's notes from Claude, formatted from their simple Markdown. On a newer day (`newer`), notes longer than
 *  NOTE_FOLD_WORDS words fold into their sections; what comes before the first heading stays open. `romanization`:
 *  the guide's switch in Edit Guide. */
export function GuideNotes({ text, newer = false, romanization = true }: { text: string; newer?: boolean; romanization?: boolean }) {
  const blocks = useMemo(() => noteBlocks(text), [text]);
  const fold = newer && noteWordCount(text) > NOTE_FOLD_WORDS;
  const options = useMemo(() => ({ newer, romanization }), [newer, romanization]);
  return (
    <GuideSection icon="book" title="Notes" section="notes">
      <NoteOptions.Provider value={options}>
        <GlossTips>
          <div className="notes-panel">
            {fold
              ? noteSections(blocks).map((g, i) => g.heading
                ? <NoteFold key={i} heading={g.heading} blocks={g.blocks} />
                : <Fragment key={i}>{renderBlocks(g.blocks, true)}</Fragment>)
              : renderBlocks(blocks, true)}
          </div>
        </GlossTips>
      </NoteOptions.Provider>
    </GuideSection>
  );
}

/** Quick questions on the notes, as multiple choice: each offers its answer and one wrong answer (see
 *  core/checkChoices). Nothing is saved; Show All reveals every answer and Hide All starts over. */
export function CheckYourself({ items }: { items: CheckItem[] }) {
  // Each question's pick: the index of the choice picked, or "shown" (revealed without a pick).
  const [picks, setPicks] = useState<ReadonlyMap<number, number | "shown">>(new Map());
  const all = picks.size === items.length;
  const set = (i: number, pick: number | "shown" | undefined) => {
    const next = new Map(picks);
    if (pick === undefined) next.delete(i); else next.set(i, pick);
    setPicks(next);
  };
  return (
    <GuideSection icon="question" title={`Check Yourself · ${items.length}`} section="check" actions={(open) => open && (
      <button type="button" className="link small"
        onClick={() => setPicks(all ? new Map() : new Map(items.map((_, i) => [i, picks.get(i) ?? "shown"])))}>
        {all ? "Hide All" : "Show All"}
      </button>
    )}>
      <div className="check-list">
        {items.map((_, i) => (
          <CheckRow key={i} items={items} index={i} pick={picks.get(i)} setPick={(pick) => set(i, pick)} />
        ))}
      </div>
    </GuideSection>
  );
}

/** One question and its two choices. Picking one marks the right answer green with 🔊 at its right, and a wrong pick
 *  red; the choices then stay as they are. A question with nothing wrong to offer (a day with one question from
 *  before guides had wrong answers) keeps Tap to Show Answer. */
function CheckRow({ items, index, pick, setPick }: {
  items: CheckItem[]; index: number; pick: number | "shown" | undefined; setPick: (pick: number | "shown" | undefined) => void;
}) {
  const item = items[index];
  const n = index + 1;
  const choices = useMemo(() => checkChoices(items, index), [items, index]);
  const done = pick !== undefined;
  const question = (
    <div className="check-q">
      <span className="check-n">{n}</span>
      <span className="check-text"><KoreanText text={item.question} /></span>
    </div>
  );
  if (!choices) {
    return (
      <div className={`check-row ${done ? "open" : ""}`} onClick={(e) => { if (!selectingIn(e.currentTarget)) setPick(done ? undefined : "shown"); }}>
        {question}
        {done ? (
          <div className="check-a">
            <span className="grow"><KoreanText text={item.answer} /></span>
            <span onClick={(e) => e.stopPropagation()}><SpeakButton text={koreanToSay(item.answer)} size={18} /></span>
          </div>
        ) : (
          <button type="button" className="check-hint" aria-expanded={false} onClick={(e) => { e.stopPropagation(); setPick("shown"); }}>
            Tap to Show Answer
          </button>
        )}
      </div>
    );
  }
  return (
    <div className={`check-row choosing ${done ? "open" : ""}`}>
      {question}
      <div className="check-choices" role="group" aria-label={`Choices for question ${n}`}>
        {choices.map((c, i) => {
          const state = !done ? "" : c.right ? "right" : pick === i ? "wrong" : "faded";
          return (
            <div key={i} className={`check-choice ${state}`}>
              <button type="button" className="check-pick" disabled={done} aria-pressed={pick === i} data-menu-text={c.text} onClick={() => setPick(i)}>
                {state === "right" && <Icon name="checkCircle" size={18} className="check-mark" />}
                {state === "wrong" && <Icon name="xCircle" size={18} className="check-mark" />}
                <span className="grow"><KoreanText text={c.text} /></span>
                {state === "right" && <span className="sr-only">, the right answer</span>}
                {state === "wrong" && <span className="sr-only">, not right</span>}
              </button>
              {state === "right" && <SpeakButton text={koreanToSay(c.text)} size={18} />}
            </div>
          );
        })}
      </div>
    </div>
  );
}
