import type { GuideSessionRow, GuideTaskRow, StudyGuideRow } from "../../core/models";
import type { PracticeSection } from "../../core/practice";
import type { LanguageCode, LearningCode } from "../../lib/languages";

// The guide anyone can open without signing in (/sample-guide): a week made from one lesson's notes, as Claude would write and
// save it on a free account. What's in Korean is here, the same for everyone; the rest is in <language>.json. Korean speakers get a
// week of English instead, as their pages are about learning that.

/** The languages it's written in: the public pages are in these (site/pages.ts). */
export const SAMPLE_LANGUAGES: readonly LanguageCode[] = ["en", "it", "es", "zh-Hans", "ja", "ko"];

export interface SampleText {
  title: string;
  /** One point per line. */
  overview: string;
  /** What the learner sent: the tutor's notes, line by line, and what they asked for. */
  lesson: string[];
  request: string;
  days: {
    title: string; goals: string[]; tasks: string[]; notes: string;
    /** The exercises' parts, their items in the order of DAYS below. */
    practice: { title: string; instructions?: string; prompts: string[]; hints?: (string | null)[] }[];
  }[];
}

interface Item { mode: "choice" | "tiles" | "reveal"; answer: string; options?: string[]; distractors?: string[] }
interface Day { day: number; minutes: number; type?: "homework" | "review" | "lesson"; words: string[]; practice: Item[][] }

const pick = (answer: string, ...others: string[]): Item => ({ mode: "choice", answer, options: [answer, ...others] });
const build = (answer: string, ...distractors: string[]): Item => ({ mode: "tiles", answer, distractors });
const show = (answer: string): Item => ({ mode: "reveal", answer });

/** What of a guide is in the language it teaches: the exercises' answers and the words. Day 3 is a rest day. */
export interface Lesson {
  learning: LearningCode; tutor: string; days: readonly Day[];
  /** Which day a line of the tutor's notes became (SampleText.lesson, from 0), in the order the home page shows it (site/notesToPlan.ts). */
  became: readonly { line: number; day: number }[];
  /** Verbs from those notes, for the home page to put in the past (site/PastForm.tsx), and the day that teaches it. */
  past: { day: number; verbs: readonly PastVerb[] };
}
/** A verb's past in pieces: `keep` stays, `drop` falls off the end, and `add` joins. In Korean `slide` also goes under the last letter of what
 *  stays, which turns `from` into `to`: 가요 loses 요, ㅆ makes 가 into 갔, and 어요 follows. */
export interface PastVerb { keep: string; from?: string; to?: string; slide?: string; drop: string; add: string }

const KOREAN: Lesson = { learning: "ko", tutor: "Jisoo",
  became: [{ line: 1, day: 1 }, { line: 3, day: 2 }, { line: 2, day: 4 }, { line: 5, day: 5 }],
  past: { day: 2, verbs: [{ keep: "", from: "가", slide: "ㅆ", to: "갔", drop: "요", add: "어요" }, { keep: "먹", from: "어", slide: "ㅆ", to: "었", drop: "요", add: "어요" },
    { keep: "", from: "해", slide: "ㅆ", to: "했", drop: "요", add: "어요" }] },
  days: [
  { day: 1, minutes: 25, words: ["주말", "토요일", "학교", "집", "시장", "바다", "친구", "가다", "오다"], practice: [
    [pick("에", "를", "이"),
      pick("오늘 시장에 가요. (oneul sijange gayo.)", "오늘에 시장에 가요. (oneure sijange gayo.)", "오늘 시장이 가요. (oneul sijangi gayo.)"),
      pick("에", "에서")],
    [build("주말에 바다에 가요.", "바다가"), build("친구가 집에 와요.", "집이")],
    [show("시장에 가요. (sijange gayo.)")],
  ] },
  { day: 2, minutes: 30, words: ["어제", "영화", "커피", "보다", "먹다", "마시다", "만나다", "하다"], practice: [
    [pick("갔어요", "가요", "가었어요"), pick("먹었어요", "먹았어요", "먹어요"), pick("마셨어요", "마셔요", "마샀어요"), pick("했어요", "하었어요", "해요")],
    [build("어제 영화를 봤어요.", "봐요"), build("친구하고 커피를 마셨어요.", "커피가")],
    [show("친구를 만났어요. (chingureul mannasseoyo.)")],
  ] },
  { day: 4, minutes: 25, words: ["카페", "공원", "과일", "사다", "쉬다", "공부하다", "운동하다"], practice: [
    [pick("에", "에서"), pick("에서", "에"), pick("에", "에서"), pick("에서", "에")],
    [build("시장에서 과일을 샀어요.", "시장에")],
    [show("집에서 공부했어요. (jibeseo gongbuhaesseoyo.)")],
  ] },
  { day: 5, minutes: 30, type: "homework", words: ["일요일", "혼자", "사진", "찍다", "식당", "저녁", "책", "읽다", "재미있다"], practice: [
    [build("토요일에 친구하고 바다에 갔어요.", "바다에서"), build("일요일에 집에서 책을 읽었어요.", "집에")],
    [pick("에서", "에"), pick("재미있었어요", "재미있어요", "재미있다")],
  ] },
  { day: 6, minutes: 20, type: "review", words: ["맛있다"], practice: [
    [pick("공원에서 친구를 만났어요. (gongwoneseo chingureul mannasseoyo.)", "공원에 친구를 만났어요. (gongwone chingureul mannasseoyo.)",
      "공원에서 친구를 만나요. (gongwoneseo chingureul mannayo.)"), pick("쉬었어요", "쉬았어요", "쉬어요")],
    [build("일요일에 책을 샀어요.", "사요")],
    [show("바다에 갔어요. (badae gasseoyo.)")],
  ] },
  { day: 7, minutes: 60, type: "lesson", words: ["누구", "어디", "뭐"], practice: [] },
] };

