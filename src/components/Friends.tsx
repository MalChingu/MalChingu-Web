import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { challengeDays, challengeIncludes, challengeNeedsMe, challengePlayers, duelFinished, duelPlaces, friendLabel, isValidUsername,
  friendCaption, looksLikeEmail, namesLine, normalizeUsername, orderFriends, percent, recordLine, shortLabel, usernameCandidates, weekPlaces,
  weekStatus, REPORT_REASONS, type ChallengePlayer, type ChallengeRow, type FriendRow, type ReportReason,
  type UserSearchRow } from "../core/friends";
import { CHALLENGE_OPTIONS, challengePlayable, challengeTitle, readChallengeSettings } from "../core/challengeSettings";
import { builtInWord, builtInWords, type WordText } from "../core/wordBank";
import { wordIn } from "../core/duelWords";
import type { Word } from "../core/models";
import { displayRomanization } from "../core/romanizer";
import { levelLabel, type Level } from "../core/progress";
import { dayString } from "../core/wordOfDay";
import { USERNAME_REFUSED, nameAllowed } from "../core/names";
import { AvatarImage } from "./Avatar";
import { isEnter } from "../lib/keys";
import { wordsIn } from "../lib/language";
import { initials } from "../lib/settings";
import { USERNAME_RULE, useStore } from "../lib/store";
import { Icon, type IconName } from "./Icon";
import { ActionMenu, Button, Card, ConfirmDialog, Page, RoundButton, SectionTitle, Segmented, Sheet, SpeakButton, Toggle,
  type MenuAction } from "./ui";
import { commas, sentences, t, textLanguage } from "../core/text";

// Profile → About → Friends: a row of friends' pictures, then ⚡ Challenge Friends, Friend Requests (with a count of
// requests to you) and +;
// a page for each friend or request (Accept, Challenge Friend, Remove Friend), adding by username, and choosing a
// username.

/** A round picture, or initials on the app's gradient. */
export function PersonPicture({ avatar, name, size }: { avatar: string | null; name: string; size: number }) {
  if (avatar) return <AvatarImage className="person-picture" avatar={avatar} size={size} />;
  const letters = initials(name.replace(/^@/, ""));
  return (
    <span className="person-picture placeholder" style={{ width: size, height: size, fontSize: size * 0.36 }} aria-hidden="true">
      {letters || <Icon name="person" size={size * 0.42} />}
    </span>
  );
}

/** A friend in a friends row: their picture and a caption that fits (friendCaption: up to 12 characters, smaller text
 *  for longer names). `current` rings the friend whose page is showing; `picked` rings and ticks a picked friend;
 *  `faded` when no more can be picked. Used by Profile's Friends row, a friend's page and the friend pickers. */
function FriendAvatar({ friend, waiting, current, picked, faded, onClick }: {
  friend: FriendRow; waiting?: boolean; current?: boolean; picked?: boolean; faded?: boolean; onClick: () => void;
}) {
  const caption = friendCaption(shortLabel(friend));
  const label = friendLabel(friend);
  return (
    <button type="button" className={`friend ${current ? "current" : ""} ${picked ? "picked" : ""} ${faded ? "faded" : ""}`}
      aria-current={current ? "page" : undefined} aria-pressed={picked === undefined ? undefined : picked}
      aria-label={waiting ? t("{name}, challenge waiting", { name: label }) : label} title={label} onClick={onClick}>
      <span className="friend-picture">
        <PersonPicture avatar={friend.avatar} name={friend.name || friend.username || ""} size={52} />
        {waiting && <span className="friend-dot" />}
        {picked && <span className="friend-check" aria-hidden="true"><Icon name="check" size={12} strokeWidth={3.4} /></span>}
      </span>
      <span className="friend-caption" style={{ fontSize: caption.size }}>{caption.text}</span>
    </button>
  );
}

const isWaiting = (f: FriendRow, challenges: ChallengeRow[]) =>
  (f.status === "pending" && f.direction === "incoming") || challenges.some((c) => challengeIncludes(c, f.user_id) && challengeNeedsMe(c));

/** Profile → About → Friends. A friend or request opens its own page (`openFriend`, the friendship's id). */
export function FriendsCard({ openFriend }: { openFriend: (id: string) => void }) {
  const store = useStore();
  const setOpenID = openFriend;
  const [adding, setAdding] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [challenging, setChallenging] = useState(false);
  const ordered = orderFriends(store.friends);
  // The row holds friends; requests (to you and from you) are under Friend Requests.
  const friends = ordered.filter((f) => f.status === "accepted");
  const requests = ordered.filter((f) => f.status === "pending");
  const incoming = requests.filter((f) => f.direction === "incoming").length;

  return (
    <Card>
      <SectionTitle>{t("Friends")}</SectionTitle>
      <div className="friends-row">
        <div className="friends-scroll">
          {friends.map((f) => (
            <FriendAvatar key={f.id} friend={f} waiting={isWaiting(f, store.challenges)} onClick={() => setOpenID(f.id)} />
          ))}
        </div>
        <div className="friends-actions">
        {friends.length > 0 && (
          <button type="button" className="friend" aria-label={t("Challenge Friends")} title={t("Challenge Friends")}
            onClick={() => setChallenging(true)}>
            <span className="friend-picture friend-add"><Icon name="bolt" size={24} strokeWidth={2.2} /></span>
          </button>
        )}
        <button type="button" className="friend" title={t("Friend Requests")}
          aria-label={incoming > 0 ? t("Friend Requests, {n} new", { n: incoming }) : t("Friend Requests")} onClick={() => setRequesting(true)}>
          <span className="friend-picture friend-add">
            <Icon name="people" size={24} strokeWidth={2.2} />
            {incoming > 0 && <span className="friend-count" aria-hidden="true">{incoming}</span>}
          </span>
        </button>
        <button type="button" className="friend" aria-label={t("Add Friend")} title={t("Add Friend")}
          onClick={() => setAdding(true)}>
          <span className="friend-picture friend-add"><Icon name="plus" size={24} strokeWidth={2.4} /></span>
        </button>
        </div>
      </div>
      {store.friendsError && <p className="error small" role="alert">{store.friendsError}</p>}

      {requesting && <RequestsSheet requests={requests} onClose={() => setRequesting(false)}
        onOpen={(id) => { setRequesting(false); setOpenID(id); }} />}
      {adding && <AddFriendSheet onClose={() => setAdding(false)} />}
      {challenging && <ChallengeFriendsSheet friends={friends.filter((f) => f.user_id)} onClose={() => setChallenging(false)} />}
    </Card>
  );
}

