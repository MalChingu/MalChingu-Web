import { useState } from "react";
import { useStore } from "../lib/store";
import { Sheet } from "./ui";
import { t } from "../core/text";

export const FEEDBACK_LIMIT = 2000;

/** Feedback about the app: a text box, with Send Feedback at the bottom. It's saved to the feedback table (the database's
 *  send_feedback), which only the project's owners can read. Opened from the bottom of the sidebar, or from the
 *  feedback icon at the top right of Profile when there's no sidebar. */
export function FeedbackSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const empty = text.trim().length === 0;
  const send = async () => {
    if (empty || busy) return;
    setBusy(true);
    setError(null);
    const failed = await store.sendFeedback(text);
    setBusy(false);
    if (failed) setError(failed); else setSent(true);
  };
  return (
    <Sheet title={t("Feedback")} onClose={onClose}>
      {sent ? (
        <>
          <p className="center" role="status">{t("Thanks for your feedback!")}</p>
          <button type="button" className="button prominent full" onClick={onClose}>{t("Done")}</button>
        </>
      ) : (
        <>
          <textarea className="text-input text-area feedback-text" rows={7} value={text} maxLength={FEEDBACK_LIMIT}
            aria-label={t("Feedback")} placeholder={t("What do you like, what's not working, or what would you add?")} autoFocus
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) { e.preventDefault(); send(); } }} />
          {error && <p className="error small center" role="alert">{error}</p>}
          <button type="button" className="button prominent full" disabled={empty || busy} onClick={send}>
            {busy ? t("Sending…") : t("Send Feedback")}
          </button>
        </>
      )}
    </Sheet>
  );
}
