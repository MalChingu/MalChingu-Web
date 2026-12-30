import { useMemo, useState, type ReactNode } from "react";
import type { GuideSessionRow, PracticeAttemptRow } from "../core/models";
import {
  answerTiles, checkChoice, checkSpoken, checkTiles, choiceRows, itemAnswerText, optionParts, plainItem, practiceKey, practiceMode,
  practiceShuffle, practiceTiles, promptBlank, sectionScore, spokenAnswers, type PracticeItem,
} from "../core/practice";
import { unmarked } from "../core/guideOverview";
import { whyWrong } from "../core/practiceWhy";
import { learnedCode } from "../core/learned";
import { shownReadingsText, withoutRomanizationText } from "../core/noteMarkup";
import { languageOfReading } from "../core/readings";
import { learnedLanguage } from "../lib/language";
import { canListen, listenOnce, type Heard } from "../lib/listen";
import { useStore } from "../lib/store";
import { GuideSection, useKnownWords } from "./GuideNotes";
import { Icon } from "./Icon";
import { KoreanText, MicButton, heardNothing, koreanToSay } from "./KoreanText";
import { sendToTranslate } from "./NoteMenu";
import { Rich } from "./Rich";
import { Button, RoundButton, SpeakButton } from "./ui";
import { t } from "../core/text";

type Recorder = (answer: string, correct: boolean | null) => void;
type AnswerProps = { item: PracticeItem; attempt: PracticeAttemptRow | undefined; record: Recorder; seed: string };

/** A guide day's Practice, its exercises: its parts, each with a title, "X / Y correct" and its items. Nothing needs
 *  typing: an item is answered by picking an answer (choice), tapping word tiles in order (tiles), saying it (speak),
 *  or showing the answer and marking it ✓ or ✗ (reveal); open writing (free) can be said too, and goes to Translate.
 *  Every attempt is saved (and synced), so the day shows where the learner left off. */
export function PracticeSections({ session, romanization = true }: { session: GuideSessionRow; romanization?: boolean }) {
  const store = useStore();
  const sections = session.practice ?? [];
  const attempts = useMemo(() => Object.fromEntries(store.data.practiceAttempts
    .filter((a) => a.session_id === session.id).map((a) => [a.item_key, a])), [store.data.practiceAttempts, session.id]);
  const scores = sections.map((s, i) => sectionScore(s, i, attempts));
  const items = sections.reduce((n, s) => n + s.items.length, 0);
  const right = scores.reduce((n, s) => n + s.correct, 0);
  const total = scores.reduce((n, s) => n + s.total, 0);
  const record = (key: string, answer: string, correct: boolean | null) =>
    void store.recordPractice(session.id, key, answer, correct);
  return (
    <GuideSection icon="target" title={t("Practice · {n}", { n: items })} section="practice"
      actions={() => total > 0 && <span className={`practice-score ${right === total ? "done" : ""}`}>{right} / {total}</span>}>
      <div className="practice">
        {sections.map((section, s) => (
          <div key={s} className="practice-part">
            <div className="practice-head">
              <strong className="grow"><KoreanText text={unmarked(section.title)} /></strong>
              {scores[s].total > 0 && (
                <span className={`practice-score ${scores[s].correct === scores[s].total ? "done" : ""}`}>
                  {t("{correct} / {total} correct", { correct: scores[s].correct, total: scores[s].total })}
                </span>
              )}
            </div>
            {section.instructions && <p className="practice-instructions"><KoreanText text={unmarked(section.instructions)} /></p>}
            <div className="check-list">
              {section.items.map((item, i) => {
                const key = practiceKey(s, i);
                return <PracticeRow key={key} n={i + 1} item={promptItem(item, romanization)}
                  romanization={romanization} attempt={attempts[key]} seed={`${session.id}:${key}`}
                  record={(answer, correct) => record(key, answer, correct)} />;
              })}
            </div>
          </div>
        ))}
      </div>
    </GuideSection>
  );
}

