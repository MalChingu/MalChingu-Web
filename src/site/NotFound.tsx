import { t } from "../core/text";
import { pathFor } from "./pages";

/** An address there's nothing at. Only in English: it's the one page for all of them. */
export function NotFound() {
  return (
    <section className="login">
      <p className="hero-name">404</p>
      <h1>{t("There's Nothing Here")}</h1>
      <p className="lead">{t("The address may be old, or have a letter missing.")}</p>
      <div className="hero-buttons">
        <a className="button prominent large" href={pathFor("home", "en")}>{t("Go to the Home Page")}</a>
        <a className="button large" href={pathFor("faq", "en")}>{t("Questions and Answers")}</a>
      </div>
    </section>
  );
}
