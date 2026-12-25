import { describe, expect, it } from "vitest";
import { buildDeck, computeStats, emptyDay, emptyProgress, recordOnDay, recordOnWord, type WordProgress } from "../progress";
import { activeCustomWords } from "../wordBank";
import { BUILT_IN } from "../wordBank";
import type { CustomWordRow } from "../models";
import { flashcardHint } from "../flashcardHint";

describe("progress recording", () => {
  it("records streaks, don't-knows, hints and first review", () => {
    let p = emptyProgress("b-가다", "t0");
    p = recordOnWord(p, { correct: false, gaveUp: true, hints: 2, source: "quiz" }, "t0");
    p = recordOnWord(p, { correct: false, source: "flashcard" }, "t1");
    p = recordOnWord(p, { correct: true, gaveUp: true, hints: 1, source: "quiz" }, "t1");
    expect(p).toMatchObject({ wrong: 2, dont_know: 1, correct: 1, hints_used: 3, streak: 1, best_streak: 1,
      first_reviewed: "t0", last_reviewed: "t1" });
  });

  it("counts a day's answers by source", () => {
    let d = emptyDay("2026-11-16", "t");
    d = recordOnDay(d, { correct: true, source: "quiz", hints: 2 }, "t");
    d = recordOnDay(d, { correct: false, source: "flashcard", gaveUp: true }, "t");
    expect(d).toMatchObject({ reviews: 2, correct: 1, quiz_answers: 1, flashcard_answers: 1, dont_know: 1, hints_used: 2 });
  });

  it("computes stats", () => {
    let p = emptyProgress("x", "t");
    for (let i = 0; i < 5; i++) p = recordOnWord(p, { correct: true, source: "quiz" }, "t");
    const stats = computeStats([p], [{ ...emptyDay("2026-11-16", "t"), reviews: 5, correct: 5 }], "2026-11-16");
    expect(stats).toMatchObject({ dailyStreak: 1, daysStudied: 1, wordsPracticed: 1, wordsMastered: 1, accuracy: 1 });
  });

  it("keeps the Day Streak only on days with a right answer; every day with answers still counts as studied", () => {
    const day = (date: string, reviews: number, correct: number, dontKnow = 0) =>
      ({ ...emptyDay(date, "t"), reviews, correct, dont_know: dontKnow });
    // Yesterday had a right answer; today only "I don't know": the streak is yesterday's, both days were studied.
    let stats = computeStats([], [day("2026-11-15", 2, 1), day("2026-11-16", 3, 0, 3)], "2026-11-16");
    expect(stats).toMatchObject({ dailyStreak: 1, daysStudied: 2 });
    // A day of only wrong answers or "I don't know" between right days breaks it.
    stats = computeStats([], [day("2026-11-14", 1, 1), day("2026-11-15", 2, 0, 1), day("2026-11-16", 1, 1)], "2026-11-16");
    expect(stats).toMatchObject({ dailyStreak: 1, daysStudied: 3 });
    // Right answers every day keep it going.
    stats = computeStats([], [day("2026-11-14", 1, 1), day("2026-11-15", 4, 1, 2), day("2026-11-16", 1, 1)], "2026-11-16");
    expect(stats).toMatchObject({ dailyStreak: 3, longestDayStreak: 3, daysStudied: 3 });
    // The longest run stays after it's broken (here over a month's end), and wrong answers alone don't count for it either.
    stats = computeStats([], [day("2026-11-16", 1, 1), day("2026-11-01", 2, 1), day("2026-10-31", 1, 1), day("2026-11-02", 1, 1),
      day("2026-11-03", 2, 0), day("2026-11-15", 1, 1)], "2026-11-16");
    expect(stats).toMatchObject({ dailyStreak: 2, longestDayStreak: 3, daysStudied: 6 });
    expect(computeStats([], []).longestDayStreak).toBe(0);
  });
});