/** An item with the readings in its prompt and hint as its reader is shown them, or without them (Show Romanization off in Edit Guide). A
 *  choice item's options have theirs changed as they're shown. */
function promptItem(item: PracticeItem, romanization: boolean): PracticeItem {
  const shown = romanization ? shownReadingsText : withoutRomanizationText;
  const plain = plainItem(item);
  return { ...plain, prompt: shown(plain.prompt), ...(plain.hint ? { hint: shown(plain.hint) } : {}) };
}

function PracticeRow({ n, item, attempt, record, seed, romanization }: AnswerProps & { n: number; romanization: boolean }) {
  const mode = practiceMode(item);
  const [hint, setHint] = useState(false);
  // Try Again on a wrong pick opens the item for another one, which replaces it.
  const [again, setAgain] = useState(false);
  const pick = mode === "choice" && !again ? attempt : undefined;
  // A choice item with a blank ("집__ 있어요") shows the pick in the blank.
  const blank = mode === "choice" ? promptBlank(item.prompt) : null;
  const picked = pick ? optionParts(pick.answer, false).text : "";
  const prompt: ReactNode = blank
    ? <><KoreanText text={blank[0]} /><span className={`practice-blank ${picked ? (pick?.correct ? "right" : "wrong") : ""}`}
      role={picked ? undefined : "img"} aria-label={picked ? undefined : t("blank")}>{picked ? <KoreanText text={picked} /> : "\u2003\u2003"}</span><KoreanText text={blank[1]} /></>
    : <KoreanText text={item.prompt} />;
  return (
    <div className={`check-row practice-row ${mode}`}>
      <div className="check-q">
        <span className="check-n">{n}</span>
        <span className="check-text">{prompt}</span>
        {item.hint && (
          <button type="button" className="link small practice-hint-toggle" aria-expanded={hint} onClick={() => setHint(!hint)}>
            {hint ? t("Hide Hint") : t("Hint")}
          </button>
        )}
      </div>
      {hint && item.hint && <div className="practice-hint"><Icon name="bulb" size={14} /> <KoreanText text={item.hint} /></div>}
      {mode === "choice" ? <ChoiceAnswer item={item} attempt={pick} seed={seed} romanization={romanization}
        record={(answer, correct) => { setAgain(false); record(answer, correct); }} tryAgain={() => setAgain(true)} />
        : mode === "tiles" ? <TilesAnswer item={item} attempt={attempt} record={record} seed={seed} />
        : mode === "speak" ? <SpokenAnswer item={item} attempt={attempt} record={record} seed={seed} />
        : mode === "reveal" ? <RevealedAnswer item={item} attempt={attempt} record={record} seed={seed} />
        : <FreeAnswer item={item} attempt={attempt} record={record} seed={seed} />}
    </div>
  );
}

/** The right answer on its own line, in the accent colour, with Listen: after a wrong try, or once shown. */
function AnswerLine({ text, say, bare = false }: { text: string; say: string; /** Only the answer, with no "Answer:". */ bare?: boolean }) {
  const shown = shownReadingsText(text);
  return (
    <div className="check-a">
      <span className="grow">{bare ? <KoreanText text={shown} /> : <Rich text={t("Answer: {answer}")} parts={{ answer: <KoreanText text={shown} /> }} />}</span>
      <SpeakButton text={koreanToSay(say)} size={18} />
    </div>
  );
}

/** Why a wrong answer is wrong: the rule that decides it, or what it and the right one mean. Nothing when neither the guide nor the app knows. */
function Why({ item, picked }: { item: PracticeItem; picked: string }) {
  const words = useKnownWords(), why = useMemo(() => whyWrong(item, picked, words), [item, picked, words]);
  if (!why) return null;
  return (
    <div className="practice-hint practice-why" role="note">
      <Icon name="bulb" size={14} />
      {why.rule ? <span><KoreanText text={why.rule} /></span> : (
        <span className="why-forms">
          {why.forms.map(({ form, meaning }, i) => <span key={form}><strong lang={learnedCode()} className={i ? "good" : "bad"}>{form}</strong> <KoreanText text={meaning} /></span>)}
        </span>
      )}
    </div>
  );
}

