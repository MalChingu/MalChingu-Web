import { ContinueIn } from "../components/ContinueIn";
import { useState } from "react";
import { customToWord, matchesSearch } from "../core/wordBank";
import { Icon } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { Card, ConfirmDialog, Page, RoundButton, Sheet, Steps, WordRow } from "../components/ui";
import type { CustomWordRow } from "../core/models";
import { useStore } from "../lib/store";
import { wordLimit } from "../core/plan";
import { LimitNote } from "../components/Plan";
import { commas, sentences, t, tn } from "../core/text";
import { learnedCode } from "../core/learned";
import { learningName } from "../lib/language";

/** Words and phrases the learner added through Claude. Delete one with its trash button,
 *  or several at once with Select. */
export function MyWords({ onBack }: { onBack: () => void }) {
  const store = useStore();
  const [help, setHelp] = useState(false);
  const [deleting, setDeleting] = useState<CustomWordRow | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmingMany, setConfirmingMany] = useState(false);
  const [query, setQuery] = useState("");
  const words = store.myWords.filter((w) => matchesSearch(w, query));
  // Free accounts keep 50 words (guide vocabulary included); at the limit, a note with Upgrade to Pro.
  const limit = wordLimit(store.plan, store.data.customWords.length);
  // Anything deleted on another device meanwhile drops out of the selection.
  const chosen = words.filter((w) => selected.has(w.id)).map((w) => w.id);
  const allChosen = words.length > 0 && chosen.length === words.length;
  const stop = () => { setSelecting(false); setSelected(new Set()); };
  const toggle = (id: string) => setSelected((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  return (
    <Page title={selecting ? (chosen.length ? tn(chosen.length, "{n} Selected|one word", "{n} Selected|words") : t("Select Words")) : t("My Words")}
      back={selecting ? undefined : { label: t("Back to Flashcards"), onClick: onBack }} actions={selecting ? (
        <>
          <button type="button" className="button glass" onClick={() => setSelected(allChosen ? new Set() : new Set(words.map((w) => w.id)))}>
            {allChosen ? t("Deselect All") : t("Select All")}
          </button>
          <RoundButton icon="x" tint="glass" label={t("Done Selecting")} onClick={stop} size={38} />
        </>
      ) : (
        <>
          {words.length > 0 && <RoundButton icon="select" tint="glass" label={t("Select Words")} onClick={() => setSelecting(true)} size={38} />}
          <RoundButton icon="question" tint="glass" label={t("How to Add Words")} onClick={() => setHelp(true)} size={38} />
        </>
      )}>
      {limit.full && <LimitNote label={limit.label ?? ""} message={limit.message ?? ""} full />}
      {store.carrying && <Carrying {...store.carrying} />}
      {store.myWords.length > 0 && (
        <label className="search-field glass">
          <Icon name="search" size={18} className="muted" />
          <input type="search" value={query} placeholder={t("Search My Words")} aria-label={t("Search My Words")}
            autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setQuery(e.target.value)} />
          {query && <button type="button" className="icon-button" aria-label={t("Clear Search")} onClick={() => setQuery("")}><Icon name="x" size={16} /></button>}
        </label>
      )}
      {store.myWords.length > 0 && words.length === 0 ? (
        <p className="muted center">{t("No words match “{query}”.", { query: query.trim() })}</p>
      ) : words.length === 0 ? !store.carrying && (
        <Card padding={28}>
          <div className="center stack">
            <Icon name="textBook" size={36} className="muted" />
            <h2 className="card-title">{t("No Words Yet")}</h2>
            <p className="muted">{t("Words are added through Claude.")}</p>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="divided" role={selecting ? "group" : undefined} aria-label={selecting ? t("Words to delete") : undefined}>
            {words.map((row) => {
              const word = customToWord(row);
              const on = selected.has(row.id);
              return (
                <div key={row.id} className={`row ${selecting && on ? "picked" : ""}`}>
                  {selecting && (
                    <button type="button" className={`select-mark ${on ? "on" : ""}`} role="checkbox" aria-checked={on}
                      aria-label={t("Select {word}", { word: row.hangul })} onClick={() => toggle(row.id)}>
                      <Icon name={on ? "checkCircle" : "circle"} size={22} />
                    </button>
                  )}
                  <WordRow word={word} progress={store.progressFor(word.id)}
                    onClick={() => selecting ? toggle(row.id) : store.openWord(word)} />
                  {!selecting && (
                    <button type="button" className="icon-button bad" aria-label={t("Delete {word}", { word: row.hangul })}
                      onClick={() => setDeleting(row)}>
                      <Icon name="trash" size={18} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </Card>
      )}
      {selecting && (
        <div className="selection-bar">
          <button type="button" className="button full large destructive" disabled={chosen.length === 0} onClick={() => setConfirmingMany(true)}>
            <Icon name="trash" size={18} /> {chosen.length ? tn(chosen.length, "Delete {n} Word", "Delete {n} Words") : t("Delete")}
          </button>
        </div>
      )}
      {help && <AddWordsHelp onClose={() => setHelp(false)} />}
      {deleting && (
        <ConfirmDialog title={t("Delete {word}?", { word: deleting.hangul })} message={sentences(t("It's removed from My Words and flashcards on all your devices, with its progress."),
          store.otherLanguages(deleting.id).any && t("It stays in your other languages."))}
          confirmLabel={t("Delete")} onCancel={() => setDeleting(null)} onConfirm={() => { store.deleteWord(deleting); setDeleting(null); }} />
      )}
      {confirmingMany && (
        <ConfirmDialog title={tn(chosen.length, "Delete {n} Word?", "Delete {n} Words?")}
          message={sentences(t("They're removed from My Words and flashcards on all your devices, with their progress."),
            chosen.some((id) => store.otherLanguages(id).any) && t("They stay in your other languages."))}
          confirmLabel={t("Delete")} onCancel={() => setConfirmingMany(false)}
          onConfirm={() => { store.deleteWords(chosen); setConfirmingMany(false); stop(); }} />
      )}
    </Page>
  );
}

/** On Max: the words that are still to come from their other languages (store.carrying). */
function Carrying({ left, waiting }: { left: number; waiting: boolean }) {
  const language = learningName(useStore().settings.learning);
  return (
    <p className="carrying small muted" role="status">
      <Icon name="globe" size={18} />
      <span>{waiting
        ? tn(left, "{n} word is still to be translated to {language}. Korimal tries again later.", "{n} words are still to be translated to {language}. Korimal tries again later.", { language })
        : tn(left, "Translating {n} word to {language}…", "Translating {n} words to {language}…", { language })}</span>
    </p>
  );
}

/** Three words of each language, for the example request: a noun, a verb and an adjective. */
const SAMPLE_WORDS: Record<string, string[]> = {
  ko: ["도서관", "운동하다", "맛있다"], en: ["library", "exercise", "delicious"], es: ["biblioteca", "hacer ejercicio", "delicioso"], it: ["biblioteca", "allenarsi", "delizioso"],
  ja: ["図書館", "運動する", "おいしい"], "zh-Hans": ["图书馆", "锻炼", "好吃"],
};

function AddWordsHelp({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [copied, setCopied] = useState(false);
  const connected = store.data.hasConnectorToken;
  const request = t("Add these words to Korimal: {words}", { words: commas(...SAMPLE_WORDS[learnedCode()]) });
  return (
    <Sheet title={t("How to Add Words")} onClose={onClose}>
      <Card>
        <div className="section-title">{t("Adding Words")}</div>
        <Steps steps={[
          { title: t("Connect Claude or ChatGPT Once"), text: connected ? t("Done. Your connector link is set up.")
            : t("Create your connector link in Profile → Connector and add it in Claude or ChatGPT.") },
          { title: t("Ask to Add Them"), text: t("In a Claude or ChatGPT chat, write \"Add these words to Korimal:\" followed by your words. It fills in the rest and can add many at once.") },
          { title: t("Refresh Here"), text: t("When it says they are saved, come back to this page. They show up here and in flashcards. Words that are already built in or saved aren't added twice.") },
        ]} />
      </Card>
      <Card>
        <div className="section-title">{t("Example Request")}</div>
        <p><KoreanText text={request} /></p>
        <ContinueIn request={request} copied={copied} onCopied={() => setCopied(true)} />
        <p className="small muted">{t("Swap in your own words. The list can be in any form: separated by commas, in brackets, one per line, or a photo of your notes.")}</p>
      </Card>
    </Sheet>
  );
}