describe("decks and custom words", () => {
  it("never repeats and favours unmastered words", () => {
    const pool = BUILT_IN.slice(0, 40);
    const progress = new Map<string, WordProgress>();
    for (const w of pool.slice(0, 20)) {
      let p = emptyProgress(w.id, "t");
      for (let i = 0; i < 10; i++) p = recordOnWord(p, { correct: true, source: "flashcard" }, "t");
      progress.set(w.id, p);
    }
    let masteredPicks = 0;
    for (let n = 0; n < 200; n++) {
      const deck = buildDeck(pool, progress, 10);
      expect(new Set(deck.map((w) => w.id)).size).toBe(10);
      masteredPicks += deck.filter((w) => progress.has(w.id)).length;
    }
    expect(masteredPicks).toBeLessThan(600);
    expect(buildDeck(pool, new Map(), 100)).toHaveLength(40);
  });

  it("orders custom words oldest first", () => {
    const row = (id: string, created: string): CustomWordRow => ({
      id, hangul: id, romanization: "", meanings: ["m"], pos: "noun", examples: [], tenses: null, source: "claude",
      guide_id: null, day_number: null, created_at: created, updated_at: created,
    });
    const words = activeCustomWords([row("B", "2026-02-01T00:00:00Z"), row("A", "2026-01-01T00:00:00Z")]);
    expect(words.map((w) => w.id)).toEqual(["a", "b"]);
  });
});

import { overviewPoints } from "../guideOverview";

describe("guide overview points (same rules as the app)", () => {
  it("uses one point per line, without bullet markers", () => {
    expect(overviewPoints("- 5 days · 30 min a day\n\n• Days 1–2: past tense\n* Day 5: review"))
      .toEqual(["5 days · 30 min a day", "Days 1–2: past tense", "Day 5: review"]);
  });
  it("splits a paragraph into sentences", () => {
    const text = "A 5-day review of Lesson #12 (e.g. 갔어요). Days 1–2 lock in the past tense. 3 tasks a day! Every night, write 1–2 sentences.";
    expect(overviewPoints(text)).toEqual(["A 5-day review of Lesson #12 (e.g. 갔어요).", "Days 1–2 lock in the past tense.",
      "3 tasks a day!", "Every night, write 1–2 sentences."]);
    expect(overviewPoints("")).toEqual([]);
  });
});

import { noteBlocks } from "../noteMarkup";
import noteCases from "./noteMarkup.cases.json";

describe("guide notes markup (same cases as the iPhone and Android apps)", () => {
  for (const [i, c] of noteCases.entries()) {
    it(`case ${i + 1}: ${JSON.stringify(c.input.slice(0, 40))}`, () => {
      expect(noteBlocks(c.input)).toEqual(c.blocks);
    });
  }
});

import { gloss } from "../gloss";
import glossCases from "./gloss.cases.json";
import type { Word } from "../models";

describe("explaining a Korean form in the notes (same cases as the iPhone and Android apps)", () => {
  const words = [...(glossCases.words as Word[]), ...BUILT_IN];
  for (const c of glossCases.cases) {
    it(`${JSON.stringify(c.form)}`, () => {
      const found = gloss(c.form, words);
      expect(found && { ...found, word: found.word?.hangul ?? null }).toEqual(c.gloss);
    });
  }
});

import { expectedSpeech, formInSentence, koreanWordGaps, pastFormRight, saidRight } from "../koreanWords";
import wordCases from "./word.cases.json";

describe("Korean word helpers (same cases as the iPhone and Android apps)", () => {
  it("finds the gaps between Korean words", () => {
    for (const c of wordCases.gaps) expect(koreanWordGaps(c.text), c.text).toEqual(c.gaps);
  });
  it("checks spoken answers", () => {
    for (const c of wordCases.spoken) {
      const question = "question" in c ? (c.question as string) : "";
      expect(saidRight(c.spoken, c.answer, question), `${c.spoken} / ${c.answer}`).toBe(c.right);
    }
  });
  it("tells the recogniser what to listen for", () => {
    for (const c of wordCases.expected) expect(expectedSpeech(c.question, c.answer), c.answer).toEqual(c.phrases);
  });
  it("checks past forms", () => {
    for (const c of wordCases.past) expect(pastFormRight(c.given, c.past), c.given).toBe(c.right);
  });
  it("finds the word's form in an example", () => {
    for (const c of wordCases.highlight) expect(formInSentence(c.sentence, c.word), c.sentence).toEqual(c.range);
  });
});

import { acceptedForForm, englishForms, formAnswerRight, formsFor, shownForForm } from "../englishForms";
import englishCases from "./english.cases.json";
import type { PartOfSpeech } from "../models";

