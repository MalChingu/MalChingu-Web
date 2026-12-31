import { ContinueIn } from "../components/ContinueIn";
import { openConnectorSettings } from "./Profile";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { guideRequest } from "../core/guideRequest";
import type { GuideSessionRow, StudyGuideRow, Word } from "../core/models";
import { customToWord, guideDayWords } from "../core/wordBank";
import { addDays, dayString } from "../core/wordOfDay";
import { Icon } from "../components/Icon";
import { GuideNotes, GuideSection } from "../components/GuideNotes";
import { PracticeSections } from "../components/PracticeSections";
import { VoiceSummary } from "../components/VoiceSummary";
import { TranslateCard } from "../components/TranslateCard";
import { ActionMenu, Button, Card, ConfirmDialog, FloatingPanel, Page, RoundButton, SectionTitle, Segmented, Sheet, Stepper, Toggle, WordRow, useMediaQuery } from "../components/ui";
import { overviewPoints, unmarked } from "../core/guideOverview";
import { learnedCode, learnedHasForms, learnedHasReading } from "../core/learned";
import { useShown } from "../lib/language";
import { useStore } from "../lib/store";
import { maxGuideDays, planLimit } from "../core/plan";
import { upgradeToPro } from "../lib/upgrade";
import { LimitNote } from "../components/Plan";
import { formatDay, guideDate, guideDayNumber } from "./guideDates";
import { TaskList } from "./Today";
import { KoreanText, NamedText } from "../components/KoreanText";
import { pageZoom, placeOf } from "../lib/zoom";
import { NoteFab, NoteMenuProvider, NotesPanel, TRANSLATE_EVENT, tidyNote, unsavedNote, useNoteMenu, type NoteDraft } from "../components/NoteMenu";
import { keepNote, keptNote, useKeptNote } from "../lib/keptNote";
import { useSidebar } from "../lib/useSidebar";
import { useCompact, useNarrow } from "../lib/useZoom";
import { NEW_NOTE_EVENT, takePendingNewNote } from "../lib/newNote";
import { Notebook } from "./Notebook";
import { drillForm, drillName, taughtDrills, type Drill } from "../core/drills";
import { practisesForms } from "../core/rounds";
import type { Practice } from "./Flashcards";
import { msg, t, tn } from "../core/text";

