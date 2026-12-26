import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import type { SampleText } from "./sample/guide";
import { StartButton } from "./StartButton";

/** /sample-guide: what was sent, then the guide it became, to try (pages/SampleGuide.tsx). */
export function SamplePage({ language, sample, guide }: { language: LanguageCode; sample: SampleText; guide: ReactNode }) {
  return (
    <>
      <header className="site-head">
        <h1>{t("A Study Guide Made From One Lesson")}</h1>
        <p className="lead">{t("This is what a learner sent after a lesson, and the week that came back. Open a day, answer the exercises, and tap the purple Korean to see what it means.")}</p>
      </header>
      <div className="sample-source">
        <div className="paper" role="group" aria-label={t("The tutor's notes")}>
          <span className="section-title">{t("The tutor's notes")}</span>
          {sample.lesson.map((line) => <p key={line}><KoreanText text={line} /></p>)}
        </div>
        <div className="glass card sample-request">
          <Icon name="feedback" size={24} className="accent" />
          <span className="section-title">{t("What the learner asked")}</span>
          <p>“{sample.request}”</p>
        </div>
      </div>
      {guide}
      <section className="glass card site-end">
        <h2>{t("Make One From Your Own Notes")}</h2>
        <p className="lead">{t("Nothing you did here is kept. With an account, your guides, answers and words are on every device you use.")}</p>
        <StartButton language={language} />
      </section>
    </>
  );
}
