import { Icon } from "../components/Icon";
import { FREE_GUIDES, FREE_WORDS } from "../core/plan";
import { PLAN_NAMES } from "../core/subscription";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { Benefits } from "./Benefits";
import { FromNotes } from "./Home";
import { pathFor } from "./pages";
import type { SampleText } from "./sample/guide";
import { StartButton } from "./StartButton";

// /start, where links in posts, ads and emails lead. It's the home page in short, and about one thing: starting. count.ts counts how often it's
// opened and each button pressed, and which link people came from.

export function Start({ language, sample }: { language: LanguageCode; sample: SampleText }) {
  return (
    <>
      <section className="hero" data-start>
        <div className="hero-text">
          <h1>{t("Your Korean Lesson, Turned Into a Week of Study")}</h1>
          <p className="lead">{t("Give Claude or ChatGPT your notes, and Korimal has a plan for the days until your next lesson.")}</p>
          <div className="hero-buttons">
            <StartButton language={language} />
            <a className="button large try-pro" href={`${pathFor("login", language)}?plan=pro`} data-moves><Icon name="bolt" size={18} /> {t("Try {plan} Free", { plan: PLAN_NAMES.pro })}</a>
          </div>
        </div>
        <FromNotes sample={sample} language={language} />
      </section>

      <section className="site-section">
        <h2>{t("Ready for Your Next Lesson")}</h2>
        <Benefits sample={sample} language={language} />
      </section>

      <section className="glass card site-end" data-moves>
        <h2>{t("Bring the Notes You Already Have")}</h2>
        <p className="lead">{t("Free for as long as you like, with {guides} study guides and {words} words of your own.", { guides: FREE_GUIDES, words: FREE_WORDS })}</p>
        <StartButton language={language} />
      </section>
    </>
  );
}
