import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { gloss, type Gloss } from "../core/gloss";
import { meaningKey } from "../core/learner";
import type { Word } from "../core/models";
import { deromanize, koreanLexicon } from "../core/deromanize";
import { readRomanized, soundsOut, spellsKorean } from "../core/romanized";
import { containsHangul, romanize } from "../core/romanizer";
import { isEnter } from "../lib/keys";
import { currentLanguage } from "../lib/language";
import { useStore } from "../lib/store";
import { canTranslate, translate, translateAI, usedUp, type AITranslation } from "../lib/translator";
import { AIExtras, useKnownWords } from "./GuideNotes";
import { Icon } from "./Icon";
import { KoreanText, MicButton, heardNothing } from "./KoreanText";
import { TRANSLATE_EVENT } from "./NoteMenu";
import { Button, SpeakButton, WordRow } from "./ui";
import { msg, t } from "../core/text";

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

type Language = "ko" | "en";
type Result = {
  /** What's translated: what was typed, or the Korean that romanized text spelled. */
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

/** The card's words for each direction. "en" is the learner's own language, whichever it is. */
const NAME: Record<Language, string> = { ko: msg("Korean"), en: msg("English|own") };
const SWAP: Record<Language, string> = { ko: msg("Swap: translate English to Korean|own"), en: msg("Swap: translate Korean to English|own") };
const TYPE: Record<Language, string> = { ko: msg("Type or say Korean"), en: msg("Type or say English|own") };
const SAY: Record<Language, string> = { ko: msg("Say Korean"), en: msg("Say English|own") };
const BOX: Record<Language, string> = { ko: msg("Korean to translate"), en: msg("English to translate|own") };

/** Korean → English or English → Korean: what the app knows, else the AI translation (the translate function, with
 *  the dictionary form and a note), else the browser's own translation (Chrome and Edge). Romanized Korean ("gayo", "yeohaeng") is read as the Korean it spells, with its English. 🎤 to say it, 🔊 to
 *  hear the Korean, Save to keep it (tagged with this guide and day). */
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
  /** The swap button picked the direction: Latin letters then stay English (not romanized Korean) until cleared. */
  const [picked, setPicked] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const card = useRef<HTMLFormElement>(null);
  const to: Language = from === "ko" ? "en" : "ko";
  const own = currentLanguage();

  const run = async (raw: string, chosen: Language, readRoman = !picked) => {
    const typedText = raw.trim();
    if (!typedText) return;
    // Romanized Korean the app knows ("gayo" → 가요): read it as that Korean, Korean → English.
    const spelled = chosen === "en" && readRoman ? readRomanized(typedText, words) : null;
    const query = spelled ?? typedText;
    const source: Language = spelled ? "ko" : chosen;
    if (spelled) setFrom("ko");
    const korean = source === "ko";
    setNotice(null);
    setSaved(null);
    setResult({
      query, typed: spelled ? typedText : null, from: source, known: korean ? gloss(query, words) : null,
      matches: korean ? [] : wordsMeaning(query, words), translation: null, state: "pending",
    });
    const target: Language = korean ? "en" : "ko";
    // What your words say is the answer when they know it; the translator is only asked otherwise.
    if (korean ? gloss(query, words) : wordsMeaning(query, words).length) return;
    const { ai, hoursLeft } = await translateAI(query, source);
    if (ai) {
      // Romanized Korean ("haetgo"): the AI gives its Hangul and its English. Shown as that Korean, like "gayo".
      if (!korean && readRoman && ai.korean && !containsHangul(ai.translation)) {
        const hangul = ai.korean;
        setFrom("ko");
        const known = gloss(hangul, words);
        setResult((r) => (r?.query === query ? {
          ...r, query: hangul, typed: query, from: "ko", known, matches: [],
          translation: known ? null : ai.translation, state: known ? "pending" : "done", ai: known ? null : ai,
        } : r));
        return;
      }
      const translation = korean ? ai.translation : (ai.korean ?? (containsHangul(ai.translation) ? ai.translation : null));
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

  // Typing follows the language typed: Hangul means Korean → English, any other letters English (or romanized Korean, read
  // on Translate). Once the swap button has picked the direction, it decides until the text is cleared.
  const type = (value: string) => {
    setText(value);
    if (!value.trim()) { setPicked(false); return; }
    if (picked) return;
    if (containsHangul(value)) setFrom("ko");
    else if (/\p{L}/u.test(value)) setFrom("en");
  };

  // Opened by a right-click "Translate": translate that text straight away.
  useEffect(() => {
    if (!initial) return;
    const source: Language = containsHangul(initial) ? "ko" : "en";
    setText(initial);
    setFrom(source);
    void run(initial, source);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  // Text sent here by a right-click "Translate" on a guide.
  useEffect(() => {
    const receive = (e: Event) => {
      const sent = (e as CustomEvent<string>).detail;
      const source: Language = containsHangul(sent) ? "ko" : "en";
      setText(sent);
      setFrom(source);
      void run(sent, source);
      card.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    };
    window.addEventListener(TRANSLATE_EVENT, receive);
    return () => window.removeEventListener(TRANSLATE_EVENT, receive);
  });

  // What Save keeps: the translation, else what the app knows (for English, the best matching word).
  const keep = result && (result.translation ?? result.known?.meaning ?? result.matches[0]?.hangul ?? null);
  const save = () => {
    if (!result || !keep) return;
    void store.saveTranslation({ source: result.query, source_lang: result.from, translation: keep, guide_id: guideID, day_number: dayNumber });
    setSaved(result.query);
  };

  const koreanOut = result && result.from === "en" ? result.translation : null;
  return (
    <form className={inPanel ? "stack translate-card in-panel" : "glass card translate-card"} onSubmit={submit} ref={card}>
      <div className="row">
        <div className="section-title grow">{inPanel ? "" : t("Translate")}</div>
        <button type="button" className="link small" onClick={openSaved}>{t("Saved Translations")}</button>
      </div>
      <div className="translate-direction">
        <span>{t(NAME[from])}</span>
        <button type="button" className="icon-button" aria-label={t(SWAP[from])}
          title={t("Swap languages")} onClick={() => { setFrom(to); setPicked(true); }}>
          <Icon name="swap" size={18} />
        </button>
        <span>{t(NAME[to])}</span>
      </div>
      <div className="translate-input">
        <textarea className="text-input text-area" rows={2} value={text} lang={from === "ko" ? "ko" : own.code}
          aria-label={t(BOX[from])} placeholder={t(TYPE[from])} onChange={(e) => type(e.target.value)}
          onKeyDown={(e) => { if (isEnter(e) && !e.shiftKey) { e.preventDefault(); submit(); } }} />
        <div className="translate-tools">
          <MicButton lang={from === "ko" ? "ko-KR" : own.speech} label={t(SAY[from])} size={18} onHeard={(heard) => {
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
              Korean it was read as, above its romanization. */}
          {result.from === "ko" && (
            <div className="translate-line">
              <span className="grow translate-read">
                {result.typed && <strong lang="ko" className="translate-text">{result.query}</strong>}
                <span className="small muted">{romanize(result.query)}</span>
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
                  {result.known.form !== result.query && <strong lang="ko">{result.known.form}</strong>}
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
              // The translation, with Listen on the right (as for the text above) when it's Korean.
              <div className="translate-line">
                <span className="translate-out grow">
                  <span lang={koreanOut ? "ko" : own.code} className="translate-text">
                    {koreanOut ? <KoreanText text={result.translation} /> : result.translation}
                  </span>
                  {koreanOut && <span className="small muted">{romanize(koreanOut)}</span>}
                </span>
                {koreanOut && <SpeakButton text={koreanOut} size={18} />}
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
    <button type="button" className="translate-open grow" title={t("Usage and Tenses")} onClick={() => store.openWord(word)}>
      <span className="translate-known grow">{children}</span>
      <Icon name="chevron" size={16} className="muted" />
    </button>
  );
}

/** A form's explanation over two lines: what it is ("Past of 바쁘다"), then the English in bold ("to be busy"). */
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