export function Guides({ openGuideID, setOpenGuideID, practice }: {
  openGuideID: string | null; setOpenGuideID: (id: string | null) => void; practice: Practice;
}) {
  const store = useStore();
  const [creating, setCreating] = useState(false);
  const [notebook, setNotebook] = useState<"notes" | "translations" | null>(null);
  // The Notes panel: its list (this guide's notes inside a guide) or the note being written.
  // `tab` is the list's tab to open on, and `opened` counts openings, so Saved Translations opens it afresh on
  // Translations even while it's open.
  const [notesPanel, setNotesPanel] = useState<{ guideID: string | null; day: number | null; draft: NoteDraft | null;
    tab?: "notes" | "translations"; opened?: number } | null>(null);
  // Zoomed in on a laptop: Translate opens from its own button instead of the side column, one panel at a time. The
  // same on a phone or tablet, where the side column would be at the bottom of the page.
  const compact = useCompact();
  const floating = useFloatingTranslate();
  const [translatePanel, setTranslatePanel] = useState<{ initial?: string } | null>(null);
  /** Translate on the Study Guides page itself, which has no guide to save to. */
  const [translating, setTranslating] = useState(false);
  // One at a time. Only as the notes open: `notesPanel` also changes with every letter typed in a note.
  const showsNotes = !!notesPanel;
  useEffect(() => { if (showsNotes) { setTranslatePanel(null); setTranslating(false); } }, [showsNotes]);
  useEffect(() => { if (!floating) setTranslatePanel(null); }, [floating]);
  // Right-click → Translate with the panel closed: open it with that text (an open panel takes it itself).
  useEffect(() => {
    if (!floating || translatePanel) return;
    const receive = (e: Event) => { setNotesPanel(null); setTranslatePanel({ initial: (e as CustomEvent<string>).detail }); };
    window.addEventListener(TRANSLATE_EVENT, receive);
    return () => window.removeEventListener(TRANSLATE_EVENT, receive);
  }, [floating, translatePanel]);
  const guides = [...store.data.guides].sort((a, b) => b.created_at.localeCompare(a.created_at));
  const open = guides.find((g) => g.id === openGuideID);
  const noteCount = store.data.notes.length + store.data.savedTranslations.length;
  const blank: NoteDraft = { body: "", guide_id: null, day_number: null, section: null };
  // A note with unsaved text is kept as it's typed: closing the panel any way (a click outside, the Notes button, ✕ or
  // Esc) only tucks it away, and the Notes button then opens it again, also from another page or after a reload.
  const userID = store.session?.user.id;
  const typed = useKeptNote(userID);
  const kept = typed && unsavedNote(typed, store.data.notes) ? typed : null;
  const waiting = !!kept && !notesPanel?.draft;
  /** What Discard Unsaved Note? is asking about: the note to open instead, or null for ← (back to the list). */
  const [asking, setAsking] = useState<{ next: NoteDraft | null; fromList?: boolean } | null>(null);
  /** The Notes button: opens the note that's tucked away or else the list, or closes the panel when it's open. */
  const toggleNotes = (guideID: string | null, day: number | null) =>
    setNotesPanel((p) => (p && !waiting ? null : { ...(p ?? { guideID, day }), draft: kept }));
  /** Translate's Saved Translations: Translate closes and the Notes panel opens on Translations. */
  const openSavedTranslations = (guideID: string | null, day: number | null) => {
    setTranslatePanel(null);
    setNotesPanel((p) => ({ guideID, day, draft: null, tab: "translations", opened: (p?.opened ?? 0) + 1 }));
  };
  /** Shows a note in the panel. The list behind it (← and +) is for the guide and day `asked` for, or stays as it is when
   *  the note was opened from there. */
  const showNote = (draft: NoteDraft, asked: NoteDraft, fromList = false) => setNotesPanel((p) =>
    fromList && p ? { ...p, draft } : { guideID: asked.guide_id, day: asked.day_number, draft });
  /** A new note (Add Note Here, Alt+N or +) or one to edit. A new note being written in the panel keeps its text and takes
   *  the new place. Any other note with unsaved text is asked about before it makes way. */
  const openNote = (draft: NoteDraft, fromList = false) => {
    if (!kept) return showNote(draft, draft, fromList);
    if (draft.id && draft.id === kept.id) return showNote(kept, draft, fromList);
    if (notesPanel?.draft && !kept.id && !draft.id) {
      const moved = { ...kept, guide_id: draft.guide_id, day_number: draft.day_number, section: draft.section };
      keepNote(userID, moved);
      return showNote(moved, moved);
    }
    setAsking({ next: draft, fromList });
  };
  const addNote = (draft: NoteDraft) => openNote(draft);
  const writeNote = (draft: NoteDraft) => {
    setNotesPanel((p) => p && { ...p, draft });
    keepNote(userID, unsavedNote(draft, store.data.notes) ? draft : null);
  };
  /** ✓: back to the list, where it shows up (My Notes' modal closes). One that couldn't be saved is kept, not lost. */
  const saveNote = async (draft: NoteDraft, single: boolean) => {
    keepNote(userID, null);
    setNotesPanel((p) => (single || !p ? null : { ...p, draft: null }));
    // Its guide may have been deleted while the note was tucked away: it's saved without one.
    const note = tidyNote(store.data.guides.some((g) => g.id === draft.guide_id) ? draft : { ...draft, guide_id: null });
    if (!(await store.saveNote(note)) && !keptNote(userID)) keepNote(userID, draft);
  };
  const leaveNote = (single: boolean) => setNotesPanel((p) => (single || !p ? null : { ...p, draft: null }));
  // Alt+N: a new note. Inside a guide, GuideDetail starts it on the day you're reading; elsewhere it starts blank.
  const handlesNewNote = !open || !!notebook;
  useEffect(() => {
    if (!handlesNewNote) return;
    if (takePendingNewNote()) addNote(blank);
    const onNew = () => addNote(blank);
    window.addEventListener(NEW_NOTE_EVENT, onNew);
    return () => window.removeEventListener(NEW_NOTE_EVENT, onNew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handlesNewNote]);

  /** My Notes, from anywhere: an open notes panel closes, since My Notes lists the same notes. */
  const goNotebook = (tab: "notes" | "translations") => { setNotesPanel(null); setNotebook(tab); };
  const panel = (inNotebook: boolean) => (
    <>
      {notesPanel && (
        <NotesPanel key={notesPanel.opened ?? 0} startTab={notesPanel.tab} guideID={notesPanel.guideID} dayNumber={notesPanel.day} draft={notesPanel.draft}
          onWrite={writeNote} onOpenNote={(draft) => openNote(draft, true)} onSave={(draft) => void saveNote(draft, inNotebook)}
          onBack={() => (kept ? setAsking({ next: null }) : leaveNote(inNotebook))} onClose={() => setNotesPanel(null)}
          openAll={inNotebook ? undefined : () => goNotebook("notes")} single={inNotebook} />
      )}
      {/* On a page without the Notes button, it shows while a note is tucked away. */}
      {waiting && (inNotebook || !open) && <NoteFab waiting onClick={() => toggleNotes(null, null)} />}
      {asking && (
        <ConfirmDialog title={t("Discard Unsaved Note?")} message={t("What you wrote hasn't been saved.")} confirmLabel={t("Discard")} cancelLabel={t("Keep Editing")}
          onConfirm={() => {
            setAsking(null);
            keepNote(userID, null);
            if (asking.next) showNote(asking.next, asking.next, asking.fromList); else leaveNote(inNotebook);
          }}
          onCancel={() => { setAsking(null); if (asking.next && kept) showNote(kept, asking.next, asking.fromList); }} />
      )}
    </>
  );

  if (notebook) {
    return (
      <>
        <Notebook startTab={notebook} onBack={() => setNotebook(null)} addNote={addNote} />
        {panel(true)}
      </>
    );
  }
  if (open) {
    return (
      <>
        <GuideDetail guide={open} onBack={() => setOpenGuideID(null)} practice={practice} addNote={addNote}
          openNotes={(day) => toggleNotes(open.id, day)} noteWaiting={waiting} compact={compact}
          openSaved={(day) => openSavedTranslations(open.id, day)}
          openTranslate={() => { setNotesPanel(null); setTranslatePanel((p) => (p ? null : {})); }}
          translatePanel={translatePanel} closeTranslate={() => setTranslatePanel(null)} />
        {panel(false)}
      </>
    );
  }

  return (
    <Page title={t("Study Guides")} actions={<>
      {store.plan === "pro" && (
        <RoundButton icon="translate" tint="glass" label={t("Open Translate")} onClick={() => { setNotesPanel(null); setTranslating(!translating); }} size={38} />
      )}
      {guides.length > 0 && <RoundButton icon="plus" tint="glass" label={t("Create Guide")} onClick={() => setCreating(true)} size={38} />}
    </>}>
      <button type="button" className="glass card nav-row" onClick={() => goNotebook("notes")}>
        <Icon name="pencil" size={20} className="accent" />
        <span className="grow">{t("My Notes")}</span>
        <span className="muted">{noteCount}</span>
        <Icon name="chevron" size={16} className="muted" />
      </button>
      <GuideLimit />
      {guides.length === 0 && (
        <Card padding={22}>
          <div className="stack">
            <Icon name="bulb" size={32} className="accent" />
            <h2 className="card-title">{t("Turn Your Notes Into a Plan")}</h2>
            <p className="muted">{t("Give Claude or ChatGPT your tutor's notes, PDFs, screenshots or anything you found online, plus a timeframe. It builds a study guide, picking your study days from how you study each weekday, and saves it here with the vocabulary ready as flashcards.")}</p>
            <Button kind="prominent" icon="plus" full large onClick={() => setCreating(true)}>{t("Create Guide")}</Button>
          </div>
        </Card>
      )}
      {guides.length > 0 && <div className="guide-grid">{guides.map((guide) => {
        const tasks = store.data.tasks.filter((task) => task.guide_id === guide.id);
        const done = tasks.filter((task) => task.done).length;
        return (
          <button key={guide.id} type="button" className="glass card guide-card" onClick={() => setOpenGuideID(guide.id)}>
            <div className="row"><h2 className="card-title grow"><NamedText text={guide.title} /></h2><Icon name="chevron" size={16} className="muted" /></div>
            <div className="muted">{guideStatus(guide, store.data.sessions.filter((s) => s.guide_id === guide.id).map((s) => s.day_number))}</div>
            <progress value={done} max={Math.max(tasks.length, 1)} />
            <div className="small muted">{t("{done} of {total} tasks done", { done, total: tasks.length })}</div>
          </button>
        );
      })}</div>}
      {creating && <CreateGuide onClose={() => setCreating(false)} />}
      {translating && <TranslatePanel guideID={null} dayNumber={null} openSaved={() => openSavedTranslations(null, null)} onClose={() => setTranslating(false)} />}
      {panel(false)}
    </Page>
  );
}

/** Free accounts, once both of their 2 guides are used: that they've maxed out, with Upgrade to Pro. Before that, and
 *  for Pro accounts, nothing. */
function GuideLimit() {
  const store = useStore();
  const limit = planLimit(store.plan, store.data.guides.length);
  if (!limit.limited || limit.canCreate) return null;
  return <LimitNote label={limit.label ?? ""} message={limit.message ?? t("Free accounts hold 2 study guides at a time.")} full={!limit.canCreate} />;
}

function guideStatus(guide: StudyGuideRow, studyDays: number[]): string {
  const day = guideDayNumber(guide);
  // A day the guide has no session for is a rest day (the AI picks the study days in the timeframe).
  if (day) {
    const place = { day, total: guide.total_days };
    return studyDays.includes(day) ? t("Day {day} of {total}", place) : t("Rest Day · Day {day} of {total}", place);
  }
  if (guide.start_date > dayString()) {
    return tn(guide.total_days, "Starts {date} · {n} day", "Starts {date} · {n} days",
      { date: formatDay(guide.start_date, { month: "short", day: "numeric", year: "numeric" }) });
  }
  return tn(guide.total_days, "{n} day · finished", "{n} days · finished");
}

/** The day to open on: the study day nearest today (the later one on a tie, so a rest day opens the next study day):
 *  today if the guide is running, the first day if it hasn't started, the last if it's over. */
export function startingDay(guide: StudyGuideRow, days: number[]): number {
  const target = Math.round((new Date(dayString() + "T00:00:00").getTime() - new Date(guide.start_date + "T00:00:00").getTime()) / 86_400_000) + 1;
  return days.reduce((best, d) => (Math.abs(d - target) < Math.abs(best - target) || (Math.abs(d - target) === Math.abs(best - target) && d > best) ? d : best), days[0]);
}

/** Translate opened from a button: a sheet on a phone, a panel beside the page on anything wider. */
function TranslatePanel({ onClose, ...card }: { guideID: string | null; dayNumber: number | null; initial?: string; openSaved: () => void; onClose: () => void }) {
  const phone = useMediaQuery("(max-width: 899px)");
  const inside = <TranslateCard {...card} inPanel />;
  return phone ? <Sheet title={t("Translate")} onClose={onClose}>{inside}</Sheet>
    : <FloatingPanel title={t("Translate")} onClose={onClose} onOutside={onClose}>{inside}</FloatingPanel>;
}

/** Whether there's room for a guide's right sidebar (Translate and Days) beside its page. */
function useRoomBeside() {
  const narrow = useNarrow();
  return useMediaQuery("(min-width: 1140px)") && !narrow;
}
/** Whether Translate opens from its own button: where the right sidebar isn't beside the page, or is closed. */
function useFloatingTranslate() {
  const room = useRoomBeside(), [open] = useSidebar("guide");
  return !room || !open;
}

/** Where a round of flashcards was started from. */
let roundFrom: { guide: string; day: number } | null = null;

function GuideDetail({ guide, onBack, practice, addNote, openNotes, noteWaiting, openSaved, compact, openTranslate, translatePanel, closeTranslate }: {
  guide: StudyGuideRow; onBack: () => void; practice: Practice;
  addNote: (draft: NoteDraft) => void; openNotes: (day: number | null) => void;
  /** A note with unsaved text is tucked away: the Notes button has a dot and opens it. */
  noteWaiting: boolean;
  /** Translate's Saved Translations: the Notes panel on Translations. */
  openSaved: (day: number | null) => void;
  /** Zoomed in on a laptop: no side column; Translate is a button above Notes that opens a floating panel (as it is on
   *  a phone or tablet, where the side column has only the days). */
  compact: boolean; openTranslate: () => void; translatePanel: { initial?: string } | null; closeTranslate: () => void;
}) {
  const store = useStore();
  /** Translate is a button that opens a panel (a sheet on a phone) rather than a card in the side column. */
  const floating = useFloatingTranslate();
  const roomBeside = useRoomBeside(), [sideOpen, toggleSide] = useSidebar("guide");
  const days = guideSessions(store.data.sessions, guide).map((s) => s.day_number);
  // Back to Guide, after a round of flashcards: the day it was started from.
  const [selected, setSelected] = useState(() => (roundFrom?.guide === guide.id && days.includes(roundFrom.day) ? roundFrom.day : startingDay(guide, days)));
  useEffect(() => { roundFrom = null; }, []);
  const start: Practice = (words, mode) => { roundFrom = { guide: guide.id, day: selected }; practice(words, mode); };
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  /** The day that's open; null in a guide without any. */
  const day = days[Math.max(0, days.indexOf(selected))] ?? null;
  // Alt+N inside a guide: a new note for this guide and the day you're reading.
  const dayRef = useRef<number | null>(null);
  dayRef.current = day;
  useEffect(() => {
    const onNew = () => addNote({ body: "", guide_id: guide.id, day_number: dayRef.current, section: null });
    if (takePendingNewNote()) onNew();
    window.addEventListener(NEW_NOTE_EVENT, onNew);
    return () => window.removeEventListener(NEW_NOTE_EVENT, onNew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide.id]);

  return (
    <Page title={guide.title} back={{ label: t("Back to Study Guides"), onClick: onBack }} actions={<>
      <ActionMenu label={t("Guide Options")} actions={[
        { label: t("Edit Guide"), icon: "pencil", onSelect: () => setEditing(true) },
        { label: t("Delete Guide"), icon: "trash", destructive: true, onSelect: () => setConfirmingDelete(true) },
      ]} />
      {roomBeside && (
        <RoundButton icon={sideOpen ? "leave" : "enter"} tint="glass" label={sideOpen ? t("Hide Translate and Days") : t("Show Translate and Days")} onClick={toggleSide} size={40} />
      )}
    </>}>
      <NoteMenuProvider onAddNote={(section) => addNote({ body: "", guide_id: guide.id, day_number: day, section })}>
        <GuideDays guide={guide} selected={selected} select={setSelected} practice={start} alone={compact || (roomBeside && !sideOpen)}
          beside={!floating && <TranslateCard guideID={guide.id} dayNumber={day} openSaved={() => openSaved(day)} />} />
      </NoteMenuProvider>

      {floating && (
        <button type="button" className="fab fab-translate" aria-label={t("Open Translate")} title={t("Translate")} onClick={openTranslate}>
          <Icon name="translate" size={24} strokeWidth={2.2} />
        </button>
      )}
      {floating && translatePanel && (
        <TranslatePanel guideID={guide.id} dayNumber={day} initial={translatePanel.initial}
          openSaved={() => openSaved(day)} onClose={closeTranslate} />
      )}
      <NoteFab waiting={noteWaiting} onClick={() => openNotes(day)} />
      {confirmingDelete && (
        <ConfirmDialog title={t("Delete This Guide?")}
          message={t("Its days, tasks, notes, saved translations and the words it added are deleted on all your devices. Built-in words and words another guide uses stay.")}
          confirmLabel={t("Delete Guide")} onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => { setConfirmingDelete(false); store.deleteGuide(guide); onBack(); }} />
      )}
      {editing && <EditGuideSheet guide={guide} onClose={() => setEditing(false)} />}
    </Page>
  );
}

/** A guide's days, first to last. */
const guideSessions = (all: GuideSessionRow[], guide: StudyGuideRow) => all.filter((s) => s.guide_id === guide.id).sort((a, b) => a.day_number - b.day_number);

/** What's in a guide: its overview, the day that's open, and the list of days, with `beside` above it (Translate). The sample guide
 *  (SampleGuide.tsx) is just this. */
export function GuideDays({ guide, selected, select, practice, alone, beside, notesOpen }: {
  guide: StudyGuideRow; selected: number; select: (day: number) => void; practice: Practice; beside?: ReactNode;
  /** Without the list of days: the arrows go from one to the next. */
  alone?: boolean;
  /** Each day opens with its notes showing. */
  notesOpen?: boolean;
}) {
  const store = useStore();
  const today = guideDayNumber(guide);
  const sessions = guideSessions(store.data.sessions, guide);
  const dayNumbers = sessions.map((s) => s.day_number);
  const side = useWindowHighColumn();
  // Each day lists its words by spelling: built-in words and My Words, each spelling once.
  const mine = useMemo(() => store.myWords.map(customToWord), [store.myWords]);
  const language = useShown();
  const wordsByDay = useMemo(() => new Map(sessions.map((s) => [s.day_number, guideDayWords(s.vocabulary ?? [], mine)])),
    [sessions, mine, language]);
  const vocabulary = useMemo(() => guideDayWords(sessions.flatMap((s) => s.vocabulary ?? []), mine), [sessions, mine, language]);
  const tasks = store.data.tasks.filter((task) => task.guide_id === guide.id);
  // What the days up to the open one have taught, so its words can be practised in those forms too, at a level that practises them.
  const forms = practisesForms(store.level);
  const drills = useMemo(() => !forms ? [] : taughtDrills(sessions.filter((s) => s.day_number <= selected).map((s) => ({
    words: wordsByDay.get(s.day_number) ?? [], given: s.word_forms,
    texts: [`# ${s.title}`, s.grammar_notes ?? "", ...(s.practice ?? []).flatMap((p) => [p.title, p.instructions ?? "", ...p.items.map((item) => item.prompt)]),
      ...store.data.tasks.filter((task) => task.session_id === s.id).map((task) => task.text)],
  }))), [forms, sessions, selected, wordsByDay, store.data.tasks]);
  const done = tasks.filter((task) => task.done).length;
  const shuffled = (words: Word[]) => [...words].sort(() => Math.random() - 0.5);
  const index = Math.max(0, dayNumbers.indexOf(selected));
  const session = sessions[index];
  const points = overviewPoints(guide.overview);

  return (
    <div className={`guide-layout ${alone ? "alone" : ""}`}>
      <div className="guide-main">
        <Card>
          {/* Open until the guide's first day is over; after that the day itself comes first. */}
          {points.length > 0 && (
            <GuideSection icon="listBullet" title={t("Overview")} rule={false} startOpen={dayString() <= guide.start_date}>
              <ul className="points">{points.map((p, i) => <li key={i}><KoreanText text={p} /></li>)}</ul>
            </GuideSection>
          )}
          <progress value={done} max={Math.max(tasks.length, 1)} />
          <div className="row overview-row">
            <span className="small muted grow">{t("{done} of {total} tasks · {words} words", { done, total: tasks.length, words: vocabulary.length })}</span>
            {vocabulary.length > 0 && (
              <Button icon="cards" onClick={() => practice(shuffled(vocabulary), "meaning")}>{t("All Vocabulary Flashcards")}</Button>
            )}
          </div>
        </Card>

        {session && (
          <>
            <div className="day-switcher">
              <RoundButton icon="chevronLeft" tint="glass" label={t("Previous day")} size={40} disabled={index === 0}
                onClick={() => select(dayNumbers[index - 1])} />
              <div className="day-switcher-label">
                <strong>{t("Day {day} of {total}", { day: session.day_number, total: guide.total_days })}</strong>
                <span className="small muted">{formatDay(guideDate(guide, session.day_number))}</span>
              </div>
              <RoundButton icon="chevron" tint="glass" label={t("Next day")} size={40} disabled={index === sessions.length - 1}
                onClick={() => select(dayNumbers[index + 1])} />
            </div>
            <DayCard key={session.id} guide={guide} session={session} isToday={session.day_number === today}
              words={wordsByDay.get(session.day_number) ?? []} drills={drills} notesOpen={notesOpen}
              practice={(words, mode) => practice(shuffled(words), mode)} />
          </>
        )}
      </div>

      {/* The side column (Translate, then Days) stays beside the page while it scrolls, always the window's height:
          Translate at the top, and the list of days fills the rest and scrolls inside its card (see .guide-side). */}
      {!alone && <aside ref={side} className="guide-side">
      {beside}
      <nav className="glass card day-list" aria-label={t("Days")}>
        <div className="section-title">{t("Days")}</div>
        {sessions.map((s) => {
          const dayTasks = tasks.filter((task) => task.session_id === s.id);
          const finished = dayTasks.length > 0 && dayTasks.every((task) => task.done);
          // Green once every task is done; red for a day that has passed with tasks left.
          const missed = !finished && guideDate(guide, s.day_number) < dayString();
          const status = finished ? "done" : missed ? "missed" : "";
          return (
            <button key={s.id} type="button" className={`day-item ${status} ${s.day_number === selected ? "on" : ""}`}
              aria-current={s.day_number === selected ? "true" : undefined} onClick={() => select(s.day_number)}
              aria-label={dayLabel(s, finished, missed)}>
              <span className="day-number">{s.day_number}</span>
              <span className="day-item-text">
                <span className="day-item-title"><NamedText text={s.title} /></span>
                <span className="small muted">
                  {formatDay(guideDate(guide, s.day_number))}{s.day_number === today ? ` · ${t("Today")}` : ""}
                  {s.minutes ? ` · ${t("{n} min", { n: s.minutes })}` : ""}
                </span>
                {dayTag(s) && <span className={`day-tag ${s.day_type}`}>{dayTag(s)}</span>}
              </span>
            </button>
          );
        })}
      </nav>
      </aside>}
    </div>
  );
}

/** The guide's side column always ends 32px above the window's bottom: below the page's title it's shorter, and it
 *  grows as the page scrolls until it sticks 32px from the top (then it's the window's height less 64px). Set in page
 *  pixels (the window's divided by the Text Size zoom). Only on the wide layout, where the column is sticky. */
function useWindowHighColumn() {
  const ref = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let frame = 0;
    const fit = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      if (getComputedStyle(el).position !== "sticky") { el.style.height = ""; return; }
      const z = pageZoom();
      const top = Math.max(32, placeOf(el).top);
      el.style.height = `${Math.max(240, window.innerHeight / z - top - 32)}px`;
    };
    const later = () => { if (!frame) frame = requestAnimationFrame(fit); };
    fit();
    window.addEventListener("scroll", later, { passive: true });
    window.addEventListener("resize", later);
    return () => {
      window.removeEventListener("scroll", later);
      window.removeEventListener("resize", later);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);
  return (el: HTMLElement | null) => { ref.current = el; if (el) requestAnimationFrame(() => window.dispatchEvent(new Event("resize"))); };
}