const ENGLISH: Lesson = { learning: "en", tutor: "Emma",
  became: [{ line: 1, day: 1 }, { line: 2, day: 2 }, { line: 3, day: 4 }, { line: 6, day: 5 }],
  past: { day: 1, verbs: [{ keep: "work", drop: "", add: "ed" }, { keep: "stud", drop: "y", add: "ied" }] },
  days: [
  { day: 1, minutes: 25, words: ["yesterday", "weekend", "friend", "room", "work", "study", "clean", "cook", "visit"], practice: [
    [pick("worked", "work", "working"),
      pick("We cooked dinner yesterday.", "We cook dinner yesterday.", "We did cooked dinner yesterday."),
      pick("study", "studied")],
    [build("I cleaned my room yesterday.", "clean"), build("She studied at home.", "studies")],
    [show("I visited a friend.")],
  ] },
  { day: 2, minutes: 30, words: ["go", "eat", "see", "meet", "buy", "have", "movie", "lunch", "Saturday", "together"], practice: [
    [pick("went", "goed", "goes"), pick("ate", "eated", "eats"), pick("saw", "seed", "sees"), pick("bought", "buyed", "buys")],
    [build("I saw a movie on Saturday.", "see"), build("We ate lunch together.", "eat")],
    [show("I met a friend.")],
  ] },
  { day: 4, minutes: 25, words: ["market", "park", "café", "beach", "house", "fruit", "come", "early"], practice: [
    [pick("to", "at"), pick("at", "to"), pick("at", "to"), pick("to", "at")],
    [build("I bought fruit at the market.", "to")],
    [show("I studied at home.")],
  ] },
  { day: 5, minutes: 30, type: "homework", words: ["Sunday", "alone", "photo", "take", "restaurant", "dinner", "book", "read", "fun"], practice: [
    [build("I went to the beach with a friend on Saturday.", "at"), build("I read a book at home on Sunday.", "to")],
    [pick("at", "to"), pick("was", "is")],
  ] },
  { day: 6, minutes: 20, type: "review", words: ["delicious"], practice: [
    [pick("I met a friend at the park.", "I met a friend to the park.", "I meet a friend at the park."), pick("took", "taked", "takes")],
    [build("I bought a book on Sunday.", "buy")],
    [show("I went to the beach.")],
  ] },
  { day: 7, minutes: 60, type: "lesson", words: ["who", "where", "how"], practice: [] },
] };
export const TOTAL_DAYS = 7;

/** The one on the pages in this language: what they're about learning (taughtTo in lib/languages.ts). */
export const lessonIn = (language: LanguageCode): Lesson => (language === "ko" ? ENGLISH : KOREAN);

/** The guide as the site keeps one, starting on `start` (YYYY-MM-DD). */
export function sampleGuide(text: SampleText, { days, tutor }: Lesson, start: string): { guide: StudyGuideRow; sessions: GuideSessionRow[]; tasks: GuideTaskRow[] } {
  const updated_at = `${start}T00:00:00Z`, id = "sample";
  const practice = (day: Day, own: SampleText["days"][number]): PracticeSection[] => day.practice.map((items, part) => {
    const { title, instructions, prompts, hints } = own.practice[part];
    return { title, instructions, items: items.map((item, n) => ({ ...item, prompt: prompts[n], hint: hints?.[n] ?? undefined })) };
  });
  return {
    guide: { id, title: text.title, overview: text.overview, start_date: start, total_days: TOTAL_DAYS, source_summary: "", tutor, created_at: updated_at, updated_at },
    sessions: days.map((day, n) => ({ id: `${id}-${day.day}`, guide_id: id, day_number: day.day, title: text.days[n].title, goals: text.days[n].goals,
      grammar_notes: text.days[n].notes, vocabulary: day.words, practice: practice(day, text.days[n]), notes_format: 2, day_type: day.type ?? "study",
      minutes: day.minutes, updated_at })),
    tasks: days.flatMap((day, n) => text.days[n].tasks.map((task, position) => ({ id: `${id}-${day.day}-${position}`, session_id: `${id}-${day.day}`, guide_id: id,
      position, text: task, done: false, updated_at }))),
  };
}