describe("English for past and present forms (shared cases)", () => {
  it("conjugates each meaning", () => {
    for (const c of englishCases.forms) {
      expect(englishForms(c.meaning, c.pos as PartOfSpeech), c.meaning).toEqual({ past: c.past, present: c.present });
    }
  });
  it("checks typed meanings for a form", () => {
    for (const c of englishCases.answers) {
      const word = { meanings: c.meanings, pos: c.pos as PartOfSpeech };
      expect(formAnswerRight(c.given, word, c.form as "past" | "present"), `${c.given} (${c.form})`).toBe(c.right);
    }
  });
  it("shows the first form of each meaning", () => {
    for (const c of englishCases.shown) {
      expect(shownForForm({ meanings: c.meanings, pos: c.pos as PartOfSpeech }, c.form as "past" | "present")).toEqual(c.shown);
    }
  });
  it("gives every built-in verb and adjective a past and present", () => {
    const conjugated = BUILT_IN.filter((w) => w.pos === "verb" || w.pos === "adjective");
    expect(conjugated.length).toBe(442);
    for (const w of conjugated) {
      expect(acceptedForForm(w, "past").length, w.hangul).toBeGreaterThan(0);
      expect(acceptedForForm(w, "present").length, w.hangul).toBeGreaterThan(0);
      expect(formsFor(w, ["past", "present"]), w.hangul).toEqual(["past", "present"]);
    }
    expect(formsFor({ pos: "noun", tenses: null }, ["dictionary", "past"])).toEqual(["dictionary"]);
  });
});

describe("flashcard hints", () => {
  const go = { hangul: "가다", meanings: ["to go"], tenses: { past: "갔어요", present: "가요", future: "갈 거예요" },
    examples: [{ korean: "학교에 가요.", romanization: "", english: "I go to school." }, { korean: "어제 갔어요.", romanization: "", english: "I went yesterday." }] };
  it("prefers an example with the form on the card", () => {
    expect(flashcardHint(go, "갔어요")).toEqual({ kind: "example", example: go.examples[1] });
    expect(flashcardHint(go, "가다")).toEqual({ kind: "example", example: go.examples[0] });
  });
  it("gives the first syllable in the Past Form drill", () => {
    expect(flashcardHint(go, "가다", true)).toEqual({ kind: "start", text: "갔" });
  });
  it("falls back to the meaning's first letter", () => {
    expect(flashcardHint({ ...go, examples: [] }, "가다")).toEqual({ kind: "start", text: "g" });
  });
});

import { challengeNeedsMe, daysBetween, duelPlaces, duelWinner, friendCaption, isValidUsername, looksLikeEmail, namesLine, normalizeUsername,
  orderFriends, percent, pickDuelWords, recordLine, usernameBase, usernameCandidates, weekPlaces, weekStatus, weekWinner,
  type FriendRow } from "../friends";
import friendsCases from "./friends.cases.json";
import { challengePlayable, challengeTitle, duelRulesLine, readChallengeSettings, writeChallengeSettings } from "../challengeSettings";
import challengeCases from "./challengeSettings.cases.json";

