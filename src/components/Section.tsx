import type { ReactNode } from "react";
import { CONTACT } from "../lib/contact";

/** A part of the Privacy Policy, the Terms or Delete Account. */
export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="legal-section">
      <h2>{title}</h2>
      {children}
    </section>
  );
}

export const Contact = ({ lead }: { lead: string }) => (
  <p>{lead} <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>
);
