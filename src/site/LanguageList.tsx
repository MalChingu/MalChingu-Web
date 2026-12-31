import { Icon } from "../components/Icon";
import { t } from "../core/text";
import { LANGUAGES, type LanguageCode } from "../lib/languages";
import { pathInstead, type PageName } from "./pages";

/** The page in another language: a globe on a round button like Sign In, or (`box`, in the footer) a box with the language's name. Either opens a
 *  list of all of them by their own names. They're links, so it works before any script does, and search engines find the other languages;
 *  site/live.ts closes it, moves through it with the arrow keys, and remembers what was picked. */
export function LanguageList({ page, language, box = false }: { page: PageName | null; language: LanguageCode; box?: boolean }) {
  const { name } = LANGUAGES.find((l) => l.code === language)!;
  return (
    <details className={`language-list ${box ? "in-box" : ""}`}>
      <summary className={box ? "language-box" : "button compact language-globe"} aria-label={`${t("Your Language")}: ${name}`} title={box ? undefined : t("Your Language")}>
        {box ? <><span lang={language}>{name}</span><Icon name="chevron" size={16} strokeWidth={2.4} /></> : <Icon name="globe" size={20} />}
      </summary>
      <ul>
        {LANGUAGES.map((l) => (
          <li key={l.code}>
            <a href={pathInstead(page, l.code)} lang={l.code} hrefLang={l.code} data-language={l.code} aria-current={l.code === language ? "true" : undefined}>
              {l.name}{l.code === language && <Icon name="check" size={18} strokeWidth={2.6} />}
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