describe("friends (same cases as the iPhone and Android apps)", () => {
  it("suggests a username from a name", () => {
    for (const c of friendsCases.usernameBase) expect(usernameBase(c.name), c.name).toBe(c.base);
  });
  it("normalizes and checks usernames", () => {
    for (const c of friendsCases.usernames) {
      expect(normalizeUsername(c.typed), c.typed).toBe(c.normalized);
      expect(isValidUsername(normalizeUsername(c.typed)), c.typed).toBe(c.valid);
    }
  });
  it("tells emails from usernames", () => {
    for (const c of friendsCases.emails) expect(looksLikeEmail(c.typed), c.typed).toBe(c.email);
  });
  it("works out percentages and winners", () => {
    for (const c of friendsCases.percent) expect(percent(c.correct, c.total)).toBe(c.percent);
    for (const c of friendsCases.weekWinner) {
      expect(weekWinner(c.mine[0], c.mine[1], c.theirs[0], c.theirs[1]), JSON.stringify(c)).toBe(c.winner);
    }
    for (const c of friendsCases.duelWinner) expect(duelWinner(c.mine, c.theirs)).toBe(c.winner);
  });
  it("places players in a group duel or challenge, ties sharing a place", () => {
    for (const c of friendsCases.duelPlaces) expect(duelPlaces(c.scores), JSON.stringify(c)).toEqual(c.places);
    for (const c of friendsCases.weekPlaces) {
      expect(weekPlaces(c.results.map(([correct, total]) => ({ correct, total }))), JSON.stringify(c)).toEqual(c.places);
    }
    for (const c of friendsCases.names) expect(namesLine(c.names)).toBe(c.line);
  });
  it("fits a friend's caption", () => {
    for (const c of friendsCases.captions) expect(friendCaption(c.label), c.label).toEqual({ text: c.text, size: c.size });
  });
  it("writes a record together", () => {
    for (const c of friendsCases.record) expect(recordLine(c.wins, c.losses, c.ties)).toBe(c.line);
  });
  it("counts a 7-Day Challenge's days left", () => {
    for (const c of friendsCases.weekStatus) {
      const status = weekStatus(c.end, c.today, (c as { days?: number }).days);
      expect(status.kind === "running" ? status.daysLeft : null, `${c.today} → ${c.end}`).toBe(c.daysLeft);
    }
    expect(daysBetween("2026-03-07", "2026-03-09")).toBe(2);   // across a clock change
  });
  it("suggests distinct usernames, with digits after the first", () => {
    const names = usernameCandidates("Sam Lee", 6);
    expect(names[0]).toBe("samlee");
    expect(new Set(names).size).toBe(names.length);
    for (const n of names.slice(1)) expect(n).toMatch(/^samlee\d\d$/);
    expect(usernameCandidates("Jo", 3).every((n) => /^learner\d\d$/.test(n))).toBe(true);
  });
  it("picks 10 different built-in words for a duel", () => {
    const words = pickDuelWords(BUILT_IN);
    expect(words).toHaveLength(10);
    expect(new Set(words.map((w) => w.id)).size).toBe(10);
    expect(words.every((w) => w.id.startsWith("b-"))).toBe(true);
  });
  it("knows what's waiting on you", () => {
    expect(challengeNeedsMe({ kind: "duel", status: "active", sent: false, my_done: false })).toBe(true);
    expect(challengeNeedsMe({ kind: "duel", status: "active", sent: true, my_done: true })).toBe(false);
    expect(challengeNeedsMe({ kind: "week", status: "pending", sent: false, my_done: false })).toBe(true);
    expect(challengeNeedsMe({ kind: "week", status: "pending", sent: true, my_done: false })).toBe(false);
    expect(challengeNeedsMe({ kind: "week", status: "active", sent: false, my_done: false })).toBe(false);
  });
  it("puts requests to you first and requests you sent last", () => {
    const row = (id: string, direction: FriendRow["direction"], status: FriendRow["status"], created_at: string) =>
      ({ id, direction, status, created_at });
    const ordered = orderFriends([row("sent", "outgoing", "pending", "1"), row("b", "incoming", "accepted", "3"),
      row("a", "outgoing", "accepted", "2"), row("asks", "incoming", "pending", "4")]);
    expect(ordered.map((f) => f.id)).toEqual(["asks", "a", "b", "sent"]);
  });
});

import { duplicateOf, guideDayWords } from "../wordBank";
import onceCases from "./wordsOnce.cases.json";

describe("each spelling once (shared cases)", () => {
  const mineRow = (h: string) => ({ id: `mine:${h}`, hangul: h, romanization: "", meanings: ["m"], pos: "noun" as const, examples: [], tenses: null });
  it.each(onceCases.duplicate)("duplicate of $hangul", (c) => {
    expect(duplicateOf(c.hangul, c.mine.map((h) => ({ hangul: h })))).toBe(c.expect);
  });
  it.each(onceCases.dayWords)("day words $spellings", (c) => {
    expect(guideDayWords(c.spellings, c.mine.map(mineRow)).map((w) => w.id)).toEqual(c.expect);
  });
});

import { matchesSearch } from "../wordBank";
describe("My Words search (shared cases)", () => {
  it.each(onceCases.search)("query '$query'", (c) => {
    expect(matchesSearch(onceCases.searchWord, c.query)).toBe(c.expect);
  });
});

import { AVATAR_PRESETS, DEFAULT_AVATAR, pickAvatarPreset, shownAvatar, toAvatarPreset } from "../avatars";
import avatarCases from "./avatars.cases.json";
describe("profile picture presets (shared cases)", () => {
  it("match the shared list", () => {
    expect([...AVATAR_PRESETS]).toEqual(avatarCases.presets);
    expect(DEFAULT_AVATAR).toBe(avatarCases.fallback);
  });
  it.each(avatarCases.toPreset)("preset for $value", (c) => { expect(toAvatarPreset(c.value)).toBe(c.expect); });
  it.each(avatarCases.shown)("shows $expect for $value", (c) => { expect(shownAvatar(c.value)).toBe(c.expect); });
  it.each(avatarCases.pick)("pick replacing $exclude at $random", (c) => {
    expect(pickAvatarPreset(c.exclude, c.random)).toBe(c.expect);
  });
});

