import { Icon, type IconName } from "../components/Icon";
import { msg, t } from "../core/text";
import { CONTACT } from "../lib/contact";
import type { LanguageCode } from "../lib/languages";
import { pathFor, type PageName } from "./pages";

const TOPICS: { icon: IconName; title: string; text: string; link: string; to: PageName; at?: string }[] = [
  { icon: "repeat", title: msg("Your Subscription"), text: msg("You can cancel Pro yourself at any time, in Settings."), link: msg("How to Cancel"), to: "faq", at: "#cancel" },
  { icon: "trash", title: msg("Deleting Your Account"), text: msg("You can do it in the app or here on the web, without writing to us."), link: msg("Delete Your Account"), to: "delete-account" },
  { icon: "question", title: msg("How Something Works"), text: msg("Guides, plans, languages and your data."), link: msg("Questions and Answers"), to: "faq" },
];

/** /contact: the address, and what doesn't need an email. */
export function Contact({ language }: { language: LanguageCode }) {
  return (
    <>
      <header className="site-head">
        <h1>{t("Contact")}</h1>
        <p className="lead">{t("Something isn't working, a payment looks wrong, or you have an idea: write to us.")}</p>
      </header>
      <section className="glass card contact-card">
        <Icon name="mail" size={32} className="accent" />
        <p className="contact-address">{CONTACT}</p>
        <div className="hero-buttons">
          <a className="button prominent large" href={`mailto:${CONTACT}?subject=Korimal`}>{t("Write an Email")}</a>
          <button type="button" className="button large" data-copy={CONTACT} data-copied={t("Copied")}>{t("Copy the Address")}</button>
        </div>
        <p className="small muted">{t("If it's about your account, write from the address you sign in with, or say what your username is.")}</p>
      </section>
      <section className="site-section">
        <h2>{t("Quicker Than an Email")}</h2>
        <div className="site-more three">
          {TOPICS.map((topic) => (
            <div key={topic.title} className="glass card">
              <Icon name={topic.icon} size={24} className="accent" />
              <h3>{t(topic.title)}</h3>
              <p className="muted">{t(topic.text)}</p>
              <a className="link" href={pathFor(topic.to, language) + (topic.at ?? "")}>{t(topic.link)}</a>
            </div>
          ))}
        </div>
        <p className="small muted center">{t("In the app, Feedback is at the bottom of the menu, or at the top of your profile on a phone.")}</p>
      </section>
    </>
  );
}
