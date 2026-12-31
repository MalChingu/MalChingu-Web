import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { gloss, glossInSentence, type Gloss } from "../core/gloss";
import { learnedCode, learnedHasReading, learnedUnspaced, sameWord, writtenIn } from "../core/learned";
import { meaningKey } from "../core/learner";
import type { Word } from "../core/models";
import { deromanize, koreanLexicon } from "../core/deromanize";
import { readRomanized, soundsOut, spellsKorean } from "../core/romanized";
import { languageOfReading, readAs } from "../core/readings";
import { isEnter } from "../lib/keys";
import { currentLanguage, learnedLanguage, learnedName } from "../lib/language";
import { useStore } from "../lib/store";
import { canTranslate, translate, translateAI, usedUp, type AITranslation } from "../lib/translator";
import { AIExtras, useKnownWords } from "./GuideNotes";
import { Icon } from "./Icon";
import { KoreanText, MicButton, heardNothing } from "./KoreanText";
import { TRANSLATE_EVENT } from "./NoteMenu";
import { Button, SpeakButton, usageTitle, WordRow } from "./ui";
import { t } from "../core/text";

/** The learner's words whose meaning matches, exact matches first ("go" finds 가다 "to go"). Chinese and Japanese have no
 *  spaces to tell where a word ends, so there only exact ones count. */
export function wordsMeaning(query: string, words: Word[], limit = 5): Word[] {
  const q = meaningKey(query);
  if (!q) return [];
  const exact: Word[] = [];
  const starts: Word[] = [];
  const seen = new Set<string>();
  for (const w of words) {
    if (seen.has(w.hangul)) continue;
    const meanings = [...w.meanings, ...(w.forms?.dictionary ?? [])].map(meaningKey);
    if (meanings.includes(q)) { exact.push(w); seen.add(w.hangul); }
    else if (meanings.some((m) => m.startsWith(q + " "))) { starts.push(w); seen.add(w.hangul); }
  }
  return [...exact, ...starts].slice(0, limit);
}

/** The two languages of the card, as saved_translations has them: "ko" is the one they learn and "en" their own, whichever those are. */
type Language = "ko" | "en";
type Result = {
  /** What's translated: what was typed, or the Korean that romanized text spelled (in Japanese and Chinese, what a reading spelled). */
  query: string;
  /** Romanized Korean as typed ("gayo"), when the card read it as Korean. */
  typed: string | null;
  from: Language; known: Gloss | null; matches: Word[];
  translation: string | null; state: "pending" | "done" | "failed" | "none";
  /** The AI translation's extras (dictionary form, note), when the translation came from it. */
  ai?: AITranslation | null;
  /** Today's AI translations are used up: the hours until there are more. */
  hoursLeft?: number | null;
};

/** The card's words for each direction. */
const nameOf = (side: Language) => (side === "ko" ? t(learnedLanguage().name) : t("English|own"));
const TYPE: Record<Language, () => string> = { ko: () => t("Type or say {language}", { language: learnedName() }), en: () => t("Type or say English|own") };
const SAY: Record<Language, () => string> = { ko: () => t("Say {language}", { language: learnedName() }), en: () => t("Say English|own") };
const BOX: Record<Language, () => string> = { ko: () => t("Text in {language} to translate", { language: learnedName() }), en: () => t("English to translate|own") };

/** Which side a text is on: by its letters, or its words when both have the same. Our letters on a page in Korean, Chinese or Japanese can
 *  be how a word is read ("toshokan"), as they can on one in our letters. Null when it could be either. */
function sideOf(text: string): Language | null {
  const is = writtenIn(text);
  if (is) return is === "learned" ? "ko" : "en";
  return learnedHasReading() && /\p{Script=Latin}/u.test(text) ? "en" : null;
}

/** Whether the AI took text on their own side for the language they learn ("haetgo", "ir"): it then gives it as that, with what it means. */
function wasLearned(typed: string, ai: AITranslation): boolean {
  if (!ai.korean) return false;
  return learnedHasReading() ? writtenIn(ai.translation) !== "learned" && !sameWord(ai.translation, ai.korean) : sameWord(typed, ai.korean) && !sameWord(ai.translation, ai.korean);
}

