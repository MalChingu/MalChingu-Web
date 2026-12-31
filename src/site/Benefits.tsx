import type { CSSProperties, ReactNode } from "react";
import { Icon } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { promptBlank } from "../core/practice";
import { msg, t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { lessonIn, type SampleText, TOTAL_DAYS } from "./sample/guide";

// What someone gets, on /start. Each has a small picture that acts it out, once, when it comes into sight (styles.css, "The campaign page's
// pictures"), with the sample guide's own days and one of its exercises. The page has them as they end, and so does someone without motion.

const nth = (n: number) => ({ "--n": n }) as CSSProperties;

/** The plan's week, ticked one day after the other, up to the lesson. A day the plan leaves out is a rest day: only a dot. */
function Week({ language }: { language: LanguageCode }) {
  const { days, tutor } = lessonIn(language);
  return (
    <div className="week" style={{ "--gaps": TOTAL_DAYS - 1 } as CSSProperties}>
      <div className="week-days">
        {Array.from({ length: TOTAL_DAYS }, (_, n) => {
          const day = n + 1, planned = days.find((d) => d.day === day);
          if (!planned) return <span key={day} className="rest-day" style={nth(n)} />;
          return planned.type === "lesson" ? <span key={day} className="day-number lesson" style={nth(n)}>{day}</span>
            : <span key={day} className="day-number ticked" style={nth(n)}><span>{day}</span><Icon name="check" size={17} strokeWidth={3} drawn /></span>;
        })}
      </div>
      <p className="week-lesson">{t("Lesson with {tutor}", { tutor })}</p>
    </div>
  );
}

/** The exercise that's answered: its day, and which one of that day's first part. */
const ASKED = { day: 4, item: 1 };

/** An exercise with a blank: the right answer is picked, and goes into it. */
function Answered({ sample, language }: { sample: SampleText; language: LanguageCode }) {
  const { days, learning } = lessonIn(language), n = days.findIndex((d) => d.day === ASKED.day);
  const { answer, options = [] } = days[n].practice[0][ASKED.item], [before, rest] = promptBlank(sample.days[n].practice[0].prompts[ASKED.item])!;
  // What it means is in brackets after it.
  const [, after, means] = /^(.*?)\s*(?:[(（](.*)[)）])?$/.exec(rest)!;
  return (
    <>
      <p className="asked">
        <span lang={learning}><KoreanText text={before} /><span className="practice-blank right"><span>{answer}</span></span><KoreanText text={after} /></span>
        <span className="small muted">{means}</span>
      </p>
      <div className="asked-options" lang={learning}>
        {options.filter((o) => o !== answer).map((o) => <span key={o} className="practice-chip faded">{o}</span>)}
        <span className="practice-chip right"><Icon name="checkCircle" size={16} drawn /><span>{answer}</span><i className="finger" /></span>
      </div>
    </>
  );
}

/** The word on the flashcard, for whoever learns it, and what it means. */
const CARDS = { ko: { word: "바다", means: msg("sea") }, en: { word: "beach", means: msg("beach") } };

/** A flashcard on its deck, which turns over. */
function Flashcard({ language }: { language: LanguageCode }) {
  const { learning } = lessonIn(language), { word, means } = CARDS[learning as keyof typeof CARDS];
  return (
    <div className="word-card">
      <div className="word-card-turns">
        <div className="face front" lang={learning}>{word}</div>
        <div className="face"><small lang={learning}>{word}</small>{t(means)}</div>
      </div>
    </div>
  );
}

export function Benefits({ sample, language }: { sample: SampleText; language: LanguageCode }) {
  const all: { title: string; text: string; picture: ReactNode }[] = [
    { title: t("A Plan for Each Day"), text: t("The day's notes, exercises and words, made from what your tutor taught you."), picture: <Week language={language} /> },
    { title: t("Practice That Checks You"), text: t("Pick, build or say the answer, and see right away if it's right."), picture: <Answered sample={sample} language={language} /> },
    { title: t("Words That Stick"), text: t("The ones you don't know yet come up more often. 1,000 are built in, from beginner to advanced."), picture: <Flashcard language={language} /> },
  ];
  return (
    <div className="site-more three benefits">
      {all.map(({ title, text, picture }, n) => (
        <div key={title} className="glass card benefit" data-moves style={nth(n)}>
          <div className="benefit-picture" aria-hidden="true">{picture}</div>
          <h3 data-moves-at>{title}</h3>
          <p className="muted">{text}</p>
        </div>
      ))}
    </div>
  );
}
