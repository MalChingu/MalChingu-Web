import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";
import { msg, t } from "../core/text";
import type { LanguageCode } from "../lib/languages";
import { LanguageList } from "./LanguageList";
import { pathFor, type PageName } from "./pages";

// What's around every public page: the header with the other pages, and the footer (not on the sign-in page). It's drawn once, when the site is built;
// site/live.ts makes the list of languages and the menu work.

const NAV: [PageName, string][] = [["sample-guide", msg("Sample Guide")], ["pricing", msg("Pricing")], ["faq", msg("FAQ")], ["contact", msg("Contact")]];
const FOOTER: [string, [PageName, string][]][] = [
  ["Korimal", [["home", msg("Home")], ["sample-guide", msg("Sample Guide")], ["pricing", msg("Pricing")]]],
  [msg("Help"), [["faq", msg("FAQ")], ["contact", msg("Contact")], ["delete-account", msg("Delete Account")]]],
  [msg("Legal"), [["privacy", msg("Privacy Policy")], ["terms", msg("Terms of Service")]]],
];
/** Under /start. */
const ALONE: [PageName, string][] = [["privacy", msg("Privacy Policy")], ["terms", msg("Terms of Service")], ["contact", msg("Contact")]];

export interface Place { page: PageName | null; language: LanguageCode }

/** Someone who's signed in goes on to the app instead (the class `signed-in`, site/early.ts). */
function SignInLink({ language }: { language: LanguageCode }) {
  return (
    <>
      <a className="button compact when-out" href={pathFor("login", language)}>{t("Sign In")}</a>
      <a className="button compact when-in" href="/">{t("Open Korimal")}</a>
    </>
  );
}

/** The © is a hidden link to rezpoint.xyz: it looks and behaves like plain text. */
const Copyright = () => (
  <p className="site-copyright">
    <a className="easter-egg" href="https://rezpoint.xyz/" target="_blank" rel="noopener noreferrer">©</a> <span data-year>{new Date().getFullYear()}</span> RezPoint Inc.
  </p>
);

export function Frame({ place, children }: { place: Place; children: ReactNode }) {
  const { page, language } = place;
  const link = ([to, label]: [PageName, string]) => <a key={to} href={pathFor(to, language)} aria-current={to === page ? "page" : undefined}>{t(label)}</a>;
  // /start leads to one thing, so there's nothing around it to wander off to: only the language, and the pages that everyone has to find.
  const alone = page === "start", links = NAV.map(link);
  return (
    <div className="app-background site">
      <a className="skip-link" href="#main">{t("Skip to the page")}</a>
      <header className={`site-bar ${page === "login" || alone ? "with-language" : ""}`}>
        <a className="site-brand" href={pathFor("home", language)}><Logo size={34} className="brand-logo" /> Korimal</a>
        {!alone && <nav className="site-nav" aria-label={t("Korimal's pages")}>{links}</nav>}
        <LanguageList {...place} />
        {page !== "login" && !alone && <SignInLink language={language} />}
        {!alone && <details className="site-menu">
          <summary className="round-button glass" aria-label={t("Menu")}><Icon name="menu" size={18} strokeWidth={2.6} /></summary>
          <nav className="glass" aria-label={t("Korimal's pages")}>{links}<LanguageList {...place} /></nav>
        </details>}
      </header>
      <main id="main" className="site-main">{children}</main>
      {alone && <footer className="site-footer">
        <nav className="site-footer-line" aria-label={t("Korimal's pages")}>{ALONE.map(link)}</nav>
        <Copyright />
      </footer>}
      {page !== "login" && !alone && <footer className="site-footer">
        <div className="site-footer-groups">
          {FOOTER.map(([title, items]) => (
            <nav key={title} aria-label={t(title)}>
              <h2 className="section-title">{t(title)}</h2>
              {items.map(([to, label]) => <a key={to} href={pathFor(to, language)}>{t(label)}</a>)}
            </nav>
          ))}
          <nav aria-label={t("Languages")}>
            <h2 className="section-title">{t("Languages")}</h2>
            <LanguageList {...place} box />
          </nav>
        </div>
        <Copyright />
      </footer>}
    </div>
  );
}
