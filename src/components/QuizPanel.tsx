import { useRef, useState } from "react";
import { HINT_SLOTS, MAX_MISTAKES, gaveUp, hintAt, isHintRevealed, triesLeft, type Outcome, type QuizSession } from "../core/quiz";
import { hintHasEnglish, hintWords } from "../core/hints";
import { saidRight } from "../core/koreanWords";
import type { Heard } from "../lib/listen";
import { MicButton, heardNothing } from "./KoreanText";
import { useStore } from "../lib/store";
import { Icon } from "./Icon";
import { ExampleView, RoundButton } from "./ui";
import { t, tn } from "../core/text";

/** The guess box: red X to give up, the answer field, green ✓ to check, and three tap-to-reveal hints. */
export function QuizPanel({ session, onSubmit, onGiveUp, onRevealHint }: {
  session: QuizSession; onSubmit: (answer: string) => Outcome; onGiveUp: () => void; onRevealHint: (index: number) => void;
}) {
  const store = useStore();
  const [answer, setAnswer] = useState("");
  const [shake, setShake] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const canSubmit = answer.trim().length > 0;

  const check = () => {
    if (!canSubmit) return;
    const outcome = onSubmit(answer);
    if (outcome.kind === "wrong") {
      setAnswer("");
      setShake(true);
      window.setTimeout(() => setShake(false), 600);
      input.current?.focus();
    }
  };

  return (
    <div className="quiz">
      <form className="quiz-row" onSubmit={(e) => { e.preventDefault(); check(); }}>
        <RoundButton icon="x" tint="red" label={t("I don't know, show the answer")} onClick={onGiveUp} />
        <input ref={input} className={`answer-input ${shake ? "wrong" : ""}`} value={answer} placeholder={t("Meaning in English|own")}
          autoCapitalize="off" autoCorrect="off" spellCheck={false} aria-label={t("Meaning in English|own")}
          onChange={(e) => setAnswer(e.target.value)} />
        <RoundButton icon="check" tint="green" label={t("Check answer")} onClick={check} disabled={!canSubmit} />
      </form>

      <div className="tries" aria-label={tn(triesLeft(session), "{n} try left", "{n} tries left")}>
        {Array.from({ length: MAX_MISTAKES }, (_, i) => (
          <span key={i} className={`dot ${i < session.mistakes ? "used" : ""}`} />
        ))}
        <span className={`small ${session.mistakes ? "bad" : "muted"}`}>
          {session.mistakes === 0 ? t("{n} tries", { n: MAX_MISTAKES })
            : triesLeft(session) === 1 ? t("Not quite. Last try.") : t("Not quite. {n} tries left.", { n: triesLeft(session) })}
        </span>
      </div>

      {Array.from({ length: HINT_SLOTS }, (_, i) => {
        const example = hintAt(session, i);
        if (!example) return <div key={i} className="hint-empty small muted">{t("No hint {n} for this word", { n: i + 1 })}</div>;
        if (isHintRevealed(session, i)) {
          return (
            <div key={i} className="hint-open">
              <div className="small muted strong">{t("Hint {n}", { n: i + 1 })}</div>
              <ExampleView example={example} showEnglish={false}
                glossed={hintHasEnglish(store.level, i, HINT_SLOTS) ? hintWords(example.korean, session.word, store.allWords, example.asked) : null} />
            </div>
          );
        }
        return (
          <button key={i} type="button" className="hint-closed" onClick={() => onRevealHint(i)}>
            <Icon name="bulb" size={16} /> {t("Tap to Show Hint {n}", { n: i + 1 })}
          </button>
        );
      })}
    </div>
  );
}

/** Once a quiz is over: the result (an outlined mark and Correct! / Didn't Know / Incorrect) with a microphone on the
 *  right to practice saying the word, and the answer on the line below. */
export function QuizResult({ session }: { session: QuizSession }) {
  const solved = session.state === "solved";
  const unknown = !solved && gaveUp(session);
  const [said, setSaid] = useState<{ right: boolean; n: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  // Say it as many times as you like: each try shows ✓ or ✗ beside the microphone.
  const onHeard = (heard: Heard) => {
    if (heard.said.length === 0) { setSaid(null); setProblem(heardNothing(heard)); return; }
    setProblem(null);
    setSaid((s) => ({ right: heard.said.some((x) => saidRight(x, session.word.hangul)), n: (s?.n ?? 0) + 1 }));
  };
  return (
    <>
      <div className={`quiz-result ${solved ? "right" : unknown ? "unknown" : "wrong"}`}>
        <Icon name={solved ? "checkCircle" : unknown ? "question" : "xCircle"} size={20} />
        <span className="grow">{solved
          ? session.mistakes === 0 ? t("Correct!") : tn(session.mistakes, "Correct after {n} miss.", "Correct after {n} misses.")
          : unknown ? t("Didn't Know") : t("Incorrect")}</span>
        <span className="say-practice">
          <MicButton label={t("Practice Saying {word}", { word: session.word.hangul })} size={20} expected={[session.word.hangul]} onHeard={onHeard} />
          {said && (
            <span key={said.n} className={`say-mark ${said.right ? "right" : "wrong"}`} role="status"
              aria-label={said.right ? t("You said it right") : t("Not quite. Try again")}>
              <Icon name={said.right ? "checkCircle" : "xCircle"} size={20} />
            </span>
          )}
        </span>
      </div>
      <div className="meaning-line left quiz-answer">{session.word.meanings[0]}</div>
      {problem && <p className="small muted say-problem" role="status">{problem}</p>}
    </>
  );
}
