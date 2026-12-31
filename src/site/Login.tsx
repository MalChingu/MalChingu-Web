import type { ReactNode } from "react";
import { Logo } from "../components/Logo";
import { Rich } from "../components/Rich";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { pathFor } from "./pages";

/** /login: signing in, which is also how an account is made. It fills the window, without the other pages' footer: signing in is in its middle and what
 *  they agree to at the bottom. `buttons` is where Apple's and Google's go (pages/SignIn.tsx). */
export function Login({ language, buttons }: { language: LanguageCode; buttons: ReactNode }) {
  return (
    <section className="login full">
      <div className="login-middle">
        <Logo size={96} blink="loop" />
        <h1>{t("Sign In to Korimal")}</h1>
        {buttons}
      </div>
      <p className="muted small legal-consent">
        <Rich text={t("By signing up, you agree to our {terms} and {privacy}.")}
          parts={{ terms: <a href={pathFor("terms", language)}>{t("Terms of Service")}</a>, privacy: <a href={pathFor("privacy", language)}>{t("Privacy Policy")}</a> }} />
      </p>
    </section>
  );
}