/** Multiple choice: the options in an order fixed per item, as chips, or as rows across the card when one is a sentence
 *  or has a romanization line (`choiceRows`). A pick is saved and locks the item: it turns green (✓) or red (✗), the
 *  right one is marked green, and Listen is beside it. Under a wrong pick is why it's wrong, and Try Again opens the item again. */
function ChoiceAnswer({ item, attempt, record, seed, romanization, tryAgain }: AnswerProps & { romanization: boolean; tryAgain: () => void }) {
  const options = useMemo(() => practiceShuffle(item.options ?? [], `${seed}:options`), [item.options, seed]);
  const rows = choiceRows(options, romanization);
  const picked = attempt ? attempt.answer : null;
  const listen = <SpeakButton text={koreanToSay(item.answer ?? "")} size={18} />;
  const choices = options.map((option) => {
    const right = checkChoice(item, option);
    const state = picked === null ? "" : option === picked ? (right ? "right" : "wrong") : right ? "answer" : "faded";
    const shown = optionParts(option, romanization);
    const button = (
      <button key={option} type="button" className={rows ? "practice-pick" : `practice-chip ${state}`} disabled={picked !== null}
        data-menu-text={shown.text} aria-pressed={picked === option} onClick={() => record(option, right)}>
        {(state === "right" || (rows && state === "answer")) && <Icon name="checkCircle" size={rows ? 18 : 16} className="check-mark" />}
        {state === "wrong" && <Icon name="xCircle" size={rows ? 18 : 16} className="check-mark" />}
        <span className={rows ? "grow" : undefined} lang={learnedCode()}>
          <KoreanText text={shown.text} />
          {shown.romanization && <span className="practice-roman" lang={languageOfReading(learnedCode())}>{shown.romanization}</span>}
        </span>
        {(state === "right" || state === "answer") && <span className="sr-only">{t(", the right answer")}</span>}
        {state === "wrong" && <span className="sr-only">{t(", not right")}</span>}
      </button>
    );
    return rows
      ? <div key={option} className={`practice-choice ${state}`}>{button}{(state === "right" || state === "answer") && listen}</div>
      : button;
  });
  return (
    <>
      <div className={rows ? "practice-choices" : "practice-chips"} role="group" aria-label={t("Choose the answer")}>
        {choices}
        {!rows && picked !== null && listen}
      </div>
      {attempt?.correct === false && (
        <>
          <Why item={item} picked={attempt.answer} />
          <button type="button" className="link small practice-again" onClick={tryAgain}>{t("Try Again")}</button>
        </>
      )}
    </>
  );
}

/** The tiles an earlier attempt placed, worked back from the saved answer (tiles joined with spaces), as indexes into
 *  `tiles`; empty when they no longer match. */
function placedFrom(answer: string, tiles: string[]): number[] {
  const out: number[] = [];
  let rest = answer.trim();
  while (rest) {
    const i = tiles.findIndex((tile, j) => !out.includes(j) && (rest === tile || rest.startsWith(`${tile} `)));
    if (i < 0) return [];
    out.push(i);
    rest = rest.slice(tiles[i].length).trim();
  }
  return out;
}

/** Word tiles: tap tiles into the answer line in order (a tile leaves the row below; tap it in the line to put it
 *  back), then ✓ checks. The line turns green, or red with the answer; Try Again clears it. Trap tiles left over don't
 *  matter, and neither does who did it ("우리"), as people leave that out: the whole sentence then shows too. */
