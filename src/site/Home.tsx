import type { ReactNode } from "react";
import { Icon, type IconName } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { msg, sentences, t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { LEARNING, taughtTo, type LanguageCode } from "../lib/languages";
import { Question, QUESTIONS } from "./Faq";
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
  { shot: "today", title: msg("A Word Every Day"), text: msg("One word at your level each day. Work out what it means from the hints, and keep your streak going."),
    alt: msg("The Today page: the word of the day with its hints, and a streak of days") },
  { shot: "flashcard", title: msg("Flashcards That Know You"), text: msg("1,000 built-in words and your own. The ones you don't know yet come up more often."),
    alt: msg("A flashcard with a Korean verb, waiting for its meaning") },
  { shot: "stats", title: msg("Progress You Can See"), text: msg("Your streak, your last 14 days, and how many words you've mastered."),
    alt: msg("The Stats page: the longest streak, words practiced and mastered, and accuracy") },
];

const MORE: { icon: IconName; title: string; text: string }[] = [
  { icon: "translate", title: msg("Translate"), text: msg("Look up a word or a whole sentence, in Hangul or in our alphabet. Save the ones you want to keep.") },
  { icon: "mic", title: msg("Say It Out Loud"), text: msg("Listen to every example, and answer by speaking. Korimal checks what it heard.") },
  { icon: "pencil", title: msg("Your Own Notes"), text: msg("Write beside the day you're reading, and find it all again in My Notes.") },
  { icon: "people", title: msg("Friends"), text: msg("Challenge up to 5 friends to a flashcard duel, or see who answers more in 3, 7 or 14 days.") },
];

export type Shot = "guide" | "guide-phone" | "today" | "flashcard" | "stats";
/** A picture of the app, taken by tests/pictures.mjs in every language. `size` is what it's drawn at. */
function Picture({ shot, language, alt, size }: { shot: Shot; language: LanguageCode; alt: string; size: [number, number] }) {
  return <img src={`/pictures/${language}/${shot}.webp`} alt={alt} width={size[0]} height={size[1]} loading="lazy" decoding="async" />;
}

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
      <span className="from-notes-arrow" aria-hidden="true"><Icon name="arrowRight" size={22} strokeWidth={2.6} /></span>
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
        {others.map((l) => (
          <li key={l.code} className="glass card">
            <span className="hello" lang={l.code}>{l.hello.split(/[.。]/)[0]}</span>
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
          <p className="lead">{t("Give Claude or ChatGPT the notes from your Korean lesson. In Korimal you get a guide for each day: the grammar explained, exercises to answer, and every word ready as a flashcard.")}</p>
          <div className="hero-buttons">
            <StartButton language={language} />
            <a className="button large" href={example}>{t("Open a Sample Guide")}</a>
          </div>
          <p className="small muted">{t("Free to start, with Apple or Google. The sample needs no account.")}</p>
        </div>
        <FromNotes sample={sample} language={language} />
      </section>

      <Section title={t("How It Works")}>
        <ol className="site-steps">
          {STEPS.map((step, n) => (
            <li key={step.title} className="glass card">
              <span className="step-number">{n + 1}</span>
              <h3>{t(step.title)}</h3>
              <p className="muted">{t(step.text)}</p>
            </li>
          ))}
        </ol>
        <p className="small muted center">{t("You connect Claude or ChatGPT once, with a link from your profile. Their free plans are enough.")}</p>
      </Section>

      <Section title={t("Each Day Is Ready to Study")} className="wide-shot"
        lead={t("A day has its goals, notes that explain the grammar with examples you can listen to, and practice that checks your answers.")}>
        <PastForm sample={sample} language={language} />
        <a className="shot-frame" href={example}>
          <picture>
            <source media="(max-width: 699px)" srcSet={`/pictures/${language}/guide-phone.webp`} width={390} height={760} />
            <Picture shot="guide" language={language} size={[1280, 800]} alt={t("A day of a study guide in Korimal: its goals, tasks, notes with a table of verbs, and the list of days")} />
          </picture>
        </a>
        <a className="button" href={example}>{t("Try It Yourself")}</a>
      </Section>

      <Section title={t("For the Days Between Lessons")}>
        <div className="site-screens">
          {SCREENS.map((s) => (
            <figure key={s.shot}>
              <div className="shot-frame phone"><Picture shot={s.shot} language={language} size={[390, 620]} alt={t(s.alt)} /></div>
              <figcaption><h3>{t(s.title)}</h3><p className="muted">{t(s.text)}</p></figcaption>
            </figure>
          ))}
        </div>
        <div className="site-more">
          {MORE.map((m) => (
            <div key={m.title} className="glass card">
              <Icon name={m.icon} size={24} className="accent" />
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
        <div className="glass card questions">
          {(["tutor", "ai", "apps", "privacy"] as const).map((id) => <Question key={id} language={language} question={QUESTIONS.find((q) => q.id === id)!} />)}
        </div>
        <a className="link" href={pathFor("faq", language)}>{t("All Questions")}</a>
      </Section>

      <section className="glass card site-end">
        <h2>{t("Bring the Notes You Already Have")}</h2>
        <p className="lead">{t("Your last lesson is enough to make your first guide.")}</p>
        <StartButton language={language} />
      </section>
    </>
  );
}
