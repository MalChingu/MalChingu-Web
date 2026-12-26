import type { ReactNode } from "react";
import { msg, t, textLanguage, textLocale } from "../core/text";
import { isLanguage } from "../lib/languages";
import { DOCUMENTS } from "../pages/Legal";
import { pathFor, type PageName } from "./pages";

/** The day Delete Account last changed. */
const DELETE_UPDATED = new Date(2026, 11, 23);

const LINKS: [PageName, string][] = [["privacy", msg("Privacy Policy")], ["terms", msg("Terms of Service")], ["delete-account", msg("Delete Account")]];

/** Above a document: the other two. */
function Others({ than }: { than: PageName }) {
  const language = textLanguage();
  return (
    <p className="legal-links">
      {LINKS.filter(([page]) => page !== than).map(([page, label]) => <a key={page} href={pathFor(page, isLanguage(language) ? language : "en")}>{t(label)}</a>)}
    </p>
  );
}

function Card({ title, updated, changed, english, children }: { title: string; updated: string; changed?: string; english?: boolean; children: ReactNode }) {
  return (
    <article className="glass card legal-card" lang={english ? "en" : undefined}>
      <h1>{title}</h1>
      <div className="legal-updated">
        <p>{updated}</p>
        {changed && <p>{changed}</p>}
      </div>
      <div className="legal-body">{children}</div>
    </article>
  );
}

/** /privacy and /terms. In another language's page a line above says that they're only in English. */
export function Document({ kind }: { kind: keyof typeof DOCUMENTS }) {
  const { Text, ...document } = DOCUMENTS[kind];
  return (
    <>
      <Others than={kind} />
      {textLanguage() !== "en" && <p className="legal-english">{t("This page is only in English.")}</p>}
      <Card {...document} english><Text /></Card>
    </>
  );
}

/** /delete-account, the page Google Play asks for. What's in it is pages/DeleteAccount.tsx. */
export function DeletePage({ children }: { children: ReactNode }) {
  return (
    <>
      <Others than="delete-account" />
      <Card title={t("Delete Your Korimal Account")} updated={t("Last Updated: {date}", { date: DELETE_UPDATED.toLocaleDateString(textLocale() ?? "en-US", { month: "short", day: "numeric", year: "numeric" }) })}>
        {children}
      </Card>
    </>
  );
}
