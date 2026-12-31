import { useEffect, useRef, useState } from "react";
import { FeedbackSheet } from "./components/Feedback";
import { useSidebar } from "./lib/useSidebar";
import { useCompact, useZoom } from "./lib/useZoom";
import { nextZoom } from "./lib/zoom";
import { isNewNoteShortcut, requestNewNote, shortcutBlocked } from "./lib/newNote";
import type { Word } from "./core/models";
import { Icon, type IconName } from "./components/Icon";
import { Button, LoadingSpinner, Logo, RoundButton } from "./components/ui";
import { COULDNT_LOAD, currentLanguage, useLanguage } from "./lib/language";
import { useStore } from "./lib/store";
import { Flashcards, Round } from "./pages/Flashcards";
import type { PracticeMode } from "./core/drills";
import { Guides } from "./pages/Guides";
import { Profile } from "./pages/Profile";
import { PlanBadge, UpgradeButton } from "./components/Plan";
import { UpgradeModal } from "./components/UpgradeModal";
import { MAX_ON_SALE } from "./lib/features";
import { showPlan, upgradeToPro } from "./lib/upgrade";
import { CheckoutReturn } from "./components/CheckoutReturn";
import { AvatarImage } from "./components/Avatar";
import { WANTS_KEY } from "./pages/SignIn";
import { Stats } from "./pages/Stats";
import { Today } from "./pages/Today";
import { WordSheet } from "./pages/WordSheet";
import { Onboarding, Tour } from "./components/Onboarding";
import { msg, t } from "./core/text";
import { pathFor } from "./site/pages";

type Tab = "today" | "flashcards" | "guides" | "stats" | "profile";
const TABS: { id: Tab; label: string; icon: IconName }[] = [
  { id: "today", label: msg("Today"), icon: "sun" },
  { id: "flashcards", label: msg("Flashcards"), icon: "cards" },
  { id: "guides", label: msg("Guides"), icon: "book" },
  { id: "stats", label: msg("Stats"), icon: "chart" },
  { id: "profile", label: msg("Profile"), icon: "person" },
];

const tabFromHash = (): Tab => {
  const hash = window.location.hash.replace("#", "") as Tab;
  return TABS.some((t) => t.id === hash) ? hash : "today";
};

