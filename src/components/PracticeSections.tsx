import { useMemo, useState, type FormEvent } from "react";
import type { GuideSessionRow, PracticeAttemptRow } from "../core/models";
import { checkPractice, practiceKey, practiceMode, sectionScore, type PracticeItem } from "../core/practice";
import { withoutRomanizationText } from "../core/noteMarkup";
import { useStore } from "../lib/store";
import { GuideSection } from "./GuideNotes";
import { Icon } from "./Icon";
import { KoreanText, koreanToSay } from "./KoreanText";
import { sendToTranslate } from "./NoteMenu";
import { Button, RoundButton, SpeakButton } from "./ui";

/** A guide day's Practice: its parts, each with a title, "X / Y correct" and its items. Typed answers are checked
 *  against the answer key; a revealed answer is marked Got it or Missed; open writing goes to Translate. Every attempt
 *  is saved (and synced), so the day shows where the learner left off. */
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
    <GuideSection icon="target" title={`Practice · ${items}`}
      actions={() => total > 0 && <span className={`practice-score ${right === total ? "done" : ""}`}>{right} / {total}</span>}>
      <div className="practice">
        {sections.map((section, s) => (
          <div key={s} className="practice-part">
            <div className="practice-head">
              <strong className="grow"><KoreanText text={section.title} /></strong>
              {scores[s].total > 0 && (
                <span className={`practice-score ${scores[s].correct === scores[s].total ? "done" : ""}`}>
                  {scores[s].correct} / {scores[s].total} correct
                </span>
              )}
            </div>
            {section.instructions && <p className="practice-instructions"><KoreanText text={section.instructions} /></p>}
            <div className="check-list">
              {section.items.map((item, i) => {
                const key = practiceKey(s, i);
                return <PracticeRow key={key} n={i + 1} item={romanization ? item : withoutRomanizationItem(item)} attempt={attempts[key]}
                  record={(answer, correct) => record(key, answer, correct)} />;
              })}
            </div>
          </div>
        ))}
      </div>
    </GuideSection>
  );
}

/** An item with the romanization after its Korean taken out of the prompt and hint (Romanization off in Edit Guide). */
function withoutRomanizationItem(item: PracticeItem): PracticeItem {
  return { ...item, prompt: withoutRomanizationText(item.prompt), ...(item.hint ? { hint: withoutRomanizationText(item.hint) } : {}) };
}

function PracticeRow({ n, item, attempt, record }: {
  n: number; item: PracticeItem; attempt: PracticeAttemptRow | undefined;
  record: (answer: string, correct: boolean | null) => void;
}) {
  const mode = practiceMode(item);
  const [hint, setHint] = useState(false);
  const question = (
    <div className="check-q">
      <span className="check-n">{n}</span>
      <span className="check-text"><KoreanText text={item.prompt} /></span>
      {item.hint && (
        <button type="button" className="link small practice-hint-toggle" aria-expanded={hint} onClick={() => setHint(!hint)}>
          {hint ? "Hide Hint" : "Hint"}
        </button>
      )}
    </div>
  );
  return (
    <div className={`check-row practice-row ${mode}`}>
      {question}
      {hint && item.hint && <div className="practice-hint"><Icon name="bulb" size={14} /> <KoreanText text={item.hint} /></div>}
      {mode === "type" ? <TypedAnswer item={item} attempt={attempt} record={record} />
        : mode === "reveal" ? <RevealedAnswer item={item} attempt={attempt} record={record} />
        : <FreeAnswer item={item} attempt={attempt} record={record} />}
    </div>
  );
}

const answerText = (item: PracticeItem) => item.answers.join(" · ");

/** A typed answer: the round accent ✓ (Check) marks it green (✓) or red (✗, with the answer). Typing again clears the
 *  mark. */
