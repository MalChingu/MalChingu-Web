import { isPhotoAvatar, pickAvatarPreset } from "../core/avatars";
import { useEffect, useState } from "react";
import type { DisplayMode } from "../core/models";
import { learnedCode, learnedHasReading } from "../core/learned";
import { ACHIEVEMENTS, shownTitle } from "../core/achievements";
import { levelLabel } from "../core/progress";
import { Icon } from "../components/Icon";
import { BlockedSheet, FriendPage, FriendsCard } from "../components/Friends";
import { AvatarImage, AvatarPicker } from "../components/Avatar";
import { LanguageSettings } from "../components/Language";
import { DeleteSubscriptionNotice, LearnSeveral, PlanCard, SubscriptionSettings } from "../components/Plan";
import { Button, Card, ConfirmDialog, Logo, Page, RoundButton, SectionTitle, Segmented, Sheet, copyText, useMediaQuery, useWide } from "../components/ui";
import { FeedbackSheet } from "../components/Feedback";
import { initials } from "../lib/settings";
import { NAME_REFUSED, nameAllowed } from "../core/names";
import { learnedLanguage, learnedName } from "../lib/language";
import { speak, useVoice } from "../lib/speech";
import { useStore } from "../lib/store";
import { keptNote } from "../lib/keptNote";
import { msg, sentences, t } from "../core/text";
import { Rich } from "../components/Rich";

/** The policy pages (on this site) and RezPoint's. */
const DISPLAY_MODES: DisplayMode[] = ["korean", "romanization", "both"];
/** What Show Word In calls them: the language itself, how it's read, and both. */
const displayLabel = (mode: DisplayMode) => (mode === "korean" ? t(learnedLanguage().name) : mode === "both" ? t("Both")
  : learnedCode() === "ko" ? t("Romanization") : learnedCode() === "ja" ? t("Reading|how a word is read") : t("Pinyin"));

const LINKS = {
  privacy: "/privacy",
  terms: "/terms",
  rezpoint: "https://rezpoint.xyz/",
};

/** The connector link's key, as it's shown: only how it starts. */
const HIDDEN_KEY = `key=kt_${"*".repeat(12)}`;

/** Set when Create Guide's Set Up sends the user here: Profile then opens on Settings, at Connector. */
let connectorRequested = false;
export function openConnectorSettings() {
  connectorRequested = true;
  window.location.hash = "profile";
}

