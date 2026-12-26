import { createContext, useContext, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { NoteSection, UserNoteRow } from "../core/models";
import { useStore } from "../lib/store";
import { pageZoom } from "../lib/zoom";
import { Icon } from "./Icon";
import { KoreanText } from "./KoreanText";
import { NotePreview } from "./GuideNotes";
import { NoteEditor } from "./NoteEditor";
import { Card, ConfirmDialog, FloatingPanel, RoundButton, SectionTitle, Segmented, Sheet, SpeakButton, copyText, languageOfReading, useSwipe, useWide } from "./ui";
import { learnedCode } from "../core/learned";
import { readAs } from "../core/romanizer";
import { savedText } from "../core/noteFormat";
import { msg, t, textLocale } from "../core/text";

export const SECTION_LABEL: Record<NoteSection, string> = {
  notes: msg("Notes"), practice: msg("Practice"), vocabulary: msg("Vocabulary"), tasks: msg("Goals & Tasks"),
};

/** What a new or edited note says and where it belongs. */
export interface NoteDraft {
  id?: string;
  body: string;
  guide_id: string | null;
  day_number: number | null;
  section: NoteSection | null;
}

// ---------------------------------------------------------------- Translate card hand-off

export const TRANSLATE_EVENT = "malchingu:translate";
/** Puts text into the Translate card (it translates it and scrolls into view). */
export function sendToTranslate(text: string) {
  window.dispatchEvent(new CustomEvent<string>(TRANSLATE_EVENT, { detail: text }));
}

// ---------------------------------------------------------------- right-click menu

interface NoteMenuControls { open: (e: MouseEvent, section: NoteSection) => void }
const NoteMenuContext = createContext<NoteMenuControls | null>(null);
export const useNoteMenu = () => useContext(NoteMenuContext);

type Menu = { x: number; y: number; section: NoteSection; selection: string };

/** What Copy and Translate act on: the selected text, or the whole of an answer to tap (`data-menu-text`: a chip, row or
 *  tile), as text inside a button can't be selected. */
function menuText(target: Element): string {
  const selection = window.getSelection();
  const chip = target.closest<HTMLElement>("[data-menu-text]");
  if (chip && !selection?.containsNode(chip)) return chip.dataset.menuText ?? "";
  return selection?.toString().trim() ?? "";
}

/** Right-click inside a guide day's section: Add Note Here, and Copy or Translate what's selected (or the answer
 *  under the pointer). Shift + right-click keeps the browser's own menu, and so does a text box, for Paste and spelling. */
export function NoteMenuProvider({ onAddNote, children }: { onAddNote: (section: NoteSection) => void; children: ReactNode }) {
  const [menu, setMenu] = useState<Menu | null>(null);
  const add = useRef(onAddNote);
  add.current = onAddNote;
  const controls = useMemo<NoteMenuControls>(() => ({
    open: (e, section) => {
      const target = e.target as Element;
      if (e.shiftKey || target.closest("textarea, input")) return;
      e.preventDefault();
      // Screen positions are in zoomed pixels; the menu is placed in page pixels.
      const z = pageZoom();
      setMenu({ x: e.clientX / z, y: e.clientY / z, section, selection: menuText(target) });
    },
  }), []);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    const outside = (e: PointerEvent) => { if (!(e.target as Element | null)?.closest(".note-menu")) close(); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [menu]);
  const z = pageZoom();
  return (
    <NoteMenuContext.Provider value={controls}>
      {children}
      {menu && createPortal(
        <div className="note-menu" role="menu" aria-label={t("Section")}
          style={{ left: Math.min(menu.x, window.innerWidth / z - 230), top: Math.min(menu.y, window.innerHeight / z - 170) }}>
          <button type="button" role="menuitem" autoFocus onClick={() => { setMenu(null); add.current(menu.section); }}>
            <Icon name="pencil" size={16} /> {t("Add Note to {section}", { section: t(SECTION_LABEL[menu.section]) })}
          </button>
          <button type="button" role="menuitem" disabled={!menu.selection} onClick={() => { void copyText(menu.selection); setMenu(null); }}>
            <Icon name="copy" size={16} /> {t("Copy")}
          </button>
          <button type="button" role="menuitem" disabled={!menu.selection} onClick={() => { sendToTranslate(menu.selection); setMenu(null); }}>
            <Icon name="translate" size={16} /> {t("Translate")}
          </button>
          <span className="note-menu-hint">{t("Shift + right-click for the browser's menu")}</span>
        </div>,
        document.body,
      )}
    </NoteMenuContext.Provider>
  );
}

// ---------------------------------------------------------------- floating Notes button

/** The new-note shortcut as this keyboard shows it. */
const NEW_NOTE_KEYS = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌥N" : "Alt+N";

/** The round button at the bottom right of a guide: it opens your notes and closes them again. While a note with unsaved
 *  text is tucked away (`waiting`) it has a red dot, shows on the Guides page and My Notes too, and opens that note. */
export function NoteFab({ onClick, waiting = false }: { onClick: () => void; waiting?: boolean }) {
  const label = waiting ? t("Open Unsaved Note") : t("Open Notes");
  return (
    <button type="button" className="fab" aria-label={label} title={waiting ? label : t("Open Notes ({keys} for a new note)", { keys: NEW_NOTE_KEYS })} onClick={onClick}>
      <Icon name="notes" size={24} strokeWidth={2.2} />
      {waiting && <span className="fab-dot" />}
    </button>
  );
}

// ---------------------------------------------------------------- Notes panel

const formatWhen = (iso: string) => new Date(iso).toLocaleDateString(textLocale(), { month: "short", day: "numeric" });

/** What a note being written says, keeping its guide, day and section only where they apply. */
export const tidyNote = (draft: NoteDraft): NoteDraft => ({
  ...draft, body: savedText(draft.body),
  day_number: draft.guide_id ? draft.day_number : null,
  section: draft.guide_id && draft.day_number ? draft.section : null,
});

/** Whether a note being written has something to save: a new one once it says something, an edited one once something in
 *  it has changed. Such a note is kept when the panel closes (see lib/keptNote). */
export function unsavedNote(draft: NoteDraft, notes: UserNoteRow[]): boolean {
  const note = tidyNote(draft);
  if (!note.body) return false;
  const saved = draft.id ? notes.find((n) => n.id === draft.id) : undefined;
  return !saved || note.body !== savedText(saved.body) || note.guide_id !== saved.guide_id || note.day_number !== saved.day_number
    || note.section !== saved.section;
}

/** The Notes panel from the Notes button: your notes and saved translations (this guide's inside a guide, otherwise
 *  all of them), newest first, on two tabs (swipe between them on a phone), with + in the header for a new note. A note opens in the same panel, with ← back to the list; ✓ or Ctrl/⌘ + Enter saves it.
 *  On a desktop it floats above the button so the guide stays readable and scrollable, and a note's top edge drags to
 *  make it taller; on a phone it's a sheet. Closing it any way tucks a note with unsaved text away.
 *  `draft` is the note being written (null for the list). */
export function NotesPanel({ guideID, dayNumber, draft, onWrite, onOpenNote, onBack, onSave, onClose, openAll, single, startTab = "notes" }: {
  guideID: string | null; dayNumber: number | null; draft: NoteDraft | null;
  /** The note being written changed. */
  onWrite: (draft: NoteDraft) => void;
  /** + or a note in the list: opens it. */
  onOpenNote: (draft: NoteDraft) => void;
  /** ← (or Discard, in the modal): leaves the note without saving it, after asking if it has unsaved text. */
  onBack: () => void;
  onSave: (draft: NoteDraft) => void; onClose: () => void; openAll?: () => void;
  /** The tab to open on: Translations from Translate's Saved Translations. */
  startTab?: "notes" | "translations";
  /** Opened from My Notes for one note: a modal with no ← (My Notes already lists them), closed by a click outside
   *  or Esc, and closed once saved. */
  single?: boolean;
}) {
  const store = useStore();
  const wide = useWide();
  const Frame = wide && !single ? FloatingPanel : Sheet;
  const titles = new Map(store.data.guides.map((g) => [g.id, g.title]));
  const notes = store.data.notes.filter((n) => (!guideID || n.guide_id === guideID))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const translations = store.data.savedTranslations.filter((pair) => (!guideID || pair.guide_id === guideID))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const [tab, setTab] = useState<"notes" | "translations">(startTab);
  /** The note or translation waiting for Delete to be confirmed. */
  const [deleting, setDeleting] = useState<{ kind: "note" | "translation"; id: string } | null>(null);
  const swipe = useSwipe(() => setTab("notes"), () => setTab("translations"));

  if (draft) {
    const canSave = unsavedNote(draft, store.data.notes);
    const save = () => { if (canSave) onSave(draft); };
    return (
      <Frame title={draft.id ? t("Edit Note") : t("New Note")} onClose={onClose} onOutside={onClose} stretch=".note-rich"
        leading={single ? undefined : <RoundButton icon="chevronLeft" tint="glass" label={t("Back to Notes")} onClick={onBack} size={36} />}
        trailing={<RoundButton icon="check" tint="green" label={t("Save Note")} onClick={save} disabled={!canSave} size={36} />}>
        <NoteFields draft={draft} onChange={onWrite} onSave={save} />
        {single && canSave && (
          <button type="button" className="link small center bad" onClick={onBack}>{draft.id ? t("Discard Changes") : t("Discard Note")}</button>
        )}
      </Frame>
    );
  }
  // On My Notes the page itself is the list: the modal is only ever one note, never a second list.
  if (single) return null;
  const addNote = () => onOpenNote({ body: "", guide_id: guideID, day_number: guideID ? dayNumber : null, section: null });
  const tag = (guide: string | null, day: number | null, section: NoteSection | null, created: string) =>
    [noteTags(guideID ? null : guide ? titles.get(guide) ?? t("Deleted guide") : null, day, section), formatWhen(created)].filter(Boolean).join(" · ");
  return (
    <Frame title={t("Notes|yours")} onClose={onClose} onOutside={onClose} trailing={tab === "notes"
      ? <RoundButton icon="plus" tint="accent" label={t("Add Note")} onClick={addNote} size={36} /> : undefined}>
      <Segmented label={t("Show")} value={tab} onChange={setTab}
        options={[{ value: "notes", label: t("Notes|yours") }, { value: "translations", label: t("Translations") }]} />
      {/* On a phone, a sideways swipe switches between Notes and Translations. */}
      <div className="swipe-area" {...swipe}>
        {tab === "notes" && (notes.length === 0 ? (
          <p className="muted center small">{t("No notes yet")}</p>
        ) : (
          <div className="notes-list">
            {notes.map((n) => (
              <div key={n.id} className="glass card note-item note-row">
                <button type="button" className="note-open" aria-label={t("Edit note: {text}", { text: n.body.slice(0, 60) })}
                  onClick={() => onOpenNote({ id: n.id, body: n.body, guide_id: n.guide_id, day_number: n.day_number, section: n.section })}>
                  <span className="note-body note-clamp"><NotePreview text={n.body} /></span>
                  <span className="small muted">{tag(n.guide_id, n.day_number, n.section, n.created_at)}</span>
                </button>
                <button type="button" className="icon-button bad" aria-label={t("Delete note")} title={t("Delete Note")}
                  onClick={() => setDeleting({ kind: "note", id: n.id })}>
                  <Icon name="trash" size={18} />
                </button>
              </div>
            ))}
          </div>
        ))}
        {tab === "translations" && (translations.length === 0 ? (
          <p className="muted center small">{t("No translations yet")}</p>
        ) : (
          <div className="notes-list">
            {translations.map((pair) => {
              const korean = pair.source_lang === "ko" ? pair.source : pair.translation, reading = readAs(korean, pair.reading);
              return (
                <div key={pair.id} className="glass card note-item">
                  <div className="translate-line">
                    <span className="saved-pair grow">
                      <span lang={pair.source_lang === "ko" ? learnedCode() : pair.language ?? "en"} className="saved-source"><KoreanText text={pair.source} /></span>
                      <span lang={pair.source_lang === "ko" ? pair.language ?? "en" : learnedCode()} className="saved-translation"><KoreanText text={pair.translation} /></span>
                      {reading && <span className="small muted" lang={languageOfReading(learnedCode())}>{reading}</span>}
                    </span>
                    <span className="item-tools">
                      <button type="button" className="icon-button bad" aria-label={t("Delete translation")} title={t("Delete Translation")}
                        onClick={() => setDeleting({ kind: "translation", id: pair.id })}>
                        <Icon name="trash" size={18} />
                      </button>
                      <SpeakButton text={korean} size={18} />
                    </span>
                  </div>
                  <span className="small muted">{tag(pair.guide_id, pair.day_number, null, pair.created_at)}</span>
                </div>
              );
            })}
          </div>
        ))}
      </div>
      {openAll && <button type="button" className="link small center" onClick={openAll}>{t("All Notes and Translations")}</button>}
      {deleting && (
        <ConfirmDialog title={deleting.kind === "note" ? t("Delete Note?") : t("Delete Translation?")}
          message={deleting.kind === "note" ? t("The note is deleted on every device.") : t("The saved translation is deleted on every device.")}
          confirmLabel={t("Delete")} onCancel={() => setDeleting(null)}
          onConfirm={() => {
            const gone = deleting;
            setDeleting(null);
            void (gone.kind === "note" ? store.deleteNote(gone.id) : store.deleteTranslation(gone.id));
          }} />
      )}
    </Frame>
  );
}

/** The note's text, and where it belongs: a guide, a day and a section (all optional). */
function NoteFields({ draft, onChange, onSave }: { draft: NoteDraft; onChange: (draft: NoteDraft) => void; onSave: () => void }) {
  const store = useStore();
  const guides = [...store.data.guides]
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const days = store.data.sessions.filter((s) => s.guide_id === draft.guide_id).map((s) => s.day_number).sort((a, b) => a - b);
  return (
    <>
      <Card>
        <NoteEditor value={draft.body} onChange={(body) => onChange({ ...draft, body })} onSave={onSave} />
      </Card>
      <Card>
        <SectionTitle>{t("Where It Belongs")}</SectionTitle>
        <div className="pick-rows">
          <label className="form-row"><span>{t("Guide")}</span>
            <select value={draft.guide_id ?? ""} onChange={(e) => onChange({ ...draft, guide_id: e.target.value || null, day_number: null, section: null })}>
              <option value="">{t("None")}</option>
              {guides.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
            </select>
          </label>
          {draft.guide_id && (
            <label className="form-row"><span>{t("Day")}</span>
              <select value={draft.day_number ?? ""}
                onChange={(e) => onChange({ ...draft, day_number: e.target.value ? Number(e.target.value) : null, section: e.target.value ? draft.section : null })}>
                <option value="">{t("Whole Guide")}</option>
                {days.map((d) => <option key={d} value={d}>{t("Day {day}", { day: d })}</option>)}
              </select>
            </label>
          )}
          {draft.guide_id && draft.day_number && (
            <label className="form-row"><span>{t("Section")}</span>
              <select value={draft.section ?? ""} onChange={(e) => onChange({ ...draft, section: (e.target.value || null) as NoteSection | null })}>
                <option value="">{t("Whole Day")}</option>
                {(Object.keys(SECTION_LABEL) as NoteSection[]).map((s) => <option key={s} value={s}>{t(SECTION_LABEL[s])}</option>)}
              </select>
            </label>
          )}
        </div>
      </Card>
    </>
  );
}

export function noteTags(guideTitle: string | null, day: number | null, section: NoteSection | null): string {
  return [guideTitle, day ? t("Day {day}", { day }) : null, section ? t(SECTION_LABEL[section]) : null].filter(Boolean).join(" · ");
}