/** Bottom of the sidebar, above Text Size: Feedback, which opens a sheet to send feedback about the app. */
function FeedbackTab() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="tab feedback-tab" onClick={() => setOpen(true)}>
        <Icon name="feedback" size={22} />
        <span>{t("Feedback")}</span>
      </button>
      {open && <FeedbackSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** Zoomed in on a window too small for the sidebar (the compact layout): Text Size as a round button with a magnifying
 *  glass at the bottom left, beside the page, so the size can change without opening ☰. */
function ZoomFab() {
  const [zoom, setZoom] = useZoom();
  const next = nextZoom(zoom);
  return (
    <button type="button" className="fab fab-zoom" onClick={() => setZoom(next)}
      aria-label={t("Text Size {size}%. Change to {next}%", { size: zoom * 100, next: next * 100 })} title={t("Text Size: change to {next}%", { next: next * 100 })}>
      <Icon name="zoomIn" size={24} strokeWidth={2.2} />
    </button>
  );
}

/** Bottom of the sidebar on wide screens: one button that steps the page through 100%, 125%, 150% and 200%, for big, sharp monitors. */
function TextSize() {
  const [zoom, setZoom] = useZoom();
  const next = nextZoom(zoom);
  return (
    <button type="button" className="tab text-size" onClick={() => setZoom(next)}
      aria-label={t("Text Size {size}%. Change to {next}%", { size: zoom * 100, next: next * 100 })} title={t("Change to {next}%", { next: next * 100 })}>
      <Icon name="textSize" size={22} />
      <span className="text-size-label"><span>{t("Text Size")}</span> <span className="text-size-value">{zoom * 100}%</span></span>
    </button>
  );
}

/** Nobody is signed in (any more): on to the sign-in page, which says why when there's a reason (lib/signIn.ts). */
function SignedOut() {
  useEffect(() => window.location.replace(pathFor("login", currentLanguage().code)), []);
  return <div className="app-background loading-screen" aria-busy="true" />;
}

export function App() {
  useLanguage();   // every text below, again, when it changes
  const store = useStore();
  const [tab, setTab] = useState<Tab>(tabFromHash);
  const [guideID, setGuideID] = useState<string | null>(null);
  // Flashcards started from a guide: they come back to it.
  const [practice, setPractice] = useState<{ words: Word[]; mode: PracticeMode } | null>(null);
  // Zoomed in on a laptop-sized window: the sidebar is a drawer, opened from ☰.
  const compact = useCompact();
  const [drawer, setDrawer] = useState(false);
  useEffect(() => { if (!compact) setDrawer(false); }, [compact]);
  // Anywhere else it's beside the page, whole or only its icons.
  const [menuOpen, toggleMenu] = useSidebar("menu");
  // An easter egg: a double click on Max's badge, with only the icons there, stops the border's flow. The next one lets it go on.
  const [flowing, setFlowing] = useState(true);
  const menuLabel = compact ? t("Close") : menuOpen ? t("Minimize Sidebar") : t("Open Sidebar");
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDrawer(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  // The first-time tour, once, right after onboarding.
  const [touring, setTouring] = useState(false);
  const endTour = () => {
    setTouring(false);
    if (!store.settings.tourDone) store.updateSettings({ tourDone: true });
    go("today");
  };

  // They came from Try Pro (or Max) on the pricing page: Upgrade to Pro opens once they're in and set up.
  const settled = !!store.session && store.loaded && !!store.username && !touring;
  useEffect(() => {
    if (!settled || !store.plan) return;
    let wants: string | null = null;
    try { wants = localStorage.getItem(WANTS_KEY); localStorage.removeItem(WANTS_KEY); } catch { /* nothing was asked for */ }
    if (wants === "pro" && store.plan === "free") upgradeToPro();
    if (wants === "max" && MAX_ON_SALE && !store.max) showPlan(null, "max", "upgrade");
  }, [settled, store.plan]);

  useEffect(() => {
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const go = (next: Tab) => {
    setTab(next);
    setPractice(null);
    setDrawer(false);
    if (next !== "guides") setGuideID(null);
    if (window.location.hash !== `#${next}`) history.replaceState(null, "", `#${next}`);
    window.scrollTo({ top: 0 });
  };

  // Alt+N (or Ctrl/⌘+N where the browser allows it): a new note, from anywhere. Guides holds the notes.
  const goRef = useRef(go);
  goRef.current = go;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isNewNoteShortcut(e) || shortcutBlocked(e) || !store.session) return;
      e.preventDefault();
      const onGuides = tab === "guides" && !practice;
      requestNewNote(onGuides);
      if (!onGuides) goRef.current("guides");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tab, practice, store.session]);

  if (!store.ready) return <div className="app-background loading-screen" aria-busy="true" />;
  if (!store.session) return <SignedOut />;
  // Signed in, but whether the account still needs setting up isn't known yet (or it does, and its data is still on its
  // way): wait here instead of showing the app for a moment first. A check that fails (offline) falls back to the app.
  // No username can also mean the account was deleted on another device: onboarding waits until the server has said it
  // still exists (if not, it signs out to the sign-in page instead).
  if ((store.username === undefined && !store.friendsLoaded) || (store.username === null && (!store.loaded || !store.accountChecked)) || !store.languageReady) {
    if (store.languageFailed) {
      return (
        <div className="app-background loading-screen checking-setup"><div className="stack center">
          <p role="alert">{t(COULDNT_LOAD)}</p>
          <Button kind="prominent" onClick={() => window.location.reload()}>{t("Try Again")}</Button>
        </div></div>
      );
    }
    return <div className="app-background loading-screen checking-setup" aria-busy="true"><LoadingSpinner /></div>;
  }
  // First sign-in: name, username and picture before anything else.
  if (store.loaded && store.username === null) {
    return <Onboarding onDone={() => { setTouring(true); go("today"); }} />;
  }

  return (
    <div className="app-background app">
      {compact && (
        <div className="compact-bar">
          <span className="menu-button">
            <RoundButton icon="menu" tint="glass" label={t("Menu")} onClick={() => setDrawer(true)} size={40} />
            {store.friendsWaiting > 0 && <span className="tab-dot" />}
          </span>
          <Logo size={30} blink="hover" className="brand-logo" /> <span className="compact-brand">Korimal</span>
        </div>
      )}
      {compact && <ZoomFab />}
      {drawer && <div className="drawer-backdrop" onMouseDown={() => setDrawer(false)} />}
      <nav className={`tabs glass ${drawer ? "open" : ""}`} aria-label={t("Sections")} aria-hidden={compact && !drawer ? true : undefined}
        inert={compact && !drawer ? true : undefined}>
        <div className="tabs-brand">
          <span className="tabs-name"><Logo size={32} blink="hover" className="brand-logo" /> Korimal</span>
          <RoundButton icon="menu" tint="glass" label={menuLabel} onClick={() => (compact ? setDrawer(false) : toggleMenu())} size={40} />
        </div>
        {TABS.map((item) => (
          <button key={item.id} type="button"
            className={`tab ${tab === item.id ? "on" : ""} ${item.id === "profile" ? `profile-tab level-${store.level}` : ""}`} aria-current={tab === item.id ? "page" : undefined}
            onClick={() => go(item.id)}>
            <span className="tab-icon">
              {item.id === "profile" && store.settings.profile.avatar
                ? <AvatarImage className="tab-avatar" avatar={store.settings.profile.avatar} size={22} />
                : <Icon name={item.icon} size={22} />}
              {/* A friend request or a challenge is waiting. */}
              {item.id === "profile" && store.friendsWaiting > 0 && <span className="tab-dot" aria-label={t("Something from a friend is waiting")} />}
            </span>
            <span>{t(item.label)}</span>
          </button>
        ))}
        {/* The plan sits at the bottom, above Text Size: a Pro (or Max) badge, or Upgrade to Pro. */}
        {store.plan && <div className="tabs-plan">{store.plan === "pro" ? <PlanBadge onDoubleClick={store.max && !menuOpen && !compact ? () => setFlowing(!flowing) : undefined} />
          : <UpgradeButton full={false} compact />}</div>}
        <FeedbackTab />
        <TextSize />
        {store.max && <span className={`plan-flow ${flowing ? "" : "paused"}`} aria-hidden="true"><i /><i /></span>}
      </nav>
      {/* A Flashcard Duel covers the whole app until it's finished or left, so it's played (and scored) once. */}
      {store.duel && (
        <main className="duel-screen app-background">
          <Round key={store.duel.id} words={store.duel.words} duel={store.duel} seconds={store.duel.seconds} doneLabel={t("Back to Friends")}
            onClose={store.endDuel} />
        </main>
      )}
      <main className="main" aria-hidden={store.duel ? true : undefined}>
        {practice ? <Round words={practice.words} mode={practice.mode} doneLabel={t("Back to Guide")} onClose={() => setPractice(null)} />
          : tab === "today" ? <Today openGuide={(id) => { go("guides"); setGuideID(id); }} />
          : tab === "flashcards" ? <Flashcards />
          : tab === "guides" ? <Guides openGuideID={guideID} setOpenGuideID={setGuideID} practice={(words, mode) => setPractice({ words, mode })} />
          : tab === "stats" ? <Stats />
          : <Profile />}
      </main>
      {touring && <Tour go={go} onDone={endTour} />}
      <UpgradeModal />
      {/* Back from Stripe's checkout: Welcome to Korimal Pro (or Max). */}
      <CheckoutReturn />
      {store.openedWord && (
        <WordSheet key={store.openedWord.word.id} word={store.openedWord.word} startInQuiz={store.openedWord.quiz} onClose={store.closeWord} />
      )}
      {store.error && tab !== "profile" && (
        <div className="toast" role="alert">
          <span>{store.error}</span>
          <button type="button" className="icon-button" aria-label={t("Dismiss")} onClick={() => store.setError(null)}><Icon name="x" size={16} /></button>
        </div>
      )}
    </div>
  );
}
