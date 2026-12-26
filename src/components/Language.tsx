import { useState } from "react";
import { changeWarning, nextChange } from "../core/learning";
import { shortDate } from "../core/subscription";
import { sentences, t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { LANGUAGES, LEARNING, learningName, showLanguage, useLanguage, type LanguageCode, type LearningCode } from "../lib/language";
import { useStore } from "../lib/store";
import { UpgradeButton } from "./Plan";
import { Button, ConfirmDialog } from "./ui";

const FAILED = () => t("Couldn't load this language. Check you're online, then reload the page.");

const TWO_LANGUAGES = () => t("Pick two different languages.");

/** Your Language and Language to Learn, on the first page of sign-up and in Profile → Settings → Languages. Both offer every
 *  language. While the two are the same, a line says so and Continue or Switch waits. Language to Learn's select is locked while
 *  there's only one (`LEARNING`), or with `locked`. */
function LanguageFields({ own, onOwn, learning, onLearning, locked = false }: {
  own: LanguageCode; onOwn: (code: LanguageCode) => void; learning: LearningCode; onLearning: (code: LearningCode) => void; locked?: boolean;
}) {
  return (
    <>
      <label className="form-row language-row"><span>{t("Your Language")}</span>
        <select value={own} onChange={(e) => onOwn(e.target.value as LanguageCode)}>
          {/* Each by its own name: someone who can't read the page still finds theirs. */}
          {LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
        </select>
      </label>
      <label className="form-row language-row"><span>{t("Language to Learn")}</span>
        <select value={learning} disabled={locked || LEARNING.length < 2} onChange={(e) => onLearning(e.target.value as LearningCode)}>
          {LEARNING.map((l) => <option key={l.code} value={l.code}>{t(l.name)}</option>)}
        </select>
      </label>
    </>
  );
}

/** The first page of sign-up: the page changes to Your Language in place, and Continue keeps both. */
export function SignUpLanguages({ learning, onLearning }: { learning: LearningCode; onLearning: (code: LearningCode) => void }) {
  const language = useLanguage();
  /** The one being loaded, so the select shows it at once. */
  const [loading, setLoading] = useState<LanguageCode | null>(null);
  const [failed, setFailed] = useState(false);
  const show = async (code: LanguageCode) => {
    setFailed(false);
    setLoading(code);
    const shown = await showLanguage(code);
    setLoading(null);
    setFailed(!shown);
  };
  return (
    <>
      <LanguageFields own={loading ?? language} onOwn={(code) => void show(code)} learning={learning} onLearning={onLearning} />
      {language === learning && <p className="small muted" role="status">{TWO_LANGUAGES()}</p>}
      {failed && <p className="error small" role="alert">{FAILED()}</p>}
    </>
  );
}

/** Settings → Languages: the two languages of the account. What's picked counts once Switch is pressed. Changing the one they
 *  learn asks first on Free and Pro, where it deletes words (and on Free guides), and is locked for 30 days after a change. */
export function LanguageSettings() {
  const store = useStore();
  const { settings, plan, max, data } = store;
  /** What's picked and not saved yet. */
  const [picked, setPicked] = useState<{ own: LanguageCode; learning: LearningCode } | null>(null);
  const [asking, setAsking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const again = nextChange(data.profile.learning_changed_at, max);
  const { own, learning } = picked ?? { own: settings.language, learning: settings.learning };
  const pick = (languages: { own: LanguageCode; learning: LearningCode }) => { setError(null); setPicked(languages); };
  const newOwn = own !== settings.language, newLearning = learning !== settings.learning;
  /** Only Your Language: the page has to be able to show it. */
  const saveOwn = async () => {
    if (!(await showLanguage(own))) return FAILED();
    void store.updateSettings({ language: own });
    return null;
  };
  const save = async () => {
    setAsking(false);
    setError(null);
    setSaving(true);
    setError(newLearning ? await store.changeLearning(learning, newOwn ? own : undefined) : await saveOwn());
    setSaving(false);
    setPicked(null);
  };
  return (
    <>
      <LanguageFields own={own} onOwn={(own) => pick({ own, learning })} learning={learning} onLearning={(learning) => pick({ own, learning })}
        locked={!plan || saving || again !== null} />
      <div className="language-switch">
        <Button kind="prominent" icon="swap" disabled={saving || own === learning || !(newOwn || newLearning)} onClick={() => { if (newLearning && !max) setAsking(true); else void save(); }}>{t("Switch")}</Button>
        {error ? <p className="small error" role="alert">{error}</p>
          : own === learning ? <p className="small muted" role="status">{TWO_LANGUAGES()}</p>
          : again && <p className="small muted">{t("You can change it again on {date}.", { date: shortDate(again.toISOString()) })}</p>}
      </div>
      {asking && plan && (
        <ConfirmDialog title={newOwn ? t("Change Your Languages?") : t("Change to {language}?", { language: learningName(learning) })}
          message={sentences(newOwn && t("Korimal will be in {language}, and you'll learn {other}.", { language: LANGUAGES.find((l) => l.code === own)!.name, other: learningName(learning) }),
            changeWarning(data, plan, learningName(settings.learning)))}
          confirmLabel={t("Change Language")} outlined
          onCancel={() => setAsking(false)} onConfirm={() => void save()}>
          {MAX_ON_SALE && (
            <div className="confirm-upgrade">
              <p>{plan === "free" ? t("With Max you keep everything, and your words carry over, translated.") : t("With Max your words carry over, translated.")}</p>
              <UpgradeButton plan="max" />
            </div>
          )}
        </ConfirmDialog>
      )}
    </>
  );
}
