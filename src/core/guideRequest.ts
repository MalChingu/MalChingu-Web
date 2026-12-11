import { addDays, dayString } from "./wordOfDay";

// The sentence handed to Claude to ask for a study guide. Port of Shared/GuideRequest.swift.

export function guideLength(days: number): string {
  if (days === 1) return "a day";
  if (days === 7) return "a week";
  if (days === 30) return "a month";
  if (days % 7 === 0 && days <= 56) return `${days / 7} weeks`;
  if (days === 60) return "2 months";
  return `${days} days`;
}

/** @param start, today: "yyyy-MM-dd" */
export function guideRequest(days: number, minutesPerDay: number, start: string, focus = "", today: string = dayString()): string {
  const when = start === today ? "today" : start === addDays(today, 1) ? "tomorrow" : `on ${start}`;
  // Longer than a day: the AI picks the study days in the timeframe from how the user studies on each weekday.
  let text = days === 1
    ? `Create a guide in Korimal for a day, learning ${minutesPerDay} minutes, starting ${when}.`
    : `Create a guide in Korimal for ${guideLength(days)}, learning ${minutesPerDay} minutes on each study day, starting ${when}. ` +
      "Choose my study days from how I study on each weekday.";
  if (focus) text += ` Focus on ${focus}.`;
  return text;
}
