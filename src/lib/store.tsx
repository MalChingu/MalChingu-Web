import { achievementProgress, earnedAchievements, type Achievement } from "../core/achievements";
import type { Session } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import type { CustomWordRow, GuideSessionRow, GuideTaskRow, PracticeAttemptRow, SavedTranslationRow, StudyGuideRow, UserNoteRow, Word } from "../core/models";
import { noteSection } from "../core/models";
import { computeStats, emptyDay, emptyProgress, estimateLevel, recordOnDay, recordOnWord,
  type Answer, type StudyDay, type WordProgress } from "../core/progress";
import { giveUp, newQuiz, revealHint, submit, isFinished, type Outcome, type QuizSession } from "../core/quiz";
import { activeCustomWords, builtInWord, builtInWords, guessableWords } from "../core/wordBank";
import { challengeNeedsMe, challengePlayers, friendLabel, isValidUsername, looksLikeEmail, namesLine, normalizeUsername, pickDuelWords,
  shortLabel,
  type BlockRow, type ChallengeRow, type DuelAnswer, type FriendStatsRow, type FriendRow, type ReportReason, type UserSearchRow } from "../core/friends";
import { dayString, wordOfTheDay as pickWordOfTheDay } from "../core/wordOfDay";
import { readPlan, type Plan } from "../core/plan";
import { msg, serverText, t, textLanguage } from "../core/text";
import { readChallengeSettings } from "../core/challengeSettings";
import { duelPool, wordIn } from "../core/duelWords";
import { inLanguage, isTranslated, otherLanguages } from "../core/learning";
import { learnedCode } from "../core/learned";
import { insist, isConnectionError } from "./insist";
import { paidPlan, readSubscription, type Interval, type PaidPlan, type Subscription } from "./subscription";
import {
  COULDNT_LOAD, currentLanguage, loadLanguage, rememberedLanguage, rememberLanguage, rememberLearning, showLanguage, takePickedLanguage, useShown, type LanguageCode, type LearningCode,
} from "./language";
import { readSettings, settingsPatch, type ProfileRow, type Settings } from "./settings";
import { CONNECTOR_BASE_URL, supabase } from "./supabase";
import { forgetAccount } from "./keptNote";
import { giveReason } from "./signIn";
import { SUSPENDED_MESSAGE, bannedRedirect, isBannedResponse, isGoneUserResponse, isMissingUserError } from "./accountGone";

// App state for a signed-in learner: everything is read from and written straight to Supabase,
// the same tables the iPhone/iPad app syncs with.

interface Data {
  /** Your row of `profiles`: the settings, one column each. */
  profile: ProfileRow;
  customWords: CustomWordRow[];
  progress: WordProgress[];
  studyDays: StudyDay[];
  guides: StudyGuideRow[];
  sessions: GuideSessionRow[];
  tasks: GuideTaskRow[];
  /** The latest attempt at each Practice item of the learner's guide days. */
  practiceAttempts: PracticeAttemptRow[];
  /** The learner's own notes and saved translations. */
  notes: UserNoteRow[];
  savedTranslations: SavedTranslationRow[];
  hasConnectorToken: boolean;
  /** The account's connector key, shared by every device. Null for links made before keys were shared. */
  connectorToken: string | null;
  /** Today's word-of-the-day quiz in each language, shared with the app so hints and the result match on every device. */
  dailyQuizzes: DailyQuizRow[];
}

/** A row of `daily_quiz` (Korean's, which the phone apps write too) or of `daily_quiz_languages`, the other languages'. */
interface DailyQuizRow {
  learning?: string;
  day: string;
  word_id: string;
  state: QuizSession["state"];
  mistakes: number;
  revealed_hints: number[];
  recorded: boolean;
  updated_at: string;
}

const EMPTY: Data = { profile: {}, customWords: [], progress: [], studyDays: [], guides: [], sessions: [], tasks: [],
  practiceAttempts: [], notes: [], savedTranslations: [], hasConnectorToken: false, connectorToken: null, dailyQuizzes: [] };

async function selectAll<T>(table: string, order: string): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await supabase.from(table).select("*").order(order).range(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    rows.push(...((data ?? []) as T[]));
    if (!data || data.length < 1000) return rows;
  }
}

const now = () => new Date().toISOString();

/** The reason an edge function gave for refusing (its replies are worded for people), else `fallback`. */
async function functionMessage(error: unknown, fallback: string): Promise<string> {
  try {
    const said = (await (error as { context?: Response })?.context?.json())?.error;
    return said ? serverText(String(said)) : t(fallback);
  } catch {
    return t(fallback);
  }
}

/** After words couldn't be translated, this long until the next try. */
const CARRY_AGAIN_MS = 10 * 60_000;

/** focus and visibilitychange events this close together are one return to the tab. */
const SAME_RETURN_MS = 1000;

/** Your own row of `public_profiles`: your username (for good once set) and level. */
interface PublicCard { username: string | null; level: string }

/** Friends, requests and challenges: loaded from the server each refresh, never kept offline. */
interface FriendsState { rows: FriendRow[]; challenges: ChallengeRow[]; blocks: BlockRow[]; stats: FriendStatsRow[]; loaded: boolean; error: string | null }
const NO_FRIENDS: FriendsState = { rows: [], challenges: [], blocks: [], stats: [], loaded: false, error: null };

export const USERNAME_RULE = msg("Use 3–20 letters, numbers, dots or underscores, starting with a letter or number.");

/** A Flashcard Duel being played: its words, the same for everyone, and its rules (from the host's challenge
 *  settings). `friend` names the others: "Ana", or "Ana and Ben". */
export interface Duel { id: string; words: Word[]; friend: string; seconds: number; hints: boolean; group: boolean }

/** A duel's words as the cards of someone learning `learning` show them. */
const duelCards = (words: Word[], learning: string): Word[] => words.map((w) => wordIn(w, learning, textLanguage()));