import { maxGuideDays, planLimit, wordLimit, type Plan } from "../plan";
import planCases from "./plan.cases.json";
describe("guide limit (shared cases)", () => {
  it.each(planCases.cases)("$plan with $guides guides", (c) => {
    const { plan, guides, ...expected } = c;
    expect(planLimit(plan as Plan | null, guides)).toEqual(expected);
  });
  it.each(planCases.guideDays)("longest guide for $plan", (c) => { expect(maxGuideDays(c.plan as Plan | null)).toBe(c.expect); });
  it.each(planCases.words)("$plan with $words words", (c) => {
    const { plan, words, ...expected } = c;
    expect(wordLimit(plan as Plan | null, words)).toEqual(expected);
  });
});

import { hintHasEnglish, hintWords, shortMeaning } from "../hints";
import hintCases from "./hints.cases.json";
import type { Level } from "../progress";
describe("English in hints by level (shared cases)", () => {
  it.each(hintCases.english)("$level", (c) => {
    expect([0, 1, 2].map((i) => hintHasEnglish(c.level as Level, i, 3))).toEqual(c.threeHints);
    expect(hintHasEnglish(c.level as Level, 0, 1)).toBe(c.flashcardHint);
  });
  it.each(hintCases.meanings)("short meaning of $meaning", (c) => { expect(shortMeaning(c.meaning)).toBe(c.expect); });
  it.each(hintCases.words)("$sentence asking $target", (c) => {
    const target = BUILT_IN.find((w) => w.hangul === c.target)!;
    expect(hintWords(c.sentence, target, BUILT_IN)).toEqual(c.expect);
  });
});

import { ANYWHERE_WORDS, WHOLE_WORDS, nameAllowed } from "../names";
import nameCases from "./names.cases.json";
describe("name and username word filter (shared cases)", () => {
  it("uses the shared lists", () => {
    expect(ANYWHERE_WORDS).toEqual(nameCases.anywhere);
    expect(WHOLE_WORDS).toEqual(nameCases.whole);
  });
  it.each(nameCases.cases)("$text → $allowed", ({ text, allowed }) => {
    expect(nameAllowed(text)).toBe(allowed);
  });
});

describe("hints for a beginner: every word has English except the one being asked about", () => {
  it("covers every built-in example sentence", () => {
    const missing: string[] = [];
    for (const w of BUILT_IN) for (const ex of w.examples ?? []) {
      for (const hw of hintWords(ex.korean, w, BUILT_IN)) {
        if (!hw.target && hw.english === null && /[가-힣]/.test(hw.text)) missing.push(`${hw.text} in ${ex.korean}`);
      }
    }
    expect(missing).toEqual([]);
  });
});

import { streakHeat } from "../streak";
import streakCases from "./streak.cases.json";
describe("streak star colour (shared cases)", () => {
  it.each(streakCases.cases)("$days days → $heat", ({ days, heat }) => { expect(streakHeat(days)).toBe(heat); });
});

import { NO_SUBSCRIPTION, cancelMessage, checkoutLabel, checkoutLead, checkoutNote, deleteNotice, hasSubscription, subscriptionEnded, readSubscription,
  subscriptionLine, welcomeMessage, yearlySaving, type Subscription } from "../subscription";
import subscriptionCases from "./subscription.cases.json";

