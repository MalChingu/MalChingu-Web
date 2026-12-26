import type { ReactNode } from "react";
import { Logo } from "../components/Logo";
import { Rich } from "../components/Rich";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { pathFor } from "./pages";

/** /login: signing in, which is also how an account is made. `buttons` is where Apple's and Google's go (pages/SignIn.tsx). */
export function Login({ language, buttons }: { language: LanguageCode; buttons: ReactNode }) {
  return (
    <section className="login">
      <Logo size={96} blink="loop" />
      <h1>{t("Sign In to Korimal")}</h1>
      <p className="lead">{t("New here? Signing in makes your account, and it's free.")}</p>
      {buttons}
      <p className="muted small measure legal-consent">
        <Rich text={t("By signing up, you agree to our {terms} and {privacy}.")}
          parts={{ terms: <a href={pathFor("terms", language)}>{t("Terms of Service")}</a>, privacy: <a href={pathFor("privacy", language)}>{t("Privacy Policy")}</a> }} />
      </p>
      <p className="login-sample"><Rich text={t("Not sure yet? {sample}")} parts={{ sample: <a href={pathFor("sample-guide", language)}>{t("Open a sample guide")}</a> }} /></p>
    </section>
  );
}
