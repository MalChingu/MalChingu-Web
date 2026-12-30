import { useState } from "react";
import { QuizPanel, QuizResult } from "../components/QuizPanel";
import { KoreanText, NamedText } from "../components/KoreanText";
import { Icon } from "../components/Icon";
import { Button, Card, ConfirmDialog, KoreanHeadline, Page, PosTag, SectionTitle, SpeakButton, StreakStar, usageTitle } from "../components/ui";
import { unmarked } from "../core/guideOverview";
import { isFinished } from "../core/quiz";
import type { GuideSessionRow, GuideTaskRow, StudyGuideRow } from "../core/models";
import { useStore } from "../lib/store";
import { guideDayNumber } from "./guideDates";
import { t } from "../core/text";

export function Today({ openGuide }: { openGuide: (id: string) => void }) {
  const store = useStore();
  const { dailyQuiz: quiz, settings, stats } = store;
  const first = settings.profile.name.split(" ").filter(Boolean)[0];

  const todays = store.data.guides
    .map((guide) => {
      const day = guideDayNumber(guide);
      const session = day ? store.data.sessions.find((s) => s.guide_id === guide.id && s.day_number === day) : undefined;
      return session ? { guide, session } : null;
    })
    .filter((x): x is { guide: StudyGuideRow; session: GuideSessionRow } => x !== null);

  return (
    // The streak star sits beside the greeting (under it, both centred, on phones). The word of the day and today's
    // guide sessions run full width.
    <Page title={first ? t("Welcome Back, {name}", { name: first }) : t("Welcome Back")} waiting={!store.todayLoaded} className="today-page"
      actions={<StreakStar days={stats.dailyStreak} />}>
      <div className="today-layout">
        <div className="today-main">
          {quiz && (
            <div className="glass card wotd">
              <div className="row">
                <SectionTitle>{t("Word of the Day")}</SectionTitle>
                <span className="grow" />
                <PosTag pos={quiz.word.pos} />
              </div>
              <div className="center stack wotd-word">
                <KoreanHeadline word={quiz.word} mode={isFinished(quiz) ? "both" : settings.display} size={60} />
                <SpeakButton text={quiz.word.hangul} size={24} />
              </div>
              {isFinished(quiz) ? (
                <div className="stack">
                  <QuizResult session={quiz} />
                  <Button icon="textBook" full large onClick={() => store.openWord(quiz.word)}>{usageTitle()}</Button>
                </div>
              ) : (
                <QuizPanel session={quiz} onSubmit={store.submitDaily} onGiveUp={store.giveUpDaily} onRevealHint={store.revealDailyHint} />
              )}
            </div>
          )}
        </div>
        {todays.length > 0 && (
          <div className="today-guides">
            {todays.map(({ guide, session }) => (
              <Card key={session.id}>
                <SectionTitle>{t("{title} · Day {day} of {total}", { title: guide.title, day: session.day_number, total: guide.total_days })}</SectionTitle>
                <h2 className="card-title"><NamedText text={unmarked(session.title)} /></h2>
                <TaskList tasks={store.data.tasks.filter((task) => task.session_id === session.id)} />
                <div className="row center-row"><Button icon="book" onClick={() => openGuide(guide.id)}>{t("Open Guide")}</Button></div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </Page>
  );
}

/** True when the person has just selected text inside `el` (a drag, not a click). */
export function selectingIn(el: Element): boolean {
  const selection = window.getSelection();
  return !!selection && !selection.isCollapsed && !!selection.anchorNode && el.contains(selection.anchorNode);
}

/** The circle ticks a task; the text can be selected and copied, and a plain click on it ticks too. The trash at the
 *  end (on hover with a mouse) removes the task from its day, after asking. */
export function TaskList({ tasks }: { tasks: GuideTaskRow[] }) {
  const { setTaskDone, removeTask } = useStore();
  const [removing, setRemoving] = useState<GuideTaskRow | null>(null);
  return (
    <div className="tasks">
      {[...tasks].sort((a, b) => a.position - b.position).map((task) => (
        <div key={task.id} className={`task ${task.done ? "done" : ""}`}>
          <button type="button" className="task-check" role="checkbox" aria-checked={task.done} aria-label={unmarked(task.text)}
            onClick={() => setTaskDone(task, !task.done)}>
            <Icon name={task.done ? "checkCircle" : "circle"} size={22} className={task.done ? "good" : "muted"} />
          </button>
          <span className="task-text" onClick={(e) => { if (!selectingIn(e.currentTarget)) setTaskDone(task, !task.done); }}>
            <KoreanText text={unmarked(task.text)} />
          </span>
          <button type="button" className="icon-button task-remove" aria-label={t("Remove task: {text}", { text: unmarked(task.text) })} title={t("Remove Task")}
            onClick={() => setRemoving(task)}>
            <Icon name="trash" size={18} />
          </button>
        </div>
      ))}
      {removing && (
        <ConfirmDialog title={t("Remove This Task?")} message={t("“{text}” is removed from this day on every device.", { text: unmarked(removing.text) })}
          confirmLabel={t("Remove")} onCancel={() => setRemoving(null)}
          onConfirm={() => { const gone = removing; setRemoving(null); void removeTask(gone); }} />
      )}
    </div>
  );
}
