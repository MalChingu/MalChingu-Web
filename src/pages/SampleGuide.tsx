import { useMemo, useState } from "react";
import type { CustomWordRow, GuideTaskRow, PracticeAttemptRow, Word } from "../core/models";
import { emptyProgress, recordOnWord, type WordProgress } from "../core/progress";
import { t } from "../core/text";
import { builtInWords } from "../core/wordBank";
import { dayString } from "../core/wordOfDay";
import { account } from "../lib/account";
import { currentLanguage } from "../lib/language";
import { readSettings } from "../lib/settings";
import { StoreContext, type Store } from "../lib/store";
import { lessonIn, sampleGuide, type SampleText } from "../site/sample/guide";
import { Round } from "./Flashcards";
import type { PracticeMode } from "../core/drills";
import { GuideDays } from "./Guides";
import { WordSheet } from "./WordSheet";

const files = import.meta.glob<SampleText>("../site/sample/*.json", { import: "default" });
/** The guide in the page's language. */
export const sampleText = () => files[`../site/sample/${currentLanguage().code}.json`]();

const NO_WORDS: CustomWordRow[] = [];

/** The sample guide (/sample-guide) as an account would have it, starting today: its days, tasks, exercises, words and flashcards all
 *  work, and nothing is kept once the page closes. */
export function SampleGuide({ text }: { text: SampleText }) {
  account.exists = false;
  const [start] = useState(() => dayString());
  const { guide, sessions, tasks: all } = useMemo(() => sampleGuide(text, lessonIn(currentLanguage().code), start), [text, start]);
  const [selected, setSelected] = useState(sessions[0].day_number);
  const [tasks, setTasks] = useState<GuideTaskRow[]>(all);
  const [attempts, setAttempts] = useState<PracticeAttemptRow[]>([]);
  const [progress, setProgress] = useState<ReadonlyMap<string, WordProgress>>(new Map());
  const [opened, setOpened] = useState<Word | null>(null);
  const [round, setRound] = useState<{ words: Word[]; mode: PracticeMode } | null>(null);
  // A round starts at its top, and closes back onto the guide's.
  const play = (next: typeof round) => { setRound(next); requestAnimationFrame(() => document.querySelector("[data-island]")?.scrollIntoView({ block: "start" })); };

  const now = () => new Date().toISOString();
  const words = builtInWords();
  // What a guide's pages use of the account.
  const store = {
    loaded: true, level: "beginner", settings: readSettings({}), myWords: NO_WORDS, allWords: words,
    data: { guides: [guide], sessions, tasks, practiceAttempts: attempts, customWords: NO_WORDS } as Partial<Store["data"]> as Store["data"],
    progressFor: (id: string) => progress.get(id), otherLanguages: () => ({ any: false, from: null }),
    openWord: setOpened,
    record: async (id, answer) => { if (!answer.dayOnly) setProgress((p) => new Map(p).set(id, recordOnWord(p.get(id) ?? emptyProgress(id, now()), answer, now()))); return true; },
    setTaskDone: async (task, done) => setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, done } : t))),
    removeTask: async (task) => setTasks((list) => list.filter((t) => t.id !== task.id)),
    recordPractice: async (session_id, item_key, answer, correct) => {
      // Amplitude (main.tsx) is told that an exercise was answered: which one, and whether it was right. What was answered isn't in it.
      if (import.meta.env.VITE_AMPLITUDE_API_KEY) void import("@amplitude/analytics-browser/lite").then(({ track }) => track("Practice Question Answered",
        { day: sessions.find((s) => s.id === session_id)?.day_number, exercise: item_key, correct, language: currentLanguage().code })).catch(() => { /* main.tsx says so */ });
      setAttempts((list) => {
        const last = list.find((a) => a.session_id === session_id && a.item_key === item_key);
        return [...list.filter((a) => a !== last), { session_id, item_key, answer, correct, tries: (last?.tries ?? 0) + 1, updated_at: now() }];
      });
    },
  } as Partial<Store> as Store;

  return (
    <StoreContext.Provider value={store}>
      <h2 className="sample-title">{guide.title}</h2>
      {round ? <Round words={round.words} mode={round.mode} doneLabel={t("Back to Guide")} onClose={() => play(null)} />
        : <GuideDays guide={guide} selected={selected} select={setSelected} practice={(words, mode) => play({ words, mode })} notesOpen />}
      {opened && <WordSheet key={opened.id} word={opened} startInQuiz={false} onClose={() => setOpened(null)} />}
    </StoreContext.Provider>
  );
}
