import { useLayoutEffect, useRef, useState } from "react";
import { isAvatarPreset, pickAvatarPreset } from "../core/avatars";
import { normalizeUsername } from "../core/friends";
import { NAME_REFUSED, nameAllowed } from "../core/names";
import { learnedHasForms } from "../core/learned";
import { currentLanguage, firstToLearn, LEARNING, useLanguage } from "../lib/language";
import { useStore } from "../lib/store";
import { AvatarImage, AvatarPicker } from "./Avatar";
import { useUsernameCheck, useUsernameSuggestion, UsernameStatus } from "./Friends";
import { Icon } from "./Icon";
import { SignUpLanguages } from "./Language";
import { Button, Logo, RoundButton } from "./ui";
import { msg, t } from "../core/text";

/** First sign-in: your languages, your name, a username (for good) and one of the preset pictures (one is picked for you).
 *  Shown until the account has a username. */
export function Onboarding({ onDone }: { onDone: () => void }) {
  const store = useStore();
  const [step, setStep] = useState(0);
  const language = useLanguage();
  const [learning, setLearning] = useState(() => firstToLearn(language) ?? LEARNING[0].code);
  // Empty to start: you type your name in.
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const typed = useRef(false);
  const suggestion = useUsernameSuggestion(name, typed.current || step !== 2);
  const shown = typed.current ? handle : handle || suggestion;
  // The suggestion can come while they're about to type: selected, what they type replaces it instead of landing behind it.
  const field = useRef<HTMLInputElement>(null);
  useLayoutEffect(() => {
    if (suggestion && !typed.current && document.activeElement === field.current) field.current?.select();
  }, [suggestion]);
  const check = useUsernameCheck(shown);
  const nameOK = name.trim().length > 0 && nameAllowed(name);
  // A preset to start: a first sign-in has no photo of its own yet (uploading one is for Pro accounts).
  const [avatar, setAvatar] = useState<string>(() =>
    isAvatarPreset(store.settings.profile.avatar) ? store.settings.profile.avatar : pickAvatarPreset());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const finish = async () => {
    setSaving(true);
    setError(null);
    // The page is in the language they chose on the first page (or left as it was).
    await store.updateSettings({ language: currentLanguage().code, learning,
      profile: { ...store.settings.profile, name: name.trim(), avatar } });
    const failed = await store.setUsername(shown);
    setSaving(false);
    if (failed) { setError(failed); setStep(2); return; }
    onDone();
  };

  return (
    <div className="onboarding app-background" role="dialog" aria-modal="true" aria-label={t("Set Up Your Profile")}>
      {/* On the page itself, no card. */}
      <div className="onboarding-card">
        {/* Back: an arrow at the top left, from the second step on. */}
        {step > 0 && (
          <span className="onboarding-back">
            <RoundButton icon="chevronLeft" tint="glass" label={t("Back")} size={38} onClick={() => { setError(null); setStep(step - 1); }} />
          </span>
        )}
        <Logo size={64} blink="loop" />
        <div className="onboarding-dots" role="img" aria-label={t("Step {n} of {total}", { n: step + 1, total: 4 })}>
          {[0, 1, 2, 3].map((i) => <span key={i} className={i === step ? "on" : i < step ? "done" : ""} />)}
        </div>

        {step === 0 && (
          <form className="stack onboarding-step" onSubmit={(e) => { e.preventDefault(); setStep(1); }}>
            <h1 className="onboarding-title">{t("Welcome to Korimal")}</h1>
            <div className="onboarding-languages"><SignUpLanguages learning={learning} onLearning={setLearning} /></div>
            <Button type="submit" kind="prominent" full large disabled={language === learning}>{t("Continue")}</Button>
            {/* Signed in with the wrong account: back to the sign-in page. */}
            <button type="button" className="link center onboarding-switch" onClick={() => store.signOut()}>{t("Sign in with a Different Account")}</button>
          </form>
        )}

        {step === 1 && (
          <form className="stack onboarding-step" onSubmit={(e) => { e.preventDefault(); if (nameOK) setStep(2); }}>
            <h1 className="onboarding-title">{t("Your Name")}</h1>
            <p className="muted center">{t("What should we call you?")}</p>
            <input className="text-input sheet-input" value={name} aria-label={t("Your name")} placeholder={t("Your Name")} autoFocus maxLength={80}
              onChange={(e) => setName(e.target.value)} />
            {/* Nothing under the field unless the name can't be used. */}
            {!nameAllowed(name) && <p className="small error center" role="alert">{t(NAME_REFUSED)}</p>}
            <Button type="submit" kind="prominent" full large disabled={!nameOK}>{t("Continue")}</Button>
          </form>
        )}

        {step === 2 && (
          <form className="stack onboarding-step"
            onSubmit={(e) => { e.preventDefault(); if (check === "free" || check === "unknown") setStep(3); }}>
            <h1 className="onboarding-title">{t("Choose a Username")}</h1>
            <p className="muted center">{t("Friends find you by it.")}</p>
            <label className="username-field">
              <span className="muted" aria-hidden="true">@</span>
              <input ref={field} value={shown} aria-label={t("Username")} autoFocus maxLength={21} autoCapitalize="off" autoCorrect="off" spellCheck={false}
                placeholder={t("username")} onChange={(e) => { typed.current = true; setHandle(normalizeUsername(e.target.value)); setError(null); }} />
            </label>
            <UsernameStatus state={check} />
            <p className="small caption-note"><Icon name="lock" size={14} /> {t("This cannot be changed later.")}</p>
            {error && <p className="error small" role="alert">{error}</p>}
            <Button type="submit" kind="prominent" full large disabled={!(check === "free" || check === "unknown")}>{t("Continue")}</Button>
          </form>
        )}

        {step === 3 && (
          <div className="stack onboarding-step">
            <h1 className="onboarding-title">{t("Choose a Picture")}</h1>
            <div className="onboarding-avatar"><AvatarImage className="avatar" avatar={avatar} size={120} /></div>
            <AvatarPicker value={avatar} onChange={setAvatar} canUpload={store.plan === "pro"} />
            {error && <p className="error small" role="alert">{error}</p>}
            <Button kind="prominent" full large disabled={saving} onClick={finish}>{saving ? t("Saving…") : t("Start Learning")}</Button>
          </div>
        )}
      </div>
    </div>
  );
}