/** The language they learn → their own, or back: what the app knows, else the AI translation (the translate function, with the dictionary
 *  form and a note), else the browser's own translation (Chrome and Edge). Romanized Korean ("gayo", "yeohaeng") is read as the Korean it
 *  spells, with its English, and so are readings in Japanese and Chinese. 🎤 to say it, 🔊 to hear it, Save to keep it (tagged with this
 *  guide and day). */
export function TranslateCard({ guideID, dayNumber, openSaved, initial, inPanel }: {
  guideID: string | null; dayNumber: number | null; openSaved: () => void;
  /** Text to translate as soon as it opens (a right-click → Translate that opened the panel). */
  initial?: string;
  /** Inside the Translate panel (zoomed in on a laptop), which has its own title and background. */
  inPanel?: boolean;
}) {
  const store = useStore();
  const words = useKnownWords();
  const [text, setText] = useState("");
  const [from, setFrom] = useState<Language>("ko");
  /** The swap button picked the direction, which then stays until the text is cleared, and nothing is read as romanized Korean. */
  const [picked, setPicked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const card = useRef<HTMLFormElement>(null);
  const to: Language = from === "ko" ? "en" : "ko";
  const own = currentLanguage(), learned = learnedCode();

  const run = async (raw: string, chosen: Language, readRoman = !picked) => {
    const typedText = raw.trim();
    if (!typedText) return;
    // Romanized Korean the app knows ("gayo" → 가요): read it as that Korean, Korean → English.
    const spelled = chosen === "en" && readRoman ? readRomanized(typedText, words) : null;
    const query = spelled ?? typedText;
    const source: Language = spelled ? "ko" : chosen;
    if (spelled) setFrom("ko");
    const korean = source === "ko";
    // In any of its forms: 많아서 is 많다 + -서 (so), as in the notes.
    const known = korean ? glossInSentence(query, words) : null;
    setNotice(null);
    setSaved(null);
    setResult({
      query, typed: spelled ? typedText : null, from: source, known,
      matches: korean ? [] : wordsMeaning(query, words), translation: null, state: "pending",
    });
    const target: Language = korean ? "en" : "ko";
    // What your words say is the answer when they know it; the translator is only asked otherwise.
    if (korean ? known : wordsMeaning(query, words).length) return;
    const { ai, hoursLeft } = await translateAI(query, source);
    if (ai) {
      // Romanized Korean ("haetgo"): the AI gives its Hangul and its English. Shown as that Korean, like "gayo". The same for a Spanish
      // word in the English box.
      if (!korean && readRoman && ai.korean && wasLearned(query, ai)) {
        const hangul = ai.korean;
        setFrom("ko");
        const known = gloss(hangul, words);
        setResult((r) => (r?.query === query ? {
          ...r, query: hangul, typed: sameWord(query, hangul) ? null : query, from: "ko", known, matches: [],
          translation: known ? null : ai.translation, state: known ? "pending" : "done", ai: known ? null : ai,
        } : r));
        return;
      }
      const translation = korean ? ai.translation : (ai.korean ?? (writtenIn(ai.translation) !== "own" ? ai.translation : null));
      if (translation) {
        setResult((r) => (r?.query === query ? { ...r, translation, state: "done", ai } : r));
        return;
      }
    }
    if (!(await canTranslate(source, target))) {
      setResult((r) => (r?.query === query ? { ...r, state: "none", hoursLeft } : r));
      return;
    }
    const translation = await translate(query, source, target);
    // The translator turned romanized Korean into Korean ("yeohaeng" → 여행), or only sounded it out in Hangul
    // ("haetgo" → 해트고, for 했고): show it as the Korean it spells, with its English.
    const spelledOut = !korean && readRoman && translation
      ? (spellsKorean(query, translation) ? translation
        : soundsOut(query, translation) ? deromanize(query, koreanLexicon(words)) : null)
      : null;
    if (spelledOut) {
      const translation = spelledOut;
      setFrom("ko");
      const known = gloss(translation, words);
      setResult((r) => (r?.query === query
        ? { ...r, query: translation, typed: query, from: "ko", known, matches: [], translation: null, state: "pending" } : r));
      if (known) return;
      const english = await translate(translation, "ko", "en");
      setResult((r) => (r?.query === translation ? { ...r, translation: english, state: english ? "done" : "failed" } : r));
      return;
    }
    setResult((r) => (r?.query === query ? { ...r, translation, state: translation ? "done" : "failed", hoursLeft } : r));
  };

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    void run(text, from);
  };

  // Typing follows the language typed. Once the swap button has picked the direction, it decides until the text is cleared.
  const type = (value: string) => {
    setText(value);
    if (!value.trim()) { setPicked(false); return; }
    if (!picked) setFrom((now) => sideOf(value) ?? now);
  };
  /** Text from elsewhere (a right-click → Translate) is translated straight away. */
  const take = (sent: string) => {
    const source = sideOf(sent) ?? "ko";
    setText(sent);
    setFrom(source);
    void run(sent, source);
  };

  // Opened by a right-click "Translate".
  useEffect(() => { if (initial) take(initial); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // Text sent here by a right-click "Translate" on a guide.
  useEffect(() => {
    const receive = (e: Event) => {
      take((e as CustomEvent<string>).detail);
      card.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    window.addEventListener(TRANSLATE_EVENT, receive);
    return () => window.removeEventListener(TRANSLATE_EVENT, receive);
  });

  /** How the text in the language they learn is read, for the line under it: the AI says it for Japanese and Chinese. */
  // How it's read, as it's kept, and as they're shown it.
  const given = result?.from === "ko" && result.known?.form === result.query ? result.known.romanization : result?.ai?.reading;
  const reading = !result ? "" : result.from === "ko" ? readAs(result.query, given) : result.translation ? readAs(result.translation, given) : "";
  // What Save keeps: the translation, else what the app knows (for English, the best matching word).
  const keep = result && (result.translation ?? result.known?.meaning ?? result.matches[0]?.hangul ?? null);
  const save = () => {
    if (!result || !keep) return;
    void store.saveTranslation({ source: result.query, source_lang: result.from, translation: keep, guide_id: guideID, day_number: dayNumber,
      // Korean's is worked out whenever it's shown.
      ...(learnedUnspaced() && given && { reading: given }) });
    setSaved(result.query);
  };

  const learnedOut = result && result.from === "en" ? result.translation : null;
  return (
    <form className={inPanel ? "stack translate-card in-panel" : "glass card translate-card"} onSubmit={submit} ref={card}>
      <div className="row">
        <div className="section-title grow">{inPanel ? "" : t("Translate")}</div>
        <button type="button" className="link small" onClick={openSaved}>{t("Saved Translations")}</button>
      </div>
      <div className="translate-direction">
        <span>{nameOf(from)}</span>
        <button type="button" className="icon-button" aria-label={t("Swap: {from} → {to}", { from: nameOf(to), to: nameOf(from) })}
          title={t("Swap languages")} onClick={() => { setFrom(to); setPicked(true); }}>
          <Icon name="swap" size={18} />
        </button>
        <span>{nameOf(to)}</span>
      </div>
      <div className="translate-input">
        <textarea className="text-input text-area" rows={2} value={text} lang={from === "ko" ? learned : own.code}
          aria-label={BOX[from]()} placeholder={TYPE[from]()} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { if (isEnter(e) && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        <div className="translate-tools">
          <MicButton lang={from === "ko" ? learnedLanguage().speech : own.speech} label={SAY[from]()} size={18} onHeard={(heard) => {
            const said = heard.said[0];
            if (said) { setText(said); void run(said, from); } else setNotice(heardNothing(heard));
          }} />
        </div>
      </div>
      {notice && <span className="small muted">{notice}</span>}
      <Button type="submit" kind="prominent" compact full disabled={!text.trim()}>{t("Translate")}</Button>

      {result && (
        <div className="translate-results">
          {/* What was typed, read aloud: its romanization with Listen at the far right. Romanized Korean shows the
              Korean it was read as, above its romanization. What has none (Spanish) is written out instead. */}
          {result.from === "ko" && (
            <div className="translate-line">
              <span className="grow translate-read">
                {(result.typed || !reading) && <strong lang={learned} className="translate-text">{result.query}</strong>}
                {reading && <span className="small muted" lang={languageOfReading(learned)}>{reading}</span>}
              </span>
              <SpeakButton text={result.query} size={18} />
            </div>
          )}
          {/* From Your Words when your words know it; otherwise the translator's Translation. */}
          {(result.known || result.matches.length > 0) ? (
          <div className="stack small-gap">
            <span className="section-title">{t("From Your Words")}</span>
            {result.known && (
              <div className="translate-line">
                <KnownForm word={result.known.word}>
                  {/* The form only when it isn't just what was typed (e.g. a word picked out of a sentence). */}
                  {result.known.form !== result.query && <strong lang={learned}>{result.known.form}</strong>}
                  <MeaningLines meaning={result.known.meaning} />
                </KnownForm>
                {result.known.form !== result.query && <SpeakButton text={result.known.form.replace(/^-/, "")} size={18} />}
              </div>
            )}
            {result.matches.length > 0 && (
              <div className="divided">
                {result.matches.map((w) => (
                  <div key={w.id} className="translate-match">
                    <WordRow word={w} progress={store.progressFor(w.id)} onClick={() => store.openWord(w)} />
                    <SpeakButton text={w.hangul} size={18} />
                  </div>
                ))}
              </div>
            )}
          </div>
          ) : (
          <div className="stack small-gap">
            <span className="section-title">{t("Translation")}</span>
            {result.state === "pending" && <span className="small muted">{t("Translating…")}</span>}
            {(result.state === "none" || result.state === "failed") && (
              <span className="small muted">
                {result.hoursLeft ? usedUp(result.hoursLeft)
                  : result.state === "none" ? t("Couldn't translate this right now. Check you're online and signed in.") : t("Couldn't translate this.")}
              </span>
            )}
            {result.state === "done" && result.translation && (
              // The translation, with Listen on the right (as for the text above) when it's in the language they learn.
              <div className="translate-line">
                <span className="translate-out grow">
                  <span lang={learnedOut ? learned : own.code} className="translate-text">
                    {learnedOut ? <KoreanText text={result.translation} /> : result.translation}
                  </span>
                  {learnedOut && reading && <span className="small muted" lang={languageOfReading(learned)}>{reading}</span>}
                </span>
                {learnedOut && <SpeakButton text={learnedOut} size={18} />}
              </div>
            )}
            {result.state === "done" && result.ai && <AIExtras ai={result.ai} />}
          </div>
          )}
          {keep && (
            <Button compact icon="bookmark" disabled={saved === result.query} onClick={save}>
              {saved === result.query ? t("Saved to My Notes") : t("Save")}
            </Button>
          )}
        </div>
      )}
    </form>
  );
}

/** What your words say about a form. A tap opens the word it comes from (마셨어요 → 마시다's Usage and Tenses), as the
 *  English → Korean matches do; a bare ending or particle has no word to open, so it's plain text. */
function KnownForm({ word, children }: { word: Word | null; children: ReactNode }) {
  const store = useStore();
  if (!word) return <span className="translate-known grow">{children}</span>;
  return (
    <button type="button" className="translate-open grow" title={usageTitle()} onClick={() => store.openWord(word)}>
      <span className="translate-known grow">{children}</span>
      <Icon name="chevron" size={16} className="muted" />
    </button>
  );
}

/** A form's explanation over two lines: what it is ("Past of 바쁘다", "기분 + 이"), then the word's meaning in bold ("to be busy", "mood"). */
function MeaningLines({ meaning }: { meaning: string }) {
  const cut = meaning.lastIndexOf(" · ");
  if (cut < 0) return <span className="translate-text">{meaning}</span>;
  return (
    <>
      <span>{meaning.slice(0, cut)}</span>
      <span className="translate-text">{meaning.slice(cut + 3)}</span>
    </>
  );
}
