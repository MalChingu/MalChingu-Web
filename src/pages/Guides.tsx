import { ContinueIn } from "../components/ContinueIn";
import { openConnectorSettings } from "./Profile";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { overviewPoints } from "../core/guideOverview";
import { useStore } from "../lib/store";
import { maxGuideDays, planLimit } from "../core/plan";
import { upgradeToPro } from "../lib/upgrade";
import { LimitNote } from "../components/Plan";
import { formatDay, guideDate, guideDayNumber } from "./guideDates";
import { TaskList } from "./Today";
import { KoreanText } from "../components/KoreanText";
import { pageZoom } from "../lib/zoom";
import { NoteFab, NoteMenuProvider, NotesPanel, TRANSLATE_EVENT, tidyNote, unsavedNote, useNoteMenu, type NoteDraft } from "../components/NoteMenu";
import { keepNote, keptNote, useKeptNote } from "../lib/keptNote";
import { useCompact } from "../lib/zoom";
import { NEW_NOTE_EVENT, takePendingNewNote } from "../lib/newNote";
import { Notebook } from "./Notebook";
import type { Practice } from "./Flashcards";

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
  const floating = useFloatingTranslate(compact);
  const [translatePanel, setTranslatePanel] = useState<{ initial?: string } | null>(null);
  useEffect(() => { if (notesPanel) setTranslatePanel(null); }, [notesPanel]);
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
        <ConfirmDialog title="Discard Unsaved Note?" message="What you wrote hasn't been saved." confirmLabel="Discard" cancelLabel="Keep Editing"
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
    <Page title="Study Guides" actions={guides.length > 0
      ? <RoundButton icon="plus" tint="glass" label="Create Guide" onClick={() => setCreating(true)} size={38} /> : undefined}>
      <button type="button" className="glass card nav-row" onClick={() => goNotebook("notes")}>
        <Icon name="pencil" size={20} className="accent" />
        <span className="grow">My Notes</span>
        <span className="muted">{noteCount}</span>
        <Icon name="chevron" size={16} className="muted" />
      </button>
      <GuideLimit />
      {guides.length === 0 && (
        <Card padding={22}>
          <div className="stack">
            <Icon name="bulb" size={32} className="accent" />
            <h3>Turn Your Notes Into a Plan</h3>
            <p className="muted">Give Claude or ChatGPT your tutor's notes, PDFs, screenshots or anything you found online, plus a timeframe. It builds a study guide, picking your study days from how you study each weekday, and saves it here with the vocabulary ready as flashcards.</p>
            <Button kind="prominent" icon="plus" full large onClick={() => setCreating(true)}>Create Guide</Button>
          </div>
        </Card>
      )}
      {guides.length > 0 && <div className="guide-grid">{guides.map((guide) => {
        const tasks = store.data.tasks.filter((t) => t.guide_id === guide.id);
        const done = tasks.filter((t) => t.done).length;
        return (
          <button key={guide.id} type="button" className="glass card guide-card" onClick={() => setOpenGuideID(guide.id)}>
            <div className="row"><h3 className="grow">{guide.title}</h3><Icon name="chevron" size={16} className="muted" /></div>
            <div className="muted">{guideStatus(guide, store.data.sessions.filter((s) => s.guide_id === guide.id).map((s) => s.day_number))}</div>
            <progress value={done} max={Math.max(tasks.length, 1)} />
            <div className="small muted">{done} of {tasks.length} tasks done</div>
          </button>
        );
      })}</div>}
      {creating && <CreateGuide onClose={() => setCreating(false)} />}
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
  return <LimitNote label={limit.label ?? ""} message={limit.message ?? "Free accounts hold 2 study guides at a time."} full={!limit.canCreate} />;
}

