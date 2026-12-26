import { useMemo, useState } from "react";
import { Icon } from "../components/Icon";
import { KoreanText } from "../components/KoreanText";
import { noteTags, type NoteDraft } from "../components/NoteMenu";
import { NoteText } from "../components/GuideNotes";
import { Card, ConfirmDialog, Page, Segmented, SpeakButton, copyText, languageOfReading, useSwipe } from "../components/ui";
import { learnedCode } from "../core/learned";
import { readAs } from "../core/romanizer";
import { useStore } from "../lib/store";
import { t, textLocale } from "../core/text";

type Tab = "notes" | "translations";
type When = "all" | "week" | "today";

const formatWhen = (iso: string) =>
  new Date(iso).toLocaleDateString(textLocale(), { month: "short", day: "numeric", year: "numeric" });

function within(iso: string, when: When): boolean {
  if (when === "all") return true;
  const date = new Date(iso);
  const now = new Date();
  if (when === "today") return date.toDateString() === now.toDateString();
  return now.getTime() - date.getTime() < 7 * 24 * 3600 * 1000;
}

/** My Notes: the learner's own notes and the translations they saved, filtered by guide, day and date. */
export function Notebook({ startTab = "notes", onBack, addNote }: {
  startTab?: Tab; onBack: () => void; addNote: (draft: NoteDraft) => void;
}) {
  const store = useStore();
  const [tab, setTab] = useState<Tab>(startTab);
  const [guide, setGuide] = useState("all");   // "all", "none" or a guide id
  const [day, setDay] = useState("all");
  const [when, setWhen] = useState<When>("all");
  const [deleting, setDeleting] = useState<{ kind: Tab; id: string } | null>(null);

  const titles = useMemo(() => new Map(store.data.guides.map((g) => [g.id, g.title])), [store.data.guides]);
  const guides = [...store.data.guides].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const days = guide === "all" || guide === "none" ? []
    : store.data.sessions.filter((s) => s.guide_id === guide).map((s) => s.day_number).sort((a, b) => a - b);

  const matches = (row: { guide_id: string | null; day_number: number | null; created_at: string }) =>
    (guide === "all" || (guide === "none" ? row.guide_id === null : row.guide_id === guide))
    && (day === "all" || row.day_number === Number(day))
    && within(row.created_at, when);

  const notes = store.data.notes.filter((n) => matches(n)).sort((a, b) => b.created_at.localeCompare(a.created_at));
  const saved = store.data.savedTranslations.filter((row) => matches(row))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const swipe = useSwipe(() => setTab("notes"), () => setTab("translations"));
  return (
    <Page title={t("My Notes")} back={{ label: t("Back to Study Guides"), onClick: onBack }}>
      <Segmented label={t("Show")} value={tab} onChange={setTab}
        options={[{ value: "notes", label: t("Notes|yours") }, { value: "translations", label: t("Translations") }]} />
      {/* On a phone, a sideways swipe switches between Notes and Translations. */}
      <div className="swipe-area" {...swipe}>
      <Card>
        <div className="pick-rows">
          <label className="form-row"><span>{t("Guide")}</span>
            <select value={guide} onChange={(e) => { setGuide(e.target.value); setDay("all"); }}>
              <option value="all">{t("All Guides")}</option>
              {guides.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
              <option value="none">{t("No Guide")}</option>
            </select>
          </label>
          {days.length > 0 && (
            <label className="form-row"><span>{t("Day")}</span>
              <select value={day} onChange={(e) => setDay(e.target.value)}>
                <option value="all">{t("All Days")}</option>
                {days.map((d) => <option key={d} value={d}>{t("Day {day}", { day: d })}</option>)}
              </select>
            </label>
          )}
          <Segmented label={t("When")} value={when} onChange={setWhen}
            options={[{ value: "all", label: t("All") }, { value: "week", label: t("This Week") }, { value: "today", label: t("Today") }]} />
        </div>
      </Card>

      {tab === "notes" && (notes.length === 0 ? (
        <Card><p className="muted center">{when === "today" ? t("No notes today") : when === "week" ? t("No notes this week") : t("No notes yet")}</p></Card>
      ) : notes.map((n) => (
        <Card key={n.id} className="notebook-item">
          <div className="note-body"><NoteText text={n.body} /></div>
          <div className="row notebook-foot">
            <span className="small muted grow">
              {[noteTags(n.guide_id ? titles.get(n.guide_id) ?? t("Deleted guide") : null, n.day_number, n.section), formatWhen(n.created_at)]
                .filter(Boolean).join(" · ")}
            </span>
            <span className="notebook-actions">
            <button type="button" className="icon-button" aria-label={t("Copy Note")} title={t("Copy")} onClick={() => copyText(n.body)}><Icon name="copy" size={18} /></button>
            <button type="button" className="icon-button" aria-label={t("Edit Note")} title={t("Edit")}
              onClick={() => addNote({ id: n.id, body: n.body, guide_id: n.guide_id, day_number: n.day_number, section: n.section })}>
              <Icon name="pencil" size={18} />
            </button>
            <button type="button" className="icon-button danger" aria-label={t("Delete Note")} title={t("Delete")} onClick={() => setDeleting({ kind: "notes", id: n.id })}>
              <Icon name="trash" size={18} />
            </button>
            </span>
          </div>
        </Card>
      )))}

      {tab === "translations" && (saved.length === 0 ? (
        <Card><p className="muted center">{when === "today" ? t("No translations today") : when === "week" ? t("No translations this week") : t("No translations yet")}</p></Card>
      ) : saved.map((pair) => {
        const korean = pair.source_lang === "ko" ? pair.source : pair.translation, reading = readAs(korean, pair.reading);
        return (
          <Card key={pair.id} className="notebook-item">
            <div className="saved-pair">
              <span lang={pair.source_lang === "ko" ? learnedCode() : pair.language ?? "en"} className="saved-source"><KoreanText text={pair.source} /></span>
              <span lang={pair.source_lang === "ko" ? pair.language ?? "en" : learnedCode()} className="saved-translation"><KoreanText text={pair.translation} /></span>
              {reading && <span className="small muted" lang={languageOfReading(learnedCode())}>{reading}</span>}
            </div>
            <div className="row notebook-foot">
              <span className="small muted grow">
                {[noteTags(pair.guide_id ? titles.get(pair.guide_id) ?? t("Deleted guide") : null, pair.day_number, null), formatWhen(pair.created_at)]
                  .filter(Boolean).join(" · ")}
              </span>
              <span className="notebook-actions">
              <SpeakButton text={korean} size={18} />
              <button type="button" className="icon-button" aria-label={t("Copy Translation")} title={t("Copy")}
                onClick={() => copyText(`${pair.source}\n${pair.translation}`)}><Icon name="copy" size={18} /></button>
              <button type="button" className="icon-button danger" aria-label={t("Delete Translation")} title={t("Delete")}
                onClick={() => setDeleting({ kind: "translations", id: pair.id })}><Icon name="trash" size={18} /></button>
              </span>
            </div>
          </Card>
        );
      }))}

      </div>
      {deleting && (
        <ConfirmDialog title={deleting.kind === "notes" ? t("Delete This Note?") : t("Delete This Translation?")}
          message={t("It's removed on all your devices.")} confirmLabel={t("Delete")}
          onCancel={() => setDeleting(null)}
          onConfirm={() => {
            if (deleting.kind === "notes") void store.deleteNote(deleting.id);
            else void store.deleteTranslation(deleting.id);
            setDeleting(null);
          }} />
      )}
    </Page>
  );
}