export type TourTab = "today" | "flashcards" | "guides" | "stats";

const TOUR: { tab: TourTab; title: string; text: string }[] = [
  { tab: "today", title: msg("Today"), text: msg("Your word of the day to guess, with hints if you need them, and today's tasks from your study guides.") },
  { tab: "flashcards", title: msg("Flashcards"), text: msg("Quick rounds of built-in words and My Words: the meaning, or the past form of verbs. Swipe right to answer.") },
  { tab: "guides", title: msg("Guides"), text: msg("Day-by-day study plans that Claude builds from your tutor's notes, with notes, Practice and vocabulary.") },
  { tab: "stats", title: msg("Stats"), text: msg("Your streak, accuracy, right, wrong and didn't-know answers, and your best streaks.") },
];

/** Flashcards for someone who learns Chinese, whose verbs don't change. */
const NO_FORMS = msg("Quick rounds of built-in words and My Words: what each one means. Swipe right to answer.");

/** A short first-time tour: each of the four pages in turn, with a sentence about it. */
export function Tour({ go, onDone }: { go: (tab: TourTab) => void; onDone: () => void }) {
  const [index, setIndex] = useState(0);
  const step = TOUR[index];
  const last = index === TOUR.length - 1;
  const move = (next: number) => { setIndex(next); go(TOUR[next].tab); };
  return (
    <div className="tour" role="dialog" aria-label={t("Tour: {title}", { title: t(step.title) })}>
      <div className="tour-card glass">
        <div className="row">
          <span className="small muted grow">{t("{n} of {total}", { n: index + 1, total: TOUR.length })}</span>
          <button type="button" className="link small" onClick={onDone}>{t("Skip Tour")}</button>
        </div>
        <h2 className="tour-title">{t(step.title)}</h2>
        <p>{t(step.tab === "flashcards" && !learnedHasForms() ? NO_FORMS : step.text)}</p>
        <div className="button-pair">
          <Button full disabled={index === 0} onClick={() => move(index - 1)}>{t("Back")}</Button>
          <Button kind="prominent" full onClick={() => (last ? onDone() : move(index + 1))}>{last ? t("Done") : t("Next")}</Button>
        </div>
      </div>
    </div>
  );
}