function TypedAnswer({ item, attempt, record }: {
  item: PracticeItem; attempt: PracticeAttemptRow | undefined; record: (answer: string, correct: boolean | null) => void;
}) {
  const [text, setText] = useState(attempt?.answer ?? "");
  const [edited, setEdited] = useState(false);
  const result = !edited && attempt && attempt.answer === text ? attempt.correct : null;
  const check = (e?: FormEvent) => {
    e?.preventDefault();
    const correct = checkPractice(item, text);
    if (correct === null) return;
    const answer = text.trim();
    setText(answer);
    setEdited(false);
    record(answer, correct);
  };
  const state = result === true ? "right" : result === false ? "wrong" : "";
  return (
    <>
      <form className={`practice-answer ${state}`} onSubmit={check}>
        {state === "right" && <Icon name="checkCircle" size={18} className="check-mark" />}
        {state === "wrong" && <Icon name="xCircle" size={18} className="check-mark" />}
        <input lang="ko" value={text} placeholder="Your answer" aria-label="Your answer" autoComplete="off" autoCorrect="off"
          autoCapitalize="off" spellCheck={false} aria-invalid={state === "wrong" || undefined}
          onChange={(e) => { setText(e.target.value); setEdited(true); }} />
        {state === "right" ? <SpeakButton text={koreanToSay(text)} size={18} />
          : <RoundButton icon="check" tint="accent" label="Check" size={36} onClick={() => check()} disabled={!text.trim()} />}
      </form>
      {state === "wrong" && (
        <div className="check-a">
          <span className="grow">Answer: <KoreanText text={answerText(item)} /></span>
          <SpeakButton text={koreanToSay(item.answers[0] ?? "")} size={18} />
        </div>
      )}
    </>
  );
}

/** A revealed answer: Tap to Show Answer, then Got it or Missed (either can be changed). */
function RevealedAnswer({ item, attempt, record }: {
  item: PracticeItem; attempt: PracticeAttemptRow | undefined; record: (answer: string, correct: boolean | null) => void;
}) {
  const [shown, setShown] = useState(!!attempt);
  if (!shown) {
    return <button type="button" className="check-hint" onClick={() => setShown(true)}>Tap to Show Answer</button>;
  }
  const mark = attempt?.correct;
  return (
    <>
      <div className="check-a">
        <span className="grow"><KoreanText text={answerText(item)} /></span>
        <SpeakButton text={koreanToSay(item.answers[0] ?? "")} size={18} />
      </div>
      <div className="practice-marks" role="group" aria-label="Did you get it?">
        <button type="button" className={`practice-mark right ${mark === true ? "on" : ""}`} aria-pressed={mark === true}
          onClick={() => record("", true)}><Icon name="checkCircle" size={16} /> Got It</button>
        <button type="button" className={`practice-mark wrong ${mark === false ? "on" : ""}`} aria-pressed={mark === false}
          onClick={() => record("", false)}><Icon name="xCircle" size={16} /> Missed</button>
      </div>
    </>
  );
}

/** Open writing: Check in Translate sends it to Translate and marks it Checked. Not scored. A sample answer, when the
 *  guide gives one, shows on a tap. */
function FreeAnswer({ item, attempt, record }: {
  item: PracticeItem; attempt: PracticeAttemptRow | undefined; record: (answer: string, correct: boolean | null) => void;
}) {
  const [text, setText] = useState(attempt?.answer ?? "");
  const [sample, setSample] = useState(false);
  const checked = !!attempt && attempt.answer === text.trim();
  return (
    <>
      <textarea className="practice-free" lang="ko" rows={2} value={text} placeholder="Write your answer" aria-label="Your answer"
        onChange={(e) => setText(e.target.value)} />
      <div className="practice-free-row">
        {item.answers.length > 0 && (
          <button type="button" className="link small" aria-expanded={sample} onClick={() => setSample(!sample)}>
            {sample ? "Hide Sample" : "Sample Answer"}
          </button>
        )}
        <span className="grow" />
        {checked && <span className="practice-checked"><Icon name="check" size={14} /> Checked</span>}
        <Button compact icon="swap" disabled={!text.trim()} onClick={() => { record(text.trim(), null); sendToTranslate(text.trim()); }}>
          Check in Translate
        </Button>
      </div>
      {sample && (
        <div className="check-a">
          <span className="grow"><KoreanText text={answerText(item)} /></span>
          <SpeakButton text={koreanToSay(item.answers[0] ?? "")} size={18} />
        </div>
      )}
    </>
  );
}
