import type { CSSProperties } from "react";
import { Icon, type IconName } from "../components/Icon";
import { msg, t } from "../core/text";
import { CONTACT } from "../lib/contact";
import type { LanguageCode } from "../lib/languages";
import { pathFor, type PageName } from "./pages";

const TOPICS: { icon: IconName; link: string; to: PageName; at?: string }[] = [
  { icon: "repeat", link: msg("How to Cancel"), to: "faq", at: "#cancel" },
  { icon: "trash", link: msg("Delete Your Account"), to: "delete-account" },
  { icon: "question", link: msg("Questions and Answers"), to: "faq" },
];

/** /contact: the address, and what doesn't need an email. */
export function Contact({ language }: { language: LanguageCode }) {
  return (
    <>
      <header className="site-head">
        <h1>{t("Contact")}</h1>
        <p className="lead">{t("Something isn't working, a payment looks wrong, or you have an idea: write to us.")}</p>
      </header>
      <section className="glass card contact-card" data-moves>
        <Icon name="mail" size={44} strokeWidth={1.6} className="accent" drawn />
        <p className="contact-address">{CONTACT}</p>
        <a className="button prominent large" href={`mailto:${CONTACT}?subject=Korimal`}>{t("Write an Email")}</a>
      </section>
      <section className="site-section">
        <h2>{t("Quicker Than an Email")}</h2>
        <div className="site-more three">
          {TOPICS.map((topic, n) => (
            <a key={topic.link} className="glass card topic" href={pathFor(topic.to, language) + (topic.at ?? "")} data-moves style={{ "--n": n } as CSSProperties}>
              <Icon name={topic.icon} size={28} className="accent" drawn />
              <h3>{t(topic.link)}</h3>
            </a>
          ))}
        </div>
      </section>
    </>
  );
}
