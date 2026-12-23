import { useState } from "react";
import { saidRight } from "../core/koreanWords";
import type { Heard } from "../lib/listen";
import { Icon } from "./Icon";
import { MicButton, heardNothing } from "./KoreanText";
import { SpeakButton } from "./ui";

/** Under a word (Today's word of the day, a word's sheet): Listen and a microphone to practice saying it, side by side
 *  in the middle. What was heard shows under them, in green with ✓ or in red with ✗, as many times as you like.
 *  Nothing is saved or scored. */
export function SayWord({ hangul }: { hangul: string }) {
  const [said, setSaid] = useState<{ text: string; right: boolean; n: number } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const onHeard = (heard: Heard) => {
    if (heard.said.length === 0) { setSaid(null); setProblem(heardNothing(heard)); return; }
    setProblem(null);
    const right = heard.said.find((x) => saidRight(x, hangul));
    setSaid((s) => ({ text: right ?? heard.said[0], right: right !== undefined, n: (s?.n ?? 0) + 1 }));
  };
  return (
    <>
      <div className="say-word">
        <SpeakButton text={hangul} size={24} />
        <MicButton lang="ko-KR" label={`Practice Saying ${hangul}`} size={24} expected={[hangul]} onHeard={onHeard} />
      </div>
      {said && (
        <p key={said.n} className={`say-word-heard ${said.right ? "right" : "wrong"}`} role="status">
          <Icon name={said.right ? "checkCircle" : "xCircle"} size={18} />
          <span>You said: <span lang="ko">{said.text}</span></span>
        </p>
      )}
      {problem && <p className="small muted say-word-problem" role="status">{problem}</p>}
    </>
  );
}
