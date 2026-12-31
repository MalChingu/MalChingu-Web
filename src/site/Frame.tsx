import type { ReactNode } from "react";
import { Icon } from "../components/Icon";
import { Logo } from "../components/Logo";
import { msg, t } from "../core/text";
import { LANGUAGES, type LanguageCode } from "../lib/languages";
import { languagesOf, pathFor, pathInstead, type PageName } from "./pages";

// What's around every public page: the header with the other pages, and the footer (not on the sign-in page). It's drawn once, when the site is built;
// site/live.ts makes the language select and the menu work.

const NAV: [PageName, string][] = [["sample-guide", msg("Sample Guide")], ["pricing", msg("Pricing")], ["faq", msg("FAQ")], ["contact", msg("Contact")]];
const FOOTER: [string, [PageName, string][]][] = [
  ["Korimal", [["home", msg("Home")], ["sample-guide", msg("Sample Guide")], ["pricing", msg("Pricing")]]],
  [msg("Help"), [["faq", msg("FAQ")], ["contact", msg("Contact")], ["delete-account", msg("Delete Account")]]],
  [msg("Legal"), [["privacy", msg("Privacy Policy")], ["terms", msg("Terms of Service")]]],
];

export interface Place { page: PageName | null; language: LanguageCode }

/** A globe, a button like Sign In: the select over it, which can't be seen, opens every language by its own name, with this page's address in it. */
function LanguageSelect({ page, language }: Place) {
  return (
    <label className="button compact site-language" title={t("Your Language")}>
      <Icon name="globe" size={20} />
      <select data-languages defaultValue={language} aria-label={t("Your Language")}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code} data-path={pathInstead(page, l.code)}>{l.name}</option>
        ))}
      </select>
    </label>
  );
}

/** Someone who's signed in goes on to the app instead (the class `signed-in`, site/early.ts). */
function SignInLink({ language }: { language: LanguageCode }) {
  return (
    <>
      <a className="button compact when-out" href={pathFor("login", language)}>{t("Sign In")}</a>
      <a className="button compact when-in" href="/">{t("Open Korimal")}</a>
    </>
  );
}

export function Frame({ place, children }: { place: Place; children: ReactNode }) {
  const { page, language } = place;
  const links = NAV.map(([to, label]) => (
    <a key={to} href={pathFor(to, language)} aria-current={to === page ? "page" : undefined}>{t(label)}</a>
  ));
  return (
    <div className="app-background site">
      <a className="skip-link" href="#main">{t("Skip to the page")}</a>
      <header className={`site-bar ${page === "login" ? "at-login" : ""}`}>
        <a className="site-brand" href={pathFor("home", language)}><Logo size={34} className="brand-logo" /> Korimal</a>
        <nav className="site-nav" aria-label={t("Korimal's pages")}>{links}</nav>
        <LanguageSelect {...place} />
        {page !== "login" && <SignInLink language={language} />}
        <details className="site-menu">
          <summary className="round-button glass" aria-label={t("Menu")}><Icon name="menu" size={18} strokeWidth={2.6} /></summary>
          <nav className="glass" aria-label={t("Korimal's pages")}>{links}<LanguageSelect {...place} /></nav>
        </details>
      </header>
      <main id="main" className="site-main">{children}</main>
      {page !== "login" && <footer className="site-footer">
        <div className="site-footer-groups">
          {FOOTER.map(([title, items]) => (
            <nav key={title} aria-label={t(title)}>
              <h2 className="section-title">{t(title)}</h2>
              {items.map(([to, label]) => <a key={to} href={pathFor(to, language)}>{t(label)}</a>)}
            </nav>
          ))}
          <nav aria-label={t("Languages")}>
            <h2 className="section-title">{t("Languages")}</h2>
            {LANGUAGES.filter((l) => languagesOf(page ?? "home").includes(l.code)).map((l) => (
              <a key={l.code} href={pathFor(page ?? "home", l.code)} lang={l.code} hrefLang={l.code} data-language={l.code}
                aria-current={l.code === language ? "true" : undefined}>{l.name}</a>
            ))}
          </nav>
        </div>
        {/* The © is a hidden link to rezpoint.xyz: it looks and behaves like plain text. */}
        <p className="site-copyright">
          <a className="easter-egg" href="https://rezpoint.xyz/" target="_blank" rel="noopener noreferrer">©</a> <span data-year>{new Date().getFullYear()}</span> RezPoint Inc.
        </p>
      </footer>}
    </div>
  );
}