export interface Store {
  session: Session | null;
  ready: boolean;
  loading: boolean;
  /** The account's data has been loaded at least once since the page opened. */
  loaded: boolean;
  /** Whether the page is in the account's language, with the words of the one they learn. In a browser that hasn't shown them before it isn't
   *  until the account has loaded, and the app waits for it instead of changing a moment later. `languageFailed`: they can't be loaded. */
  languageReady: boolean;
  languageFailed: boolean;
  /** Today's quiz has been loaded, so it shows its real state instead of changing a moment later. */
  todayLoaded: boolean;
  error: string | null;
  setError: (message: string | null) => void;
  /** Whether the server has confirmed the signed-in account still exists (onboarding waits for it). */
  accountChecked: boolean;
  /** The account's data in the language they're learning; `studyDays` count every language (core/learning.ts). */
  data: Data;
  settings: Settings;
  myWords: CustomWordRow[];
  allWords: Word[];
  findWord: (id: string) => Word | null;
  progressFor: (wordID: string) => WordProgress | undefined;
  progressMap: Map<string, WordProgress>;
  stats: ReturnType<typeof computeStats>;
  level: ReturnType<typeof estimateLevel>;
  /** Titles earned so far (see core/achievements). */
  earned: Achievement[];
  wordOfTheDay: Word | null;
  dailyQuiz: QuizSession | null;
  submitDaily: (answer: string) => Outcome;
  giveUpDaily: () => void;
  revealDailyHint: (index: number) => void;
  /** Resolves to whether the answer was saved. */
  record: (wordID: string, answer: Answer, quiz?: { day: string; word_id: string }) => Promise<boolean>;
  refresh: () => Promise<void>;
  updateSettings: (change: Partial<Settings>) => Promise<void>;
  /** Changes the language to learn, and Your Language (`own`) with it when the two swap, then loads what they have in it. It
   *  waits for the server, which can refuse (once a month on Free and Pro) and deletes what the change deletes. Resolves to an
   *  error message, or null when it's done. */
  changeLearning: (to: LearningCode, own?: LanguageCode) => Promise<string | null>;
  /** Changes only Your Language; null, or why it didn't. */
  changeOwnLanguage: (own: LanguageCode) => Promise<string | null>;
  /** On Max: how many of My Words are still to be translated into the language they're learning. `waiting`: not now, it's
   *  tried again later. Null when there are none. */
  carrying: { left: number; waiting: boolean } | null;
  /** The same word in their other languages (core/learning.ts), by its id. */
  otherLanguages: (wordID: string) => ReturnType<typeof otherLanguages>;
  deleteWord: (row: CustomWordRow) => Promise<void>;
  /** False when it couldn't be saved. */
  saveNote: (note: Pick<UserNoteRow, "body" | "guide_id" | "day_number" | "section"> & { id?: string }) => Promise<boolean>;
  deleteNote: (id: string) => Promise<void>;
  saveTranslation: (t: Pick<SavedTranslationRow, "source" | "source_lang" | "translation" | "reading" | "guide_id" | "day_number">) => Promise<void>;
  deleteTranslation: (id: string) => Promise<void>;
  /** Deletes several words at once. */
  deleteWords: (ids: string[]) => Promise<void>;
  setTaskDone: (task: GuideTaskRow, done: boolean) => Promise<void>;
  /** Saves an attempt at a Practice item (`practiceKey`): what was typed (empty for reveal and free items) and whether
   *  it was right (null for a free item, checked in Translate). It replaces the item's last attempt and counts the try. */
  recordPractice: (sessionID: string, key: string, answer: string, correct: boolean | null) => Promise<void>;
  /** Removes a task from its day for good (the day keeps its other tasks). */
  removeTask: (task: GuideTaskRow) => Promise<void>;
  deleteGuide: (guide: StudyGuideRow) => Promise<void>;
  /** Edit Guide: a new title and/or start date (YYYY-MM-DD), saving only what changed. The guide keeps its length; its
   *  days move with the start. */
  editGuide: (guide: StudyGuideRow, change: { title: string; start: string; romanization?: boolean }) => Promise<void>;
  connectorURL: string | null;
  createConnectorLink: () => Promise<void>;
  revokeConnectorLink: () => Promise<void>;
  signOut: () => Promise<void>;
  /** Deletes the account and all of its data (the delete-account function), then signs out. Resolves to an error message, or null. */
  deleteAccount: () => Promise<string | null>;
  openWord: (word: Word, quiz?: boolean) => void;
  openedWord: { word: Word; quiz: boolean } | null;
  closeWord: () => void;
  // Friends. Each action resolves to an error message, or null when it worked.
  friends: FriendRow[];
  challenges: ChallengeRow[];
  friendsLoaded: boolean;
  friendsError: string | null;
  /** Your username: null with none yet, undefined until your card has loaded. */
  username: string | null | undefined;
  /** Free (2 study guides at a time) or Pro; null until loaded. Max is Pro here too. */
  plan: Plan | null;
  /** On Korimal Max: Pro, and learning several languages. */
  max: boolean;
  /** The subscription to Pro or Max (status, renewal, whether the trial is left); null until loaded. */
  subscription: Subscription | null;
  /** Reloads the plan (after checkout, while Stripe's webhook catches up). */
  refreshPlan: () => Promise<void>;
  /** Opens Stripe's checkout, or for someone on Pro who wants Max, Stripe's page that changes the subscription they have.
   *  Resolves to an error message (it leaves the page otherwise). */
  startCheckout: (plan: PaidPlan, interval: Interval) => Promise<string | null>;
  /** Opens Stripe's customer portal (Manage Subscription). Resolves to an error message (it leaves the page otherwise). */
  manageSubscription: () => Promise<string | null>;
  /** Cancel Subscription (Settings): a website subscription ends with the period that's paid for. Resolves to an error
   *  message, or null once the plan has reloaded. */
  cancelSubscription: () => Promise<string | null>;
  /** Undoes Cancel Subscription before the period ends. */
  resumeSubscription: () => Promise<string | null>;
  /** Requests to you and challenges waiting on you. */
  friendsWaiting: number;
  setUsername: (typed: string) => Promise<string | null>;
  /** Null when it couldn't be checked. */
  usernameAvailable: (name: string) => Promise<boolean | null>;
  searchUsers: (query: string) => Promise<UserSearchRow[]>;
  /** By username, or by email when it looks like one. */
  requestFriend: (typed: string) => Promise<{ error: string } | { result: "sent" | "friends" }>;
  acceptFriend: (id: string) => Promise<string | null>;
  /** Declines, cancels or removes, along with the challenges between you. */
  removeFriend: (id: string) => Promise<string | null>;
  /** People you blocked, newest first. */
  blocks: BlockRow[];
  /** Ends your friendship, requests and challenges with them; neither of you can find or add the other. */
  blockUser: (userID: string) => Promise<string | null>;
  /** Reports a friend (and blocks them): `reason` is name, picture, harassment or other. Null when it's done. */
  reportUser: (userID: string, reason: ReportReason) => Promise<string | null>;
  /** Saves feedback about the app to the feedback table. Returns an error message, or null when it's sent. */
  sendFeedback: (text: string) => Promise<string | null>;
  unblockUser: (userID: string) => Promise<string | null>;
  /** With one friend or several (up to 5), by your challenge settings. A duel starts straight away (see `duel`); a
   *  Day Challenge waits for everyone to accept. */
  challengeFriend: (friends: FriendRow[], kind: "duel" | "week") => Promise<string | null>;
  /** Cancels a duel that not everyone has played: it's deleted for everyone and isn't counted. */
  cancelDuel: (id: string) => Promise<string | null>;
  acceptChallenge: (id: string) => Promise<string | null>;
  removeChallenge: (id: string) => Promise<string | null>;
  /** Your duel score and, for going over it later, your answers. */
  submitDuel: (id: string, score: number, answers: DuelAnswer[]) => Promise<string | null>;
  /** Your record against each friend (duels and 7-Day Challenges). */
  friendStats: FriendStatsRow[];
  playDuel: (challenge: ChallengeRow) => void;
  duel: Duel | null;
  endDuel: () => void;
}

export const StoreContext = createContext<Store | null>(null);

export function useStore(): Store {
  const store = useContext(StoreContext);
  if (!store) throw new Error("useStore outside StoreProvider");
  return store;
}

