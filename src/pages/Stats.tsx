import { useState } from "react";
import type { Word } from "../core/models";
import { attempts, type WordProgress } from "../core/progress";
import { addDays, dayString } from "../core/wordOfDay";
import { Card, Page, RoundButton, SectionTitle, StatTile, WordRow, useSwipe } from "../components/ui";
import { useStore } from "../lib/store";
import { commas, t, tn } from "../core/text";
import { formatDay } from "./guideDates";

export function Stats() {
  const store = useStore();
  const { stats } = store;
  const byDay = new Map(store.data.studyDays.map((d) => [d.day, d]));
  const days = Array.from({ length: 14 }, (_, i) => addDays(dayString(), i - 13));
  const peak = Math.max(1, ...days.map((d) => byDay.get(d)?.reviews ?? 0));
  const practiced = store.data.progress
    .filter((p) => attempts(p) > 0)
    .map((p) => ({ progress: p, word: store.findWord(p.word_id) }))
    .filter((x) => x.word !== null);
  const best = practiced.filter((x) => x.progress.streak > 0).sort((a, b) => b.progress.streak - a.progress.streak);

  return (
    <Page title={t("Stats")}>
      <div className="tiles">
        <StatTile title={t("Longest Day Streak")} value={String(stats.longestDayStreak)} icon="star" tone="orange" />
        <StatTile title={t("Days Studied")} value={String(stats.daysStudied)} icon="calendar" tone="red" />
        <StatTile title={t("Words Practiced")} value={String(stats.wordsPracticed)} icon="textBook" />
        <StatTile title={t("Words Mastered")} value={String(stats.wordsMastered)} icon="seal" tone="green" />
        <StatTile title={t("Accuracy")} value={stats.accuracy === null ? "–" : `${Math.round(stats.accuracy * 100)}%`} icon="scope" tone="yellow" />
        <StatTile title={t("Answers")} value={String(stats.totalCorrect + stats.totalWrong)} icon="keyboard" tone="text" />
      </div>
      {stats.totalCorrect + stats.totalWrong > 0 && <AnswersCard />}
      <Card>
        <SectionTitle>{t("Last 14 Days")}</SectionTitle>
        <div className="chart">
          {days.map((d) => {
            const reviews = byDay.get(d)?.reviews ?? 0;
            return (
              <div key={d} className="bar-column" tabIndex={0}
                aria-label={tn(reviews, "{date}: {n} word practiced", "{date}: {n} words practiced", { date: formatDay(d, { weekday: "long", month: "short", day: "numeric" }) })}>
                <div className={`bar ${reviews ? "filled" : ""}`} style={{ height: reviews ? Math.max(8, (90 * reviews) / peak) : 4 }}>
                  <span className="bar-tip" aria-hidden="true">{tn(reviews, "{n} word", "{n} words")}</span>
                </div>
                <span className="small muted">{formatDay(d, { weekday: "narrow" })}</span>
              </div>
            );
          })}
        </div>
      </Card>
      {practiced.length === 0 && <Card><p className="muted">{t("Answer a quiz or a flashcard and your streaks will show up here.")}</p></Card>}
      {best.length > 0 && <BestStreaks items={best.map((x) => ({ word: x.word!, progress: x.progress }))} />}
    </Page>
  );
}

const PER_PAGE = 8;

/** Every word with a streak, longest first, 8 to a page. The arrows (or a swipe on a touch screen) move between pages. */
function BestStreaks({ items }: { items: { word: Word; progress: WordProgress }[] }) {
  const store = useStore();
  const pages = Math.ceil(items.length / PER_PAGE);
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState<"next" | "previous" | null>(null);
  const current = Math.min(page, pages - 1);
  const go = (to: number) => {
    if (to < 0 || to >= pages || to === current) return;
    setDirection(to > current ? "next" : "previous");
    setPage(to);
  };
  const shown = items.slice(current * PER_PAGE, (current + 1) * PER_PAGE);
  const swipe = useSwipe(() => go(current - 1), () => go(current + 1));
  return (
    <Card>
      <div className="best-head">
        <SectionTitle>{t("Best Streaks")}</SectionTitle>
        {pages > 1 && (
          <div className="best-pager">
            <RoundButton icon="chevronLeft" tint="glass" label={t("Previous Page")} size={34} disabled={current === 0} onClick={() => go(current - 1)} />
            <span className="small muted best-page" aria-live="polite">{t("{n} of {total}", { n: current + 1, total: pages })}</span>
            <RoundButton icon="chevron" tint="glass" label={t("Next Page")} size={34} disabled={current === pages - 1} onClick={() => go(current + 1)} />
          </div>
        )}
      </div>
      <div key={current} className={`divided best-list ${direction ? `slide-${direction}` : ""}`} {...swipe}>
        {shown.map(({ word, progress }) => <WordRow key={word.id} word={word} progress={progress} onClick={() => store.openWord(word)} />)}
      </div>
    </Card>
  );
}

/** Every answer so far, split three ways: right, wrong (an answer was tried) and "I don't know" (none was). */
function AnswersCard() {
  const { stats } = useStore();
  const total = stats.totalCorrect + stats.totalWrong;
  const parts = [
    { key: "right", label: t("Right"), value: stats.totalCorrect, color: "var(--green)" },
    { key: "wrong", label: t("Wrong"), value: stats.totalMissed, color: "var(--red)" },
    { key: "unknown", label: t("Didn't Know"), value: stats.totalDontKnow, color: "var(--warning-fill)" },
  ];
  return (
    <Card>
      <SectionTitle>{t("Answers")}</SectionTitle>
      <div className="answer-bar" role="img" aria-label={commas(...parts.map((p) => `${p.label} ${p.value}`))}>
        {parts.map((p) => p.value > 0 && <span key={p.key} className={p.key} style={{ width: `${(100 * p.value) / total}%` }} />)}
      </div>
      <div className="answer-legend small">
        {parts.map((p) => <span key={p.key}><i style={{ background: p.color }} />{p.label} <strong>{p.value}</strong></span>)}
      </div>
    </Card>
  );
}
