import { useState } from "react";
import { t } from "../core/text";
import { LANGUAGES, LEARNING, pickLanguage, showLanguage, useLanguage, type LanguageCode } from "../lib/language";
import { Icon } from "./Icon";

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

/** The languages, each by its own name: someone who can't read the page still finds theirs. */
const options = LANGUAGES.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>);

const Failed = () => <p className="error small" role="alert">{t("Couldn't load this language. Check you're online, then reload the page.")}</p>;

/** The sign-in page's top right corner: a globe and the language. The account they sign in to takes it. */
export function LanguageCorner() {
  const { value, choose, failed } = useLanguageChoice(pickLanguage);
  return (
    <div className="language-corner">
      <label>
        <Icon name="globe" size={20} />
        <select value={value} aria-label={t("Your Language")} onChange={(e) => void choose(e.target.value as LanguageCode)}>{options}</select>
      </label>
      {failed && <Failed />}
    </div>
  );
}

/** Your Language and Language to Learn, on the first page of sign-up and in Profile → Settings → Languages. The page
 *  changes in place; `chosen` saves it. There's one language to learn for now, so its select is locked. */
export function LanguageFields({ chosen }: { chosen?: (code: LanguageCode) => void }) {
  const { value, choose, failed } = useLanguageChoice(showLanguage, chosen);
  return (
    <>
      <label className="form-row language-row"><span>{t("Your Language")}</span>
        <select value={value} onChange={(e) => void choose(e.target.value as LanguageCode)}>{options}</select>
      </label>
      {failed && <Failed />}
      <label className="form-row language-row"><span>{t("Language to Learn")}</span>
        <select disabled>{LEARNING.map((l) => <option key={l.code} value={l.code}>{t(l.name)}</option>)}</select>
      </label>
    </>
  );
}
