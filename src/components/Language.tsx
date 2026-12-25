import { useState } from "react";
import { changeWarning, nextChange } from "../core/learning";
import { shortDate } from "../core/subscription";
import { t } from "../core/text";
import { MAX_ON_SALE } from "../lib/features";
import { firstToLearn, LANGUAGES, LEARNING, learningName, pickLanguage, showLanguage, useLanguage, type LanguageCode, type LearningCode } from "../lib/language";
import { useStore } from "../lib/store";
import { Icon } from "./Icon";
import { UpgradeButton } from "./Plan";
import { ConfirmDialog } from "./ui";

/** Choosing the learner's own language. `show` loads it and shows the page in it; the choice stands once that worked. */
function useLanguageChoice(show: (code: LanguageCode) => Promise<boolean>, chosen?: (code: LanguageCode) => void) {
  const language = useLanguage();
  /** The one being loaded, so the select shows it at once. */
  const [loading, setLoading] = useState<LanguageCode | null>(null);
  const [failed, setFailed] = useState(false);
  const choose = async (code: LanguageCode) => {
    setFailed(false);
    setLoading(code);
    const shown = await show(code);
    setLoading(null);
    if (shown) chosen?.(code); else setFailed(true);
  };
  return { value: loading ?? language, choose, failed };
}

/** The languages, each by its own name: someone who can't read the page still finds theirs. The one they learn can't be
 *  picked; before they've chosen one, a language that would leave them nothing to learn can't. */
const options = (learning?: LearningCode) => LANGUAGES.map((l) =>
  <option key={l.code} value={l.code} lang={l.code} disabled={l.code === learning || !firstToLearn(l.code)}>{l.name}</option>);

const Failed = () => <p className="error small" role="alert">{t("Couldn't load this language. Check you're online, then reload the page.")}</p>;

/** The sign-in page's top right corner: a globe and the language. The account they sign in to takes it. */
export function LanguageCorner() {
  const { value, choose, failed } = useLanguageChoice(pickLanguage);
  return (
    <div className="language-corner">
      <label>
        <Icon name="globe" size={20} />
        <select value={value} aria-label={t("Your Language")} onChange={(e) => void choose(e.target.value as LanguageCode)}>{options()}</select>
      </label>
      {failed && <Failed />}
    </div>
  );
}

/** Your Language and Language to Learn, on the first page of sign-up and in Profile → Settings → Languages. The page
 *  changes to Your Language in place; `chosen` saves it. Neither offers what the other is. Language to Learn's select is
 *  locked while there's only one (`LEARNING`), or with `locked`. */
export function LanguageFields({ chosen, learning, onLearning, locked = false }: {
  chosen?: (code: LanguageCode) => void; learning: LearningCode; onLearning: (code: LearningCode) => void; locked?: boolean;
}) {
  const { value, choose, failed } = useLanguageChoice(showLanguage, chosen);
  return (
    <>
      <label className="form-row language-row"><span>{t("Your Language")}</span>
        <select value={value} onChange={(e) => void choose(e.target.value as LanguageCode)}>{options(learning)}</select>
      </label>
      {failed && <Failed />}
      <label className="form-row language-row"><span>{t("Language to Learn")}</span>
        <select value={learning} disabled={locked || LEARNING.length < 2} onChange={(e) => onLearning(e.target.value as LearningCode)}>
          {LEARNING.map((l) => <option key={l.code} value={l.code} disabled={l.code === value}>{t(l.name)}</option>)}
        </select>
      </label>
    </>
  );
}

/** Settings → Languages: the two languages of the account. Changing the one they learn asks first on Free and Pro, where it
 *  deletes words (and on Free guides), and is locked for 30 days after a change. On Max it just changes. */
export function LanguageSettings() {
  const store = useStore();
  const { settings, plan, max, data } = store;
  /** The one that was picked: to confirm, then until the page is in it. */
  const [picked, setPicked] = useState<LearningCode | null>(null);
  const [changing, setChanging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const again = nextChange(data.profile.learning_changed_at, max);
  const change = async (to: LearningCode) => {
    setChanging(true);
    setError(await store.changeLearning(to));
    setChanging(false);
    setPicked(null);
  };
  const pick = (to: LearningCode) => {
    setError(null);
    setPicked(to);
    if (max) void change(to);
  };
  return (
    <>
      <LanguageFields chosen={(language) => void store.updateSettings({ language })}
        learning={picked ?? settings.learning} onLearning={pick} locked={!plan || changing || again !== null} />
      {again && <p className="small muted">{t("You can change it again on {date}.", { date: shortDate(again.toISOString()) })}</p>}
      {error && <p className="small error" role="alert">{error}</p>}
      {picked && plan && !max && !changing && (
        <ConfirmDialog title={t("Change to {language}?", { language: learningName(picked) })}
          message={changeWarning(data, plan, learningName(settings.learning))}
          confirmLabel={t("Change Language")} outlined
          onCancel={() => setPicked(null)} onConfirm={() => void change(picked)}>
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
