import type { CSSProperties } from "react";

/** Between words; in Chinese and Japanese, where a line may end anywhere, after each character but before a comma or a full stop. */
const WORDS = /(?<=\s)|(?<=[\u3000-\u30ff\u4e00-\u9fff、。，！？])(?![\s、。，！？”」])/u;
const UNSPACED = /[\u3040-\u30ff\u4e00-\u9fff]/;

/** A short text whose letters (or `words`) come one after the other once it's in sight (styles.css, "What moves"). It's read, copied and
 *  found as the text it is. */
export function Letters({ text, words = false }: { text: string; words?: boolean }) {
  // A character is shorter than a word, so they come faster.
  const step = words && UNSPACED.test(text) ? 0.4 : 1;
  return <span className="letters">{(words ? text.split(WORDS) : [...text]).map((part, n) => <span key={n} style={{ "--n": n * step } as CSSProperties}>{part}</span>)}</span>;
}
