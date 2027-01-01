// The pictures on korimal.com, in every language of the public pages: public/pictures/<language>/. Take them again when the look of what's in
// them has changed, and look at them before they go in. On the home page they're beside texts that say what they show (src/site/Home.tsx).
//
//   node tests/pictures.mjs                   card.jpg, which a chat shows for a link: the top of the home page
//   node tests/pictures.mjs it                one language's
//   node tests/pictures.mjs accounts <file>   the made-up account for the app's own pictures, as the iPhone app's tests open one. The pictures
//                                             in the App Store and Google Play show it too (Design/store in malchingu-swift)
//
// iphone-today, ipad-flashcard and iphone-stats.webp are the iPhone and iPad app itself, from Xcode's simulators on a Mac (iPhone 18 Pro and
// iPad Air 11-inch, upright, at 9:41): its tests start it with that account (KTalkTests/sample-accounts.json) and photograph the screen.
// They're 720 pixels wide on an iPhone and 860 on an iPad, as WebP of under 100 KB.
import { readFileSync, writeFileSync } from "node:fs";
import { lessonIn, SAMPLE_LANGUAGES, sampleGuide } from "../src/site/sample/guide.ts";

const json = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")), wanted = process.argv.slice(2);

/** Someone two weeks in: the sample guide's second day, a streak, and some words known well. "{day-3}" and "{now-60}" are filled in by the test. */
function account(language) {
  const lesson = lessonIn(language), { learning } = lesson, now = "{now-3600}", row = { created_at: now, updated_at: now, learning }, ago = (n) => `{day${n ? `-${n}` : "+0"}}`;
  const { guide, sessions, tasks } = sampleGuide(json(`../src/site/sample/${language}.json`), lesson, "2027-01-01");
  const ids = [guide, ...sessions, ...tasks].map((r) => r.id), id = (of) => `55555555-5555-4555-8555-${String(ids.indexOf(of) + 1).padStart(12, "0")}`;
  const beginners = learning === "ko" ? json("../src/core/words.json").filter((w) => w.level === "beginner").map((w) => w.id)
    : json(`../src/core/learn/${learning}.json`).words.map((line) => line.split("¦")).filter(([, , level]) => level === "beginner").map(([word]) => `b-${learning}:${word}`);
  // Two friends, and a duel that all three have played: for the stores' pictures. No username, name or picture is anyone's.
  const people = [["99999999-9999-4999-8999-999999999991", "Minji", "minji", "Rocket"], ["99999999-9999-4999-8999-999999999992", "Jin", "jin", "Chess"]];
  const friends = people.map(([user_id, name, username, avatar], n) => ({ id: `66666666-6666-4666-8666-00000000002${n + 1}`, user_id, direction: "outgoing",
    status: "accepted", username, name, avatar, level: "beginner", email: null, created_at: now }));
  const cards = [["b-가다", "to go"], ["b-먹다", "to eat"], ["b-마시다", "to drink"], ["b-만나다", "to meet"], ["b-자다", "to sleep"]];
  const played = ([user_id, name, username, avatar], right, rest) => ({ user_id, me: false, host: false, name, username, avatar, accepted: true, done: true,
    score: [...right].filter((r) => r === "1").length, correct: 0, total: 0, answers: cards.map(([word_id, answer], n) => ({ word_id, answer: right[n] === "1" ? answer : "", correct: right[n] === "1" })), ...rest });
  const duel = { id: "77777777-7777-4777-8777-000000000001", kind: "duel", status: "active", sent: true, friend_id: people[0][0], friend_username: null, friend_name: null,
    friend_avatar: null, words: cards.map(([word]) => word), start_day: null, end_day: null, my_score: null, their_score: null, my_done: true, their_done: true,
    my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, created_at: now, settings: { v: 1, cards: 5, seconds: 20, hints: true, days: 7 },
    players: [played(["44444444-4444-4444-8444-444444444444", "Alex", "alex", "Astro"], "11111", { me: true, host: true }), played(people[0], "11011"), played(people[1], "10110")] };
  return { rpc: { my_plan: { plan: "pro" }, my_friends: friends, my_challenges: [duel] }, tables: {
    profiles: [{ ...row, name: "Alex", avatar: "Astro", language, display: "both", tour_done: true, deck_size: 10, flashcard_types: ["verb"], flashcard_levels: ["beginner"], flashcard_forms: ["dictionary"], flashcard_hints: true }],
    public_profiles: [{ username: "alex" }],
    study_guides: [{ ...row, ...guide, created_at: now, updated_at: now, id: id(guide.id), start_date: ago(1) }],
    guide_sessions: sessions.map((s) => ({ ...row, ...s, updated_at: now, id: id(s.id), guide_id: id(s.guide_id) })),
    guide_tasks: tasks.map((t) => ({ ...row, ...t, updated_at: now, id: id(t.id), session_id: id(t.session_id), guide_id: id(t.guide_id), done: t.session_id === "sample-1" || (t.session_id === "sample-2" && t.position === 0) })),
    custom_words: [], user_notes: [], saved_translations: [], daily_quiz: [], practice_attempts: [], connector_tokens: [{ token: "kt_picture" }],
    word_progress: beginners.slice(40, 132).map((word_id, n) => ({ ...row, word_id, streak: [5, 4, 3, 1, 2, 0, 6][n % 7], best_streak: [6, 4, 3, 2, 2, 1, 7][n % 7],
      correct: 3 + (n % 5), wrong: n % 3, dont_know: n % 4 ? 0 : 1, hints_used: 0, first_reviewed: now, last_reviewed: now })),
    study_days: [9, 18, 24, 31, 12, 27, 35, 22, 16, 29, 33, 20, 26, 38].map((reviews, n) => ({ learning, updated_at: now, day: ago(n), reviews, correct: Math.round(reviews * (0.72 + (n % 4) * 0.05)),
      quiz_answers: n ? 1 : 0, flashcard_answers: n ? reviews - 1 : reviews, dont_know: n % 3, hints_used: 1 })),
  } };
}

if (wanted[0] === "accounts") writeFileSync(wanted[1], JSON.stringify(Object.fromEntries(SAMPLE_LANGUAGES.map((l) => [l, account(l)]))));
else {
  const { signedOut, site, test } = await import("./browser/lib/korimal.mjs");
  for (const language of SAMPLE_LANGUAGES.filter((l) => !wanted.length || wanted.includes(l))) test(`The card of a link in ${language}`, async () => {
    // The top of the home page without its buttons.
    const link = await (await signedOut({ reducedMotion: "reduce", locale: language, viewport: { width: 1200, height: 630 } })).newPage();
    await link.goto(site + (language === "en" ? "" : json("../src/site/addresses.json")[language]));
    await link.addStyleTag({ content: ".site-bar, .hero-buttons, .site-main > :not(.hero), .site-footer { display: none !important; } .site { min-height: 630px; gap: 0; line-height: 1.5; } .site-main { justify-content: center; } .hero { padding: 0 24px; } .day-list .small { display: none; } .day-list .day-item { padding: 7px 8px; }" });
    await link.evaluate(() => document.fonts.ready);
    await link.waitForTimeout(300);
    await link.screenshot({ path: new URL(`../public/pictures/${language}/card.jpg`, import.meta.url).pathname, type: "jpeg", quality: 84 });
  });
}