export function StoreProvider({ children }: { children: ReactNode }) {
  // Everything below shows again when the language changes; what's kept with useMemo and holds words has it in its list.
  const language = useShown();
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadedFor, setLoadedFor] = useState<{ user: string; day: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** Everything in the account, in every language they learn. Pages get `shown`, the language they're in. */
  const [data, setData] = useState<Data>(EMPTY);
  const [today, setToday] = useState(dayString());
  const [openedWord, setOpenedWord] = useState<{ word: Word; quiz: boolean } | null>(null);
  const [connectorKey, setConnectorKey] = useState<string | null>(null);
  const [friendsState, setFriendsState] = useState<FriendsState>(NO_FRIENDS);
  /** Undefined until loaded; null when you have no card yet. */
  const [card, setCard] = useState<PublicCard | null | undefined>(undefined);
  /** Whether the account's data has loaded without an error, so your card isn't updated from empty data. */
  const [dataOK, setDataOK] = useState(false);
  const [duel, setDuel] = useState<Duel | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const userID = session?.user.id ?? null;
  /** When each part of the data was last changed on this page, so a load already in flight can't undo it. */
  const editedAt = useRef<Partial<Record<keyof Data, number>>>({});
  const edit = (...keys: (keyof Data)[]) => { const t = performance.now(); keys.forEach((k) => { editedAt.current[k] = t; }); };
  /** Whether the server has confirmed this account still exists (or couldn't be asked): onboarding waits for it. */
  const [accountChecked, setAccountChecked] = useState(false);
  const userRef = useRef(userID);
  userRef.current = userID;

  /** The account was deleted (on another device, or here): sign this browser out and show sign-in, with nothing to
   *  report. */
  const accountGone = useCallback(async () => {
    forgetAccount(userRef.current ?? undefined);
    await supabase.auth.signOut({ scope: "local" });
    setData(EMPTY);
    setConnectorKey(null);
    setError(null);
  }, []);

  /** The account was suspended (3 different friends reported it): sign this browser out, and the sign-in page says
   *  why. */
  const suspended = useCallback(async () => {
    forgetAccount(userRef.current ?? undefined);
    giveReason(t(SUSPENDED_MESSAGE));
    await supabase.auth.signOut({ scope: "local" });
    setData(EMPTY);
    setConnectorKey(null);
    setError(null);
  }, []);

  /** Asks the server whether this account still exists and isn't suspended. Offline or any other failure counts as
   *  yes, so the app isn't held back. */
  const checkAccount = useCallback(async () => {
    const asked = userRef.current;
    if (!asked) return;
    const { error } = await supabase.auth.getUser();
    if (userRef.current !== asked) return;
    if (isGoneUserResponse(error)) { await accountGone(); return; }
    if (isBannedResponse(error)) { await suspended(); return; }
    if (!error) {
      const { data: status } = await supabase.rpc("my_account_status");
      if (userRef.current !== asked) return;
      if (status === "suspended") { await suspended(); return; }
    }
    setAccountChecked(true);
  }, [accountGone, suspended]);

  /** Something didn't save or load. A deleted account signs out quietly; otherwise what you were doing gets a short
   *  message (`message`, marked with msg()), and background work none. The details go to the console only. */
  const failed = useCallback((error: unknown, message?: string) => {
    if (!error) return;
    console.warn(`Korimal: ${message ?? "couldn't sync"}`, error);
    if (isMissingUserError(error as { code?: string; message?: string })) { void checkAccount(); return; }
    if (message) setError(t(message));
  }, [checkAccount]);

  useEffect(() => {
    // Back from a sign-in Supabase refused because the account is suspended: say so, and tidy the address.
    if (bannedRedirect(window.location.href)) {
      giveReason(t(SUSPENDED_MESSAGE));
      window.history.replaceState(null, "", window.location.pathname);
    }
    supabase.auth.getSession().then(({ data: { session } }) => { setSession(session); setReady(true); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    // A new day brings a new word.
    const timer = window.setInterval(() => setToday(dayString()), 60_000);
    return () => { subscription.unsubscribe(); window.clearInterval(timer); };
  }, []);

  /** Words deleted here. A load that began before the server deleted them still has them. */
  const deletedWords = useRef(new Set<string>());
  const loadWords = async () => (await selectAll<CustomWordRow>("custom_words", "id")).filter((w) => !deletedWords.current.has(w.id));

  // On Max, My Words carry over into the language they're learning. The server translates a few with each call (the
  // carry-words function), and they show up as they come. What's left goes on with a later load, or the next visit.
  const [carrying, setCarrying] = useState<Store["carrying"]>(null);
  /** The account's run, one at a time (a new object for each account). `told`: what my_plan said meanwhile. */
  const carry = useRef({ running: false, told: 0, again: 0 });
  const carryWords = useCallback(async (left: number) => {
    const run = carry.current;
    if (run.running) { run.told = left; return; }
    if (left && Date.now() >= run.again) {
      run.running = true;
      run.told = 0;
      /** In a row: another device is translating them, or there's too much to do. */
      let waits = 0;
      while (left) {
        setCarrying({ left, waiting: false });
        const { data: reply, error } = await supabase.functions.invoke<{ saved: number; left: number; wait?: number; tomorrow?: boolean }>("carry-words", { method: "POST" });
        if (run !== carry.current) return;
        waits = reply?.wait ? waits + 1 : 0;
        const fewer = !!reply && (reply.saved > 0 || reply.left < left);
        if (error || !reply || reply.tomorrow || waits > 3 || (!fewer && !reply.wait)) {
          run.again = Date.now() + CARRY_AGAIN_MS;
          break;
        }
        if (fewer) {
          const customWords = await loadWords().catch(() => null);
          if (run !== carry.current) return;
          if (customWords) { edit("customWords"); setData((d) => ({ ...d, customWords })); }
        }
        if (reply.wait) await new Promise((done) => window.setTimeout(done, reply.wait! * 1000));
        if (run !== carry.current) return;
        // They may have changed to another language meanwhile.
        left = reply.left || run.told;
        run.told = 0;
      }
      run.running = false;
    }
    setCarrying(left ? { left, waiting: true } : null);
  }, []);

  /** What my_plan() says: the plan, its subscription, and the words to carry over. */
  const takePlan = useCallback((raw: unknown) => {
    const plan = raw as { plan?: unknown; words_to_carry?: unknown } | null;
    setPlan(readPlan(plan?.plan));
    setSubscription(readSubscription(raw));
    void carryWords(Number(plan?.words_to_carry) || 0);
  }, [carryWords]);

  /** Only the newest friends load is kept, so an older one finishing late can't undo a change. */
  const friendsLoad = useRef(0);
  const loadFriends = useCallback(async () => {
    if (!userID) return;
    const ticket = ++friendsLoad.current;
    const [f, c, me, p, b, st] = await Promise.all([
      supabase.rpc("my_friends"),
      supabase.rpc("my_challenges"),
      supabase.from("public_profiles").select("username,level").eq("user_id", userID).maybeSingle(),
      supabase.rpc("my_plan"),
      supabase.rpc("my_blocks"),
      supabase.rpc("friend_stats"),
    ]);
    if (ticket !== friendsLoad.current) return;
    if (!p.error) takePlan(p.data);
    const error = f.error ?? c.error ?? me.error;
    if (error) {
      console.warn("Korimal: couldn't load friends", error);
      setFriendsState((s) => ({ ...s, loaded: true, error: t("Couldn't load your friends. Please try again.") }));
      return;
    }
    setFriendsState({ rows: (f.data ?? []) as FriendRow[], challenges: (c.data ?? []) as ChallengeRow[],
      blocks: b.error ? [] : (b.data ?? []) as BlockRow[], stats: st.error ? [] : (st.data ?? []) as FriendStatsRow[],
      loaded: true, error: null });
    setCard((me.data as PublicCard | null) ?? null);
  }, [userID, takePlan]);

  const refresh = useCallback(async () => {
    if (!userID) return;
    loadFriends();
    setLoading(true);
    const day = dayString();
    const started = performance.now();
    try {
      const [profiles, customWords, progress, studyDays, guides, sessions, tasks, tokens, quizzes, notes, savedTranslations, practiceAttempts] = await Promise.all([
        selectAll<ProfileRow>("profiles", "user_id"),
        loadWords(),
        selectAll<WordProgress>("word_progress", "word_id"),
        selectAll<StudyDay>("study_days", "day"),
        selectAll<StudyGuideRow>("study_guides", "id"),
        selectAll<GuideSessionRow>("guide_sessions", "id"),
        selectAll<GuideTaskRow>("guide_tasks", "id"),
        selectAll<{ user_id: string; token: string | null }>("connector_tokens", "user_id"),
        Promise.all(["daily_quiz", "daily_quiz_languages"].map((table) => supabase.from(table).select("*").eq("day", dayString()).then(({ data, error }) => {
          // (PGRST205: a preview of the site can be ahead of the database, where the second one doesn't exist yet.)
          if (error && error.code !== "PGRST205") throw new Error(error.message);
          return (data ?? []) as DailyQuizRow[];
        }))).then((rows) => rows.flat()),
        selectAll<UserNoteRow>("user_notes", "id"),
        selectAll<SavedTranslationRow>("saved_translations", "id"),
        selectAll<PracticeAttemptRow>("practice_attempts", "session_id,item_key"),
      ]);
      const loaded: Data = { profile: profiles[0] ?? {}, customWords, progress, studyDays, guides, sessions, tasks, practiceAttempts,
        notes: notes.map((n) => ({ ...n, section: noteSection(n.section) })), savedTranslations,
        hasConnectorToken: tokens.length > 0, connectorToken: tokens[0]?.token ?? null, dailyQuizzes: quizzes };
      // Keep anything edited here after this load started; the server copy is older than the edit.
      setData((current) => {
        const next = { ...loaded };
        for (const key of Object.keys(editedAt.current) as (keyof Data)[]) {
          if ((editedAt.current[key] ?? 0) > started) (next as Record<keyof Data, unknown>)[key] = current[key];
        }
        return next;
      });
      setError(null);
      setDataOK(true);
    } catch (e) {
      failed(e);
    } finally {
      setLoading(false);
      // Also after a failure, so nothing waits forever when offline.
      setLoadedFor({ user: userID, day });
    }
  }, [userID, loadFriends]);

  // A new day brings a new quiz: load it.
  useEffect(() => { if (userID && loadedFor && loadedFor.day !== today) refresh(); }, [today]);   // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setFriendsState(NO_FRIENDS);
    setCard(undefined);
    setPlan(null);
    setSubscription(null);
    setCarrying(null);
    carry.current = { running: false, told: 0, again: 0 };
    setDataOK(false);
    setDuel(null);
    setAccountChecked(false);
    if (!userID) { setData(EMPTY); return; }
    setConnectorKey(localStorage.getItem(`malchingu.connectorKey.${userID}`));
    refresh();
    // The account may have been deleted on another device while this one was away: then sign out, not onboarding.
    void checkAccount();
    // Pick up changes made on other devices (e.g. today's quiz on the phone): on return to the
    // page, and every minute while it's visible.
    // Switching back to the tab fires both visibilitychange and focus, moments apart and in either order; a window that
    // regains focus with the tab already showing fires focus alone. So the first one loads, and another within a second
    // is the same return. Only these events are held back: refresh() itself loads every time it's called.
    let returnedAt = 0;
    const onReturn = () => {
      // The wall clock: performance.now() can stop while the computer sleeps. (abs: the wall clock can be set back.)
      const at = Date.now();
      if (Math.abs(at - returnedAt) < SAME_RETURN_MS) return;
      returnedAt = at;
      refresh();
      void checkAccount();
    };
    const onVisible = () => { if (document.visibilityState === "visible") onReturn(); };
    window.addEventListener("focus", onReturn);
    document.addEventListener("visibilitychange", onVisible);
    const timer = window.setInterval(() => { if (document.visibilityState === "visible") refresh(); }, 60_000);
    return () => {
      window.removeEventListener("focus", onReturn);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(timer);
    };
  }, [userID, refresh, checkAccount]);

  const settings = useMemo(() => readSettings(data.profile), [data.profile]);
  const { learning } = settings;
  const shown = useMemo(() => inLanguage(data, learning), [data, learning]);

  // The page follows the account's languages, unless one was just picked on the sign-in page: then the account takes that
  // one. An account still signing up has none yet; it's asked, with the page's own filled in.
  const username = card === undefined ? undefined : card?.username ?? null;
  const accountLanguage = dataOK && username ? settings.language : null;
  const [languageFailed, setLanguageFailed] = useState(false);
  useEffect(() => {
    if (!accountLanguage) return;
    if (takePickedLanguage() && currentLanguage().code !== accountLanguage && currentLanguage().code !== learning) {
      void updateSettings({ language: currentLanguage().code });   // then this runs again
      return;
    }
    setLanguageFailed(false);
    void showLanguage(accountLanguage, learning).then((shown) => setLanguageFailed(!shown));
  }, [accountLanguage, learning]);   // eslint-disable-line react-hooks/exhaustive-deps
  // Without the words of the language they learn there's nothing to show. Without the page's own language there still is.
  const languageReady = accountLanguage ? language === `${accountLanguage}>${learning}` || (languageFailed && learnedCode() === learning)
    : rememberedLanguage() !== null || username === null || (loadedFor?.user === userID && !dataOK);
  const myWordsList = useMemo(() => activeCustomWords(shown.customWords), [shown.customWords]);
  const myWords = useMemo(() => [...shown.customWords]
    .sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at)), [shown.customWords]);
  const allWords = useMemo(() => [...builtInWords(), ...myWordsList], [myWordsList, language]);
  const findWord = useCallback((id: string) => builtInWord(id) ?? myWordsList.find((w) => w.id === id.toLowerCase()) ?? null,
    [myWordsList, language]);
  const progressMap = useMemo(() => new Map(shown.progress.map((p) => [p.word_id, p])), [shown.progress]);
  // Titles count every language. A word that carried over is still one word.
  const earned = useMemo(() => {
    const guidesCompleted = data.guides.filter((g) => {
      const tasks = data.tasks.filter((t) => t.guide_id === g.id);
      return tasks.length > 0 && tasks.every((t) => t.done);
    }).length;
    return earnedAchievements(achievementProgress({ progress: data.progress, days: data.studyDays, today,
      myWords: data.customWords.filter((w) => !isTranslated(w)).length, guidesCompleted,
      tasksDone: data.tasks.filter((t) => t.done).length }));
  }, [data.guides, data.tasks, data.progress, data.studyDays, data.customWords, today]);
  const stats = useMemo(() => computeStats(shown.progress, shown.studyDays, today), [shown.progress, shown.studyDays, today]);
  const level = useMemo(() => estimateLevel(shown.progress), [shown.progress]);

  // The same built-in word each day for everyone at your level. A quiz already saved today keeps its word, so moving
  // up a level mid-day doesn't change it.
  const dailyQuiz = data.dailyQuizzes.find((q) => (q.learning ?? "ko") === learning) ?? null;
  const wordOfTheDay = useMemo(() => pickWordOfTheDay(today, guessableWords(), level, dailyQuiz), [today, level, dailyQuiz, language]);

  // Today's quiz comes from the shared daily_quiz row, so it matches the app.
  const quiz = useMemo<QuizSession | null>(() => {
    if (!wordOfTheDay) return null;
    const row = dailyQuiz;
    if (!row || row.day !== today || row.word_id !== wordOfTheDay.id) return newQuiz(wordOfTheDay);
    return {
      word: wordOfTheDay,
      mistakes: Math.min(Math.max(row.mistakes, 0), 3),
      state: row.state,
      revealedHints: row.revealed_hints.filter((i) => i >= 0 && i < wordOfTheDay.examples.length).sort((x, y) => x - y),
    };
  }, [wordOfTheDay, dailyQuiz, today]);

  /** Saves run one at a time: each re-reads the day's totals, so overlapping saves would lose counts. */
  const saveQueue = useRef<Promise<unknown>>(Promise.resolve());

  /** Record one answer. The rows are re-read first so answers given on another device aren't overwritten. */
  const record = useCallback((wordID: string, answer: Answer, quiz?: { day: string; word_id: string }): Promise<boolean> => {
    // The moment it was given, not the one it's saved: just before midnight on a slow connection, it's still that day's.
    const when = { stamp: now(), day: dayString() };
    const next = saveQueue.current.then(() => saveAnswer(wordID, answer, learning, when, quiz));
    saveQueue.current = next.catch(() => undefined);
    return next;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userID, learning]);

  /** `language` is the one the word is in. With `quiz`, the answer is today's finished quiz: it is saved only if the quiz
   *  hasn't been counted already (on another page or device), in one step with marking it counted. */
  async function saveAnswer(wordID: string, answer: Answer, language: string, { stamp, day }: { stamp: string; day: string },
    quiz?: { day: string; word_id: string }): Promise<boolean> {
    if (!userID) return false;
    try {
      const [{ data: wp, error: noWord }, { data: sd, error: noDay }] = await Promise.all([
        answer.dayOnly ? { data: null, error: null } : supabase.from("word_progress").select("*").eq("word_id", wordID).maybeSingle(),
        supabase.from("study_days").select("*").eq("day", day).maybeSingle(),
      ]);
      // A failed read isn't "nothing yet": saving after one would start the word's and the day's counts again from zero.
      if (noWord || noDay) throw noWord ?? noDay;
      const progress = answer.dayOnly ? null : { ...recordOnWord((wp as WordProgress | null) ?? emptyProgress(wordID, stamp), answer, stamp), learning: language };
      const studyDay = { ...recordOnDay((sd as StudyDay | null) ?? emptyDay(day, stamp), answer, stamp), learning: language };
      if (quiz) {
        const { data: counted, error } = await insist(() => supabase.rpc("record_daily_quiz",
          { p_day: quiz.day, p_word_id: quiz.word_id, p_progress: progress, p_study_day: studyDay }));
        if (error) throw new Error(error.message);
        if (!counted) return true;   // already counted elsewhere; the next load brings its numbers
      }
      edit("progress", "studyDays");
      setData((d) => ({
        ...d,
        progress: progress ? [...d.progress.filter((p) => p.word_id !== wordID), progress] : d.progress,
        studyDays: [...d.studyDays.filter((s) => s.day !== day), studyDay],
      }));
      if (quiz) return true;
      const [a, b] = await Promise.all([
        progress ? insist(() => supabase.from("word_progress").upsert({ ...progress, user_id: userID }, { onConflict: "user_id,word_id" })) : { error: null },
        insist(() => supabase.from("study_days").upsert({ ...studyDay, user_id: userID }, { onConflict: "user_id,day" })),
      ]);
      if (a.error || b.error) throw a.error ?? b.error;
      return true;
    } catch (e) {
      // A flashcard has turned over by then, so there's nothing to try again.
      failed(e, isConnectionError(e) ? msg("Your last answer couldn't be saved. Check your connection.") : msg("Couldn't save your answer. Please try again."));
      return false;
    }
  }

  /** Quiz saves run one after another, so the result is saved before it is claimed below. */
  const quizQueue = useRef<Promise<unknown>>(Promise.resolve());
  const upsertQuiz = useCallback((row: DailyQuizRow) => {
    if (!userID) return;
    edit("dailyQuizzes");
    setData((d) => ({ ...d, dailyQuizzes: [...d.dailyQuizzes.filter((q) => (q.learning ?? "ko") !== (row.learning ?? "ko")), row] }));
    const saving = row.learning ? supabase.from("daily_quiz_languages") : supabase.from("daily_quiz");
    quizQueue.current = quizQueue.current.then(() =>
      saving.upsert({ ...row, user_id: userID }, { onConflict: row.learning ? "user_id,day,learning" : "user_id,day" }).then(({ error }) => {
        if (error) failed(error);
      }));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userID]);

  const saveQuiz = useCallback((next: QuizSession) => {
    const sameQuiz = dailyQuiz?.day === today && dailyQuiz.word_id === next.word.id;
    upsertQuiz({
      ...(learning !== "ko" && { learning }), day: today, word_id: next.word.id, state: next.state, mistakes: next.mistakes,
      revealed_hints: next.revealedHints, recorded: sameQuiz && dailyQuiz!.recorded, updated_at: now(),
    });
  }, [today, dailyQuiz, learning, upsertQuiz]);

  // A finished quiz is counted in the stats once, and only marked as counted after that has saved, so
  // closing the page mid-save doesn't lose it: it's counted on the next load instead.
  // Count a finished quiz in the stats exactly once, across reloads, tabs and devices. The database
  // marks it counted and saves the count in one step (record_daily_quiz), so it can be neither counted
  // twice nor marked without being counted. The quiz's own save goes first (quizQueue).
  const counting = useRef<string | null>(null);
  useEffect(() => {
    const row = dailyQuiz;
    if (!userID || !quiz || !row || row.day !== today || row.word_id !== quiz.word.id) return;
    if (!isFinished(quiz) || row.recorded) return;
    const key = `${row.day}:${row.word_id}`;
    if (counting.current === key) return;
    counting.current = key;
    const answer = {
      correct: quiz.state === "solved", source: "quiz" as const,
      gaveUp: quiz.state === "failed" && quiz.mistakes < 3, hints: quiz.revealedHints.length,
    };
    quizQueue.current = quizQueue.current.then(async () => {
      if (await record(quiz.word.id, answer, { day: row.day, word_id: row.word_id })) {
        edit("dailyQuizzes");
        setData((d) => ({ ...d, dailyQuizzes: d.dailyQuizzes.map((q) => (q.day === row.day && q.word_id === row.word_id ? { ...q, recorded: true } : q)) }));
      } else {
        counting.current = null;   // try again on the next change or load
      }
    });
  }, [userID, quiz, dailyQuiz, today, record]);

  const submitDaily = useCallback((answer: string): Outcome => {
    if (!quiz) return { kind: "ignored" };
    const [next, outcome] = submit(quiz, answer);
    saveQuiz(next);
    return outcome;
  }, [quiz, saveQuiz]);
  const giveUpDaily = useCallback(() => { if (quiz) saveQuiz(giveUp(quiz)); }, [quiz, saveQuiz]);
  const revealDailyHint = useCallback((i: number) => { if (quiz) saveQuiz(revealHint(quiz, i)); }, [quiz, saveQuiz]);

  // Settings are saved one at a time, newest last, and only the columns that changed: quick changes (two chips in a
  // row) could otherwise reach the server out of order. Changes waiting to be sent are combined into one save.
  const pendingPatch = useRef<ProfileRow | null>(null);
  const settingsQueue = useRef<Promise<void>>(Promise.resolve());
  const updateSettings = useCallback(async (change: Partial<Settings>) => {
    if (!userID) return;
    const patch: ProfileRow = { ...settingsPatch(change), updated_at: now() };
    pendingPatch.current = { ...(pendingPatch.current ?? {}), ...patch };
    edit("profile");
    setData((d) => ({ ...d, profile: { ...d.profile, ...patch } }));
    settingsQueue.current = settingsQueue.current.then(async () => {
      const sending = pendingPatch.current;
      if (!sending) return;   // an earlier save already sent this change
      pendingPatch.current = null;
      const { error } = await supabase.from("profiles").upsert({ user_id: userID, ...sending }, { onConflict: "user_id" });
      if (error) failed(error, msg("Couldn't save your settings. Please try again."));
    });
    await settingsQueue.current;
  }, [userID]);

  const changeLearning = useCallback(async (to: LearningCode, own?: LanguageCode) => {
    if (!userID) return t("Sign in first.");
    const language = own ?? settings.language, show = await loadLanguage(language, to);
    if (!show) return t(COULDNT_LOAD);
    await settingsQueue.current;
    // Both at once: one can't be what the other still is.
    const change = { learning: to, ...(own && { language: own }) };
    const { error } = await supabase.from("profiles").upsert({ user_id: userID, ...change, updated_at: now() }, { onConflict: "user_id" });
    if (error) {
      if (error.code === "P0001") return serverText(error.message);   // too soon
      failed(error);
      return t("Couldn't change the language. Please try again.");
    }
    edit("profile");
    // The page and what it shows of the account in the same moment, so no word of one language is taken for the other's.
    flushSync(() => { show(); setData((d) => ({ ...d, profile: { ...d.profile, ...change } })); });
    rememberLanguage(language);
    rememberLearning(to);
    await refresh();
    return null;
  }, [userID, refresh, failed, settings.language]);
  const changeOwnLanguage = useCallback(async (own: LanguageCode) => {
    const show = await loadLanguage(own, learning);
    if (!show) return t(COULDNT_LOAD);
    flushSync(() => { show(); void updateSettings({ language: own }); });
    rememberLanguage(own);
    return null;
  }, [learning, updateSettings]);

  /** Deletes words for good; their progress goes with them (the database removes it too). */
  const deleteWords = useCallback(async (ids: string[]) => {
    if (ids.length === 0) return;
    const doomed = new Set(ids);
    ids.forEach((id) => deletedWords.current.add(id));
    edit("customWords", "progress");
    setData((d) => ({ ...d, customWords: d.customWords.filter((w) => !doomed.has(w.id)),
      progress: d.progress.filter((p) => !doomed.has(p.word_id)) }));
    const { error } = await supabase.from("custom_words").delete().in("id", ids);
    if (!error) return;
    ids.forEach((id) => deletedWords.current.delete(id));
    failed(error, ids.length === 1 ? msg("Couldn't delete the word. Please try again.") : msg("Couldn't delete the words. Please try again."));
  }, []);
  const deleteWord = useCallback((row: CustomWordRow) => deleteWords([row.id]), [deleteWords]);
  const sameWord = useCallback((id: string) => {
    const row = data.customWords.find((w) => w.id.toLowerCase() === id.toLowerCase());
    return row ? otherLanguages(row, data.customWords) : { any: false, from: null };
  }, [data.customWords]);

  const setTaskDone = useCallback(async (task: GuideTaskRow, done: boolean) => {
    const stamp = now();
    edit("tasks");
    setData((d) => ({ ...d, tasks: d.tasks.map((t) => t.id === task.id ? { ...t, done, updated_at: stamp } : t) }));
    const { error } = await supabase.from("guide_tasks").update({ done, updated_at: stamp }).eq("id", task.id);
    if (error) failed(error, msg("Couldn't update the task. Please try again."));
  }, []);

  const recordPractice = useCallback(async (sessionID: string, key: string, answer: string, correct: boolean | null) => {
    const old = data.practiceAttempts.find((a) => a.session_id === sessionID && a.item_key === key);
    const row: PracticeAttemptRow = { session_id: sessionID, item_key: key, answer: answer.slice(0, 1000), correct,
      tries: Math.min(999, (old?.tries ?? 0) + 1), updated_at: now() };
    edit("practiceAttempts");
    setData((d) => ({ ...d, practiceAttempts: [
      ...d.practiceAttempts.filter((a) => !(a.session_id === sessionID && a.item_key === key)), row] }));
    // The server fills in user_id; the next attempt at the item replaces this one.
    const { error } = await supabase.from("practice_attempts").upsert(row, { onConflict: "user_id,session_id,item_key" });
    if (error) failed(error, msg("Couldn't save your answer. Please try again."));
  }, [data.practiceAttempts]);

  const removeTask = useCallback(async (task: GuideTaskRow) => {
    edit("tasks");
    setData((d) => ({ ...d, tasks: d.tasks.filter((t) => t.id !== task.id) }));
    const { error } = await supabase.from("guide_tasks").delete().eq("id", task.id);
    if (error) failed(error, msg("Couldn't remove the task. Please try again."));
  }, []);

  /** Adds a note, or saves changes to one (same id). */
  const saveNote = useCallback(async (note: Pick<UserNoteRow, "body" | "guide_id" | "day_number" | "section"> & { id?: string }) => {
    const stamp = now();
    const existing = note.id ? data.notes.find((n) => n.id === note.id) : undefined;
    const row: UserNoteRow = {
      id: note.id ?? crypto.randomUUID(), body: note.body, guide_id: note.guide_id, day_number: note.day_number, section: note.section,
      learning: existing?.learning ?? learning, created_at: existing?.created_at ?? stamp, updated_at: stamp,
    };
    edit("notes");
    setData((d) => ({ ...d, notes: existing ? d.notes.map((n) => n.id === row.id ? row : n) : [...d.notes, row] }));
    const { error } = await supabase.from("user_notes").upsert(row, { onConflict: "id" });
    if (error) {
      // The list goes back to what's really saved.
      setData((d) => ({ ...d, notes: existing ? d.notes.map((n) => n.id === row.id ? existing : n) : d.notes.filter((n) => n.id !== row.id) }));
      failed(error, msg("Couldn't save the note. Please try again."));
    }
    return !error;
  }, [data.notes, learning]);

  const deleteNote = useCallback(async (id: string) => {
    edit("notes");
    setData((d) => ({ ...d, notes: d.notes.filter((n) => n.id !== id) }));
    const { error } = await supabase.from("user_notes").delete().eq("id", id);
    if (error) failed(error, msg("Couldn't delete the note. Please try again."));
  }, []);

  const saveTranslation = useCallback(async (t: Pick<SavedTranslationRow, "source" | "source_lang" | "translation" | "reading" | "guide_id" | "day_number">) => {
    const stamp = now();
    const row: SavedTranslationRow = { ...t, language: textLanguage(), learning, id: crypto.randomUUID(), created_at: stamp, updated_at: stamp };
    edit("savedTranslations");
    setData((d) => ({ ...d, savedTranslations: [...d.savedTranslations, row] }));
    const { error } = await supabase.from("saved_translations").insert(row);
    if (error) failed(error, msg("Couldn't save the translation. Please try again."));
  }, [learning]);

  const deleteTranslation = useCallback(async (id: string) => {
    edit("savedTranslations");
    setData((d) => ({ ...d, savedTranslations: d.savedTranslations.filter((t) => t.id !== id) }));
    const { error } = await supabase.from("saved_translations").delete().eq("id", id);
    if (error) failed(error, msg("Couldn't delete the translation. Please try again."));
  }, []);

  /** Deletes a guide with its days, tasks, notes, saved translations and the words it added (a word another
   *  guide also lists moves to that guide). The server does it in one step; the page then reloads. */
  const deleteGuide = useCallback(async (guide: StudyGuideRow) => {
    edit("guides", "sessions", "tasks", "notes", "savedTranslations");
    setData((d) => ({ ...d, guides: d.guides.filter((g) => g.id !== guide.id),
      sessions: d.sessions.filter((s) => s.guide_id !== guide.id), tasks: d.tasks.filter((t) => t.guide_id !== guide.id),
      notes: d.notes.filter((n) => n.guide_id !== guide.id),
      savedTranslations: d.savedTranslations.filter((t) => t.guide_id !== guide.id) }));
    const { error } = await supabase.rpc("delete_guide", { p_id: guide.id });
    if (error) failed(error, msg("Couldn't delete the guide. Please try again."));
    await refresh();
  }, [refresh]);

  const editGuide = useCallback(async (guide: StudyGuideRow, change: { title: string; start: string; romanization?: boolean }) => {
    const patch: Partial<Pick<StudyGuideRow, "title" | "start_date" | "show_romanization">> = {};
    const title = change.title.trim().slice(0, 300);
    if (title && title !== guide.title) patch.title = title;
    if (/^\d{4}-\d{2}-\d{2}$/.test(change.start) && change.start !== guide.start_date) patch.start_date = change.start;
    if (change.romanization !== undefined && change.romanization !== (guide.show_romanization ?? true)) {
      patch.show_romanization = change.romanization;
    }
    if (!Object.keys(patch).length) return;
    const stamp = now();
    edit("guides");
    setData((d) => ({ ...d, guides: d.guides.map((g) => g.id === guide.id ? { ...g, ...patch, updated_at: stamp } : g) }));
    const { error } = await supabase.from("study_guides").update({ ...patch, updated_at: stamp }).eq("id", guide.id);
    if (error) failed(error, msg("Couldn't save the guide. Please try again."));
  }, []);

  // One link per account: a new one can only be made once the current one is turned off.
  const createConnectorLink = useCallback(async () => {
    if (!userID || data.hasConnectorToken) return;
    const { data: key, error } = await supabase.rpc("rotate_connector_token");
    if (error || typeof key !== "string") {
      failed(error ?? new Error("no key"), msg("Couldn't create the connector link. Please try again."));
      refresh();   // most likely another device made one meanwhile; show it
      return;
    }
    localStorage.setItem(`malchingu.connectorKey.${userID}`, key);
    setConnectorKey(key);
    edit("hasConnectorToken", "connectorToken");
    setData((d) => ({ ...d, hasConnectorToken: true, connectorToken: key }));
  }, [userID, data.hasConnectorToken, refresh]);

  const revokeConnectorLink = useCallback(async () => {
    if (!userID) return;
    const { error } = await supabase.from("connector_tokens").delete().eq("user_id", userID);
    if (error) { failed(error, msg("Couldn't turn off the connector. Please try again.")); return; }
    localStorage.removeItem(`malchingu.connectorKey.${userID}`);
    setConnectorKey(null);
    edit("hasConnectorToken", "connectorToken");
    setData((d) => ({ ...d, hasConnectorToken: false, connectorToken: null }));
  }, [userID]);

  // Your card holds your username and level; friends see your name and picture from your settings (kept once).
  const cardFields = useMemo(() => ({ level }), [level]);
  useEffect(() => {
    if (!userID || card === undefined || !dataOK) return;
    if (card && card.level === cardFields.level) return;
    setCard({ username: card?.username ?? null, ...cardFields });
    supabase.from("public_profiles").upsert({ user_id: userID, ...cardFields, updated_at: now() }, { onConflict: "user_id" })
      .then(({ error }) => { if (error) failed(error); });
  }, [userID, card, dataOK, cardFields]);

  const setUsername = useCallback(async (typed: string) => {
    if (!userID) return t("Sign in first.");
    const username = normalizeUsername(typed);
    if (!isValidUsername(username)) return t(USERNAME_RULE);
    const { error } = await supabase.from("public_profiles")
      .upsert({ user_id: userID, username, ...cardFields, updated_at: now() }, { onConflict: "user_id" });
    if (error) {
      if (error.code === "23505") return t("That username is taken.");
      failed(error);
      return t("Couldn't save your username. Please try again.");
    }
    setCard({ username, ...cardFields });
    return null;
  }, [userID, cardFields]);

  const usernameAvailable = useCallback(async (name: string) => {
    const { data: free, error } = await supabase.rpc("username_available", { p_name: normalizeUsername(name) });
    return error ? null : free === true;
  }, []);

  const searchUsers = useCallback(async (query: string) => {
    const { data: rows, error } = await supabase.rpc("search_users", { p_query: query });
    if (error) throw new Error(error.message);
    return (rows ?? []) as UserSearchRow[];
  }, []);

  /** A friends function's own message (raised in the database for the person to read: "That username isn't taken by
   *  anyone", …), or a plain one for anything technical. */
  const friendsMessage = useCallback((error: { code?: string; message: string }) => {
    if (error.code === "P0001") return serverText(error.message);
    failed(error);
    return t("Something went wrong. Please try again.");
  }, [failed]);

  /** Runs one of the friends functions, then reloads friends and challenges. */
  const callFriends = useCallback(async (fn: string, args: Record<string, unknown>): Promise<string | null> => {
    const { error } = await supabase.rpc(fn, args);
    await loadFriends();
    return error ? friendsMessage(error) : null;
  }, [loadFriends, friendsMessage]);

  const requestFriend = useCallback(async (typed: string): Promise<{ error: string } | { result: "sent" | "friends" }> => {
    // Friends are added by username only.
    if (looksLikeEmail(typed)) return { error: t("Add friends by their username.") };
    const { data: result, error } = await supabase.rpc("request_friend", { p_username: normalizeUsername(typed) });
    await loadFriends();
    return error ? { error: friendsMessage(error) } : { result: result === "friends" ? "friends" : "sent" };
  }, [loadFriends, friendsMessage]);

  const acceptFriend = useCallback((id: string) => callFriends("accept_friend", { p_id: id }), [callFriends]);
  const removeFriend = useCallback((id: string) => callFriends("remove_friend", { p_id: id }), [callFriends]);
  const blockUser = useCallback((id: string) => callFriends("block_user", { p_user: id }), [callFriends]);
  const sendFeedback = useCallback(async (text: string): Promise<string | null> => {
    const { error } = await supabase.rpc("send_feedback", { p_body: text, p_platform: "web", p_version: __APP_VERSION__ });
    if (!error) return null;
    // The database's own messages ("Write your feedback first.", the daily limit) are worded for people.
    return error.code === "P0001" || error.code === "22023" ? serverText(error.message) : t("Couldn't send your feedback. Try again.");
  }, []);
  const reportUser = useCallback((id: string, reason: ReportReason) =>
    callFriends("report_user", { p_user: id, p_reason: reason }), [callFriends]);
  const unblockUser = useCallback((id: string) => callFriends("unblock_user", { p_user: id }), [callFriends]);
  const acceptChallenge = useCallback((id: string) => callFriends("accept_challenge", { p_id: id, p_today: dayString() }), [callFriends]);
  const removeChallenge = useCallback((id: string) => callFriends("remove_challenge", { p_id: id }), [callFriends]);
  const submitDuel = useCallback((id: string, score: number, answers: DuelAnswer[]) =>
    callFriends("submit_duel", { p_id: id, p_score: score, p_answers: answers }), [callFriends]);

  const challengeFriend = useCallback(async (friends: FriendRow[], kind: "duel" | "week") => {
    if (friends.length === 0 || friends.some((f) => !f.user_id)) return t("They haven't accepted yet.");
    const rules = settings.challenge;
    const pool = duelPool([learning, ...friends.map((f) => f.learning ?? "ko")]);
    const words = kind === "duel" ? duelCards(pickDuelWords(pool, rules.cards), learning) : [];
    const { data: id, error } = await supabase.rpc("start_challenge",
      { p_kind: kind, p_friends: friends.map((f) => f.user_id), p_words: kind === "duel" ? words.map((w) => w.id) : null });
    await loadFriends();
    if (error) return friendsMessage(error);
    if (kind === "duel" && typeof id === "string") {
      const friend = friends.length === 1 ? friendLabel(friends[0]) : namesLine(friends.map(shortLabel));
      setDuel({ id, words, friend, seconds: rules.seconds, hints: rules.hints, group: friends.length > 1 });
    }
    return null;
  }, [loadFriends, friendsMessage, settings.challenge, learning]);
  const cancelDuel = useCallback((id: string) => callFriends("cancel_duel", { p_id: id }), [callFriends]);

  const playDuel = useCallback((c: ChallengeRow) => {
    const words = duelCards((c.words ?? []).map((id) => builtInWord(id)).filter((w): w is Word => w !== null), learning);
    const others = challengePlayers(c).filter((p) => !p.me);
    const rules = readChallengeSettings(c.settings);
    if (words.length) {
      setDuel({ id: c.id, words, seconds: rules.seconds, hints: rules.hints, group: others.length > 1,
        friend: others.length === 1 ? friendLabel({ ...others[0], email: null })
          : namesLine(others.map((p) => shortLabel({ ...p, email: null }))) });
    }
  }, [learning]);

  const friendsWaiting = useMemo(() =>
    friendsState.rows.filter((f) => f.status === "pending" && f.direction === "incoming").length
      + friendsState.challenges.filter(challengeNeedsMe).length, [friendsState]);

  const signOut = useCallback(async () => {
    forgetAccount(userRef.current ?? undefined);
    await supabase.auth.signOut();
    setData(EMPTY);
    setConnectorKey(null);
  }, []);

  const deleteAccount = useCallback(async () => {
    if (!userID) return t("Sign in first.");
    const { data: result, error } = await supabase.functions.invoke("delete-account", { method: "POST" });
    if (error || !(result as { deleted?: boolean } | null)?.deleted) {
      return functionMessage(error, msg("Your account couldn't be deleted. Please try again."));
    }
    forgetAccount(userID);
    // The account is gone, so only this browser's session is cleared.
    await supabase.auth.signOut({ scope: "local" });
    setData(EMPTY);
    setConnectorKey(null);
    return null;
  }, [userID]);

  // Korimal Pro and Max: the plan on its own (after checkout), and Stripe's checkout and portal through the billing function.
  const refreshPlan = useCallback(async () => {
    if (!userID) return;
    const { data: p, error } = await supabase.rpc("my_plan");
    if (!error) takePlan(p);
  }, [userID, takePlan]);

  /** Calls billing/<route> and goes to the page it returns (Stripe's), or resolves to an error message. */
  const openBilling = useCallback(async (route: "checkout" | "portal", body: object, fallback: string) => {
    if (!userID) return t("Sign in first.");
    const { data: result, error } = await supabase.functions.invoke(`billing/${route}`, { body });
    const url = (result as { url?: string } | null)?.url;
    if (error || !url) {
      return functionMessage(error, fallback);
    }
    window.location.assign(url);
    return null;
  }, [userID]);
  const startCheckout = useCallback((plan: PaidPlan, interval: Interval) =>
    openBilling("checkout", { interval, ...(plan === "max" && { plan }) }, msg("Checkout couldn't open. Please try again.")), [openBilling]);
  const manageSubscription = useCallback(() =>
    openBilling("portal", {}, msg("Your subscription couldn't open. Please try again.")), [openBilling]);

  /** billing/cancel or billing/resume, then the plan again. */
  const changeSubscription = useCallback(async (route: "cancel" | "resume", fallback: string) => {
    if (!userID) return t("Sign in first.");
    const { error } = await supabase.functions.invoke(`billing/${route}`, { body: {} });
    if (error) {
      return functionMessage(error, fallback);
    }
    await refreshPlan();
    return null;
  }, [userID, refreshPlan]);
  const cancelSubscription = useCallback(() =>
    changeSubscription("cancel", msg("Your subscription couldn't be cancelled. Please try again.")), [changeSubscription]);
  const resumeSubscription = useCallback(() =>
    changeSubscription("resume", msg("Your subscription couldn't be resumed. Please try again.")), [changeSubscription]);

  // The shared key if there is one; otherwise the copy this browser kept when it made the link.
  const connectorShown = data.hasConnectorToken ? (data.connectorToken ?? connectorKey) : null;

  const store: Store = {
    session, ready, loading, error,
    loaded: loadedFor?.user === userID, languageReady, languageFailed, todayLoaded: loadedFor?.user === userID && loadedFor.day === today, setError, accountChecked, data: shown, settings, myWords, allWords, findWord,
    progressFor: (id) => progressMap.get(id), progressMap, stats, level, earned, wordOfTheDay,
    dailyQuiz: quiz, submitDaily, giveUpDaily, revealDailyHint, record, refresh, updateSettings, changeLearning, changeOwnLanguage, carrying,
    otherLanguages: sameWord, deleteWord, deleteWords,
    setTaskDone, recordPractice, removeTask, deleteGuide, editGuide, saveNote, deleteNote, saveTranslation, deleteTranslation,
    connectorURL: connectorShown ? `${CONNECTOR_BASE_URL}?key=${connectorShown}` : null,
    createConnectorLink, revokeConnectorLink, signOut, deleteAccount,
    openWord: (word, quizMode = false) => setOpenedWord({ word, quiz: quizMode }),
    openedWord, closeWord: () => setOpenedWord(null),
    friends: friendsState.rows, challenges: friendsState.challenges, blocks: friendsState.blocks, blockUser, unblockUser, reportUser,
    sendFeedback, friendsLoaded: friendsState.loaded,
    friendsError: friendsState.error, username, plan, max: plan === "pro" && paidPlan(subscription) === "max", friendsWaiting,
    subscription, refreshPlan, startCheckout, manageSubscription, cancelSubscription, resumeSubscription,
    setUsername, usernameAvailable, searchUsers, requestFriend, acceptFriend, removeFriend, challengeFriend, acceptChallenge,
    removeChallenge, cancelDuel, submitDuel, friendStats: friendsState.stats, playDuel, duel, endDuel: () => setDuel(null),
  };
  return <StoreContext.Provider value={store}>{children}</StoreContext.Provider>;
}
