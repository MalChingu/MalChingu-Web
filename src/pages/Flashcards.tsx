import { Fragment, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { cardsAgain, inNewOrder, isNew } from "../core/rounds";
import { keepRound, lastRound } from "../lib/lastRound";
import { displayMeanings } from "../core/answerChecker";
import { LEVELS, PARTS_OF_SPEECH, posPlural, type Level, type PartOfSpeech, type Word } from "../core/models";
import { levelLabel } from "../core/progress";
import { buildDeck } from "../core/progress";
import { builtInWords } from "../core/wordBank";
import { Icon } from "../components/Icon";
import { Button, Card, ConfirmDialog, GlossedKorean, KoreanHeadline, Page, PosTag, RoundButton, Segmented, Sheet, SpeakButton, Stepper, Toggle, WordRow, languageOfWord, useMediaQuery } from "../components/ui";
import { hintHasEnglish, hintWords, type HintWord } from "../core/hints";
import type { CardForm } from "../core/englishForms";
import { answerRight, askableForms, shownAnswers } from "../core/learner";
import { flashcardHint, type FlashcardHint } from "../core/flashcardHint";
import { isEnter } from "../lib/keys";
import type { FlashcardSource } from "../lib/settings";
import { speak } from "../lib/speech";
import { useStore, type Duel } from "../lib/store";
import { duelFinished } from "../core/friends";
import { standingsLine } from "../components/Friends";
import { pageZoom } from "../lib/zoom";
import { MyWords } from "./MyWords";
import { drillForm, type Drill, type PracticeMode } from "../core/drills";
import { formRight, wordInSentence } from "../core/koreanWords";
import { formReading, learnedCode, learnedHasForms, learnedHasReading } from "../core/learned";
import { languageOfReading, readAs, shownReading } from "../core/readings";
import { learnedName } from "../lib/language";
import { KoreanText, MicButton, heardNothing } from "../components/KoreanText";
import type { Example } from "../core/models";
import { commas, msg, sentences, t, textLanguage, tn } from "../core/text";
import { Rich } from "../components/Rich";

export type Practice = (words: Word[], mode: PracticeMode) => void;

type Deck = { words: Word[]; forms: CardForm[]; seconds: number; mode?: PracticeMode };
type View = { kind: "setup" } | ({ kind: "round" } & Deck) | { kind: "myWords" };

export function Flashcards() {
  const [view, setView] = useState<View>({ kind: "setup" });
  if (view.kind === "round") {
    return <Round words={view.words} forms={view.forms} seconds={view.seconds} mode={view.mode} onClose={() => setView({ kind: "setup" })} />;
  }
  if (view.kind === "myWords") return <MyWords onBack={() => setView({ kind: "setup" })} />;
  return <Setup start={(deck) => setView({ kind: "round", ...deck })} openMyWords={() => setView({ kind: "myWords" })} />;
}

const SOURCES: { value: FlashcardSource; label: string }[] = [
  { value: "builtIn", label: msg("Built-in") }, { value: "mine", label: msg("My Words|a choice") }, { value: "mix", label: msg("Mix") },
];
/** What a card asks for, by the form it shows, and the same for screen readers. */
const FORM_MEANING: Record<CardForm, string> = {
  dictionary: msg("Meaning of the dictionary form"), past: msg("Meaning of the past form"), present: msg("Meaning of the present form"),
};
const FORM_ANSWER: Record<CardForm, string> = {
  dictionary: msg("Meaning of the dictionary form, in English|own"), past: msg("Meaning of the past form, in English|own"),
  present: msg("Meaning of the present form, in English|own"),
};
const FORM_LABEL: Record<CardForm, string> = {
  dictionary: msg("Dictionary|a verb's form"), past: msg("Past"), present: msg("Present"),
};

/** What a card that asks for a form says. Spanish and Italian verbs say who did it: the form is the one for "I". */
function askedForm(drill: Drill): string {
  const code = learnedCode(), I = { es: "yo", it: "io" }[code as string], past = drill === "past";
  if (drill === "so" || drill === "and") return t("With {ending}", { ending: t(DRILL_LABEL[drill]) });
  if (I) return past ? t("Past form with “{word}”", { word: I }) : t("Future form with “{word}”", { word: I });
  return learnedHasReading() ? (past ? t("Past form (polite)") : t("Future form (polite)")) : past ? t("Past form") : t("Future form");
}
/** What each kind of card is called, on the buttons of a guide's Vocabulary. */
export const DRILL_LABEL: Record<Drill, string> = {
  past: msg("Past Form"), future: msg("Future Form"), so: msg("-서 (so)"), and: msg("-고 (and)"),
};

/** One of the chosen forms that a word has, for its card; the dictionary form when it has none of them. */
const oneForm = (word: Word, chosen: CardForm[]): CardForm => {
  const options = askableForms(word, chosen);
  return options[Math.floor(Math.random() * options.length)] ?? "dictionary";
};

/** Above New Round: the last round again, and the words that were just added to My Words. Each is there only while there's something
 *  to practice, and so is the card. */
function QuickRound({ start }: { start: (deck: Deck) => void }) {
  const store = useStore();
  const { flashcardForms: forms, flashcardSeconds: seconds, deckSize } = store.settings;
  const last = lastRound(store.session?.user.id), again = cardsAgain(last, store.allWords);
  const now = new Date(), added = new Set(store.myWords.filter((w) => isNew(w.created_at, now)).map((w) => w.id.toLowerCase()));
  const newest = store.allWords.filter((w) => added.has(w.id));
  if (!again.length && !newest.length) return null;
  const repeat = () => {
    const cards = inNewOrder(again);
    start({ words: cards.map((c) => c.word), forms: cards.map((c) => c.form), seconds: last!.seconds, mode: last!.mode });
  };
  const practiceNewest = () => {
    const deck = buildDeck(newest, store.progressMap, deckSize);
    start({ words: deck, forms: deck.map((w) => oneForm(w, forms)), seconds });
  };
  return (
    <Card padding={20}>
      <div className="stack">
        <h2 className="card-title">{t("Quick Round")}</h2>
        <div className="round-buttons quick">
          {again.length > 0 && <Button icon="refresh" onClick={repeat}>{t("Repeat Last Round")}<small>{tn(again.length, "{n} card", "{n} cards")}</small></Button>}
          {newest.length > 0 && <Button icon="textBook" onClick={practiceNewest}>{t("Recently Added Words")}<small>{t("{n} from the last 7 days", { n: newest.length })}</small></Button>}
        </div>
      </div>
    </Card>
  );
}

/** The round setup. Every choice is saved with the account, so the next round (and the iPhone/iPad app) starts the same way. */
function Setup({ start, openMyWords }: { start: (deck: Deck) => void; openMyWords: () => void }) {
  const store = useStore();
  const { flashcardSource: source, flashcardTypes: types, flashcardLevels: levels, flashcardSeconds: seconds, deckSize } = store.settings;
  // Chinese words have only one.
  const forms: CardForm[] = learnedHasForms() ? store.settings.flashcardForms : ["dictionary"];
  const mine = store.allWords.slice(builtInWords().length);
  const words = source === "builtIn" ? builtInWords() : source === "mine" ? mine : store.allWords;
  // Past and Present only use verbs and adjectives with their tenses.
  // A picked level leaves out My Words that have none.
  const pool = (types.length ? words.filter((w) => types.includes(w.pos)) : words)
    .filter((w) => !levels.length || (w.level != null && levels.includes(w.level)))
    .filter((w) => askableForms(w, forms).length > 0);

  const toggle = (pos: PartOfSpeech) =>
    store.updateSettings({ flashcardTypes: types.includes(pos) ? types.filter((p) => p !== pos) : [...types, pos] });
  const toggleLevel = (level: Level) => {
    const next = levels.includes(level) ? levels.filter((l) => l !== level) : [...levels, level];
    store.updateSettings({ flashcardLevels: LEVELS.filter((l) => next.includes(l)) });
  };
  // At least one form stays on.
  const toggleForm = (form: CardForm) => {
    const next = forms.includes(form) ? forms.filter((f) => f !== form) : [...forms, form];
    if (next.length) store.updateSettings({ flashcardForms: (["dictionary", "past", "present"] as CardForm[]).filter((f) => next.includes(f)) });
  };
  const begin = () => {
    const deck = buildDeck(pool, store.progressMap, deckSize);
    start({ words: deck, forms: deck.map((w) => oneForm(w, forms)), seconds });
  };

  return (
    <Page title={t("Flashcards")}>
      <QuickRound start={start} />
      <Card padding={20}>
        <div className="stack">
          <h2 className="card-title">{t("New Round")}</h2>
          <Segmented label={t("Words From")} value={source} onChange={(v) => store.updateSettings({ flashcardSource: v })} options={SOURCES.map((s) => ({ value: s.value, label: t(s.label) }))} />
          <div className="small muted">{t("Word Types")}</div>
          <div className="chips">
            <button type="button" className={`chip ${types.length === 0 ? "on" : ""}`} onClick={() => store.updateSettings({ flashcardTypes: [] })}>{t("All")}</button>
            {PARTS_OF_SPEECH.map((pos) => (
              <button key={pos} type="button" className={`chip ${types.includes(pos) ? "on" : ""}`} aria-pressed={types.includes(pos)}
                onClick={() => toggle(pos)}>{t(posPlural[pos])}</button>
            ))}
          </div>
          <div className="small muted">{t("Word Level")}</div>
          <div className="chips" role="group" aria-label={t("Word Level")}>
            <button type="button" className={`chip ${levels.length === 0 ? "on" : ""}`} aria-pressed={levels.length === 0}
              onClick={() => store.updateSettings({ flashcardLevels: [] })}>{t("All")}</button>
            {LEVELS.map((level) => (
              <button key={level} type="button" className={`chip ${levels.includes(level) ? "on" : ""}`} aria-pressed={levels.includes(level)}
                onClick={() => toggleLevel(level)}>{t(levelLabel[level])}</button>
            ))}
          </div>
          {learnedHasForms() && (
            <>
              <div className="small muted">{t("Forms")}</div>
              <div className="chips" role="group" aria-label={t("Forms")}>
                {(["dictionary", "past", "present"] as CardForm[]).map((f) => (
                  <button key={f} type="button" className={`chip ${forms.includes(f) ? "on" : ""}`} aria-pressed={forms.includes(f)}
                    onClick={() => toggleForm(f)}>{t(FORM_LABEL[f])}</button>
                ))}
              </div>
            </>
          )}
          <div className="small muted">{t("Timer")}</div>
          <Segmented label={t("Timer")} value={String(seconds)} onChange={(v) => store.updateSettings({ flashcardSeconds: Number(v) })}
            options={[{ value: "0", label: t("Off") }, { value: "10", label: t("{n} s", { n: 10 }) }, { value: "20", label: t("{n} s", { n: 20 }) }, { value: "30", label: t("{n} s", { n: 30 }) }]} />
          <Toggle label={t("Hints: One per Card")} checked={store.settings.flashcardHints}
            onChange={(on) => store.updateSettings({ flashcardHints: on })} />
          <div className="row">
            <span className="grow">{t("Cards per Round: {n}", { n: deckSize })}</span>
            <Stepper minusLabel={t("Fewer cards")} plusLabel={t("More cards")} minusDisabled={deckSize <= 5} plusDisabled={deckSize >= 40}
              onMinus={() => store.updateSettings({ deckSize: deckSize - 5 })} onPlus={() => store.updateSettings({ deckSize: deckSize + 5 })} />
          </div>
          {pool.length === 0 && (
            <p className="small muted">{source === "mine" && mine.length === 0
              ? t("You haven't added any words yet. Ask Claude to add them; My Words explains how.")
              : t("No words match these filters.")}</p>
          )}
          <Button kind="prominent" icon="play" full large disabled={pool.length === 0} onClick={begin}>{t("Start")}</Button>
        </div>
      </Card>
      <button type="button" className="glass card nav-row" onClick={openMyWords}>
        <Icon name="textBook" size={20} className="accent" />
        <span className="grow">{t("My Words")}</span>
        <span className="muted">{store.myWords.length}</span>
        <Icon name="chevron" size={16} className="muted" />
      </button>
    </Page>
  );
}

type Phase = { kind: "answering" } | { kind: "revealed"; correct: boolean; given: string | null; spoken: boolean; timedOut?: boolean };

/** The example sentence with the word's form in the accent colour (음식이 **맛있었어요**), a dot between words
 *  and Listen. For Past Form it prefers an example that uses the past form. */
function ExampleLine({ word, prefer }: { word: Word; prefer?: string }) {
  const example: Example | undefined = (prefer ? word.examples.find((e) => e.korean.toLowerCase().includes(prefer.toLowerCase())) : undefined) ?? word.examples[0];
  if (!example) return null;
  const k = example.korean, lang = languageOfWord(word), ranges = wordInSentence(k, word, example.asked), reading = shownReading(k, example.romanization, lang);
  return (
    <div className="example-line">
      <div className="row center-row">
        <span lang={lang} className="example-korean">
          {ranges.map(([from, to], i) => (
            <Fragment key={from}><KoreanText text={k.slice(ranges[i - 1]?.[1] ?? 0, from)} /><strong className="accent"><KoreanText text={k.slice(from, to)} /></strong></Fragment>
          ))}
          <KoreanText text={k.slice(ranges[ranges.length - 1]?.[1] ?? 0)} />
        </span>
        <SpeakButton text={k} size={18} lang={lang} />
      </div>
      {reading && <span className="small muted romanization" lang={languageOfReading(lang)}>{reading}</span>}
      <span className="small muted">{example.english}</span>
    </div>
  );
}

interface RoundRules {
  onClose: () => void; mode?: PracticeMode;
  /** The last button: New Round, or Back to Guide when it came from a guide. */
  doneLabel?: string;
  /** Seconds per card; 0 is no timer. */
  seconds?: number;
  /** A Flashcard Duel: hints and timer by its rules, and the score is sent once, at the end or on leaving. */
  duel?: Duel;
}

/** A round of flashcards, and the same cards again as often as they like (Repeat Round), each time in another order. A duel is played
 *  once. `forms` is the form each card shows (from the Flashcards setup); the dictionary form when not given. */
export function Round({ words, forms, ...rules }: RoundRules & { words: Word[]; forms?: CardForm[] }) {
  const [run, setRun] = useState(() => ({ n: 0, cards: words.map((word, i) => ({ word, form: forms?.[i] ?? "dictionary" as CardForm })) }));
  const again = () => { setRun({ n: run.n + 1, cards: inNewOrder(run.cards) }); window.scrollTo({ top: 0 }); };
  return <OneRound key={run.n} {...rules} cards={run.cards} again={rules.duel ? undefined : again} />;
}

/** One round. Swipe (or drag) right to submit, left if you don't know; then right again to move on. Enter submits,
 *  then moves on. */
function OneRound({ cards, onClose, mode = "meaning", doneLabel, seconds = 0, duel, again }: RoundRules & {
  cards: { word: Word; form: CardForm }[]; again?: () => void;
}) {
  const store = useStore();
  const words = cards.map((c) => c.word);
  // The last round, for Repeat Last Round.
  const userID = store.session?.user.id;
  useEffect(() => {
    if (!duel) keepRound(userID, { mode, seconds, cards: cards.map(({ word, form }) => ({ word: word.id, form })) });
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<Phase>({ kind: "answering" });
  const [answer, setAnswer] = useState("");
  /** Each card's result; `dontKnow` when "I don't know" was chosen (no answer tried). */
  const [results, setResults] = useState<{ word: Word; correct: boolean; dontKnow?: boolean; answer?: string }[]>([]);
  const [nudge, setNudge] = useState<string | null>(null);
  const [dragX, setDragX] = useState(0);
  const drag = useRef<{ x: number; id: number } | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  /** A mouse and keyboard: the answer box is ready to type in on its own. On a touch screen it waits for a tap, so the
   *  on-screen keyboard doesn't jump up over the card. */
  const typing = useMediaQuery("(hover: hover) and (pointer: fine)");
  const [helpOpen, setHelpOpen] = useState(false);
  /** Whether this card's one hint is showing. */
  const [hintShown, setHintShown] = useState(false);
  /** What the microphone heard for this card, put in the answer box to check before submitting. */
  const [heard, setHeard] = useState<string | null>(null);
  /** Milliseconds left on this card's timer. */
  const [remaining, setRemaining] = useState(seconds * 1000);
  /** A duel's score is sent once; leaving early asks first. */
  const duelSent = useRef(false);
  const [duelError, setDuelError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  /** Each word's streak when the round started, to show on Round Complete whether the round raised or lowered it. */
  const startStreaks = useRef<Map<string, number> | null>(null);
  if (!startStreaks.current) startStreaks.current = new Map(words.map((w) => [w.id, store.progressFor(w.id)?.streak ?? 0]));
  const streakChange = (id: string): "up" | "down" | undefined => {
    const before = startStreaks.current?.get(id) ?? 0;
    const now = store.progressFor(id)?.streak ?? 0;
    return now > before ? "up" : now < before ? "down" : undefined;
  };
  /** The card in front, and an empty holder for the copy of it that flies to the back of the deck when moving on. */
  const cardRef = useRef<HTMLDivElement>(null);
  const ghosts = useRef<HTMLDivElement>(null);

  const word = words[index] as Word | undefined;
  const answering = phase.kind === "answering";
  const last = index === words.length - 1;
  // A guide's card can ask for a form instead: `asked` is the one this card wants.
  const drill = mode === "meaning" ? null : mode, asked = (word && drill && drillForm(word, drill)) ?? "";
  // The form this card shows: 갔어요 for a Past card.
  const form: CardForm = drill ? "dictionary" : cards[index]?.form ?? "dictionary";
  const shown = (form === "past" ? word?.tenses?.past : form === "present" ? word?.tenses?.present : undefined) ?? word?.hangul ?? "";
  // One hint per card, when hints are on (Flashcards → Hints).
  const hint = word && (duel ? duel.hints : store.settings.flashcardHints) ? flashcardHint(word, shown, drill) : null;
  const right = results.filter((r) => r.correct).length;

  const sendDuel = async () => {
    if (!duel || duelSent.current) return;
    duelSent.current = true;
    setDuelError(await store.submitDuel(duel.id, right,
      results.map((r) => ({ word_id: r.word.id, answer: r.answer ?? "", correct: r.correct }))));
  };
  // The duel's score goes in as soon as the last card is answered.
  useEffect(() => { if (duel && !word) sendDuel(); });   // eslint-disable-line react-hooks/exhaustive-deps
  /** Close, except mid-duel: that asks first, since a duel is played once. */
  const close = () => { if (duel && word) setLeaving(true); else onClose(); };

  const finish = (correct: boolean, gaveUp = false) => {
    if (!word) return;
    // A duel is a game with a friend: its answers don't touch word progress, the day or the Day Streak.
    if (!duel) store.record(word.id, { correct, source: "flashcard", gaveUp, hints: hintShown ? 1 : 0 });
    setResults((r) => [...r, { word, correct, dontKnow: gaveUp, answer: gaveUp ? "" : answer.trim() }]);
    setNudge(null);
  };

  /** Next card. The one in front swipes off to `side`, then tucks in behind the deck (a copy of it does, while the next
   *  card rises from the deck into its place). Not with reduced motion, or on the last card (Round Complete follows). */
  const advance = (side: "left" | "right" = "right") => {
    const card = cardRef.current;
    const reduce = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (card && ghosts.current && !reduce && !last) {
      const ghost = card.cloneNode(true) as HTMLElement;
      // The card in front rose into place ("arriving"): without that, its copy would rise again instead of leaving.
      ghost.classList.remove("arriving");
      ghost.classList.add("leaving", side);
      ghost.setAttribute("aria-hidden", "true");
      ghost.setAttribute("inert", "");
      ghost.style.setProperty("--from", card.style.transform || "none");
      const done = () => ghost.remove();
      ghost.addEventListener("animationend", done);
      window.setTimeout(done, 900);
      ghosts.current.appendChild(ghost);
    }
    setIndex((i) => i + 1);
    setPhase({ kind: "answering" });
    setAnswer("");
    setNudge(null);
    setRemaining(seconds * 1000);   // with the new card, so it doesn't start out of time
    setHeard(null);
    setHintShown(false);
  };

  const check = (given: string) => drill
    ? formRight(given, asked)
    : !!word && answerRight(given, word, form);

  const submitAnswer = (given: string, spoken = false) => {
    if (!word) return;
    inputRef.current?.blur();
    const correct = check(given);
    finish(correct);
    setPhase({ kind: "revealed", correct, given, spoken });
  };

  const swipeRight = () => {
    if (!word) return;
    if (!answering) { advance(); return; }
    const typed = answer.trim();
    if (!typed) {
      setNudge(drill === "past" ? t("Type or say the past form first, or swipe left if you don't know")
        : drill ? t("Type or say it first, or swipe left if you don't know")
        : t("Type the meaning first, or swipe left if you don't know"));
      return;
    }
    submitAnswer(typed, typed === heard);   // "You said" when it's still what was heard
  };

  const swipeLeft = () => {
    if (!word) return;
    if (!answering) { advance("left"); return; }
    inputRef.current?.blur();
    finish(false, true);
    setPhase({ kind: "revealed", correct: false, given: null, spoken: false });
  };

  /** Time's up: what was typed is submitted; with nothing typed, the card counts as wrong. */
  const timeUp = () => {
    if (!word || !answering) return;
    const typed = answer.trim();
    if (typed) { submitAnswer(typed); return; }
    inputRef.current?.blur();
    finish(false);
    setPhase({ kind: "revealed", correct: false, given: null, spoken: false, timedOut: true });
  };

  // The timer: restarts on each card, stops once the answer shows, and waits while Keyboard Shortcuts is open.
  useEffect(() => {
    if (!seconds || !answering || helpOpen || !word) return;
    let before = performance.now();
    const tick = window.setInterval(() => {
      const now = performance.now();
      const step = now - before;
      before = now;
      setRemaining((left) => Math.max(0, left - step));
    }, 100);
    return () => window.clearInterval(tick);
  }, [seconds, answering, helpOpen, index, word]);
  useEffect(() => { if (seconds && answering && remaining <= 0) timeUp(); });

  // With a keyboard, the answer box is ready to type in on every card (and after closing Keyboard Shortcuts).
  useEffect(() => {
    if (typing && answering && !helpOpen) inputRef.current?.focus({ preventScroll: true });
  }, [index, answering, helpOpen, typing]);

  // Ctrl+L listens and Ctrl+D is "I don't know", even while typing; Alt+H shows the hint and Alt+L listens to it
  // (showing it too). Arrow keys work like swipes, except while typing in the answer field; Enter moves on after an
  // answer.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (helpOpen || leaving || !word) return;
      if (e.ctrlKey && !e.metaKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === "l") { e.preventDefault(); speak(phase.kind === "revealed" && asked ? asked : shown, languageOfWord(word)); return; }
        if (key === "d") { e.preventDefault(); if (answering) swipeLeft(); return; }
      }
      // By the key's place, not its letter: Option+H on a Mac types "˙".
      if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey && (e.code === "KeyH" || e.code === "KeyL")) {
        e.preventDefault();
        if (!answering || !hint || e.repeat) return;
        setHintShown(true);
        if (e.code === "KeyL" && hint.kind === "example") speak(hint.example.korean, languageOfWord(word));
        return;
      }
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "ArrowRight") swipeRight();
      if (e.key === "ArrowLeft") swipeLeft();
      if (e.key === "Escape") close();
      // (A focused button handles its own Enter.)
      if (isEnter(e) && !answering && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); advance(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const onPointerDown = (e: ReactPointerEvent) => {
    if ((e.target as HTMLElement).closest("input, button")) return;
    drag.current = { x: e.clientX, id: e.pointerId };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  // Screen distance over the zoom (Text Size), so the card follows the pointer exactly.
  const onPointerMove = (e: ReactPointerEvent) => { if (drag.current) setDragX((e.clientX - drag.current.x) / pageZoom()); };
  const onPointerUp = () => {
    if (!drag.current) return;
    if (dragX > 100) swipeRight();
    else if (dragX < -100) swipeLeft();
    drag.current = null;
    setDragX(0);
  };

  const title = word ? `${index + 1} / ${words.length}` : t("Round Complete");
  const header = (
    <header className="page-header centered with-close">
      <RoundButton icon="x" tint="glass" label={duel ? t("Leave Duel") : t("Close")} onClick={close} size={38} />
      <h1 className="inline-title">{title}</h1>
      {word && !duel
        ? <span className="round-help"><RoundButton icon="question" tint="glass" label={t("Keyboard Shortcuts")} onClick={() => setHelpOpen(true)} size={38} /></span>
        : <span style={{ width: 38 }} />}
    </header>
  );

  if (!word) {
    return (
      <div className="page">
        {header}
        <div className="page-content narrow">
          <Card padding={24}>
            <div className="center stack">
              <div className="big-number">{right} / {results.length}</div>
              <div className="muted">{right === results.length ? t("Perfect round!") : t("Missed words will come up more often.")}</div>
            </div>
          </Card>
          {duel && <DuelResult duel={duel} error={duelError} />}
          <Card>
            <div className="divided">
              {results.map((r, i) => (
                <div key={i} className="row">
                  <Icon name={r.correct ? "checkCircle" : r.dontKnow ? "question" : "x"} size={20}
                    className={r.correct ? "good" : r.dontKnow ? "unknown-text" : "bad"} />
                  <WordRow word={r.word} progress={store.progressFor(r.word.id)} change={streakChange(r.word.id)}
                    onClick={() => store.openWord(r.word)} />
                  <SpeakButton text={r.word.hangul} size={18} lang={languageOfWord(r.word)} />
                </div>
              ))}
            </div>
          </Card>
          <div className="round-buttons">
            <Button kind="prominent" icon={doneLabel ? "chevronLeft" : "cards"} full large onClick={onClose}>{doneLabel ?? t("New Round")}</Button>
            {again && <Button icon="refresh" full large onClick={again}>{t("Repeat Round")}</Button>}
          </div>
        </div>
      </div>
    );
  }

  const badge = dragX > 8 ? (answering ? [t("Submit"), "green"] : [last ? t("Finish") : t("Next"), "accent"])
    : dragX < -8 ? (answering ? [t("Don't Know"), "yellow"] : [last ? t("Finish") : t("Next"), "accent"]) : null;

  return (
    <div className="page round">
      {header}
      <div className="round-body">
        <div className="segments" role="img" aria-label={t("Card {n} of {total}", { n: index + 1, total: words.length })}>
          {words.map((_, i) => (
            <span key={i} className={`segment ${i < results.length ? (results[i].correct ? "good" : results[i].dontKnow ? "unknown" : "bad") : i === index ? "current" : ""}`} />
          ))}
        </div>
        {seconds > 0 && (
          <div className={`timer-bar ${answering && remaining <= 3000 ? "low" : ""}`} role="timer"
            aria-label={answering ? t("{n} seconds left", { n: Math.ceil(remaining / 1000) }) : t("Timer stopped")}>
            <span style={{ width: `${answering ? (remaining / (seconds * 1000)) * 100 : 0}%` }} />
          </div>
        )}
        <div className="round-center">
          {/* A deck: up to two card backs under the card in front, one fewer as the round runs out. */}
          <div className="deck">
          {Array.from({ length: Math.min(2, words.length - index - 1) }, (_, i) => (
            <div key={i} className={`glass deck-back back-${i + 1}`} aria-hidden="true" />
          ))}
          <div ref={cardRef} key={index} className={`glass flashcard ${index > 0 ? "arriving" : ""}`}
            style={{ transform: `translateX(${dragX}px) rotate(${dragX / 22}deg)` }}
            onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
            {badge && <span className={`swipe-badge ${badge[1]}`} style={{ opacity: Math.min(Math.abs(dragX) / 100, 1) }}>{badge[0]}</span>}
            <div className="flashcard-top">
              <div className="row center-row">
                <PosTag pos={word.pos} />
                {form !== "dictionary" && <span className="pos-tag form-tag">{t(FORM_LABEL[form]).toUpperCase()}</span>}
              </div>
              <KoreanHeadline word={form === "dictionary" ? word : { ...word, hangul: shown, romanization: formReading(shown, word) }} mode="both" size={54} />
              <SpeakButton text={shown} size={24} lang={languageOfWord(word)} />
            </div>
            <div className="flashcard-bottom">
              {phase.kind === "answering" ? (
                <div className="answer-stack">
                  <span className="small muted">{drill ? askedForm(drill) : learnedHasForms() ? t(FORM_MEANING[form]) : t("Meaning")}</span>
                  <div className="answer-row">
                    <input ref={inputRef} className={`flashcard-input ${drill ? "beside-mic" : ""}`} value={answer} lang={drill ? learnedCode() : textLanguage()} autoFocus={typing}
                      placeholder={!drill ? t("Meaning in English|own") : learnedHasReading() ? t("In {language} or English letters", { language: learnedName() }) : t("In {language}", { language: learnedName() })}
                      autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="done"
                      aria-label={drill === "past" ? t("Past form in {language}", { language: learnedName() }) : drill ? askedForm(drill) : learnedHasForms() ? t(FORM_ANSWER[form]) : t("Meaning in English|own")}
                      onChange={(e) => setAnswer(e.target.value)}
                      // On a phone the keyboard covers the bottom of the screen: keep the box in sight once it's up.
                      onFocus={(e) => { const el = e.currentTarget; window.setTimeout(() => el.scrollIntoView({ block: "center", behavior: "smooth" }), 300); }}
                      onKeyDown={(e) => { if (isEnter(e)) { e.preventDefault(); swipeRight(); } }} />
                    {drill && (
                      <MicButton label={drill === "past" ? t("Say the Past Form") : t("Say It")} expected={asked ? [asked] : []} whisper onHeard={(heard) => {
                        // What was heard goes in the box to check (and fix) before submitting.
                        const said = heard.said.find((s) => check(s)) ?? heard.said[0];
                        if (said) {
                          setAnswer(said);
                          setHeard(said);
                          setNudge(t("Check what was heard, then submit"));
                          if (typing) inputRef.current?.focus();
                        } else setNudge(heardNothing(heard));
                      }} />
                    )}
                  </div>
                  {hint && (hintShown ? <HintView hint={hint} lang={languageOfWord(word)}
                    glossed={hint.kind === "example" && hintHasEnglish(store.level, 0, 1)
                      ? hintWords(hint.example.korean, word, store.allWords, hint.example) : null} /> : (
                    <button type="button" className="link small hint-button" onClick={() => { setHintShown(true); if (typing) inputRef.current?.focus(); }}>
                      <Icon name="bulb" size={16} /> {t("Show Hint")}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="center stack small-gap">
                  {asked ? (
                    <>
                      <div className="meaning-line" lang={learnedCode()}>{asked}</div>
                      <div className="row center-row">
                        <span className="small muted">{[readAs(asked, formReading(asked, word)), displayMeanings(word.meanings)[0]].filter(Boolean).join(" · ")}</span>
                        <SpeakButton text={asked} size={18} />
                      </div>
                    </>
                  ) : form !== "dictionary" ? (
                    <>
                      <div className="meaning-line">{commas(...shownAnswers(word, form))}</div>
                      <span className="small muted">
                        <Rich text={form === "past" ? t("{form} is the past of {word}") : t("{form} is the present of {word}")}
                          parts={{ form: <span lang={learnedCode()}>{shown}</span>, word: <span lang={learnedCode()}>{word.hangul}</span> }} /> · {displayMeanings(word.meanings)[0]}
                      </span>
                    </>
                  ) : (
                    <div className="meaning-line">{commas(...displayMeanings(word.meanings))}</div>
                  )}
                  {phase.correct
                    ? <span className="good strong"><Icon name="checkCircle" size={16} /> {sentences(t("Correct!"), phase.spoken && phase.given && t("You said “{answer}”.", { answer: phase.given }))}</span>
                    : phase.given
                      ? <span className="bad"><Icon name="x" size={14} /> {phase.spoken ? t("You said “{answer}”", { answer: phase.given }) : t("Your answer: “{answer}”", { answer: phase.given })}</span>
                      : phase.timedOut
                        ? <span className="bad"><Icon name="x" size={14} /> {t("Time's up.")}</span>
                        : <span className="unknown-text"><Icon name="question" size={14} /> {t("You didn't know this one.")}</span>}
                  <ExampleLine word={word} prefer={asked || (form !== "dictionary" ? shown : undefined)} />
                </div>
              )}
            </div>
          </div>
          <div ref={ghosts} className="deck-ghosts" />
          </div>
          <p className="small muted center">
            {nudge ?? (answering ? t("Swipe right to submit · left if you don't know")
              : last ? t("Swipe right to finish the round") : t("Swipe right for the next card"))}
          </p>
          <div className="round-controls">
            {answering ? (
              <>
                <RoundButton icon="questionMark" tint="yellow" label={t("I don't know")} onClick={swipeLeft} size={56} />
                <RoundButton icon="check" tint="green" label={t("Submit answer")} onClick={swipeRight} size={56} disabled={!answer.trim()} />
              </>
            ) : (
              <>
                <span />
                <RoundButton icon={last ? "flag" : "arrowRight"} tint="accent" label={last ? t("Finish round") : t("Next card")}
                  onClick={() => advance()} size={56} />
              </>
            )}
          </div>
        </div>
      </div>
      {helpOpen && <ShortcutsSheet onClose={() => setHelpOpen(false)} />}
      {leaving && (
        <ConfirmDialog title={t("Leave the Duel?")} confirmLabel={t("Leave")}
          message={t("A duel is played once, so your score is sent now: {right} / {total}, with the cards you haven't answered counted as wrong.", { right, total: words.length })}
          onCancel={() => setLeaving(false)}
          onConfirm={async () => { setLeaving(false); await sendDuel(); onClose(); }} />
      )}
    </div>
  );
}

/** Round Complete in a duel: everyone's scores and who won, or that the others haven't all played yet. */
function DuelResult({ duel, error }: { duel: Duel; error: string | null }) {
  const store = useStore();
  const c = store.challenges.find((x) => x.id === duel.id);
  const first = duel.group ? duel.friend : duel.friend.split(/\s+/)[0];
  const winner = c?.my_done && duelFinished(c);
  return (
    <Card>
      <div className="center stack small-gap" role="status">
        <Icon name={winner ? "trophy" : "bolt"} size={26} className="accent" />
        <span className="strong">{t("Flashcard Duel with {friend}", { friend: duel.friend })}</span>
        {error ? <span className="error small">{t("Couldn't send your score: {error}", { error })}</span>
          : !c?.my_done ? <span className="muted small">{t("Sending your score…")}</span>
          : winner ? <span>{standingsLine(c)}</span>
          : <span className="muted small">{duel.group ? t("Your score is in. You'll see who won once everyone has played.")
            : t("Your score is in. You'll see who won once {name} plays.", { name: first })}</span>}
      </div>
    </Card>
  );
}

/** Alt is Option on a Mac. */
const ALT = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌥" : "Alt";

const SHORTCUTS: { keys: string[]; action: string }[] = [
  { keys: ["Enter"], action: msg("Submit your answer, then go to the next card") },
  { keys: ["Ctrl", "L"], action: msg("Listen") },
  { keys: ["Ctrl", "D"], action: msg("I don't know") },
  { keys: [ALT, "H"], action: msg("Show the hint") },
  { keys: [ALT, "L"], action: msg("Listen to the hint") },
  { keys: ["→"], action: msg("Submit, or the next card (when not typing)") },
  { keys: ["←"], action: msg("I don't know, or the next card (when not typing)") },
  { keys: ["Esc"], action: msg("Close the round") },
];

/** The round's keyboard shortcuts, from the ? button. */
function ShortcutsSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet title={t("Keyboard Shortcuts")} onClose={onClose}>
      <div className="shortcut-list">
        {SHORTCUTS.map((s) => (
          <div key={s.action} className="shortcut-row">
            <span className="shortcut-keys">{s.keys.map((k) => <kbd key={k}>{k}</kbd>)}</span>
            <span>{t(s.action)}</span>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/** The card's hint: an example sentence in Korean with its romanization (not the English, which would give the answer
 *  away; up to Intermediate, each other word's English shows under it), or the answer's first letter. */
function HintView({ hint, glossed, lang }: { hint: FlashcardHint; glossed: HintWord[] | null; lang: string }) {
  if (hint.kind === "start") return <p className="hint small" role="status"><Rich text={t("Starts with “{letter}…”")} parts={{ letter: <strong>{hint.text}</strong> }} /></p>;
  const { example } = hint, reading = shownReading(example.korean, example.romanization, lang);
  return (
    <div className="hint" role="status">
      <div className="row center-row">
        {glossed ? <GlossedKorean words={glossed} /> : <span lang={lang}><KoreanText text={example.korean} /></span>}
        <SpeakButton text={example.korean} size={16} lang={lang} />
      </div>
      {reading && <span className="small muted" lang={languageOfReading(lang)}>{reading}</span>}
    </div>
  );
}