/** Friend Requests: requests to you, then the ones you sent. Beside each row's arrow: ✓ (accept) and ✕ (decline) for a
 *  request to you, ✕ (cancel) for one you sent, so every ✕ lines up next to the arrow. The rest of the row opens its
 *  page. */
function RequestsSheet({ requests, onClose, onOpen }: { requests: FriendRow[]; onClose: () => void; onOpen: (id: string) => void }) {
  const store = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const act = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const failed = await action();
    setBusy(false);
    if (failed) setError(failed);
  };
  const groups = [
    { title: t("Incoming"), rows: requests.filter((f) => f.direction === "incoming") },
    { title: t("Sent"), rows: requests.filter((f) => f.direction === "outgoing") },
  ].filter((g) => g.rows.length > 0);
  return (
    <Sheet title={t("Friend Requests")} onClose={onClose}>
      {groups.length === 0 ? (
        <p className="muted center">{t("No friend requests right now.")}</p>
      ) : groups.map((g) => (
        <section key={g.title} className="stack" aria-label={g.title}>
          <SectionTitle>{g.title}</SectionTitle>
          <div className="divided">
            {g.rows.map((f) => {
              const incoming = f.direction === "incoming";
              return (
                <div key={f.id} className="row request-row" onClick={() => onOpen(f.id)}>
                  <button type="button" className="request-open">
                    <PersonPicture avatar={f.avatar} name={f.name || f.username || ""} size={44} />
                    <span className="grow stack tiny-gap">
                      <span className="strong">{friendLabel(f)}</span>
                      {f.name && f.username && <span className="small muted">@{f.username}</span>}
                    </span>
                  </button>
                  {/* Quick: accept or decline a request to you, cancel one you sent, without opening the page. */}
                  <span className="request-quick" onClick={(e) => e.stopPropagation()}>
                    {incoming ? (
                      <>
                        <QuickButton kind="accept" label={t("Accept {name}", { name: friendLabel(f) })} disabled={busy} onClick={() => act(() => store.acceptFriend(f.id))} />
                        <QuickButton kind="decline" label={t("Decline {name}", { name: friendLabel(f) })} disabled={busy} onClick={() => act(() => store.removeFriend(f.id))} />
                      </>
                    ) : (
                      <QuickButton kind="decline" label={t("Cancel Request to {name}", { name: friendLabel(f) })} disabled={busy} onClick={() => act(() => store.removeFriend(f.id))} />
                    )}
                  </span>
                  <Icon name="chevron" size={18} className="muted" />
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {error && <p className="error small" role="alert">{error}</p>}
    </Sheet>
  );
}

/** ✓ or ✕ in an outlined circle (green or red), like the app's other outlined marks. */
function QuickButton({ kind, label, disabled, onClick }: { kind: "accept" | "decline"; label: string; disabled: boolean; onClick: () => void }) {
  return (
    <button type="button" className={`quick-button ${kind}`} aria-label={label} title={label} disabled={disabled} onClick={onClick}>
      <Icon name={kind === "accept" ? "checkCircle" : "xCircle"} size={28} strokeWidth={2} />
    </button>
  );
}

function LevelTag({ level }: { level: Level }) {
  return <span className={`level-tag level-${level}`}><Icon name="cap" size={16} className="level-icon" /> {t(levelLabel[level])}</span>;
}

/** The row of friends at the top of a friend's page: a tap switches to that friend's page. */
function FriendSwitcher({ current, onSwitch }: { current: string; onSwitch: (id: string) => void }) {
  const store = useStore();
  const friends = orderFriends(store.friends).filter((f) => f.status === "accepted");
  if (friends.length === 0) return null;
  return (
    <nav className="friends-scroll friend-switcher" aria-label={t("Friends")}>
      {friends.map((f) => (
        <FriendAvatar key={f.id} friend={f} waiting={isWaiting(f, store.challenges)} current={f.id === current}
          onClick={() => { if (f.id !== current) onSwitch(f.id); }} />
      ))}
    </nav>
  );
}

/** You and up to 5 friends in one duel or challenge (the database's private.max_challenge_players is 6). */
const MAX_INVITEES = 5;

/** A friend's page (a page of its own, with ← back to Profile): picture, name, @username and level, your record
 *  together, the duels and Day Challenges they're in, then Challenge Friend. Remove Friend, Block and Report are in the ⋯
 *  menu at the top right. A finished duel opens its review. */
export function FriendPage({ friendID, onBack, onSwitch }: { friendID: string; onBack: () => void; onSwitch?: (id: string) => void }) {
  const store = useStore();
  const friend = store.friends.find((f) => f.id === friendID) ?? null;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [reporting, setReporting] = useState(false);
  /** Who was just reported: they're blocked (so gone from the list), and "Thanks" says so before going back. */
  const [thanked, setThanked] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState<string | null>(null);
  /** Challenge Friend: the other friends (friendship ids) added to this one, the friend picker and the ⚙ sheet. */
  const [extra, setExtra] = useState<string[]>([]);
  const [picking, setPicking] = useState(false);
  useEffect(() => { window.scrollTo(0, 0); }, [reviewing]);
  // Esc closes Challenge Friend (it has no ✕); with a sheet open over it, Esc closes only the sheet.
  useEffect(() => {
    if (!choosing) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || document.querySelector('[role="dialog"]')) return;
      setChoosing(false);
      setExtra([]);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choosing]);
  // Gone (removed, blocked or declined elsewhere): back to Profile.
  useEffect(() => { if (!friend && !thanked && store.friendsLoaded) onBack(); });
  if (thanked) {
    return (
      <Page title={thanked} back={{ label: t("Back to Profile"), onClick: onBack }}>
        <ConfirmDialog title={t("Thanks")} message={t("We'll look into it. {name} is blocked, and isn't told.", { name: thanked })}
          confirmLabel={t("Done")} destructive={false} onConfirm={onBack} onCancel={onBack} hideCancel />
      </Page>
    );
  }
  if (!friend) return null;
  const label = friendLabel(friend);
  const first = shortLabel(friend);
  const incoming = friend.status === "pending" && friend.direction === "incoming";
  const sent = friend.status === "pending" && friend.direction === "outgoing";
  // Every duel and challenge they're in, newest first (one of each kind per group of players: a new one replaces it).
  const challenges = store.challenges.filter((c) => challengeIncludes(c, friend.user_id))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const others = store.friends.filter((f) => f.status === "accepted" && f.user_id && f.id !== friend.id);
  const group = [friend, ...extra.map((id) => others.find((f) => f.id === id)).filter((f): f is FriendRow => !!f)];
  const stats = store.friendStats.find((s) => s.friend_id === friend.user_id);
  const accepted = friend.status === "accepted";

  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const failed = await action();
    setBusy(false);
    if (failed) setError(failed);
    return !failed;
  };

  const review = reviewing ? challenges.find((c) => c.id === reviewing) : undefined;
  if (review) return <DuelReview challenge={review} first={first} onBack={() => setReviewing(null)} />;

  const menu: MenuAction[] = accepted ? [
    { label: t("Remove Friend"), destructive: true, onSelect: () => setConfirmRemove(true) },
    { label: t("Block"), destructive: true, onSelect: () => setConfirmBlock(true) },
    // Only friends can be reported; anyone else can be blocked.
    { label: t("Report"), destructive: true, onSelect: () => setReporting(true) },
  ] : incoming ? [{ label: t("Block"), destructive: true, onSelect: () => setConfirmBlock(true) }] : [];

  return (
    <Page title={incoming ? t("Incoming Friend Request") : sent ? t("Sent Friend Request") : label}
      back={{ label: t("Back to Profile"), onClick: onBack }}
      actions={menu.length > 0 ? <ActionMenu label={t("{name} Options", { name: first })} actions={menu} /> : undefined}>
      {/* Your friends, to switch between their pages (this one outlined): a row across the top, or a column on the
          left when the page is wide enough (it then scrolls on its own). */}
      <div className="friend-layout"><div className={`friend-grid ${accepted && onSwitch ? "with-switcher" : ""}`}>
      {accepted && onSwitch && <FriendSwitcher current={friend.id} onSwitch={onSwitch} />}
      <div className="page-content narrow">
      <div className="center stack friend-page">
        <PersonPicture avatar={friend.avatar} name={friend.name || friend.username || ""} size={96} />
        {friend.name && <div className="friend-page-name">{friend.name}</div>}
        {friend.username && <div className="muted">@{friend.username}</div>}
        {friend.level && <LevelTag level={friend.level} />}
      </div>

      {accepted && (
        <div className="friend-stats" aria-label={t("Your record together")}>
          <div className="friend-stat">
            <span className="section-title">{t("Duels")}</span>
            <span className="friend-stat-value">{recordLine(stats?.duel_wins ?? 0, stats?.duel_losses ?? 0, stats?.duel_ties ?? 0)}</span>
          </div>
          <div className="friend-stat">
            <span className="section-title">{t("Challenges")}</span>
            <span className="friend-stat-value">{recordLine(stats?.week_wins ?? 0, stats?.week_losses ?? 0, stats?.week_ties ?? 0)}</span>
          </div>
        </div>
      )}

      {incoming && (
        <div className="button-pair">
          <Button full disabled={busy} onClick={() => run(() => store.removeFriend(friend.id)).then((ok) => ok && onBack())}>{t("Decline")}</Button>
          <Button kind="prominent" icon="check" full disabled={busy} onClick={() => run(() => store.acceptFriend(friend.id))}>{t("Accept")}</Button>
        </div>
      )}

      {sent && (
        <Button kind="danger" icon="x" full disabled={busy} onClick={() => run(() => store.removeFriend(friend.id)).then((ok) => ok && onBack())}>
          {t("Cancel Request")}
        </Button>
      )}

      {accepted && (
        <div className="stack">
          {challenges.length > 0 && (
            // A plain list like a mail app's: no card, a line between rows.
            <div className="challenge-list">
              {challenges.map((c) => (
                <ChallengeLine key={c.id} challenge={c} busy={busy} run={run}
                  onOpen={c.kind === "duel" && c.my_done ? () => setReviewing(c.id) : undefined} />
              ))}
            </div>
          )}
          {choosing ? (
            <div className="stack challenge-options" role="group" aria-label={t("Challenge Friend")}>
              {/* Who's in it, on one line: this friend, any others added (a tap takes them out), then + (up to 5). */}
              <div className="challenge-with" role="group" aria-label={t("With")}>
                <span className="section-title">{t("With")}</span>
                {group.map((f) => f.id === friend.id ? (
                  <span key={f.id} className="with-person" title={friendLabel(f)} aria-label={friendLabel(f)} role="img">
                    <PersonPicture avatar={f.avatar} name={f.name || f.username || ""} size={36} />
                  </span>
                ) : (
                  <button key={f.id} type="button" className="with-person removable" title={t("Remove {name}", { name: friendLabel(f) })}
                    aria-label={t("Remove {name}", { name: friendLabel(f) })} onClick={() => setExtra((ids) => ids.filter((id) => id !== f.id))}>
                    <PersonPicture avatar={f.avatar} name={f.name || f.username || ""} size={36} />
                    <span className="with-remove" aria-hidden="true"><Icon name="x" size={10} strokeWidth={3.4} /></span>
                  </button>
                ))}
                {others.length > 0 && group.length < MAX_INVITEES && (
                  <RoundButton icon="plus" tint="glass" size={36} label={t("Add Friends")} onClick={() => setPicking(true)} />
                )}
                {/* ⚙ at the top right of Challenge Friend. */}
                <span className="challenge-gear"><ChallengeSettingsButton /></span>
              </div>
              <ChallengeChoices group={group} choosable={[friend, ...others]} busy={busy} run={run}
                onStarted={() => { setChoosing(false); setExtra([]); }} />
            </div>
          ) : (
            <Button kind="prominent" icon="bolt" full large disabled={busy} onClick={() => setChoosing(true)}>{t("Challenge Friend")}</Button>
          )}
        </div>
      )}

      {error && <p className="error small center" role="alert">{error}</p>}

      {picking && (
        <FriendPickerSheet friends={others} chosen={extra} max={MAX_INVITEES - 1}
          onDone={(ids) => { setExtra(ids); setPicking(false); }} onClose={() => setPicking(false)} />
      )}

      {confirmRemove && (
        <ConfirmDialog title={t("Remove {name}?", { name: first })} confirmLabel={t("Remove")}
          message={t("You'll stop seeing each other's name, picture and level, your challenges end and your record together is cleared. You can add each other again later.")}
          onCancel={() => setConfirmRemove(false)}
          onConfirm={() => { setConfirmRemove(false); run(() => store.removeFriend(friend.id)).then((ok) => ok && onBack()); }} />
      )}
      {confirmBlock && friend.user_id && (
        <ConfirmDialog title={t("Block {name}?", { name: first })} confirmLabel={t("Block")}
          message={t("They won't be able to find you or send you requests, and your friendship and challenges end. They aren't told. You can unblock them in Profile → Settings.")}
          onCancel={() => setConfirmBlock(false)}
          onConfirm={() => { setConfirmBlock(false); run(() => store.blockUser(friend.user_id!)).then((ok) => ok && onBack()); }} />
      )}
      {reporting && friend.user_id && (
        <ReportDialog first={first} report={(reason) => store.reportUser(friend.user_id!, reason)}
          onCancel={() => setReporting(false)} onReported={() => { setReporting(false); setThanked(first); }} />
      )}
      </div>
      </div></div>
    </Page>
  );
}

/** A player's name in a challenge: "You", or their first name or @username. */
const playerName = (p: ChallengePlayer) => p.me ? t("You|a player") : shortLabel({ ...p, email: null });

/** Everyone's place in a duel (by score) or challenge (by share right), ties sharing a place. */
function places(c: ChallengeRow, players: ChallengePlayer[]): number[] {
  return c.kind === "duel" ? duelPlaces(players.map((p) => p.score ?? 0)) : weekPlaces(players);
}

/** Who won: "You win!", "Ana wins", "You and Ana tie for first", or "It's a tie" when everyone ties. */
export function outcomeLine(c: ChallengeRow): string {
  const players = challengePlayers(c);
  const at = places(c, players);
  const top = players.filter((_, i) => at[i] === 1).sort((a, b) => Number(b.me) - Number(a.me));   // "You" starts the sentence
  if (top.length === players.length) return t("It's a tie");
  if (top.length === 1) return top[0].me ? t("You win!") : t("{name} wins", { name: playerName(top[0]) });
  return t("{names} tie for first", { names: namesLine(top.map(playerName)) });
}

/** Everyone's score: "You 7 · Ana 5" (you first in a 1-on-1; best first in a group), then who won when `finished`. */
export function standingsLine(c: ChallengeRow, finished = true): string {
  const players = challengePlayers(c);
  const at = places(c, players);
  const order = players.map((p, i) => ({ p, place: at[i] }))
    .sort((a, b) => players.length > 2 ? a.place - b.place : Number(b.p.me) - Number(a.p.me));
  const parts = order.map(({ p }) => `${playerName(p)} ${c.kind === "duel" ? p.score ?? 0 : weekScore(p.correct, p.total)}`);
  return [...parts, ...(finished ? [outcomeLine(c)] : [])].join(" · ");
}

/** The built-in words in the languages a duel was played in, as they load; Korean needs none. */
function useWordsIn(languages: string[]): Record<string, Record<string, WordText>> {
  const [texts, setTexts] = useState<Record<string, Record<string, WordText>>>({});
  const needed = [...new Set(languages)].filter((code) => code !== "ko").sort().join();
  useEffect(() => {
    for (const code of needed ? needed.split(",") : []) void wordsIn(code).then((words) => { if (words) setTexts((all) => ({ ...all, [code]: words })); });
  }, [needed]);
  return texts;
}

/** A duel gone over word by word: each word with what everyone answered, right or wrong. Others' answers show once
 *  everyone has played. */
function DuelReview({ challenge: c, first, onBack }: { challenge: ChallengeRow; first: string; onBack: () => void }) {
  const players = challengePlayers(c);
  const me = players.find((p) => p.me);
  const others = players.filter((p) => !p.me);
  const done = duelFinished(c);
  const answers = new Map(players.map((p) => [p, new Map(((p.me ? p.answers ?? c.my_answers : p.answers) ?? []).map((a) => [a.word_id, a]))]));
  const words = (c.words ?? []).map((id) => builtInWord(id)).filter((w): w is NonNullable<typeof w> => !!w);
  // Each player had the words in the language they were learning.
  const learned = (p?: ChallengePlayer) => p?.learning ?? "ko";
  const texts = useWordsIn(players.map(learned));
  const shownTo = (p: ChallengePlayer | undefined, w: Word) => (texts[learned(p)] ? wordIn(w, learned(p), textLanguage(), texts[learned(p)], builtInWords()) : w);
  const waitingFor = namesLine(others.filter((p) => !p.done).map(playerName));
  const answerLine = (p: ChallengePlayer, w: Word) => {
    const a = answers.get(p)?.get(w.id);
    const theirs = learned(p) !== learned(me) && (learned(p) === "ko" || !!texts[learned(p)]);
    const text = !p.done ? t("Not played yet") : a ? (a.answer || t("I don't know")) : p.me || done ? "—" : t("Shown once everyone has played");
    return (
      <span key={p.user_id || "me"} className={`duel-answer ${a ? (a.correct ? "right" : "wrong") : "unplayed"}`}>
        {a ? <Icon name={a.correct ? "check" : "x"} size={14} strokeWidth={3} /> : null}
        <span className="duel-answer-who">{playerName(p)}</span>
        {theirs && <span className="duel-answer-word" lang={learned(p)}>{shownTo(p, w).hangul}</span>}
        <span className="duel-answer-text">{text}</span>
      </span>
    );
  };
  return (
    <Page title={t("Duel Review")} back={{ label: t("Back to {name}", { name: first }), onClick: onBack }}>
      <div className="page-content narrow">
      <div className="center stack">
        {others.length === 1 ? (
          <div className="big-number duel-score">{me?.score ?? 0}<span className="muted"> – {done ? others[0].score ?? 0 : "?"}</span></div>
        ) : done ? (
          <div className="strong">{standingsLine(c, false)}</div>
        ) : (
          <div className="big-number duel-score">{me?.score ?? 0}<span className="muted"> / {words.length}</span></div>
        )}
        <div className="muted">{done ? outcomeLine(c) : t("Waiting for {names} to play", { names: waitingFor })}</div>
      </div>
      {!(me?.answers ?? c.my_answers) && <p className="muted center small">{t("The answers weren't saved for this duel.")}</p>}
      <Card>
        <div className="divided">
          {words.map((w) => {
            const mine = shownTo(me, w);
            return (
              <div key={w.id} className="duel-review-row">
                <div className="row">
                  <span className="grow stack tiny-gap">
                    <span className="word-row-hangul" lang={mine.learning ?? "ko"}>{mine.hangul}</span>
                    <span className="small muted">{mine.learning ? mine.meanings[0] : `${displayRomanization(mine)} · ${mine.meanings[0]}`}</span>
                  </span>
                  <SpeakButton text={mine.hangul} size={18} lang={mine.learning} />
                </div>
                <div className="duel-answers">
                  {[...(me ? [me] : []), ...others].map((p) => answerLine(p, w))}
                </div>
              </div>
            );
          })}
        </div>
      </Card>
      </div>
    </Page>
  );
}

/** The two kinds of challenge for a group of friends, worded by your challenge settings, then ⚙ (Challenge Settings) on
 *  the left of Start. A tap picks a kind (an accent ring and a ✓); Start starts it. A choice fades and can't be picked
 *  when that exact group already has one open, or when no one is picked yet. Used by a friend's page (Challenge Friend)
 *  and by Challenge Friends in the Friends row. */
function ChallengeChoices({ group, choosable = group, busy, run, onStarted }: {
  group: FriendRow[]; choosable?: FriendRow[]; busy: boolean; run: (action: () => Promise<string | null>) => Promise<boolean>;
  onStarted: () => void;
}) {
  const store = useStore();
  const [selected, setSelected] = useState<"duel" | "week" | null>(null);
  const none = group.length === 0;
  const many = group.length > 1;
  const first = none ? "" : shortLabel(group[0]);
  const groupKey = group.map((f) => f.user_id).sort().join();
  const sameGroup = (c: ChallengeRow) =>
    challengePlayers(c).filter((p) => !p.me).map((p) => p.user_id).sort().join() === groupKey;
  const openDuel = !none && store.challenges.some((c) => c.kind === "duel" && sameGroup(c) && !duelFinished(c));
  const openWeek = !none && store.challenges.some((c) => c.kind === "week" && sameGroup(c)
    && (c.status === "pending" || weekStatus(c.end_day ?? "", dayString(), challengeDays(c)).kind === "running"));
  const rules = store.settings.challenge;
  const duelExtras = rules.seconds && rules.hints ? t("{n} seconds a card, hints on.", { n: rules.seconds })
    : rules.seconds ? t("{n} seconds a card.", { n: rules.seconds }) : rules.hints ? t("Hints on.") : "";
  const pick = t("Pick at least one friend.");
  /** Whether some of them learn another language: a duel's words are the same ones all the same, each in its own (core/duelWords.ts). */
  const mixed = (who: FriendRow[]) => who.some((f) => (f.learning ?? "ko") !== store.settings.learning);
  // Every text a choice can show while picking (`choosable`: the friends that can be picked), so each card keeps the
  // height of its longest one and the sheet doesn't resize as friends are picked.
  const duelText = (n: "none" | "open" | "ready", plural: boolean, name: string, who = group) => n === "none" ? pick
    : n === "open" ? (plural ? t("Finish your current duel with them first.") : t("Finish your current duel with {name} first.", { name }))
    : sentences(plural ? t("{n} words, the same for everyone. The highest score wins.", { n: rules.cards })
      : t("{n} words, the same for both of you. The higher score wins.", { n: rules.cards }),
    mixed(who) && t("Each of you gets them in the language you learn."), duelExtras);
  const weekText = (n: "none" | "open" | "ready", plural: boolean, name: string, who = group) => n === "none" ? pick
    : n === "open" ? (plural ? t("You already have a challenge with them.") : t("You already have a challenge with {name}.", { name }))
    : sentences(plural ? t("Starts when everyone accepts.") : t("Starts when {name} accepts.", { name }),
      t("Whoever gets the most answers right out of all they answer in {n} days wins.", { n: rules.days }),
      mixed(who) && t("Answers in every language count."));
  const longest = choosable.map((f) => shortLabel(f)).reduce((a, b) => (b.length > a.length ? b : a), first);
  const reserve = (text: typeof duelText) =>
    [text("none", false, ""), text("open", false, longest), text("open", true, ""), text("ready", false, longest, choosable),
      ...(choosable.length > 1 ? [text("ready", true, "", choosable)] : [])];
  const duelOff = none || openDuel;
  const weekOff = none || openWeek;
  // A pick that can't be started any more (friends changed) is let go.
  const shown = (selected === "duel" && duelOff) || (selected === "week" && weekOff) ? null : selected;
  const option = (kind: "duel" | "week", icon: IconName, title: string, detail: string, reserved: string[], off: boolean) => (
    <button type="button" className={`challenge-option ${shown === kind ? "picked" : ""}`} disabled={busy || off}
      aria-pressed={shown === kind} onClick={() => setSelected(shown === kind ? null : kind)}>
      <Icon name={icon} size={22} className="accent" />
      <span className="grow">
        <span className="strong">{title}</span>
        <SteadyText shown={detail} reserved={reserved} />
      </span>
      <span className="challenge-pick" aria-hidden="true">{shown === kind && <Icon name="check" size={14} strokeWidth={3} />}</span>
    </button>
  );
  return (
    <>
      {option("duel", "bolt", t("Flashcard Duel"), duelText(none ? "none" : openDuel ? "open" : "ready", many, first), reserve(duelText), duelOff)}
      {option("week", "calendar", challengeTitle(rules.days), weekText(none ? "none" : openWeek ? "open" : "ready", many, first), reserve(weekText), weekOff)}
      <Button kind="prominent" full disabled={busy || !shown}
        onClick={() => { if (shown) run(() => store.challengeFriend(group, shown)).then((ok) => ok && onStarted()); }}>{t("Start")}</Button>
    </>
  );
}

/** A choice's grey text, laid over every other text it can show (hidden, and skipped by screen readers), so the card
 *  is always as tall as the longest of them. */
function SteadyText({ shown, reserved }: { shown: string; reserved: string[] }) {
  return (
    <span className="small muted steady-text">
      <span>{shown}</span>
      {reserved.filter((text) => text !== shown).map((text) => <span key={text} className="steady-ghost" aria-hidden="true">{text}</span>)}
    </span>
  );
}

/** Friends to pick for a duel or challenge, as a friends row: a tap picks a picture (ringed and ticked), another
 *  tap unpicks it; once `max` are picked the rest fade. */
function FriendPickRow({ friends, ids, max, onChange }: {
  friends: FriendRow[]; ids: string[]; max: number; onChange: (ids: string[]) => void;
}) {
  const full = ids.length >= max;
  return (
    <div className="friends-scroll friend-pick-row" role="group" aria-label={t("Friends")}>
      {orderFriends(friends).map((f) => {
        const on = ids.includes(f.id);
        return (
          <FriendAvatar key={f.id} friend={f} picked={on} faded={!on && full}
            onClick={() => { if (on) onChange(ids.filter((id) => id !== f.id)); else if (!full) onChange([...ids, f.id]); }} />
        );
      })}
    </div>
  );
}

/** ⚡ in the Friends row: pick up to 5 friends, then a duel or a challenge with all of them, without opening a friend's
 *  page first. A duel starts straight away. */
function ChallengeFriendsSheet({ friends, onClose }: { friends: FriendRow[]; onClose: () => void }) {
  const [ids, setIDs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const group = ids.map((id) => friends.find((f) => f.id === id)).filter((f): f is FriendRow => !!f);
  const run = async (action: () => Promise<string | null>) => {
    setBusy(true);
    setError(null);
    const failed = await action();
    setBusy(false);
    if (failed) setError(failed);
    return !failed;
  };
  return (
    <Sheet title={t("Challenge Friends")} onClose={onClose} trailing={<ChallengeSettingsButton />}>
      <div className="stack challenge-options" role="group" aria-label={t("Challenge Friends")}>
        <FriendPickRow friends={friends} ids={ids} max={MAX_INVITEES} onChange={setIDs} />
        <ChallengeChoices group={group} choosable={friends} busy={busy} run={run} onStarted={onClose} />
        {error && <p className="error small center" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

/** ⚙ (Challenge Settings) at the top right of Challenge Friend and Challenge Friends; opens the settings sheet. */
function ChallengeSettingsButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <RoundButton icon="gear" tint="glass" size={36} label={t("Challenge Settings")} onClick={() => setOpen(true)} />
      {open && <ChallengeSettingsSheet onClose={() => setOpen(false)} />}
    </>
  );
}

/** ⚙ in Challenge Friend: how the duels and challenges you start are played, for everyone in them. Separate from your
 *  flashcard settings; saved with your account. */
function ChallengeSettingsSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const rules = store.settings.challenge;
  const set = (change: Partial<typeof rules>) => store.updateSettings({ challenge: { ...rules, ...change } });
  return (
    <Sheet title={t("Challenge Settings")} onClose={onClose} trailing={<RoundButton icon="check" tint="accent" label={t("Done")} onClick={onClose} size={36} />}>
      <div className="stack">
        <SectionTitle>{t("Duel Settings")}</SectionTitle>
        <Toggle label={t("Hints: One per Card")} checked={rules.hints} onChange={(on) => set({ hints: on })} />
        <div className="small muted">{t("Time per Card")}</div>
        <Segmented label={t("Time per Card")} value={String(rules.seconds)} onChange={(v) => set({ seconds: Number(v) })}
          options={CHALLENGE_OPTIONS.seconds.map((n) => ({ value: String(n), label: n ? t("{n} s", { n }) : t("Off") }))} />
        <div className="small muted">{t("Cards per Duel")}</div>
        <Segmented label={t("Cards per Duel")} value={String(rules.cards)} onChange={(v) => set({ cards: Number(v) })}
          options={CHALLENGE_OPTIONS.cards.map((n) => ({ value: String(n), label: String(n) }))} />
        <SectionTitle>{t("Endurance Settings")}</SectionTitle>
        <div className="small muted">{t("Challenge Length")}</div>
        <Segmented label={t("Challenge Length")} value={String(rules.days)} onChange={(v) => set({ days: Number(v) })}
          options={CHALLENGE_OPTIONS.days.map((n) => ({ value: String(n), label: t("{n} Days", { n }) }))} />
      </div>
    </Sheet>
  );
}

/** + (Add Friends) in Challenge Friend: pick other friends to bring into the duel or challenge (up to `max`). */
function FriendPickerSheet({ friends, chosen, max, onDone, onClose }: {
  friends: FriendRow[]; chosen: string[]; max: number; onDone: (ids: string[]) => void; onClose: () => void;
}) {
  const [ids, setIDs] = useState(chosen);
  return (
    <Sheet title={t("Add Friends")} onClose={onClose} trailing={<RoundButton icon="check" tint="accent" label={t("Done")} onClick={() => onDone(ids)} size={36} />}>
      <FriendPickRow friends={friends} ids={ids} max={max} onChange={setIDs} />
    </Sheet>
  );
}

/** Report a friend: why (one of four reasons) or Cancel. Reporting also blocks them, so their page closes; then
 *  "Thanks" (shown by the Friends card, since the page is gone). Once 3 different people have reported someone, their
 *  account is suspended until it's reviewed. */
function ReportDialog({ first, report, onCancel, onReported }: {
  first: string; report: (reason: ReportReason) => Promise<string | null>; onCancel: () => void; onReported: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cancel = useRef<HTMLButtonElement>(null);
  const close = useRef(onCancel);
  close.current = onCancel;
  useEffect(() => {
    cancel.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const pick = async (reason: ReportReason) => {
    setBusy(true);
    setError(null);
    const failed = await report(reason);
    if (failed) { setBusy(false); setError(failed); } else onReported();
  };
  return createPortal(
    <div className="sheet-backdrop confirm-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancel(); }}>
      <div className="confirm report-dialog" role="alertdialog" aria-modal="true" aria-labelledby="report-title" aria-describedby="report-message">
        <h2 id="report-title">{t("Report {name}?", { name: first })}</h2>
        <p id="report-message" className="muted">{t("We'll review it. They're blocked too, and aren't told.")}</p>
        <div className="report-reasons" role="group" aria-label={t("Reason")}>
          {REPORT_REASONS.map((r) => (
            <button key={r.value} type="button" className="button full" disabled={busy} onClick={() => pick(r.value)}>{t(r.label)}</button>
          ))}
        </div>
        {error && <p className="error small center" role="alert">{error}</p>}
        <div className="confirm-buttons">
          <button ref={cancel} type="button" className="button full" disabled={busy} onClick={onCancel}>{t("Cancel")}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** "82% (41/50)", or "no answers yet". */
const weekScore = (correct: number, total: number) => {
  const p = percent(correct, total);
  return p === null ? t("no answers yet") : `${p}% (${correct}/${total})`;
};

/** One duel or challenge: who's in it, where it stands and what you can do next. */
function ChallengeLine({ challenge: c, busy, run, onOpen }: {
  challenge: ChallengeRow; busy: boolean; run: (action: () => Promise<string | null>) => Promise<boolean>;
  /** A played duel: tapping it opens its review. */
  onOpen?: () => void;
}) {
  const store = useStore();
  const [confirmCancel, setConfirmCancel] = useState(false);
  const players = challengePlayers(c);
  const me = players.find((p) => p.me);
  const others = players.filter((p) => !p.me);
  const host = players.find((p) => p.host);
  const iHost = me?.host ?? c.sent;
  const group = others.length > 1;
  const days = challengeDays(c);
  const cards = c.words?.length ?? 10;
  const title = c.kind === "duel" ? t("Flashcard Duel") : challengeTitle(days);
  const remove = (label: string) => (
    <button type="button" className="link small" disabled={busy} onClick={() => run(() => store.removeChallenge(c.id))}>{label}</button>
  );
  /** A finished duel or challenge: 🗑 takes it off your page (the others still see it until they delete it). */
  const trash = (
    <button type="button" className="icon-button bad" disabled={busy} aria-label={c.kind === "duel" ? t("Delete Duel") : t("Delete Challenge")}
      title={t("Delete")} onClick={() => run(() => store.removeChallenge(c.id))}>
      <Icon name="trash" size={18} />
    </button>
  );
  /** Until everyone has played, anyone in a duel can cancel it: it's gone for everyone and isn't counted. An icon (✕). */
  const cancel = <RoundButton icon="leave" tint="glass" size={36} label={t("Cancel Duel")} disabled={busy} onClick={() => setConfirmCancel(true)} />;
  let status: string;
  let actions: ReactNode = null;
  if (c.kind === "duel") {
    const rules = readChallengeSettings(c.settings);
    const extras = commas(rules.seconds > 0 && t("{n} s a card", { n: rules.seconds }), rules.hints && t("hints on"));
    if (!c.my_done) {
      const playable = challengePlayable(c.settings);
      const name = host ? playerName(host) : t("Your friend");
      const words = extras ? t("{n} words ({extras})", { n: cards, extras }) : t("{n} words", { n: cards });
      status = !playable ? t("Update Korimal to play this duel.")
        : iHost ? t("Your duel is ready to play.")
        : group ? t("{name} challenged you. {words}: the highest score wins.", { name, words })
        : t("{name} challenged you. {words}: the higher score wins.", { name, words });
      actions = (
        <span className="row">
          {cancel}
          {playable && <RoundButton icon="bolt" tint="accent" size={36} label={t("Play Duel")} disabled={busy} onClick={() => store.playDuel(c)} />}
        </span>
      );
    } else if (!duelFinished(c)) {
      status = t("You got {score} / {total}. Waiting for {names} to play.",
        { score: me?.score ?? c.my_score ?? 0, total: cards, names: namesLine(others.filter((p) => !p.done).map(playerName)) });
      actions = cancel;
    } else {
      status = standingsLine(c);
      actions = trash;
    }
  } else if (c.status === "pending") {
    const waiting = namesLine(others.filter((p) => !p.accepted).map(playerName));
    if (iHost) {
      status = t("Waiting for {names} to accept.", { names: waiting });
      actions = <RoundButton icon="leave" tint="glass" size={36} label={t("Cancel Challenge")} disabled={busy}
        onClick={() => run(() => store.removeChallenge(c.id))} />;
    } else if (me?.accepted) {
      status = t("You're in. Waiting for {names} to accept.", { names: waiting });
      actions = remove(t("Leave"));
    } else {
      status = t("{name} challenged you: whoever gets the most answers right out of all they answer in {n} days wins.",
        { name: host ? playerName(host) : t("Your friend"), n: days });
      actions = (
        <span className="row">
          {remove(t("Decline"))}
          <Button kind="prominent" compact disabled={busy} onClick={() => run(() => store.acceptChallenge(c.id))}>{t("Accept")}</Button>
        </span>
      );
    }
  } else {
    const week = weekStatus(c.end_day ?? "", dayString(), days);
    if (week.kind === "running") {
      status = `${standingsLine(c, false)} · ${week.daysLeft === 1 ? t("Last day") : t("{n} days left", { n: week.daysLeft })}`;
    } else {
      status = standingsLine(c);
      actions = trash;
    }
  }
  const finished = (c.kind === "duel" && duelFinished(c))
    || (c.kind === "week" && c.status === "active" && weekStatus(c.end_day ?? "", dayString(), days).kind === "finished");
  const body = (
    <>
      <Icon name={finished ? "trophy" : c.kind === "duel" ? "bolt" : "calendar"} size={20} className="accent" />
      <span className="grow stack tiny-gap">
        <span className="strong">{title}</span>
        {group && <span className="small">{t("With {names}", { names: namesLine(others.map(playerName)) })}</span>}
        <span className="small muted">{status}</span>
      </span>
    </>
  );
  return (
    <div className="challenge-line">
      {onOpen ? (
        <button type="button" className="challenge-open" onClick={onOpen} aria-label={t("Review Duel: {status}", { status })}>
          {body}
          <Icon name="chevron" size={16} className="muted" />
        </button>
      ) : body}
      {actions && <span className="challenge-actions">{actions}</span>}
      {confirmCancel && (
        <ConfirmDialog title={t("Cancel the Duel?")} confirmLabel={t("Cancel Duel")} cancelLabel={t("Keep")}
          message={group ? t("It's deleted for everyone and doesn't count in your record.")
            : t("It's deleted for both of you and doesn't count in your record.")}
          onCancel={() => setConfirmCancel(false)}
          onConfirm={() => { setConfirmCancel(false); run(() => store.cancelDuel(c.id)); }} />
      )}
    </div>
  );
}

/** + : a username, searched as you type (picture, @username and level). Friends are added by username only; an email
 *  gets a note saying so. */
function AddFriendSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [text, setText] = useState("");
  const [results, setResults] = useState<UserSearchRow[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const query = text.trim();
  const email = looksLikeEmail(query);
  const handle = normalizeUsername(query);

  useEffect(() => {
    if (email || handle.length < 2) { setResults(null); setSearching(false); return; }
    let live = true;
    setSearching(true);
    const timer = window.setTimeout(async () => {
      try {
        const rows = await store.searchUsers(handle);
        if (live) setResults(rows);
      } catch (e) {
        console.warn("Korimal: search", e);
        if (live) setMessage({ text: t("Couldn't search. Please try again."), good: false });
      } finally {
        if (live) setSearching(false);
      }
    }, 300);
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handle, email]);

  const send = async (typed: string, shown: string) => {
    setBusy(true);
    setMessage(null);
    const outcome = await store.requestFriend(typed);
    setBusy(false);
    if ("error" in outcome) { setMessage({ text: outcome.error, good: false }); return; }
    setMessage(outcome.result === "friends"
      ? { text: t("You're now friends with {name}.", { name: shown }), good: true }
      : { text: t("Request sent to {name}.", { name: shown }), good: true });
  };

  const relation = (userID: string) => store.friends.find((f) => f.user_id === userID);

  return (
    <Sheet title={t("Add Friend")} onClose={onClose}>
      <div className="stack">
        <input className="text-input sheet-input" value={text} placeholder={t("Username")} aria-label={t("Username")} autoFocus
          autoCapitalize="off" autoCorrect="off" spellCheck={false} enterKeyHint="search"
          onChange={(e) => { setText(e.target.value); setMessage(null); }}
          onKeyDown={(e) => {
            if (!isEnter(e)) return;
            e.preventDefault();
            if (!email && results?.some((r) => r.username === handle) && !relation(results.find((r) => r.username === handle)!.user_id)) send(handle, `@${handle}`);
          }} />
        {email ? (
          <p className="small muted">{t("Add friends by their username.")}</p>
        ) : handle.length < 2 ? (
          <p className="small muted">{t("Search by your friend's username.")}</p>
        ) : searching && !results ? (
          <p className="small muted">{t("Searching…")}</p>
        ) : results && results.length === 0 ? (
          <p className="small muted">{t("No one has a username starting with “{text}”.", { text: handle })}</p>
        ) : results && (
          <div className="divided search-results">
            {results.map((r) => {
              const known = relation(r.user_id);
              return (
                <div key={r.user_id} className="row search-result">
                  <PersonPicture avatar={r.avatar} name={r.name || r.username} size={44} />
                  <span className="grow stack tiny-gap">
                    <span className="strong">{r.name?.trim() || `@${r.username}`}</span>
                    <span className="small muted">{r.name?.trim() ? `@${r.username} · ` : ""}{t(levelLabel[r.level])}</span>
                  </span>
                  {known?.status === "accepted" ? <span className="small muted">{t("Friends|you already are")}</span>
                    : known?.direction === "outgoing" ? <span className="small muted">{t("Sent|one friend request")}</span>
                    : known ? <Button kind="prominent" compact disabled={busy} onClick={() => store.acceptFriend(known.id)}>{t("Accept")}</Button>
                    : <RoundButton icon="plus" tint="accent" size={36} label={t("Add @{name}", { name: r.username })} disabled={busy}
                      onClick={() => send(r.username, `@${r.username}`)} />}
                </div>
              );
            })}
          </div>
        )}
        {message && <p className={`small ${message.good ? "good" : "error"}`} role={message.good ? "status" : "alert"}>{message.text}</p>}
      </div>
    </Sheet>
  );
}

/** Profile → Settings → Blocked: the people you blocked, each with Unblock. */
export function BlockedSheet({ onClose }: { onClose: () => void }) {
  const store = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const unblock = async (userID: string) => {
    setBusy(userID);
    setError(null);
    const failed = await store.unblockUser(userID);
    setBusy(null);
    if (failed) setError(failed);
  };
  return (
    <Sheet title={t("Blocked")} onClose={onClose}>
      <div className="stack">
        {store.blocks.length === 0 ? (
          <p className="muted center">{t("You haven't blocked anyone.")}</p>
        ) : (
          <div className="divided">
            {store.blocks.map((b) => (
              <div key={b.user_id} className="row blocked-row">
                <PersonPicture avatar={b.avatar} name={b.name || b.username || ""} size={40} />
                <span className="grow stack tiny-gap">
                  <span className="strong">{b.name || (b.username ? `@${b.username}` : t("Someone"))}</span>
                  {b.name && b.username && <span className="small muted">@{b.username}</span>}
                </span>
                <Button compact disabled={busy !== null} onClick={() => unblock(b.user_id)}>{t("Unblock")}</Button>
              </div>
            ))}
          </div>
        )}
        <p className="small muted">{t("People you block can't find you or send you requests, and aren't told.")}</p>
        {error && <p className="error small" role="alert">{error}</p>}
      </div>
    </Sheet>
  );
}

/** Choosing or changing your username, with a suggestion from your name and a live check that it's free. */
export type UsernameState = "empty" | "invalid" | "refused" | "checking" | "free" | "taken" | "unknown";

/** Checks a typed username as you type (a short pause first): free, taken, or not valid. */
export function useUsernameCheck(text: string): UsernameState {
  const store = useStore();
  const name = normalizeUsername(text);
  const [state, setState] = useState<UsernameState>("empty");
  useEffect(() => {
    if (!name) { setState("empty"); return; }
    if (!isValidUsername(name)) { setState("invalid"); return; }
    if (!nameAllowed(name)) { setState("refused"); return; }
    setState("checking");
    let live = true;
    const timer = window.setTimeout(async () => {
      const free = await store.usernameAvailable(name);
      if (live) setState(free === null ? "unknown" : free ? "free" : "taken");
    }, 250);
    return () => { live = false; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name]);
  return state;
}

/** The first free username suggested from a name, or "" while none is found. */
export function useUsernameSuggestion(name: string, skip: boolean): string {
  const store = useStore();
  const [suggestion, setSuggestion] = useState("");
  useEffect(() => {
    if (skip) return;
    let live = true;
    (async () => {
      for (const candidate of usernameCandidates(name).filter(nameAllowed)) {
        const free = await store.usernameAvailable(candidate);
        if (!live) return;
        if (free !== false) { setSuggestion(candidate); return; }
      }
    })();
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, skip]);
  return suggestion;
}

export function UsernameStatus({ state }: { state: UsernameState }) {
  const status = {
    empty: null, checking: <span className="muted">{t("Checking…")}</span>, free: <span className="good"><Icon name="check" size={14} /> {t("Available")}</span>,
    taken: <span className="error">{t("That username is taken.")}</span>, invalid: <span className="error">{USERNAME_RULE}</span>,
    refused: <span className="error">{t(USERNAME_REFUSED)}</span>,
    unknown: <span className="muted">{t("Couldn't check right now; you can still try saving.")}</span>,
  }[state];
  return <div className="small" role="status">{status}</div>;
}