function TilesAnswer({ item, attempt, record, seed }: AnswerProps) {
  const tiles = useMemo(() => practiceTiles(item, `${seed}:tiles`), [item, seed]);
  const [placed, setPlaced] = useState<number[]>(() => (attempt ? placedFrom(attempt.answer, tiles) : []));
  const [checked, setChecked] = useState(!!attempt && attempt.correct !== null);
  const result = checked ? attempt?.correct ?? null : null;
  const check = () => {
    const words = placed.map((i) => tiles[i]);
    record(words.join(" "), checkTiles(item, words));
    setChecked(true);
  };
  const state = result === true ? "right" : result === false ? "wrong" : "";
  const answer = item.answer ?? answerTiles(item).join(" ");
  // Right without who did it: the whole sentence shows under it, with its Listen there.
  const shorter = state === "right" && placed.length < answerTiles(item).length;
  return (
    <>
      <div className={`practice-line ${state} ${placed.length ? "" : "empty"}`} aria-label={t("Your answer: tap the tiles in order")}>
        {state === "right" && <Icon name="checkCircle" size={18} className="check-mark" />}
        {state === "wrong" && <Icon name="xCircle" size={18} className="check-mark" />}
        <span className="practice-line-tiles">
          {placed.map((i) => (
            <button key={i} type="button" className="practice-chip placed" disabled={checked} lang={learnedCode()} data-menu-text={tiles[i]}
              aria-label={t("Remove {word}", { word: tiles[i] })} onClick={() => setPlaced(placed.filter((j) => j !== i))}>{tiles[i]}</button>
          ))}
        </span>
        {state === "right" ? !shorter && <SpeakButton text={koreanToSay(answer)} size={18} />
          : !checked && <RoundButton icon="check" tint="accent" label={t("Check")} size={36} onClick={check} disabled={placed.length === 0} />}
      </div>
      {!checked && (
        <div className="practice-chips" role="group" aria-label={t("Tiles")}>
          {tiles.map((tile, i) => !placed.includes(i) && (
            <button key={i} type="button" className="practice-chip" lang={learnedCode()} data-menu-text={tile} onClick={() => setPlaced([...placed, i])}>{tile}</button>
          ))}
        </div>
      )}
      {shorter && <AnswerLine text={answer} say={answer} />}
      {state === "wrong" && (
        <>
          <AnswerLine text={answer} say={answer} />
          <Why item={item} picked={placed.map((i) => tiles[i]).join(" ")} />
          <button type="button" className="link small practice-again" onClick={() => { setPlaced([]); setChecked(false); }}>
            {t("Try Again")}
          </button>
        </>
      )}
    </>
  );
}

/** Say it: the round accent microphone listens (like Translate's) and what was heard is checked against the answers,
 *  with spaces and punctuation ignored. Say it again to try again. Where the browser can't listen, or the microphone
 *  isn't allowed, it works like a revealed answer. */
function SpokenAnswer(props: AnswerProps) {
  const { item, attempt, record } = props;
  const [listening, setListening] = useState<{ stop: () => void } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  if (refused || !canListen(true)) {
    return <>
      {refused && <p className="small muted practice-problem" role="status">{problem}</p>}
      <RevealedAnswer {...props} />
    </>;
  }
  const answers = spokenAnswers(item);
  const onHeard = (heard: Heard) => {
    const correct = checkSpoken(item, heard.said);
    if (correct === null) {
      setProblem(heardNothing(heard));
      if (heard.error === "not-allowed" || heard.error === "service-not-allowed") setRefused(true);
      return;
    }
    setProblem(null);
    const best = heard.said.find((h) => checkSpoken(item, [h])) ?? heard.said[0];
    record(best, correct);
  };
  const start = async () => {
    if (listening) { listening.stop(); return; }
    const session = listenOnce(learnedLanguage().speech, answers, true);
    setListening(session);
    const heard = await session.heard;
    setListening(null);
    onHeard(heard);
  };
  const result = attempt?.correct ?? null;
  return (
    <>
      <div className={`practice-say ${result === true ? "right" : result === false ? "wrong" : ""}`}>
        <button type="button" className={`round-button accent practice-mic ${listening ? "listening" : ""}`}
          style={{ width: 36, height: 36 }} aria-label={listening ? t("Stop listening") : t("Say It")} aria-pressed={!!listening}
          title={listening ? t("Listening… tap to stop") : t("Say It")} onClick={() => void start()}>
          <Icon name="mic" size={16} strokeWidth={2.4} />
        </button>
        {attempt === undefined ? <span className="practice-say-label">{listening ? t("Listening…") : t("Say It")}</span>
          : <span className="practice-said">
            {result === true ? <Icon name="checkCircle" size={18} /> : result === false ? <Icon name="xCircle" size={18} /> : null}
            <span>{attempt.answer ? <Rich text={t("You said: {answer}")} parts={{ answer: <span lang={learnedCode()}>{attempt.answer}</span> }} /> : result ? t("Got It") : t("Missed")}</span>
          </span>}
        {result === true && <SpeakButton text={koreanToSay(answers[0] ?? "")} size={18} />}
      </div>
      {problem && <p className="small muted practice-problem" role="status">{problem}</p>}
      {result === false && <AnswerLine text={itemAnswerText(item)} say={answers[0] ?? ""} />}
    </>
  );
}

