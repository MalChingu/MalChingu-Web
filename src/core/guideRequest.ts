import { sentences, t } from "./text";
import { addDays, dayString } from "./wordOfDay";

// The sentence handed to Claude to ask for a study guide. Port of Shared/GuideRequest.swift.

export function guideLength(days: number): string {
  if (days === 1) return t("a day|how long");
  if (days === 7) return t("a week|how long");
  if (days === 30) return t("a month|how long");
  if (days % 7 === 0 && days <= 56) return t("{n} weeks|how long", { n: days / 7 });
  if (days === 60) return t("2 months|how long");
  return t("{n} days|how long", { n: days });
}

/** @param start, today: "yyyy-MM-dd" */
export function guideRequest(days: number, minutesPerDay: number, start: string, focus = "", today: string = dayString()): string {
  const starting = start === today ? t("starting today") : start === addDays(today, 1) ? t("starting tomorrow")
    : t("starting on {date}", { date: start });
  // Longer than a day: the AI picks the study days in the timeframe from how the user studies on each weekday.
  const asked = { length: guideLength(days), n: minutesPerDay, starting };
  return sentences(
    days === 1 ? t("Create a guide in Korimal for a day, learning {n} minutes, {starting}.", { n: minutesPerDay, starting })
      : t("Create a guide in Korimal for {length}, learning {n} minutes on each study day, {starting}.", asked),
    days > 1 && t("Choose my study days from how I study on each weekday."),
    focus && t("Focus on {focus}.", { focus }),
  );
}
