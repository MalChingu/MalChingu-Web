import type { ReactNode } from "react";
import { t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { pathFor } from "./pages";

/** The one thing to do next: start, or go on to the app. */
export function StartButton({ language, large = true, children }: { language: LanguageCode; large?: boolean; children?: ReactNode }) {
  const look = `button prominent ${large ? "large" : ""}`;
  return (
    <>
      <a className={`${look} when-out`} href={pathFor("login", language)}>{children ?? t("Start Free")}</a>
      <a className={`${look} when-in`} href="/">{t("Open Korimal")}</a>
    </>
  );
}
