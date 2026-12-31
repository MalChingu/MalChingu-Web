import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { msg, sentences, t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { LEARNING, taughtTo, type LanguageCode } from "../lib/languages";
import { Question, QUESTIONS } from "./Faq";
import { Letters } from "./Letters";
import { pathFor } from "./pages";
import { PastForm } from "./PastForm";
import { FOR_MAX, Plans } from "./Pricing";
import { lessonIn, type SampleText } from "./sample/guide";
import { StartButton } from "./StartButton";

// korimal.com for someone who isn't signed in: what Korimal does with a lesson's notes, how, what else it has, and what it costs.

const STEPS: { icon: IconName; title: string; text: string }[] = [
  { icon: "notes", title: msg("Send Your Notes"), text: msg("Paste what your tutor wrote, or attach a PDF, a photo or a screenshot. Say how many days you have.") },
  { icon: "book", title: msg("Get a Plan for Each Day"), text: msg("Claude or ChatGPT writes the guide and saves it in Korimal. It sees your level and the days you usually study.") },
  { icon: "check", title: msg("Study a Little Every Day"), text: msg("Read the day's notes, answer the exercises and go through the words. Tick things off as you go.") },
];

const SCREENS: { shot: Shot; title: string; text: string; alt: string }[] = [
  { shot: "iphone-today", title: msg("A Word Every Day"), text: msg("One word at your level each day. Work out what it means from the hints, and keep your streak going."),
    alt: msg("The Today page: the word of the day with its hints, and a streak of days") },
  { shot: "ipad-flashcard", title: msg("Flashcards That Know You"), text: msg("1,000 built-in words and your own. The ones you don't know yet come up more often."),
    alt: msg("A flashcard with a Korean verb, waiting for its meaning") },
  { shot: "iphone-stats", title: msg("Progress You Can See"), text: msg("Your streak, your last 14 days, and how many words you've mastered."),
    alt: msg("The Stats page: the longest streak, words practiced and mastered, and accuracy") },
];

const MORE: { icon: IconName; title: string; text: string }[] = [
  { icon: "translate", title: msg("Translate"), text: msg("Look up a word or a whole sentence, in Hangul or in our alphabet. Save the ones you want to keep.") },
  { icon: "mic", title: msg("Say It Out Loud"), text: msg("Listen to every example, and answer by speaking. Korimal checks what it heard.") },
  { icon: "pencil", title: msg("Your Own Notes"), text: msg("Write beside the day you're reading, and find it all again in My Notes.") },
  { icon: "people", title: msg("Friends"), text: msg("Challenge up to 5 friends to a flashcard duel, or see who answers more in 3, 7 or 14 days.") },
];

/** Pictures of the app on an iPhone and an iPad, in the page's language (public/pictures), and how big each is. */
type Shot = "iphone-today" | "ipad-flashcard" | "iphone-stats";
const SIZES = { iphone: [720, 1566], ipad: [860, 1238] };

/** A picture of the app in its device. */
function Device({ shot, language, alt }: { shot: Shot; language: LanguageCode; alt: string }) {
  const kind = shot.startsWith("ipad") ? "ipad" : "iphone", [width, height] = SIZES[kind];
  return <div className={`device ${kind}`}><img src={`/pictures/${language}/${shot}.webp`} alt={alt} width={width} height={height} loading="lazy" decoding="async" /></div>;
}

/** Which one of its row something is: it moves that much later (styles.css, "What moves"). */
const nth = (n: number) => ({ "--n": n }) as CSSProperties;

function Section({ title, lead, children, className = "" }: { title: string; lead?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`site-section ${className}`}>
      <h2>{title}</h2>
      {lead && <p className="lead">{lead}</p>}
      {children}
    </section>
  );
}

/** The tutor's notes on the left, and the days they became on the right: the sample guide's own. Someone new sees the one turn into the
 *  other (notesToPlan.ts). */
