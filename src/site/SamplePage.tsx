import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import type { SampleText } from "./sample/guide";
import { Letters } from "./Letters";
import { StartButton } from "./StartButton";

/** /sample-guide: what was sent, then the guide it became, to try (pages/SampleGuide.tsx). */
export function SamplePage({ language, sample, guide }: { language: LanguageCode; sample: SampleText; guide: ReactNode }) {
  return (
    <>
      <header className="site-head">
        <h1>{t("A Study Guide Made From One Lesson")}</h1>
      </header>
      <div className="sample-source">
        <div className="paper" role="group" aria-label={t("The tutor's notes")}>
          <span className="section-title">{t("The tutor's notes")}</span>
          {sample.lesson.map((line) => <p key={line}><KoreanText text={line} /></p>)}
        </div>
        <div className="glass card sample-request" data-moves>
          <Icon name="feedback" size={28} className="accent" drawn />
          <span className="section-title">{t("What the learner asked")}</span>
          <p><Letters text={`“${sample.request}”`} words /></p>
        </div>
      </div>
      {guide}
      <section className="glass card site-end" data-moves>
        <h2>{t("Make One From Your Own Notes")}</h2>
        <StartButton language={language} />
      </section>
    </>
  );
}