/** Edit Guide: the title, the start date and whether the guide shows romanization. The start can be any day within a
 *  year either side of today; the guide keeps its length, and its days, tasks and notes move with it. */
function EditGuideSheet({ guide, onClose }: { guide: StudyGuideRow; onClose: () => void }) {
  const store = useStore();
  const [title, setTitle] = useState(guide.title);
  const [start, setStart] = useState(guide.start_date);
  const [romanization, setRomanization] = useState(guide.show_romanization ?? true);
  const today = dayString();
  const changed = title.trim() !== guide.title || start !== guide.start_date || romanization !== (guide.show_romanization ?? true);
  const save = () => { if (title.trim() && changed) { void store.editGuide(guide, { title, start, romanization }); onClose(); } };
  return (
    <Sheet title={t("Edit Guide")} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input className="text-input sheet-input" value={title} aria-label={t("Guide title")} autoFocus maxLength={300}
          onChange={(e) => setTitle(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
        <Card>
          <label className="form-row"><span>{t("Start|a date")}</span>
            <input type="date" value={start} min={addDays(today, -365)} max={addDays(today, 365)} aria-label={t("Start date")}
              onChange={(e) => e.target.value && setStart(e.target.value)} />
          </label>
        </Card>
        {learnedHasReading() && (
          <Card>
            <Toggle label={learnedCode() === "ko" ? t("Show Romanization") : learnedCode() === "ja" ? t("Show Readings") : t("Show Pinyin")} checked={romanization} onChange={setRomanization} />
          </Card>
        )}
        <Button type="submit" kind="prominent" full large disabled={!title.trim() || !changed}>{t("Save")}</Button>
        <Button full onClick={onClose}>{t("Cancel")}</Button>
      </form>
    </Sheet>
  );
}

const DAY_TAG: Partial<Record<string, string>> = { homework: msg("HOMEWORK"), lesson: msg("LESSON"), review: msg("REVIEW") };

/** A homework, lesson or review day's tag (none on study days). */
function dayTag(session: GuideSessionRow): string | null {
  const tag = DAY_TAG[session.day_type ?? ""];
  return tag ? t(tag) : null;
}

/** A day in the list of days, for screen readers. */
function dayLabel(session: GuideSessionRow, finished: boolean, missed: boolean): string {
  const day = { day: session.day_number, title: unmarked(session.title) };
  return finished ? t("Day {day}: {title}, done", day) : missed ? t("Day {day}: {title}, not finished", day) : t("Day {day}: {title}", day);
}

function DayCard({ guide, session, isToday, words, drills, practice, notesOpen }: {
  guide: StudyGuideRow; session: GuideSessionRow; isToday: boolean; words: Word[]; drills: Drill[]; practice: Practice; notesOpen?: boolean;
}) {
  const store = useStore();
  const menu = useNoteMenu();
  // Each form that some of the day's words have, with those words.
  const rounds = drills.map((drill) => ({ drill, asked: words.filter((w) => drillForm(w, drill)) }));
  return (
    <Card className="day-card">
      {/* The day's title, goals and tasks share one right-click menu: Add Note to Goals & Tasks. */}
      <div className="day-top" onContextMenu={menu ? (e) => menu.open(e, "tasks") : undefined}>
        <div className="row">
          <h2 className="card-title grow">
            <NamedText text={unmarked(session.title)} />
            {session.minutes ? <span className="day-minutes"> · {t("{n} min", { n: session.minutes })}</span> : null}
          </h2>
          {isToday && <span className="today-badge">{t("TODAY")}</span>}
          {dayTag(session) && <span className={`day-tag ${session.day_type}`}>{dayTag(session)}</span>}
        </div>
        {session.day_type === "lesson" && (
          <div className="lesson-card">
            <Icon name="people" size={20} className="accent" />
            <span className="grow">
              <strong>{guide.tutor ? t("Lesson with {tutor}", { tutor: guide.tutor }) : t("Lesson")}</strong>
              {session.minutes ? <span className="small muted"> · {t("{n} min", { n: session.minutes })}</span> : null}
            </span>
          </div>
        )}
        {session.goals.length > 0 && (
          <div className="goals-block">
            <span className="section-title">{t("Goals")}</span>
            <ul className="goals">{session.goals.map((g, i) => <li key={i}><KoreanText text={unmarked(g)} /></li>)}</ul>
          </div>
        )}
        <VoiceSummary session={session} guideTitle={guide.title} />
        <TaskList tasks={store.data.tasks.filter((task) => task.session_id === session.id)} />
      </div>
      {session.grammar_notes && <GuideNotes text={session.grammar_notes} newer={(session.notes_format ?? 0) >= 2} startOpen={notesOpen}
        romanization={guide.show_romanization ?? true} />}
      {(session.practice?.length ?? 0) > 0 && <PracticeSections session={session} romanization={guide.show_romanization ?? true} />}
      {words.length > 0 && (
        // The flashcards work without opening the list: the meaning, or a form of the verbs and adjectives.
        <GuideSection icon="cards" title={t("Vocabulary · {n}", { n: words.length })} section="vocabulary" below={
          <div className="flash-row">
            <span className="small muted">{t("Flashcards")}</span>
            <div className="flash-buttons">
              <Button compact kind="prominent" onClick={() => practice(words, "meaning")}>{t("Meaning")}</Button>
              {rounds.map(({ drill, asked }) => <Button key={drillName(drill)} compact kind="prominent" onClick={() => practice(asked, drill)}><NamedText text={drillName(drill)} /></Button>)}
            </div>
          </div>
        }>
          <div className="divided">
            {words.map((w) => <WordRow key={w.id} word={w} progress={store.progressFor(w.id)} onClick={() => store.openWord(w)} />)}
          </div>
        </GuideSection>
      )}
    </Card>
  );
}

const PRESETS = [{ label: msg("1 week"), days: 7 }, { label: msg("2 weeks"), days: 14 }, { label: msg("1 month"), days: 30 }, { label: msg("2 months"), days: 60 }];

/** Builds the one-sentence request for Claude, which writes the guide and saves it through the connector. */
function CreateGuide({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [days, setDays] = useState(7);
  const [minutes, setMinutes] = useState(30);
  const [start, setStart] = useState(dayString());
  const [focus, setFocus] = useState("");
  const [copied, setCopied] = useState(false);
  const request = guideRequest(days, minutes, start, focus.trim());
  // Free accounts: guides of up to a week. A longer length opens Upgrade to Pro from the control that asked for it.
  const longest = maxGuideDays(store.plan);
  const pickDays = (next: number, from: HTMLElement) => {
    if (longest !== null && next > longest) { upgradeToPro(from); return; }
    setDays(next);
  };
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

  return (
    <Sheet title={t("Create Guide")} onClose={onClose}>
      {!store.data.hasConnectorToken && (
        <Card>
          <div className="connect-first">
            <strong><Icon name="link" size={16} /> {t("Connect AI First")}</strong>
            <p className="muted small">{t("Guides are written by Claude or ChatGPT and saved to Korimal through a connector.")}</p>
            <Button compact onClick={() => {
              onClose();
              openConnectorSettings();
            }}>{t("Set Up")}</Button>
          </div>
        </Card>
      )}
      <Card>
        <SectionTitle>{t("Timeframe")}</SectionTitle>
        <Segmented label={t("Length")} value={String(days)} onChange={(v, from) => pickDays(Number(v), from)}
          options={PRESETS.map((p) => ({ value: String(p.days), label: t(p.label) }))} />
        <div className="form-row"><span>{tn(days, "{n} day", "{n} days")}</span>
          <Stepper minusLabel={t("Fewer days")} plusLabel={t("More days")} minusDisabled={days <= 1} plusDisabled={days >= 180}
            onMinus={() => setDays(clamp(days - 1, 1, 180))} onPlus={(from) => pickDays(clamp(days + 1, 1, 180), from)} />
        </div>
        <label className="form-row"><span>{t("Start|a date")}</span>
          <input type="date" value={start} min={dayString()} max={addDays(dayString(), 365)} onChange={(e) => e.target.value && setStart(e.target.value)} />
        </label>
        <div className="form-row"><span>{t("{n} minutes a day", { n: minutes })}</span>
          <Stepper minusLabel={t("Fewer minutes")} plusLabel={t("More minutes")} minusDisabled={minutes <= 10} plusDisabled={minutes >= 180}
            onMinus={() => setMinutes(clamp(minutes - 5, 10, 180))} onPlus={() => setMinutes(clamp(minutes + 5, 10, 180))} />
        </div>
      </Card>
      <Card>
        <SectionTitle>{t("Focus")}</SectionTitle>
        <textarea className="text-input text-area" rows={3} value={focus} aria-label={t("Focus")}
          placeholder={learnedHasForms() ? t("Optional, e.g. past tense, travel phrases") : t("Optional, e.g. numbers, travel phrases")} onChange={(e) => setFocus(e.target.value)} />
      </Card>
      <Card>
        <SectionTitle>{t("Request")}</SectionTitle>
        <p>{request}</p>
        <ContinueIn request={request} copied={copied} onCopied={() => setCopied(true)} />
        <p className="small muted">{t("Continue in Claude or ChatGPT, or paste it into a chat yourself. Attach your PDFs, screenshots or notes if you have any, then send. Claude sets the level from your stats. When it says the guide is saved, come back here.")}</p>
      </Card>
    </Sheet>
  );
}