/** A revealed answer: Tap to Show Answer, then the answer and two round marks, ✓ (Got It) and ✗ (Missed), faded
 *  until one is chosen; either can be changed. */
function RevealedAnswer({ item, attempt, record }: AnswerProps) {
  const [shown, setShown] = useState(!!attempt);
  if (!shown) {
    return <button type="button" className="check-hint" onClick={() => setShown(true)}>{t("Tap to Show Answer")}</button>;
  }
  const mark = attempt?.correct;
  const text = shownReadingsText(itemAnswerText(item));
  return (
    <div className="practice-reveal">
      <span className="grow check-a-text"><KoreanText text={text} /></span>
      <SpeakButton text={koreanToSay(item.answer ?? spokenAnswers(item)[0] ?? "")} size={18} />
      <span className="practice-marks" role="group" aria-label={t("Did you get it?")}>
        <RoundButton icon="check" tint="green" label={t("Got It")} size={34} pressed={mark === true} onClick={() => record("", true)} />
        <RoundButton icon="x" tint="red" label={t("Missed")} size={34} pressed={mark === false} onClick={() => record("", false)} />
      </span>
    </div>
  );
}

/** Open writing, typed or said (the microphone fills the box): Check in Translate sends it to Translate and marks it
 *  Checked. Not scored. A sample answer, when the guide gives one, shows on a tap. */
function FreeAnswer({ item, attempt, record }: AnswerProps) {
  const [text, setText] = useState(attempt?.answer ?? "");
  const [sample, setSample] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const checked = !!attempt && attempt.answer === text.trim();
  const samples = spokenAnswers(item);
  return (
    <>
      <textarea className="practice-free" lang={learnedCode()} rows={2} value={text} placeholder={t("Write or say your answer")} aria-label={t("Your answer")}
        onChange={(e) => setText(e.target.value)} />
      <div className="practice-free-row">
        <MicButton label={t("Say Your Answer")} size={20} whisper onHeard={(heard) => {
          const said = heard.said[0];
          if (said) { setProblem(null); setText(said); } else setProblem(heardNothing(heard));
        }} />
        {samples.length > 0 && (
          <button type="button" className="link small" aria-expanded={sample} onClick={() => setSample(!sample)}>
            {sample ? t("Hide Sample") : t("Sample Answer")}
          </button>
        )}
        <Button compact icon="translate" disabled={!text.trim()} onClick={() => { record(text.trim(), null); sendToTranslate(text.trim()); }}>
          {t("Check in Translate")}
        </Button>
      </div>
      {checked && <div className="practice-checked"><Icon name="check" size={14} /> {t("Checked")}</div>}
      {problem && <p className="small muted practice-problem" role="status">{problem}</p>}
      {sample && <AnswerLine text={samples.join(" · ")} say={samples[0] ?? ""} bare />}
    </>
  );
}
