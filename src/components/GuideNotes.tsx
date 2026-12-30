import { createContext, Fragment, useContext, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cleanForm, glossInSentence } from "../core/gloss";
import type { NoteSection, Word } from "../core/models";
import { learnedCode } from "../core/learned";
import { shownSpans } from "../core/learnedNotes";
import { hintWords } from "../core/hints";
import { KoreanText, koreanToSay, NamedText } from "./KoreanText";
import { useNoteMenu } from "./NoteMenu";
import {
  cellExamples, cellParts, NOTE_FOLD_WORDS, noteBlocks, noteExamples, noteMeaning, noteRomanization, noteSections, noteWordCount,
  shownReadings, withoutRomanization, type CalloutTone, type NoteBlock, type NoteLineParts, type NoteSpan,
} from "../core/noteMarkup";
import { spansText } from "../core/spans";
import { katakana, languageOfReading, readAs, readingStyle, shownReading } from "../core/readings";
import { romanize as inLetters } from "../core/romanizer";
import { activeCustomWords, builtInWords } from "../core/wordBank";
import { useStore } from "../lib/store";
import { useShown } from "../lib/language";
import { pageZoom } from "../lib/zoom";
import { keptTranslation, translateForm, usedUp, type AITranslation } from "../lib/translator";
import { Icon, type IconName } from "./Icon";
import { GlossedKorean, SpeakButton } from "./ui";
import { msg, t } from "../core/text";

const HANGUL = /[\u1100-\u11FF\u3130-\u318F\uAC00-\uD7AF]/;

/** The learner's words for explanations: guide words and My Words first, then the built-in ones. */
export function useKnownWords(): Word[] {
  const { data } = useStore();
  const language = useShown();
  // One list for everyone who asks: My Notes asks for every note, and with thousands of words, putting them in order takes a while.
  if (known?.rows !== data.customWords || known.language !== language) {
    known = { rows: data.customWords, language, words: [...activeCustomWords(data.customWords), ...builtInWords()] };
  }
  return known.words;
}
let known: { rows: unknown; language: unknown; words: Word[] } | null = null;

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
 *  lines get Listen. `romanization`: the guide's Romanization switch in Edit Guide.
 *  `guide`: a guide's notes, not the learner's own. */
const NoteOptions = createContext<{ newer: boolean; romanization: boolean; guide?: boolean }>({ newer: false, romanization: true });