function FromNotes({ sample, language }: { sample: SampleText; language: LanguageCode }) {
  const { days, tutor, became } = lessonIn(language);
  return (
    <div className="from-notes">
      <div className="paper" aria-label={t("The tutor's notes")} role="group">
        <span className="section-title">{t("The tutor's notes")}</span>
        {sample.lesson.map((line, n) => <p key={line} data-became={became.find((b) => b.line === n)?.day}><span><KoreanText text={line} /></span></p>)}
      </div>
      {/* It can be pressed once there's something to play (notesToPlan.ts). */}
      <button type="button" className="from-notes-arrow" aria-label={t("Play Again")} disabled><Icon name="arrowRight" size={22} strokeWidth={2.6} /></button>
      <div className="glass card day-list" aria-label={t("The study plan")} role="group">
        <span className="section-title">{t("The study plan")}</span>
        {days.map((day, n) => (
          <div key={day.day} className="day-item" data-day={day.day}>
            <span className="day-number">{day.day}</span>
            <span className="day-item-text">
              <span className="day-item-title"><KoreanText text={sample.days[n].title} /></span>
              <span className="small muted">{day.type === "lesson" ? t("Lesson with {tutor}", { tutor }) : t("{n} min", { n: day.minutes })}</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

/** The languages there are to learn besides the one these pages are about, with a greeting in each. */
function OtherLanguages({ language }: { language: LanguageCode }) {
  const others = LEARNING.filter((l) => l.code !== language && l.code !== taughtTo(language));
  if (!others.length) return null;
  return (
    <Section title={t("Other Languages Too")}
      lead={t("The same guides, flashcards and practice, with 1,000 built-in words in each. Learn one at a time, or several at once with Korimal Max.")}>
      <ul className="site-languages">
        {others.map((l, n) => (
          <li key={l.code} className="glass card" data-moves style={nth(n)}>
            <span className="hello" lang={l.code}><Letters text={l.hello.split(/[.。]/)[0]} /></span>
            <span className="muted">{t(l.name)}</span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export function Home({ language, sample }: { language: LanguageCode; sample: SampleText }) {
  const example = pathFor("sample-guide", language);
  return (
    <>
      <section className="hero">
        <div className="hero-text">
          <p className="hero-name"><span lang="ko">코리말</span> · {t("Your Korean Talking Buddy")}</p>
          <h1>{t("Turn Your Tutor's Notes Into a Study Plan")}</h1>
          <p className="lead">{t("Give Claude or ChatGPT the notes from your Korean lesson, and in Korimal you get a guide for each day.")}</p>
          <div className="hero-buttons">
            <StartButton language={language} />
            <a className="button large" href={example}>{t("Open a Sample Guide")}</a>
          </div>
        </div>
        <FromNotes sample={sample} language={language} />
      </section>

      <Section title={t("How It Works")}>
        <ol className="site-steps" data-moves>
          {STEPS.map((step, n) => (
            <li key={step.title} className="glass card" style={nth(n)}>
              <span className="step-number">{n + 1}</span>
              <Icon name={step.icon} size={40} strokeWidth={1.6} className="accent" drawn />
              <h3>{t(step.title)}</h3>
              <p className="muted">{t(step.text)}</p>
            </li>
          ))}
        </ol>
      </Section>

      <Section title={t("Each Day Is Ready to Study")}
        lead={t("A day has its goals, notes that explain the grammar with examples you can listen to, and practice that checks your answers.")}>
        <PastForm sample={sample} language={language} />
        <a className="button large" href={example}>{t("Try It Yourself")}</a>
      </Section>

      <Section title={t("For the Days Between Lessons")}>
        <div className="site-devices">
          {SCREENS.map((s) => (
            <figure key={s.shot} data-moves>
              <Device shot={s.shot} language={language} alt={t(s.alt)} />
              <figcaption><h3>{t(s.title)}</h3><p className="muted">{t(s.text)}</p></figcaption>
            </figure>
          ))}
        </div>
        <div className="site-more">
          {MORE.map((m, n) => (
            <div key={m.title} className="glass card" data-moves style={nth(n)}>
              <Icon name={m.icon} size={30} strokeWidth={1.8} className="accent" drawn />
              <h3>{t(m.title)}</h3>
              <p className="muted">{t(m.text)}</p>
            </div>
          ))}
        </div>
      </Section>

      <OtherLanguages language={language} />

      <Section title={t("Free to Start")} lead={sentences(t("Pro takes the limits off when you need more."), MAX_ON_SALE && t(FOR_MAX))}>
        <Plans language={language} />
        <a className="link" href={pathFor("pricing", language)}>{t("Compare the Plans")}</a>
      </Section>

      <Section title={t("Questions")}>
        <div className="glass card questions" data-moves>
          {(["tutor", "ai", "apps", "privacy"] as const).map((id) => <Question key={id} language={language} question={QUESTIONS.find((q) => q.id === id)!} />)}
        </div>
        <a className="link" href={pathFor("faq", language)}>{t("All Questions")}</a>
      </Section>

      <section className="glass card site-end" data-moves>
        <h2>{t("Bring the Notes You Already Have")}</h2>
        <StartButton language={language} />
      </section>
    </>
  );
}