export function Profile() {
  const store = useStore();
  const { settings } = store;
  const [editing, setEditing] = useState(false);
  const [sheet, setSheet] = useState<"blocked" | "delete" | null>(null);
  const [copied, setCopied] = useState(false);
  const [working, setWorking] = useState(false);
  const [confirming, setConfirming] = useState<"turnOff" | "signOut" | null>(null);
  // About (you, the app, Sign Out) or Settings (the app's and the account's settings).
  const [part, setPart] = useState<"about" | "settings">(() => (connectorRequested ? "settings" : "about"));
  useEffect(() => {
    if (!connectorRequested) return;
    connectorRequested = false;
    setTimeout(() => document.getElementById("connector")?.scrollIntoView({ block: "center" }), 100);
  }, []);
  const voice = useVoice();
  // A phone is too narrow for "Romanization" in a third of the card: Show Word In is a select there.
  const narrow = useMediaQuery("(max-width: 479px)");
  // Without the sidebar (which has Feedback at its bottom), Feedback is a round button at the top right.
  const wide = useWide();
  const [feedback, setFeedback] = useState(false);
  /** The friend (or request) whose page is open, in place of Profile. */
  const [friendID, setFriendID] = useState<string | null>(null);


  const run = async (action: () => Promise<void>) => { setWorking(true); setCopied(false); await action(); setWorking(false); };

  const earnedIDs = new Set(store.earned.map((a) => a.id));
  const title = shownTitle(settings.profile.title, store.earned);
  const turnOff = <Button kind="danger" full disabled={working} onClick={() => setConfirming("turnOff")}>{t("Turn Off Connector")}</Button>;
  const copyLink = () => {
    copyText(store.connectorURL!);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (friendID) return <FriendPage key={friendID} friendID={friendID} onBack={() => setFriendID(null)} onSwitch={setFriendID} />;

  return (
    <Page title={t("Profile")}
      actions={wide ? undefined : <RoundButton icon="feedback" tint="glass" label={t("Feedback")} onClick={() => setFeedback(true)} size={40} />}>
      {feedback && <FeedbackSheet onClose={() => setFeedback(false)} />}
      <Segmented label={t("Profile")} value={part} onChange={setPart}
        options={[{ value: "about", label: t("About") }, { value: "settings", label: t("Settings") }]} />

      {part === "about" ? (
        <>
        {/* The card's border takes the colour of the level badge. */}
        <div className={`glass card profile-card level-${store.level}`} style={{ padding: 22 }}>
          <span className="profile-edit">
            <RoundButton icon="pencil" tint="glass" label={t("Edit Profile")} size={38} onClick={() => setEditing(true)} />
          </span>
          <div className="center stack">
            {/* The picture opens Edit Profile too. */}
            <button type="button" className="avatar-button" aria-label={t("Change profile picture")} onClick={() => setEditing(true)}>
              {settings.profile.avatar
                ? <AvatarImage className="avatar" avatar={settings.profile.avatar} size={96} />
                : <span className="avatar placeholder">{initials(settings.profile.name) || <Icon name="person" size={40} />}</span>}
            </button>
            <h2 className="profile-name">{settings.profile.name || t("Your Name")}</h2>
            {store.username && <span className="profile-username muted">@{store.username}</span>}
            {title && <span className="profile-title muted">{t(title.title)}</span>}
            <span className={`level-tag level-${store.level}`}><Icon name="cap" size={16} className="level-icon" /> {t(levelLabel[store.level])}</span>
            {store.error && <p className="error small" role="alert">{store.error}</p>}
          </div>
        </div>

        {/* Hidden until achievements exist (see core/achievements). */}
        {ACHIEVEMENTS.length > 0 && (
          <Card>
            <SectionTitle>{t("Achievements")}</SectionTitle>
            {store.earned.length > 0 && <p className="small muted">{t("Tap an earned title to show it under your name.")}</p>}
            <div className="divided">
              {ACHIEVEMENTS.map((a) => {
                const done = earnedIDs.has(a.id);
                const chosen = title?.id === a.id;
                const body = (
                  <>
                    <Icon name={done ? "award" : "lock"} size={22} className={done ? "accent" : "muted"} />
                    <span className="achievement-text"><span className="strong">{t(a.title)}</span><span className="small muted">{t(a.detail)}</span></span>
                    {chosen && <Icon name="check" size={18} className="accent" />}
                  </>
                );
                return done ? (
                  <button key={a.id} type="button" className="achievement earned" aria-pressed={chosen}
                    onClick={() => store.updateSettings({ profile: { ...settings.profile, title: chosen ? null : a.id } })}>{body}</button>
                ) : (
                  <div key={a.id} className="achievement" aria-label={t("{title}, not earned yet", { title: t(a.title) })}>{body}</div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Phones have no sidebar, so the plan shows here (wide screens show it at the bottom of the sidebar, and the
            subscription in Settings). */}
        <PlanCard className="plan-profile" />

        <FriendsCard openFriend={setFriendID} />

        <Card>
          <SectionTitle>{t("About the App")}</SectionTitle>
          <div className="about-app">
            <Logo size={80} blink="hover" className="about-logo" />
            <div className="about-name">Korimal</div>
            <div className="about-meta small muted">
              <span>{t("Version {version}", { version: __APP_VERSION__ })}</span>
              <span>© {new Date().getFullYear()}{" "}
                <a href={LINKS.rezpoint} target="_blank" rel="noopener noreferrer">RezPoint Inc.</a></span>
            </div>
          </div>
        </Card>

        <Card>
          <SectionTitle>{t("Documentation")}</SectionTitle>
          <div className="divided">
            <a className="row toggle-row doc-link" href={LINKS.privacy} target="_blank" rel="noopener noreferrer">
              <span>{t("Privacy Policy")}</span><Icon name="external" size={16} className="muted" />
            </a>
            <a className="row toggle-row doc-link" href={LINKS.terms} target="_blank" rel="noopener noreferrer">
              <span>{t("Terms of Service")}</span><Icon name="external" size={16} className="muted" />
            </a>
          </div>
        </Card>

        <button type="button" className="button sign-out full" onClick={() => setConfirming("signOut")}>{t("Sign Out")}</button>
        </>
      ) : (
        <>
        <Card>
          <SectionTitle>{t("Languages")}</SectionTitle>
          <LanguageSettings />
          <LearnSeveral />
        </Card>

        {/* A language in our alphabet is written as it's read: there's nothing to choose. */}
        {learnedHasReading() && <Card>
          <SectionTitle>{t("Word of the Day")}</SectionTitle>
          {narrow ? (
            <label className="form-row show-word-in"><span>{t("Show Word In")}</span>
              <select value={settings.display} onChange={(e) => store.updateSettings({ display: e.target.value as DisplayMode })}>
                {DISPLAY_MODES.map((m) => <option key={m} value={m}>{displayLabel(m)}</option>)}
              </select>
            </label>
          ) : (
            <>
              <div className="small muted">{t("Show Word In")}</div>
              <Segmented label={t("Show Word In")} value={settings.display} onChange={(display) => store.updateSettings({ display })}
                options={DISPLAY_MODES.map((m) => ({ value: m, label: displayLabel(m) }))} />
            </>
          )}
        </Card>}

        <Card>
          <SectionTitle>{t("{language} Voice", { language: learnedName() })}</SectionTitle>
          <div className="row toggle-row"><span>{t("Listening")}</span><span className="muted">{voice ? t("On") : t("Off")}</span></div>
          {voice ? (
            <>
              <div className="row toggle-row"><span>{t("Voice")}</span><span className="muted">{voice.name}</span></div>
              <Button icon="speaker" full onClick={() => speak(learnedLanguage().hello)}>{t("Play Sample")}</Button>
            </>
          ) : (
            <p className="small muted">{t("This browser has no {language} voice, so listening is off. Safari and Chrome on most devices include one; on a computer you can add a {language} voice in the system's speech or language settings.", { language: learnedName() })}</p>
          )}
        </Card>

        <Card id="connector">
          <SectionTitle>{t("Connector")}</SectionTitle>
          {store.connectorURL ? (
            <div className="stack">
              {/* Its key is a password, so it's hidden: the icon is the only way to copy it. */}
              <div className="connector-link">
                <code>{store.connectorURL.split("?")[0]}?<wbr />{HIDDEN_KEY}</code>
                <button type="button" className="icon-button" aria-label={copied ? t("Copied") : t("Copy Connector Link")}
                  title={copied ? t("Copied") : t("Copy Connector Link")} onClick={copyLink}>
                  <Icon name={copied ? "check" : "copy"} size={20} />
                </button>
              </div>
              {turnOff}
            </div>
          ) : store.data.hasConnectorToken ? (
            <div className="stack">
              <p className="small muted">{t("A connector link is active, but it was made on another device before links were shared, so it can't be shown here. Turn it off, then create a new one to see it on every device.")}</p>
              {turnOff}
            </div>
          ) : (
            <Button kind="prominent" icon="link" full disabled={working} onClick={() => run(store.createConnectorLink)}>{t("Create Connector Link")}</Button>
          )}
          <p className="small muted">{t("Lets Claude or ChatGPT write study guides and add words to your Korimal. Add a custom connector there (ChatGPT calls it a custom MCP server), name it Korimal and paste the link.")}</p>
        </Card>

        <Card>
          <SectionTitle>{t("Account")}</SectionTitle>
          <button type="button" className="plain-row" onClick={() => setSheet("blocked")}>
            <Icon name="block" size={20} className="accent" />
            <span className="grow">{t("Blocked")}</span>
            <span className="muted">{store.blocks.length}</span>
            <Icon name="chevron" size={16} className="muted" />
          </button>
          <SubscriptionSettings />
          <button type="button" className="button delete-account full" onClick={() => setSheet("delete")}>{t("Delete Account")}</button>
        </Card>
        </>
      )}

      {sheet === "blocked" && <BlockedSheet onClose={() => setSheet(null)} />}
      {sheet === "delete" && <DeleteAccountSheet onClose={() => setSheet(null)} />}

      {editing && <EditProfileSheet onClose={() => setEditing(false)} />}
      {confirming === "turnOff" && (
        <ConfirmDialog title={t("Turn Off the Connector?")} message={t("The link stops working in Claude and ChatGPT. You can create a new link afterwards and add it again.")}
          confirmLabel={t("Turn Off")} onCancel={() => setConfirming(null)}
          onConfirm={() => { setConfirming(null); run(store.revokeConnectorLink); }} />
      )}
      {confirming === "signOut" && (
        <ConfirmDialog title={t("Sign Out?")} message={sentences(t("Your words, stats and guides stay in your account and come back when you sign in again."),
            keptNote(store.session?.user.id) && t("The note you haven't saved is deleted."))}
          confirmLabel={t("Sign Out")} onCancel={() => setConfirming(null)} onConfirm={() => { setConfirming(null); store.signOut(); }} />
      )}
    </Page>
  );
}

/** Delete Account: "delete my account" has to be typed before the button works. Deletes everything on every device. */
function DeleteAccountSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const phrase = t(DELETE_PHRASE);
  const confirmed = typed.trim().toLowerCase() === phrase.toLowerCase();
  const remove = async () => {
    if (!confirmed || deleting) return;
    setDeleting(true);
    setError(null);
    const failed = await store.deleteAccount();
    setDeleting(false);
    if (failed) setError(failed);
  };
  return (
    <Sheet title={t("Delete Your Account?")} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); remove(); }}>
        <p className="error strong">{t("This can't be undone")}</p>
        <p className="muted">{t("This deletes your account and everything in it: your words, progress, study guides, notes, saved translations, connector link, username, friends and challenges, on every device.")}</p>
        <DeleteSubscriptionNotice sub={store.subscription} />
        <label className="stack tiny-gap">
          <span><Rich text={t("Type {phrase} to continue.")} parts={{ phrase: <strong>{phrase}</strong> }} /></span>
          <input className="text-input sheet-input" value={typed} placeholder={phrase} aria-label={t("Type {phrase}", { phrase })}
            autoCapitalize="off" autoCorrect="off" spellCheck={false} autoFocus onChange={(e) => setTyped(e.target.value)} />
        </label>
        <Button type="submit" kind="destructive" full large disabled={!confirmed || deleting}>{deleting ? t("Deleting…") : t("Delete Account")}</Button>
        {error && <p className="error small" role="alert">{error}</p>}
      </form>
    </Sheet>
  );
}

const DELETE_PHRASE = msg("delete my account");

/** Edit Profile (the pencil, or tapping the picture): your name and picture (a preset, or a photo with Pro). */
function EditProfileSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const profile = store.settings.profile;
  const [name, setName] = useState(profile.name);
  // A free account can't keep an uploaded photo (say, after Pro ended): it starts from a preset instead.
  const [avatar, setAvatar] = useState(() =>
    store.plan === "free" && isPhotoAvatar(profile.avatar) ? pickAvatarPreset() : profile.avatar);
  const changed = name.trim() !== profile.name || avatar !== profile.avatar;
  const allowed = nameAllowed(name);
  const canSave = name.trim().length > 0 && allowed && changed;
  const save = () => {
    if (!canSave) return;
    store.updateSettings({ profile: { ...profile, name: name.trim(), avatar } });
    onClose();
  };
  return (
    <Sheet title={t("Edit Profile")} onClose={onClose}>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); save(); }}>
        <div className="onboarding-avatar">
          {avatar ? <AvatarImage className="avatar" avatar={avatar} size={96} />
            : <span className="avatar placeholder">{initials(name) || <Icon name="person" size={40} />}</span>}
        </div>
        <AvatarPicker value={avatar} onChange={setAvatar} canUpload={store.plan === "pro"} />
        <input className="text-input sheet-input" value={name} aria-label={t("Your name")} placeholder={t("Your Name")} maxLength={80}
          onChange={(e) => setName(e.target.value)} />
        {!allowed && <p className="small error" role="alert">{t(NAME_REFUSED)}</p>}
        <Button type="submit" kind="prominent" full large disabled={!canSave}>{t("Save")}</Button>
      </form>
    </Sheet>
  );
}