/** `sentence`: they're an example on a line of its own, in the learned language. */
function Spans({ spans, sentence = false }: { spans: NoteSpan[]; sentence?: boolean }) {
  const tips = useContext(TipContext);
  const block = useContext(BlockContext);
  const { guide = false } = useContext(NoteOptions);
  const learned = learnedCode();
  // Korean's key forms are what's bold in it. In another language all of it is bold, and shownSpans says what stands out.
  const shown = learned === "ko" ? spans.map((s) => (s.kind === "bold" && HANGUL.test(s.text) ? { ...s, form: s.text, its: undefined } : { ...s, form: undefined, its: undefined }))
    : shownSpans(spans, guide).map((s) => ({ ...s, form: s.form, its: s.its, ...((s.form || s.its) && { underline: undefined }) }));
  return (
    <>
      {shown.map((s, i) => {
        if (s.its) { const Tag = sentence ? "span" : "strong"; return <Tag key={i} lang={learned}><KoreanText text={s.text} /></Tag>; }
        if (s.kind === "bold") {
          // Short key forms such as -았어요 stay on one line.
          const wrap = [s.text.length <= 14 ? "nowrap" : "", s.underline ? "note-u" : ""].filter(Boolean).join(" ");
          const form = s.form;
          if (!form || !tips) return <strong key={i} className={wrap || undefined}>{s.text}</strong>;
          // Purple Korean: hover, focus or tap shows what it means.
          return (
            // An inline span acting as a button, so the text around it wraps naturally.
            <strong key={i} role="button" tabIndex={0} lang={learned} className={`note-key ${wrap}`} aria-describedby="gloss-tip"
              onMouseEnter={(e) => tips.hover(form, e.currentTarget, block)} onMouseLeave={tips.leave}
              onFocus={(e) => tips.hover(form, e.currentTarget, block)} onBlur={tips.leave}
              onClick={(e) => tips.toggle(form, e.currentTarget, block)}
              onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); tips.toggle(form, e.currentTarget, block); } }}>
              <KoreanText text={s.text} />
            </strong>
          );
        }
        if (s.kind === "pron") return <span key={i} className="note-pron" title={t("Pronunciation")}>{s.text}</span>;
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
          <span className="muted">{t("Dictionary form:")}</span> <strong lang={learnedCode()}>{ai.dictionaryForm}</strong>
          {ai.dictionaryMeaning && <span className="muted"> · {ai.dictionaryMeaning}</span>}
        </span>
      )}
      {ai.note && <span className="small muted">{ai.note}</span>}
      <span className="ai-label">{t("AI translation")}</span>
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
  const known = useMemo(() => glossInSentence(tip.form, words), [tip.form, words]);
  const noted = useMemo(() => (!known && tip.block ? noteMeaning(tip.form, tip.block, romanize) : null), [known, tip.form, tip.block]);
  const [hoursLeft, setHoursLeft] = useState<number | null>(null);
  const [state, setState] = useState<"idle" | "pending" | "failed">("idle");
  const form = known?.form ?? cleanForm(tip.form), learned = learnedCode();
  /** Several words the app knows, but not together: what each means, as under a hint. */
  const each = useMemo(() => {
    const list = !known && !noted && learned !== "ko" ? hintWords(form, { hangul: "" }, words) : [];
    return list.length > 1 && list.some((w) => w.english) ? list : null;
  }, [known, noted, learned, form, words]);
  const reading = readAs(form.replace(/^-/, ""), known?.romanization);
  const spoken = form.replace(/^-/, "");
  // Kept for the session, so a word translated once has it whenever it's opened again.
  const [found, setFound] = useState(() => keptTranslation(spoken, tip.line)), translation = found?.translation, ai = found?.ai;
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
    const answer = await translateForm(spoken, tip.line);
    setHoursLeft(answer.hoursLeft);
    setFound(answer.found);
    setState(answer.found ? "idle" : "failed");
  };
  return createPortal(
    <div id="gloss-tip" role="tooltip" className={`gloss-tip ${below ? "below" : ""}`} onMouseEnter={keep} onMouseLeave={leave}
      style={{ left: x, top: below ? rect.bottom + 8 : rect.top - 8 }}>
      <div className="row gloss-head">
        {each ? <span className="gloss-each grow"><GlossedKorean words={each} /></span> : <strong lang={learned} className="gloss-form grow">{form}</strong>}
        <SpeakButton text={spoken} size={18} />
      </div>
      {reading && <span className="small muted" lang={languageOfReading(learned)}>{reading}</span>}
      {known && <span className="gloss-meaning">{known.meaning}</span>}
      {noted && <><span className="gloss-meaning">{noted}</span><span className="small muted">{t("From the notes")}</span></>}
      {!known && !noted && translation && <span className="gloss-meaning">{translation}</span>}
      {!known && !noted && translation && ai && <AIExtras ai={ai} />}
      {!known && !noted && !translation && (
        <>
          {!each && <span className="small muted">{t("Not in your words.")}</span>}
          {state === "idle" && <button type="button" className="link small gloss-translate" onClick={run}>{t("Translate")}</button>}
          {state === "pending" && <span className="small muted">{t("Translating…")}</span>}
          {state === "failed" && <span className="small muted">{hoursLeft ? usedUp(hoursLeft) : t("Couldn't translate this right now.")}</span>}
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
    timer.current = window.setTimeout(() => setTip((now) => (now?.pinned ? now : null)), 180);
  };
  const controls = useMemo<TipControls>(() => ({
    hover: (form, el, block) => { window.clearTimeout(timer.current); setTip((now) => (now?.pinned ? now : { form, rect: el.getBoundingClientRect(), pinned: false, line: lineOf(el), block })); },
    leave,
    toggle: (form, el, block) => setTip((now) => (now?.pinned && now.form === form ? null : { form, rect: el.getBoundingClientRect(), pinned: true, line: lineOf(el), block })),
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

/** What a Korean sentence without a reading gets. */
const romanize = (korean: string) => (readingStyle("ko") === "katakana" ? katakana : inLetters)(korean);

/** How a line's sentence is read, under it. */
function Reading({ of, given }: { of: NoteSpan[]; given: string | null }) {
  const shown = given && shownReading(of.map((s) => s.text).join("").trim(), given);
  return shown ? <span className="note-roman" lang={languageOfReading(learnedCode())}>{shown}</span> : null;
}

function LineText({ block, romanized }: { block: NoteBlock; romanized: boolean }) {
  const { newer, romanization } = useContext(NoteOptions);
  const examples = romanized ? noteExamples(block, romanize) : null;
  if (examples) return <>{examples.map((e, i) => <Example key={i} parts={e} romanization={romanization} listen={newer} />)}</>;
  const roman = romanized && romanization ? noteRomanization(block, romanize) : null;
  return <><Spans spans={(romanization ? shownReadings : withoutRomanization)(block.spans)} />{roman && <span className="note-roman" lang={languageOfReading(learnedCode())}>{roman}</span>}</>;
}

/** One example, the same wherever it is: its lead-in, the Korean with Listen at its end, the romanization (unless the guide hides it) and the
 *  English, each on a line of its own. `listen`: older days have none in their notes, and neither have the forms in a table. */
function Example({ parts, romanization, listen }: { parts: NoteLineParts; romanization: boolean; listen: boolean }) {
  const text = parts.korean.filter((s) => s.kind !== "pron").map((s) => s.text).join("").trim(), spoken = learnedCode() === "ko" ? koreanToSay(text) : text;
  return (
    <span className="note-example">
      {parts.lead && <span className="note-lead"><Spans spans={parts.lead} /></span>}
      <span className="note-korean" lang={learnedCode()}><Spans spans={parts.korean} sentence />{listen && spoken && <SpeakButton text={spoken} size={16} />}</span>
      {romanization && <Reading of={parts.korean} given={parts.romanization} />}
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

/** How many letters wide a text is, about: Korean, Japanese and Chinese ones take the room of nearly two. */
const lettersWide = (text: string) => [...text].reduce((n, c) => n + (c > "\u1100" ? 1.7 : 1), 0);

/** A table in the notes: the header row bold on a tint, each cell's romanization or meaning (written in brackets after
 *  its Korean) small and muted under it, and a whole example in a cell like one on a line of its own. A wide table scrolls sideways inside its own box, never the page. */
function NoteTable({ block }: { block: NoteBlock }) {
  const { romanization, newer } = useContext(NoteOptions);
  const [head = [], ...rows] = block.rows ?? [];
  const cell = (spans: NoteSpan[]) => {
    const parts = cellParts(spans), examples = cellExamples(spans, romanize);
    if (examples) {
      // Its longest line says how narrow the column may get: a word stays small, and a sentence isn't squeezed.
      const lines = examples.flatMap((e) => [spansText(e.lead ?? []), spansText(e.korean), e.romanization, spansText(e.english ?? [])]);
      return (
        <BlockContext.Provider value={{ kind: "paragraph", spans }}>
          <span className="note-cell" style={{ "--letters": Math.max(...lines.map(lettersWide)) } as CSSProperties}>{examples.map((e, i) => <Example key={i} parts={e} romanization={romanization} listen={newer && !!e.english} />)}</span>
        </BlockContext.Provider>
      );
    }
    return (
      <BlockContext.Provider value={{ kind: "paragraph", spans }}>
        <span className="note-cell">
          <Spans spans={(romanization ? shownReadings : withoutRomanization)(parts.korean)} sentence />
          {parts.english && <span className="note-meaning">{parts.english}</span>}
          {romanization && <Reading of={parts.korean} given={parts.romanization} />}
        </span>
      </BlockContext.Provider>
    );
  };
  return (
    <div className="note-table-wrap" role="region" aria-label={t("Table")} tabIndex={0}>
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
      ? <h3 key={out.length} className="note-heading"><Spans spans={block.spans} /></h3>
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
      <div className="note-dialogue" role="group" aria-label={t("Dialogue")}>
        {(block.lines ?? []).map((turn, i) => {
          if (turn.speaker) {
            if (!speakers.includes(turn.speaker)) speakers.push(turn.speaker);
            side = speakers.indexOf(turn.speaker) % 2 ? "right" : "left";
          }
          return (
            <div key={i} className={`note-turn ${side}`}>
              {turn.speaker && <span className="note-speaker"><NamedText text={turn.speaker} /></span>}
              <div className="note-bubble"><Line block={{ kind: "paragraph", spans: turn.spans }} romanized /></div>
            </div>
          );
        })}
      </div>
    </NoteOptions.Provider>
  );
}

const CALLOUTS: Record<CalloutTone, { icon: IconName; title: string }> = {
  tip: { icon: "bulb", title: msg("Tip") },
  mistake: { icon: "xCircle", title: msg("Common Mistake") },
  irregular: { icon: "flame", title: msg("Irregular") },
};

/** A tip, a common mistake or an irregular form, in a box tinted its colour (accent, red, orange) with its icon and
 *  title; what's inside is notes like the rest. */
function NoteCallout({ block, romanized }: { block: NoteBlock; romanized: boolean }) {
  const tone = block.tone ?? "tip";
  const { icon, title } = CALLOUTS[tone];
  return (
    <div className={`note-callout ${tone}`} role="note" aria-label={block.spans.length ? undefined : t(title)}>
      <div className="note-callout-title">
        <Icon name={icon} size={18} />
        <strong>{block.spans.length ? <Spans spans={block.spans} /> : t(title)}</strong>
      </div>
      {(block.children?.length ?? 0) > 0 && <div className="note-callout-body">{renderBlocks(block.children!, romanized)}</div>}
    </div>
  );
}

/** One section of long notes on a newer day: its heading as a button that opens and closes what's under it. */
function NoteFold({ heading, blocks }: { heading: NoteBlock; blocks: NoteBlock[] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`note-fold ${open ? "open" : ""}`}>
      <h3 className="note-heading note-fold-head">
        <button type="button" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span className="grow"><Spans spans={heading.spans} /></span>
          <Icon name="chevron" size={16} className={`chev ${open ? "open" : ""}`} />
        </button>
      </h3>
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
          {b.kind === "bullet" && <span aria-hidden="true">{BULLETS[(b.level ?? 1) - 1]} </span>}
          {b.kind === "numbered" && `${b.number}. `}
          <Spans spans={b.spans} />
        </span>
      ))}
    </>
  );
}

/** A guide day's section: an icon and title that open and close it, the section's own actions, and an
 *  arrow at the right that turns down when it opens. Closed by default; the content slides open. The guide's own Overview
 *  is one too, without the rule above it (`rule`). */
export function GuideSection({ icon, title, actions, below, section, startOpen = false, rule = true, children }: {
  icon: IconName; title: string; actions?: (open: boolean) => ReactNode;
  /** Always shown under the header, open or closed (Vocabulary's flashcard buttons). */
  below?: ReactNode;
  /** Which part of the day it is, for "Add Note Here" on right-click. */
  section?: NoteSection;
  /** Open when it first shows. */
  startOpen?: boolean;
  rule?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(startOpen);
  const toggle = () => setOpen(!open);
  const menu = useNoteMenu();
  return (
    <section className={`guide-section ${rule ? "top-rule" : ""}`} onContextMenu={section && menu ? (e) => menu.open(e, section) : undefined}>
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
export function GuideNotes({ text, newer = false, romanization = true, startOpen }: { text: string; newer?: boolean; romanization?: boolean; startOpen?: boolean }) {
  const blocks = useMemo(() => noteBlocks(text), [text]);
  const fold = newer && noteWordCount(text) > NOTE_FOLD_WORDS;
  const options = useMemo(() => ({ newer, romanization, guide: true }), [newer, romanization]);
  return (
    <GuideSection icon="book" title={t("Notes")} section="notes" startOpen={startOpen}>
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
