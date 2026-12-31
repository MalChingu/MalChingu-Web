// The made-up accounts the browser tests sign in to. Nobody real: every id, name and word is written here.
import "./clock.mjs";

export const USER = "44444444-4444-4444-8444-444444444444";
export const GUIDE = "55555555-5555-4555-8555-555555555555";
export const FRIEND = "99999999-9999-4999-8999-999999999991";
/** The seven pictures to choose from. */
export const PRESETS = ["Astro", "Bolt", "Camera", "Chess", "Coffee", "Game", "Rocket"];

const p = (n) => String(n).padStart(2, "0");
/** A day as the site saves it: 2026-12-25, in this computer's time zone. */
export const dayOf = (d) => `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
export const today = dayOf(new Date());
export const stamp = new Date().toISOString();

/** Words someone knows (right three times in a row, some time ago), for `word_progress`: 50 make them an Upper Beginner, 150 Intermediate and
 *  400 Advanced. They're in no list. */
export const knownWords = (count, learning = "ko") => Array.from({ length: count }, (_, i) => ({ user_id: USER, word_id: `b-known${i}`, learning, streak: 0, best_streak: 3,
  correct: 3, wrong: 0, dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, updated_at: stamp }));

/** An account that just signed in for the first time: a name, one guide of two days and its two words. */
const fresh = () => ({
  // Every setting is its own column.
  profiles: [{ user_id: USER, name: "Test Learner", display: "both", word_notification: true, word_notification_minutes: 540, updated_at: stamp }],
  custom_words: [
    { id: "77777777-7777-4777-8777-777777777771", user_id: USER, hangul: "바다", romanization: "bada", meanings: ["sea", "ocean"], pos: "noun",
      examples: [{ korean: "바다에 가요.", romanization: "badae gayo.", english: "I go to the sea." }], tenses: null, source: "claude",
      guide_id: GUIDE, day_number: 1, created_at: stamp, updated_at: stamp },
    { id: "77777777-7777-4777-8777-777777777772", user_id: USER, hangul: "역", romanization: "yeok", meanings: ["station"], pos: "noun",
      examples: [], tenses: null, source: "claude", guide_id: GUIDE, day_number: 2, created_at: stamp, updated_at: stamp },
  ],
  word_progress: [],
  study_days: [],
  study_guides: [{ id: GUIDE, user_id: USER, title: "Travel Basics: Greetings, Directions and Asking for Help", overview: "A short test guide for greetings and directions. Day 1 covers hello and goodbye. Day 2 asks for the station.", start_date: today, total_days: 2,
    source_summary: "", created_at: stamp, updated_at: stamp }],
  guide_sessions: [
    { id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, day_number: 1, title: "Greetings", goals: ["Say hello"], grammar_notes: "Use 안녕하세요 with strangers.", vocabulary: ["바다"], updated_at: stamp },
    { id: "66666666-6666-4666-8666-666666666662", guide_id: GUIDE, user_id: USER, day_number: 2, title: "Directions", goals: [], grammar_notes: "", vocabulary: ["역"], updated_at: stamp },
  ],
  guide_tasks: [
    { id: "88888888-8888-4888-8888-888888888881", session_id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, position: 0, text: "Read the greetings list", done: false, updated_at: stamp },
    { id: "88888888-8888-4888-8888-888888888882", session_id: "66666666-6666-4666-8666-666666666661", guide_id: GUIDE, user_id: USER, position: 1, text: "Practice the vocabulary", done: false, updated_at: stamp },
    { id: "88888888-8888-4888-8888-888888888883", session_id: "66666666-6666-4666-8666-666666666662", guide_id: GUIDE, user_id: USER, position: 0, text: "Ask for the station", done: false, updated_at: stamp },
  ],
  connector_tokens: [],
  daily_quiz: [], daily_quiz_languages: [],
  user_notes: [],
  saved_translations: [],
  public_profiles: [],
  practice_attempts: [],
});

/** The same account once it's set up: signed up, the tour seen, and a bit of studying done today (the word of the day not
 *  known, and a round of five flashcards, all wrong). */
const learner = () => {
  const rows = fresh();
  Object.assign(rows.profiles[0], { avatar: "Coffee", language: "en", learning: "ko", title: null, tour_done: true, deck_size: 5 });
  rows.public_profiles.push({ user_id: USER, username: "testlearner", level: "beginner", updated_at: stamp });
  const missed = (word, unsure, hints = 0) => ({ user_id: USER, word_id: `b-${word}`, streak: 0, best_streak: 0, correct: 0, wrong: 1, dont_know: unsure ? 1 : 0,
    hints_used: hints, first_reviewed: stamp, last_reviewed: stamp, updated_at: stamp, learning: "ko" });
  rows.word_progress.push(missed("빵", true, 2), missed("쌀", true), missed("별", false), missed("주무시다", true), missed("잠들다", false), missed("나쁘다", true));
  rows.study_days.push({ user_id: USER, day: today, reviews: 6, correct: 0, quiz_answers: 1, flashcard_answers: 5, dont_know: 4, hints_used: 2, updated_at: stamp, learning: "ko" });
  rows.daily_quiz.push({ user_id: USER, day: today, word_id: "b-빵", state: "failed", mistakes: 1, revealed_hints: [0, 2], recorded: true, updated_at: stamp });
  // One task ticked, and one removed.
  rows.guide_tasks = rows.guide_tasks.filter((t) => t.text !== "Practice the vocabulary");
  rows.guide_tasks[0].done = true;
  return rows;
};

/** `new`: about to sign up. `learner`: set up, and used today. */
export const ACCOUNTS = { new: fresh, learner };

/** The account learns Spanish too: a guide, a word, a note, a saved translation and 400 words known well. The site is in
 *  Korean all along, so none of it may show, count or change. Reads answer with it, as the database does. It's kept apart
 *  from the account's other rows, so the checks can count what's in there. */
export const SPANISH = (() => {
  const row = { user_id: USER, created_at: stamp, updated_at: stamp };
  const [guide, session] = ["55555555-5555-4555-8555-5555555555e5", "66666666-6666-4666-8666-6666666666e5"];
  return {
    study_guides: [{ ...row, id: guide, title: "Viaje a Madrid", overview: "Un viaje a Madrid.", start_date: today, total_days: 1, source_summary: "", learning: "es" }],
    guide_sessions: [{ ...row, id: session, guide_id: guide, day_number: 1, title: "Saludos en Madrid", goals: ["Llegar a Madrid"], grammar_notes: "Madrid", vocabulary: ["playa"] }],
    guide_tasks: [{ ...row, id: "88888888-8888-4888-8888-8888888888e5", session_id: session, guide_id: guide, position: 0, text: "Leer sobre Madrid", done: true }],
    custom_words: [{ ...row, id: "77777777-7777-4777-8777-7777777777e5", hangul: "playa", romanization: "", meanings: ["beach"], pos: "noun", examples: [],
      tenses: null, source: "claude", guide_id: guide, day_number: 1, learning: "es" }],
    word_progress: Array.from({ length: 400 }, (_, i) => ({ ...row, word_id: i ? `b-es-${i}` : "77777777-7777-4777-8777-7777777777e5", streak: 9, best_streak: 9,
      correct: 9, wrong: 0, dont_know: 0, hints_used: 0, first_reviewed: stamp, last_reviewed: stamp, learning: "es" })),
    user_notes: [{ ...row, id: "99999999-9999-4999-8999-9999999999e5", guide_id: null, day_number: null, section: null, body: "Preguntar por la playa", learning: "es" }],
    saved_translations: [{ ...row, id: "99999999-9999-4999-8999-9999999999e6", guide_id: null, day_number: null, source: "beach", source_lang: "en", translation: "playa",
      language: "en", learning: "es" }],
  };
})();