describe("subscription (shared cases)", () => {
  const ms = (iso: string | null | undefined) => (iso ? Date.parse(iso) : null);
  it.each(subscriptionCases.read)("reads $raw", (c) => {
    const sub = readSubscription(JSON.parse(c.raw));
    expect({ ...sub, renewsAt: ms(sub.renewsAt), trialEnd: ms(sub.trialEnd) })
      .toEqual({ ...c.expect, renewsAt: ms(c.expect.renewsAt), trialEnd: ms(c.expect.trialEnd) });
  });
  it.each(subscriptionCases.lines)("line for $sub.source $sub.status", (c) => {
    const sub: Subscription = { ...NO_SUBSCRIPTION, ...(c.sub as Partial<Subscription>) };
    expect(subscriptionLine(sub, c.price)).toBe(c.expect);
  });
  it.each(subscriptionCases.terms)("terms with trial $trial", (c) => {
    expect(checkoutLead(c.trial)).toBe(c.before);
    expect(checkoutNote(c.trial)).toBe(c.after);
  });
  it.each(subscriptionCases.labels)("label with trial $trial", (c) => { expect(checkoutLabel(c.trial)).toBe(c.expect); });
  it.each(subscriptionCases.saving)("saving $monthly / $yearly", (c) => { expect(yearlySaving(c.monthly, c.yearly)).toBe(c.expect); });
  const sub = (c: { sub: unknown }): Subscription => ({ ...NO_SUBSCRIPTION, ...(c.sub as Partial<Subscription>) });
  it.each(subscriptionCases.cancel)("cancel message for $sub.status", (c) => { expect(cancelMessage(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.delete)("delete notice for $sub.source $sub.status", (c) => { expect(deleteNotice(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.shown)("shown for $sub.source $sub.status", (c) => { expect(hasSubscription(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.ended)("ended for $sub.source $sub.status", (c) => { expect(subscriptionEnded(sub(c))).toBe(c.expect); });
  it.each(subscriptionCases.welcome)("welcome for $sub.source $sub.status", (c) => { expect(welcomeMessage(sub(c), c.price)).toBe(c.expect); });
});

import { readRomanized, spellsKorean } from "../romanized";
import romanizedCases from "./romanized.cases.json";

describe("romanized Korean (shared cases)", () => {
  const words = romanizedCases.words as unknown as Word[];
  it.each(romanizedCases.read)("reads $text", (c) => { expect(readRomanized(c.text, words)).toBe(c.expect); });
  it.each(romanizedCases.spells)("$text spells $korean", (c) => { expect(spellsKorean(c.text, c.korean)).toBe(c.expect); });
});

import { deromanize, koreanLexicon } from "../deromanize";
import { soundsOut } from "../romanized";
import deromanizeCases from "./deromanize.cases.json";
import builtInWords from "../words.json";

describe("deromanize (shared cases)", () => {
  const lexicon = koreanLexicon(builtInWords as unknown as Word[]);
  it.each(deromanizeCases.cases)("reads $text", (c) => { expect(deromanize(c.text, lexicon)).toBe(c.expect); });
  it.each(deromanizeCases.soundsOut)("$korean sounds out $text", (c) => { expect(soundsOut(c.text, c.korean)).toBe(c.expect); });
});

import { noteRomanization } from "../noteMarkup";
import { romanize as romanizeKorean } from "../romanizer";
import noteRomanizationCases from "./noteRomanization.cases.json";

describe("note romanization (shared cases)", () => {
  it.each(noteRomanizationCases.cases)("$line", (c) => {
    expect(noteRomanization(noteBlocks(c.line)[0], romanizeKorean)).toBe(c.expect);
  });
});

import { cellParts, noteLineParts, noteMeaning } from "../noteMarkup";
import noteLinesCases from "./noteLines.cases.json";

describe("note lines (shared cases)", () => {
  it.each(noteLinesCases.noteMeaning)("$form on $line", (c) => {
    expect(noteMeaning(c.form, noteBlocks(c.line)[0], romanizeKorean)).toBe(c.expect);
  });
  const joined = (spans: { text: string }[] | null) => (spans ? spans.map((s) => s.text).join("") : null);
  it.each(noteLinesCases.cases)("$line", (c) => {
    const parts = noteLineParts(noteBlocks(c.line)[0], romanizeKorean);
    expect(parts && { ...(parts.lead ? { lead: joined(parts.lead) } : {}), korean: joined(parts.korean),
      romanization: parts.romanization, english: joined(parts.english) }).toEqual(c.expect);
  });
  it.each(noteLinesCases.cellParts)("cell $cell", (c) => {
    const parts = cellParts(noteBlocks(`| ${c.cell} |\n|---|`)[0].rows![0][0]);
    expect({ korean: joined(parts.korean), romanization: parts.romanization, english: parts.english })
      .toEqual({ korean: c.korean, romanization: c.romanization, english: c.english ?? null });
  });
});

import { answerTiles, checkChoice, checkSpoken, checkTiles, choiceRows, itemAnswerText, normalizeAnswer, optionParts, practiceKey,
  practiceMode, practiceShuffle, promptBlank, sectionScore, type PracticeItem, type PracticeSection } from "../practice";
import practiceCases from "./practice.cases.json";

describe("practice (shared cases)", () => {
  it.each(practiceCases.mode)("mode $item.prompt", (c) => { expect(practiceMode(c.item)).toBe(c.expect); });
  it.each(practiceCases.normalize)("normalize $input", (c) => { expect(normalizeAnswer(c.input)).toBe(c.expect); });
  it("normalizes decomposed Hangul", () => {
    expect(practiceCases.nfd.input).not.toBe(practiceCases.nfd.expect);
    expect(normalizeAnswer(practiceCases.nfd.input)).toBe(practiceCases.nfd.expect);
  });
  it.each(practiceCases.spoken)("spoken $heard", (c) => { expect(checkSpoken(c.item as PracticeItem, c.heard)).toBe(c.expect); });
  it.each(practiceCases.choice)("choice $picked", (c) => { expect(checkChoice(c.item as PracticeItem, c.picked)).toBe(c.expect); });
  it.each(practiceCases.options)("option $option, romanization $romanization", (c) => {
    expect(optionParts(c.option, c.romanization)).toEqual(c.expect);
  });
  it.each(practiceCases.rows)("rows $options, romanization $romanization", (c) => { expect(choiceRows(c.options, c.romanization)).toBe(c.expect); });
  it.each(practiceCases.tiles)("tiles $item.answer", (c) => { expect(answerTiles(c.item as PracticeItem)).toEqual(c.expect); });
  it.each(practiceCases.placed)("placed $placed", (c) => { expect(checkTiles(c.item as PracticeItem, c.placed)).toBe(c.expect); });
  it.each(practiceCases.shuffle)("shuffle $seed", (c) => { expect(practiceShuffle(c.list, c.seed)).toEqual(c.expect); });
  it.each(practiceCases.blank)("blank $prompt", (c) => { expect(promptBlank(c.prompt)).toEqual(c.expect); });
  it.each(practiceCases.answerText)("answer text $item.prompt", (c) => { expect(itemAnswerText(c.item as PracticeItem)).toBe(c.expect); });
  it.each(practiceCases.keys)("key $section.$item", (c) => { expect(practiceKey(c.section, c.item)).toBe(c.expect); });
  it.each(practiceCases.score)("score $section.title", (c) => {
    expect(sectionScore(c.section as PracticeSection, c.index, c.attempts as unknown as Record<string, { correct: boolean | null }>)).toEqual(c.expect);
  });
});

import { deleteAt, indentLines, lineStyle, newLine, removeMarker, replaceText, savedText, setLineStyle, toggleInline, type Edit, type InlineStyle, type LineStyle } from "../noteFormat";
import noteFormatCases from "./noteFormat.cases.json";

describe("note formatting (shared cases)", () => {
  it.each(noteFormatCases.style)("$style: $text", (c) => {
    expect(setLineStyle(c.text, c.start, c.end, c.style as LineStyle)).toEqual(c.expect);
  });
  it.each(noteFormatCases.lineStyle)("$line", (c) => { expect(lineStyle(c.line)).toBe(c.expect); });
  it.each(noteFormatCases.enter)("enter in $text at $at", (c) => { expect(newLine(c.text, c.at)).toEqual(c.expect); });
  it.each(noteFormatCases.indent)("indent $by: $text", (c) => { expect(indentLines(c.text, c.start, c.end, c.by as 1 | -1)).toEqual(c.expect); });
  it.each(noteFormatCases.backspace)("backspace in $text at $at", (c) => { expect(removeMarker(c.text, c.at)).toEqual(c.expect); });
  it.each(noteFormatCases.inline)("$style: $text ($start-$end)", (c) => {
    expect(toggleInline(c.text, c.start, c.end, c.style as InlineStyle)).toEqual(c.expect);
  });
  it.each(noteFormatCases.saved)("saved: $text", (c) => { expect(savedText(c.text)).toBe(c.expect); });
  /** One key pressed, or something selected or pasted. */
  const press = (e: Edit, [what, a, b]: string[]): Edit => {
    switch (what) {
      case "type": return replaceText(e.text, e.start, e.end, a);
      case "enter": return newLine(e.text, e.start, e.end);
      case "select": return { text: e.text, start: Number(a), end: Number(b) };
      case "bold": case "underline": return toggleInline(e.text, e.start, e.end, what);
      default: return e.start !== e.end ? replaceText(e.text, e.start, e.end, "") : deleteAt(e.text, e.start, what === "back" ? -1 : 1);
    }
  };
  it.each(noteFormatCases.typing)("$name", (c) => {
    expect((c.steps as string[][]).reduce(press, { text: c.text, start: c.start, end: c.end })).toEqual(c.expect);
  });
  it.each(noteFormatCases.random)("random keys → $expect.text", (c) => {
    expect((c.steps as string[][]).reduce(press, { text: c.text, start: c.text.length, end: c.text.length })).toEqual(c.expect);
  });
});

describe("challenge settings (same cases as the iPhone and Android apps)", () => {
  it("reads and writes settings", () => {
    for (const c of challengeCases.read) expect(readChallengeSettings(c.stored), JSON.stringify(c.stored)).toEqual(c.settings);
    for (const c of challengeCases.write) expect(writeChallengeSettings(c.settings)).toEqual(c.stored);
  });
  it("knows which rules it can play by", () => {
    for (const c of challengeCases.playable) expect(challengePlayable(c.settings), JSON.stringify(c.settings)).toBe(c.playable);
  });
  it("labels duels and challenges", () => {
    for (const c of challengeCases.duelLine) expect(duelRulesLine(c.settings)).toBe(c.line);
    for (const c of challengeCases.title) expect(challengeTitle(c.days)).toBe(c.title);
  });
});

import levelCases from "./wordLevel.cases.json";
import { LEVELS } from "../models";
import { levelPool, wordOfTheDay } from "../wordOfDay";

describe("word levels (shared cases)", () => {
  it("every built-in word has a level, with these counts", () => {
    expect(BUILT_IN.every((w) => w.level && LEVELS.includes(w.level))).toBe(true);
    expect(Object.fromEntries(LEVELS.map((l) => [l, BUILT_IN.filter((w) => w.level === l).length]))).toEqual(levelCases.counts);
  });
  it("a level's pool is its words, plus the level directly below when it has fewer than a year's worth", () => {
    for (const level of levelCases.levels as Level[]) {
      const pool = levelPool(BUILT_IN, level);
      expect(pool.length, level).toBe(levelCases.pools[level]);
      const i = LEVELS.indexOf(level);
      const allowed = levelCases.counts[level] >= levelCases.poolMin || i === 0 ? [level] : [level, LEVELS[i - 1]];
      expect(pool.every((w) => allowed.includes(w.level!)), level).toBe(true);
    }
  });
  it.each(levelCases.days)("word of the day by level on $day", (c) => {
    for (const level of levelCases.levels as Level[]) {
      expect(wordOfTheDay(c.day, BUILT_IN, level)?.id, level).toBe((c as Record<string, string>)[level]);
    }
  });
  it.each(levelCases.pinned)("$note", (c) => {
    expect(wordOfTheDay(c.day, BUILT_IN, c.level as Level, c.saved)?.id).toBe(c.expect);
  });
});

import { noteExamples, noteSections, noteWordCount, withoutRomanization, withoutRomanizationText } from "../noteMarkup";
import { isRomanization } from "../romanized";
import noteExtrasCases from "./noteExtras.cases.json";

describe("newer guide days (shared cases)", () => {
  const joined = (spans: { text: string }[] | null) => (spans ? spans.map((s) => s.text).join("") : null);
  it.each(noteExtrasCases.examples)("examples: $line", (c) => {
    const parts = noteExamples(noteBlocks(c.line)[0], romanizeKorean);
    expect(parts && parts.map((e) => ({ ...(e.lead ? { lead: joined(e.lead) } : {}), korean: joined(e.korean),
      romanization: e.romanization, english: joined(e.english) }))).toEqual(c.expect);
  });
  it("a line with one example gives what noteLineParts gives", () => {
    for (const c of noteLinesCases.cases) {
      const block = noteBlocks(c.line)[0];
      const one = noteLineParts(block, romanizeKorean);
      const many = noteExamples(block, romanizeKorean);
      if (one && many?.length === 1) expect(many[0]).toEqual(one);
    }
  });
  it.each(noteExtrasCases.isRomanization)("$text after $korean", (c) => {
    expect(isRomanization(c.text, c.korean, c.likely)).toBe(c.expect);
  });
  it.each(noteExtrasCases.withoutRomanization)("without romanization: $input", (c) => {
    expect(withoutRomanizationText(c.input)).toBe(c.expect);
  });
  it.each(noteExtrasCases.withoutRomanizationSpans)("without romanization (spans): $line", (c) => {
    expect(withoutRomanization(noteBlocks(c.line)[0].spans)).toEqual(c.expect);
  });
  it.each(noteExtrasCases.wordCount)("word count: $text", (c) => { expect(noteWordCount(c.text)).toBe(c.expect); });
  it.each(noteExtrasCases.sections)("sections: $input", (c) => {
    expect(noteSections(noteBlocks(c.input)).map((g) => ({ heading: g.heading ? joined(g.heading.spans) : null, blocks: g.blocks.length })))
      .toEqual(c.expect);
  });
});