function guideStatus(guide: StudyGuideRow, studyDays: number[]): string {
  const day = guideDayNumber(guide);
  // A day the guide has no session for is a rest day (the AI picks the study days in the timeframe).
  if (day) return `${studyDays.includes(day) ? "" : "Rest Day · "}Day ${day} of ${guide.total_days}`;
  if (guide.start_date > dayString()) return `Starts ${formatDay(guide.start_date, { month: "short", day: "numeric", year: "numeric" })} · ${guide.total_days} days`;
  return `${guide.total_days} days · finished`;
}

/** The day to open on: the study day nearest today (the later one on a tie, so a rest day opens the next study day):
 *  today if the guide is running, the first day if it hasn't started, the last if it's over. */
function startingDay(guide: StudyGuideRow, days: number[]): number {
  const target = Math.round((new Date(dayString() + "T00:00:00").getTime() - new Date(guide.start_date + "T00:00:00").getTime()) / 86_400_000) + 1;
  return days.reduce((best, d) => (Math.abs(d - target) < Math.abs(best - target) || (Math.abs(d - target) === Math.abs(best - target) && d > best) ? d : best), days[0]);
}

/** Whether Translate opens from its own button (zoomed in, or where the side column isn't beside the page). */
function useFloatingTranslate(compact: boolean) {
  return useMediaQuery("(max-width: 1179px)") || compact;
}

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
  const floating = useFloatingTranslate(compact);
  const phone = useMediaQuery("(max-width: 899px)");
  const today = guideDayNumber(guide);
  const sessions = store.data.sessions.filter((s) => s.guide_id === guide.id).sort((a, b) => a.day_number - b.day_number);
  const dayNumbers = sessions.map((s) => s.day_number);
  const [selected, setSelected] = useState(() => startingDay(guide, dayNumbers));
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const side = useWindowHighColumn();
  // Alt+N inside a guide: a new note for this guide and the day you're reading.
  const dayRef = useRef<number | null>(null);
  useEffect(() => {
    const onNew = () => addNote({ body: "", guide_id: guide.id, day_number: dayRef.current, section: null });
    if (takePendingNewNote()) onNew();
    window.addEventListener(NEW_NOTE_EVENT, onNew);
    return () => window.removeEventListener(NEW_NOTE_EVENT, onNew);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [guide.id]);
  // Each day lists its words by spelling: built-in words and My Words, each spelling once.
  const mine = useMemo(() => store.myWords.map(customToWord), [store.myWords]);
  const wordsByDay = useMemo(() => new Map(sessions.map((s) => [s.day_number, guideDayWords(s.vocabulary ?? [], mine)])),
    [sessions, mine]);
  const vocabulary = useMemo(() => guideDayWords(sessions.flatMap((s) => s.vocabulary ?? []), mine), [sessions, mine]);
  const tasks = store.data.tasks.filter((t) => t.guide_id === guide.id);
  const done = tasks.filter((t) => t.done).length;
  const shuffled = (words: Word[]) => [...words].sort(() => Math.random() - 0.5);
  const index = Math.max(0, dayNumbers.indexOf(selected));
  const session = sessions[index];
  dayRef.current = session?.day_number ?? null;
  const points = overviewPoints(guide.overview);

  return (
    <Page title={guide.title} back={{ label: "Back to Study Guides", onClick: onBack }} actions={
      <ActionMenu label="Guide Options" actions={[
        { label: "Edit Guide", icon: "pencil", onSelect: () => setEditing(true) },
        { label: "Delete Guide", icon: "trash", destructive: true, onSelect: () => setConfirmingDelete(true) },
      ]} />
    }>
      <NoteMenuProvider onAddNote={(section) => addNote({ body: "", guide_id: guide.id, day_number: session?.day_number ?? null, section })}>
      <div className="guide-layout">
        <div className="guide-main">
          <Card>
            {/* Open until the guide's first day is over; after that the day itself comes first. */}
            {points.length > 0 && (
              <GuideSection icon="listBullet" title="Overview" rule={false} startOpen={dayString() <= guide.start_date}>
                <ul className="points">{points.map((p, i) => <li key={i}>{p}</li>)}</ul>
              </GuideSection>
            )}
            <progress value={done} max={Math.max(tasks.length, 1)} />
            <div className="row overview-row">
              <span className="small muted grow">{done} of {tasks.length} tasks · {vocabulary.length} words</span>
              {vocabulary.length > 0 && (
                <Button icon="cards" onClick={() => practice(shuffled(vocabulary), "meaning")}>All Vocabulary Flashcards</Button>
              )}
            </div>
          </Card>

          {session && (
            <>
              <div className="day-switcher">
                <RoundButton icon="chevronLeft" tint="glass" label="Previous day" size={40} disabled={index === 0}
                  onClick={() => setSelected(dayNumbers[index - 1])} />
                <div className="day-switcher-label">
                  <strong>Day {session.day_number} of {guide.total_days}</strong>
                  <span className="small muted">{formatDay(guideDate(guide, session.day_number))}</span>
                </div>
                <RoundButton icon="chevron" tint="glass" label="Next day" size={40} disabled={index === sessions.length - 1}
                  onClick={() => setSelected(dayNumbers[index + 1])} />
              </div>
              <DayCard key={session.id} guide={guide} session={session} isToday={session.day_number === today}
                words={wordsByDay.get(session.day_number) ?? []}
                practice={(words, mode) => practice(shuffled(words), mode)} />
            </>
          )}
        </div>

        {/* The side column (Translate, then Days) stays beside the page while it scrolls, always the window's height:
            Translate at the top, and the list of days fills the rest and scrolls inside its card (see .guide-side). */}
        {!compact && <aside ref={side} className="guide-side">
        {!floating && <TranslateCard guideID={guide.id} dayNumber={session?.day_number ?? null} openSaved={() => openSaved(session?.day_number ?? null)} />}
        <nav className="glass card day-list" aria-label="Days">
          <div className="section-title">Days</div>
          {sessions.map((s) => {
            const dayTasks = tasks.filter((t) => t.session_id === s.id);
            const finished = dayTasks.length > 0 && dayTasks.every((t) => t.done);
            // Green once every task is done; red for a day that has passed with tasks left.
            const missed = !finished && guideDate(guide, s.day_number) < dayString();
            const status = finished ? "done" : missed ? "missed" : "";
            return (
              <button key={s.id} type="button" className={`day-item ${status} ${s.day_number === selected ? "on" : ""}`}
                aria-current={s.day_number === selected ? "true" : undefined} onClick={() => setSelected(s.day_number)}
                aria-label={`Day ${s.day_number}: ${s.title}${finished ? ", done" : missed ? ", not finished" : ""}`}>
                <span className="day-number">{s.day_number}</span>
                <span className="day-item-text">
                  <span className="day-item-title">{s.title}</span>
                  <span className="small muted">
                    {formatDay(guideDate(guide, s.day_number))}{s.day_number === today ? " · Today" : ""}
                    {s.minutes ? ` · ${s.minutes} min` : ""}
                  </span>
                  {dayTag(s) && <span className={`day-tag ${s.day_type}`}>{dayTag(s)}</span>}
                </span>
              </button>
            );
          })}
        </nav>
        </aside>}
      </div>
      </NoteMenuProvider>

      {floating && (
        <button type="button" className="fab fab-translate" aria-label="Open Translate" title="Translate" onClick={openTranslate}>
          <Icon name="swap" size={24} strokeWidth={2.2} />
        </button>
      )}
      {floating && translatePanel && (() => {
        const card = <TranslateCard guideID={guide.id} dayNumber={session?.day_number ?? null} initial={translatePanel.initial} inPanel
          openSaved={() => openSaved(session?.day_number ?? null)} />;
        // A sheet on a phone, a panel beside the page on anything wider.
        return phone ? <Sheet title="Translate" onClose={closeTranslate}>{card}</Sheet>
          : <FloatingPanel title="Translate" onClose={closeTranslate} onOutside={closeTranslate}>{card}</FloatingPanel>;
      })()}
      <NoteFab waiting={noteWaiting} onClick={() => openNotes(session?.day_number ?? null)} />
      {confirmingDelete && (
        <ConfirmDialog title="Delete This Guide?"
          message="Its days, tasks, notes, saved translations and the words it added are deleted on all your devices. Built-in words and words another guide uses stay."
          confirmLabel="Delete Guide" onCancel={() => setConfirmingDelete(false)}
          onConfirm={() => { setConfirmingDelete(false); store.deleteGuide(guide); onBack(); }} />
      )}
      {editing && <EditGuideSheet guide={guide} onClose={() => setEditing(false)} />}
    </Page>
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
      const top = Math.max(32, el.getBoundingClientRect().top / z);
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
    <Sheet title="Edit Guide" onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <input className="text-input sheet-input" value={title} aria-label="Guide title" autoFocus maxLength={300}
          onChange={(e) => setTitle(e.target.value)} onFocus={(e) => e.currentTarget.select()} />
        <Card>
          <label className="form-row"><span>Start</span>
            <input type="date" value={start} min={addDays(today, -365)} max={addDays(today, 365)} aria-label="Start date"
              onChange={(e) => e.target.value && setStart(e.target.value)} />
          </label>
        </Card>
        <Card>
          <Toggle label="Show Romanization" checked={romanization} onChange={setRomanization} />
        </Card>
        <Button type="submit" kind="prominent" full large disabled={!title.trim() || !changed}>Save</Button>
        <Button full onClick={onClose}>Cancel</Button>
      </form>
    </Sheet>
  );
}

