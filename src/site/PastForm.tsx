import { msg, t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { lessonIn, type PastVerb, type SampleText } from "./sample/guide";

// A verb from the tutor's notes goes into the past, piece by piece, as the day that teaches it explains. The page has it finished; it moves
// once it's in sight, and the button goes on to the next verb (pastPieces.ts).

/** What each verb of a lesson means, now and in the past. */
const MEANS: Record<"ko" | "en", string[]> = {
  ko: [msg("I go → I went"), msg("I eat → I ate"), msg("I do → I did")],
  en: [msg("I work → I worked"), msg("I study → I studied")],
};

/** Now, and in the past. */
const forms = ({ keep, from = "", to = "", drop, add }: PastVerb) => `${keep}${from}${drop} → ${keep}${to}${add}`;

export function PastForm({ sample, language }: { sample: SampleText; language: LanguageCode }) {
  const { learning, days, past } = lessonIn(language), title = sample.days[days.findIndex((d) => d.day === past.day)].title;
  return (
    <div className="glass card past-form" data-past-form>
      <span className="section-title"><span className="day-number">{past.day}</span> {title}</span>
      {past.verbs.map((verb, n) => (
        <div key={forms(verb)} data-verb hidden={n > 0}>
          <div className="past-word" aria-hidden="true" lang={learning}>
            {verb.keep && <span>{verb.keep}</span>}
            {verb.to && <span className="changes"><span className="is">{verb.to}</span><span className="was">{verb.from}</span><span className="slides">{verb.slide}</span></span>}
            <span className="joins">{[...verb.add].map((letter, i) => <span key={i}>{letter}</span>)}{verb.drop && <span className="drops">{verb.drop}</span>}</span>
          </div>
          <p className="strong" lang={learning}>{forms(verb)}</p>
          <p className="small muted">{t(MEANS[learning as "ko" | "en"][n])}</p>
        </div>
      ))}
      <button type="button" className="button compact">{t("Another Verb")}</button>
    </div>
  );
}