/** A homework, lesson or review day's tag (none on study days). */
function dayTag(session: GuideSessionRow): string | null {
  const type = session.day_type;
  return type === "homework" || type === "lesson" || type === "review" ? type.toUpperCase() : null;
}

function DayCard({ guide, session, isToday, words, practice }: {
  guide: StudyGuideRow; session: GuideSessionRow; isToday: boolean; words: Word[]; practice: Practice;
}) {
  const store = useStore();
  const menu = useNoteMenu();
  const withTenses = words.filter((w) => w.tenses);
  return (
    <Card className="day-card">
      {/* The day's title, goals and tasks share one right-click menu: Add Note to Goals & Tasks. */}
      <div className="day-top" onContextMenu={menu ? (e) => menu.open(e, "tasks") : undefined}>
        <div className="row">
          <h3 className="grow">
            {session.title}
            {session.minutes ? <span className="day-minutes"> · {session.minutes} min</span> : null}
          </h3>
          {isToday && <span className="today-badge">TODAY</span>}
          {dayTag(session) && <span className={`day-tag ${session.day_type}`}>{dayTag(session)}</span>}
        </div>
        {session.day_type === "lesson" && (
          <div className="lesson-card">
            <Icon name="people" size={20} className="accent" />
            <span className="grow">
              <strong>{guide.tutor ? `Lesson with ${guide.tutor}` : "Lesson"}</strong>
              {session.minutes ? <span className="small muted"> · {session.minutes} min</span> : null}
            </span>
          </div>
        )}
        {session.goals.length > 0 && (
          <div className="goals-block">
            <span className="section-title">Goals</span>
            <ul className="goals">{session.goals.map((g, i) => <li key={i}><KoreanText text={g} /></li>)}</ul>
          </div>
        )}
        <VoiceSummary session={session} guideTitle={guide.title} />
        <TaskList tasks={store.data.tasks.filter((t) => t.session_id === session.id)} />
      </div>
      {session.grammar_notes && <GuideNotes text={session.grammar_notes} newer={(session.notes_format ?? 0) >= 2}
        romanization={guide.show_romanization ?? true} />}
      {(session.practice?.length ?? 0) > 0 && <PracticeSections session={session} romanization={guide.show_romanization ?? true} />}
      {words.length > 0 && (
        // The flashcards work without opening the list: the meaning, or the past form of verbs and adjectives.
        <GuideSection icon="cards" title={`Vocabulary · ${words.length}`} section="vocabulary" below={
          <div className="flash-row">
            <span className="small muted grow">Flashcards</span>
            <Button compact kind="prominent" onClick={() => practice(words, "meaning")}>Meaning</Button>
            {withTenses.length > 0 && <Button compact kind="prominent" onClick={() => practice(withTenses, "past")}>Past Form</Button>}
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

const PRESETS = [{ label: "1 week", days: 7 }, { label: "2 weeks", days: 14 }, { label: "1 month", days: 30 }, { label: "2 months", days: 60 }];

/** Builds the one-sentence request for Claude, which writes the guide and saves it through the connector. */
function CreateGuide({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [days, setDays] = useState(7);
  const [minutes, setMinutes] = useState(30);
  const [start, setStart] = useState(dayString());
  const [focus, setFocus] = useState("");
  const [copied, setCopied] = useState(false);
  const request = useMemo(() => guideRequest(days, minutes, start, focus.trim()), [days, minutes, start, focus]);
  // Free accounts: guides of up to a week. A longer length opens Upgrade to Pro from the control that asked for it.
  const longest = maxGuideDays(store.plan);
  const pickDays = (next: number, from: HTMLElement) => {
    if (longest !== null && next > longest) { upgradeToPro(from); return; }
    setDays(next);
  };
  const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

  return (
    <Sheet title="Create Guide" onClose={onClose}>
      {!store.data.hasConnectorToken && (
        <Card>
          <div className="stack">
            <div className="connect-first">
              <strong><Icon name="link" size={16} /> Connect AI First</strong>
              <Button compact onClick={() => {
                onClose();
                openConnectorSettings();
              }}>Set Up</Button>
            </div>
            <p className="muted small">Guides are written by Claude or ChatGPT and saved to Korimal through a connector.</p>
          </div>
        </Card>
      )}
      <Card>
        <SectionTitle>Timeframe</SectionTitle>
        <Segmented label="Length" value={String(days)} onChange={(v, from) => pickDays(Number(v), from)}
          options={PRESETS.map((p) => ({ value: String(p.days), label: p.label }))} />
        <div className="form-row"><span>{days} days</span>
          <Stepper minusLabel="Fewer days" plusLabel="More days" minusDisabled={days <= 1} plusDisabled={days >= 180}
            onMinus={() => setDays(clamp(days - 1, 1, 180))} onPlus={(from) => pickDays(clamp(days + 1, 1, 180), from)} />
        </div>
        <label className="form-row"><span>Start</span>
          <input type="date" value={start} min={dayString()} max={addDays(dayString(), 365)} onChange={(e) => e.target.value && setStart(e.target.value)} />
        </label>
        <div className="form-row"><span>{minutes} minutes a day</span>
          <Stepper minusLabel="Fewer minutes" plusLabel="More minutes" minusDisabled={minutes <= 10} plusDisabled={minutes >= 180}
            onMinus={() => setMinutes(clamp(minutes - 5, 10, 180))} onPlus={() => setMinutes(clamp(minutes + 5, 10, 180))} />
        </div>
      </Card>
      <Card>
        <SectionTitle>Focus</SectionTitle>
        <textarea className="text-input text-area" rows={3} value={focus} aria-label="Focus"
          placeholder="Optional, e.g. past tense, travel phrases" onChange={(e) => setFocus(e.target.value)} />
      </Card>
      <Card>
        <SectionTitle>Request</SectionTitle>
        <p>{request}</p>
        <ContinueIn request={request} copied={copied} onCopied={() => setCopied(true)} />
        <p className="small muted">Continue in Claude or ChatGPT, or paste it into a chat yourself. Attach your PDFs, screenshots or notes if you have any, then send. Claude sets the level from your stats. When it says the guide is saved, come back here.</p>
      </Card>
    </Sheet>
  );
}
