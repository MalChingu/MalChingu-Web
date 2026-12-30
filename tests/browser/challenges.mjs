// Suites: friends
// Duels and challenges between friends.
import { FRIEND, USER, ZOOM, check, db, pageTitled, server, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

// Challenge Friend: ⚙ beside Cancel opens Challenge Settings (saved with the account, not the flashcard settings);
// + Add Friends makes it a group; a group duel's standings; Cancel Duel; a duel by newer rules asks for an update.
test("Challenge Friend: settings, groups, standings and cancelling", async () => {
  const JIN = "99999999-9999-4999-8999-999999999987";
  server.friends = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
    name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
  { id: "99999999-9999-4999-8999-999999999988", user_id: JIN, direction: "incoming", status: "accepted",
    username: "jin", name: "Jin", avatar: "Chess", level: "beginner", email: null, created_at: stamp },
  { id: "99999999-9999-4999-8999-999999999986", user_id: "99999999-9999-4999-8999-999999999985", direction: "incoming", status: "accepted",
    username: "lightspeed", name: "LightSpeedKR", avatar: "Chess", level: "beginner", email: null, created_at: stamp }];
  const player = (user_id, name, extra) => ({ user_id, me: user_id === USER, host: false, name, username: name?.toLowerCase() ?? null,
    avatar: null, accepted: true, done: true, score: null, correct: 0, total: 0, ...extra });
  const base = { status: "active", friend_username: "minji", friend_name: "Minji", friend_avatar: "Rocket", friend_id: FRIEND, start_day: null,
    end_day: null, my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, words: ["b-가다", "b-오다", "b-먹다"] };
  server.challenges = [
    { ...base, id: "g1", kind: "duel", sent: false, my_score: 2, their_score: 3, my_done: true, their_done: true, created_at: "2026-12-01T00:00:00Z",
      players: [player(FRIEND, "Minji", { host: true, score: 3 }), player(USER, "Test Learner", { score: 2 }), player(JIN, "Jin", { score: 3 })],
      settings: { v: 1, cards: 3 } },
    { ...base, id: "u1", kind: "duel", sent: false, my_score: null, their_score: null, my_done: false, their_done: true, created_at: "2026-12-02T00:00:00Z",
      players: [player(FRIEND, "Minji", { host: true }), player(USER, "Test Learner", { done: false })], settings: { v: 1, cards: 3 } },
    { ...base, id: "n1", kind: "duel", sent: false, my_score: null, their_score: null, my_done: false, their_done: false, created_at: "2026-12-03T00:00:00Z",
      players: [player(FRIEND, "Minji", { host: true, done: false }), player(USER, "Test Learner", { done: false }), player(JIN, "Jin", { done: false })],
      settings: { v: 2, cards: 3, sudden_death: true } },
  ];
  server.challengeCalls = [];
  const context = await signedIn({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  const friendPage = pageTitled(page, "Minji");
  await friendPage.waitFor();
  const group = friendPage.locator(".challenge-line", { hasText: "Minji 3 · Jin 3 · You 2" });
  check(await group.getByText("With Minji and Jin").isVisible() && await group.getByText(/Minji and Jin tie for first/).isVisible(),
    "a group duel shows who's in it and everyone's score, best first, ties sharing first");
  const newer = friendPage.locator(".challenge-line", { hasText: "Update Korimal to play this duel." });
  check(await newer.count() === 1 && await newer.getByRole("button", { name: "Play Duel" }).count() === 0,
    "a duel by rules this app doesn't know asks for an update instead of Play Duel");
  await shot(page, "group-challenges-phone", { fullPage: true });
  // The newer-rules duel goes from the server, so the next reload drops it (and its group can start a new duel).
  server.challenges = server.challenges.filter((c) => c.id !== "n1");
  const open = friendPage.locator(".challenge-line", { hasText: "Minji challenged you. 3 words" });
  await open.getByRole("button", { name: "Cancel Duel" }).click();
  const confirm = page.getByRole("alertdialog", { name: "Cancel the Duel?" });
  await confirm.getByRole("button", { name: "Cancel Duel" }).click();
  await open.waitFor({ state: "detached" });
  check(server.challengeCalls.some((c) => c.fn === "cancel_duel" && c.p_id === "u1") && !server.challenges.some((c) => c.id === "u1"),
    "Cancel Duel (after confirming) cancels a duel not everyone has played");
  await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
  // No ✕ on the panel; Esc closes it without starting anything.
  check(await friendPage.getByRole("button", { name: "Close Challenge Friend" }).count() === 0, "Challenge Friend has no ✕");
  await page.keyboard.press("Escape");
  await friendPage.getByRole("group", { name: "With" }).waitFor({ state: "detached" });
  check(!server.challengeCalls.some((c) => c.fn === "start_challenge"), "Esc closes Challenge Friend without starting anything");
  await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
  const gear = friendPage.getByRole("button", { name: "Challenge Settings" });
  const startButton = friendPage.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Start", exact: true });
  const panelBox = await friendPage.getByRole("group", { name: "Challenge Friend" }).boundingBox();
  const gearBox = await gear.boundingBox();
  const startBox = await startButton.boundingBox();
  check(!!gearBox && !!panelBox && !!startBox && gearBox.x + gearBox.width >= panelBox.x + panelBox.width - 2 && gearBox.y < startBox.y
    && Math.abs(startBox.width - panelBox.width) < 2
    && await friendPage.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Cancel" }).count() === 0,
    "⚙ sits at the top right of Challenge Friend; Start fills the bottom, with no Cancel");
  check(await startButton.isDisabled(), "Start is faded until a kind is picked");
  // A 12-character name fits its caption whole (smaller text), in the friends row at the top.
  const longCaption = page.locator('.friend-switcher .friend[aria-label^="LightSpeedKR"] .friend-caption');
  check(await longCaption.textContent() === "LightSpeedKR"
    && await longCaption.evaluate((el) => el.scrollWidth <= el.clientWidth + 0.5),
    "a 12-character name fits its caption, whole, with smaller text");
  const phoneSwitch = await page.locator(".friend-switcher").boundingBox();
  const phonePicture = await page.locator(".friend-page").boundingBox();
  check(!!phoneSwitch && !!phonePicture && phoneSwitch.width > phoneSwitch.height && phoneSwitch.y + phoneSwitch.height <= phonePicture.y + 1,
    "phone: the friends stay a row across the top of a friend's page");
  const withRow = friendPage.getByRole("group", { name: "With" });
  const withTops = await withRow.locator(".section-title, .with-person, .round-button").evaluateAll((els) =>
    els.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; }));
  check(withTops.length === 4 && Math.max(...withTops) - Math.min(...withTops) < 3
    && await withRow.getByRole("img", { name: "Minji" }).count() === 1,
    "With is one line: the label, Minji's picture, + and ⚙ at the right");
  await gear.click();
  const sheet = page.getByRole("dialog", { name: "Challenge Settings" });
  const sheetBox = await sheet.boundingBox();
  const doneBox = await sheet.getByRole("button", { name: "Done" }).boundingBox();
  check(!!sheetBox && !!doneBox && doneBox.x + doneBox.width <= sheetBox.x + sheetBox.width - 8,
    "Challenge Settings' Done sits fully inside the sheet");
  check(await sheet.getByRole("button", { name: "Done" }).evaluate((el) => el.classList.contains("accent")),
    "Challenge Settings' ✓ is purple (accent)");
  check(!(await sheet.textContent()).includes("played by these") && await sheet.getByText("Flashcard Duel", { exact: true }).count() === 0
    && await sheet.getByText("Day Challenge", { exact: true }).count() === 0, "Challenge Settings has no explanation or old headings");
  check(await sheet.getByText("Duel Settings", { exact: true }).isVisible()
    && await sheet.locator(".section-title", { hasText: "Endurance Settings" }).isVisible(),
    "Challenge Settings has two titles: Duel Settings and Endurance Settings");
  await sheet.getByRole("switch", { name: /Hints/ }).check();
  await sheet.getByRole("radiogroup", { name: "Time per Card" }).getByRole("radio", { name: "20 s" }).click();
  await sheet.getByRole("radiogroup", { name: "Cards per Duel" }).getByRole("radio", { name: "5", exact: true }).click();
  await sheet.getByRole("radiogroup", { name: "Challenge Length" }).getByRole("radio", { name: "3 Days" }).click();
  await page.waitForTimeout(400);
  const saved = db.profiles.find((r) => r.user_id === USER)?.challenge_settings;
  check(JSON.stringify(saved) === JSON.stringify({ hints: true, seconds: 20, cards: 5, days: 3 })
    && db.profiles.find((r) => r.user_id === USER)?.flashcard_seconds === undefined,
    "Challenge Settings save to the account, apart from the flashcard settings");
  await shot(page, "challenge-settings-phone");
  await sheet.getByRole("button", { name: "Done" }).click();
  // Remembered with the account: after a reload, ⚙ shows the same choices.
  await page.reload();
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  await friendPage.waitFor();
  await friendPage.getByRole("button", { name: "Challenge Friend" }).click();
  await friendPage.getByRole("button", { name: "Challenge Settings" }).click();
  check(await sheet.getByRole("radiogroup", { name: "Cards per Duel" }).getByRole("radio", { name: "5", exact: true }).getAttribute("aria-checked") === "true",
    "Challenge Settings are remembered after a reload");
  await sheet.getByRole("button", { name: "Done" }).click();
  check(await friendPage.getByText(/^5 words, the same for both of you.*20 seconds a card, hints on\./).isVisible()
    && await friendPage.getByText("3-Day Endurance Challenge").isVisible(), "the options follow the settings: 5 words, 20 s, hints, a 3-Day Endurance Challenge");
  await withRow.getByRole("button", { name: "Add Friends" }).click();
  const picker = page.getByRole("dialog", { name: "Add Friends" });
  check(await picker.getByRole("checkbox").count() === 0 && await picker.locator(".friend-pick-row .friend").count() === 2,
    "Add Friends is a row of pictures, not a checklist");
  await picker.getByRole("button", { name: "Jin", exact: true }).click();
  check(await picker.getByRole("button", { name: "Jin", exact: true }).getAttribute("aria-pressed") === "true", "tapping a picture picks it");
  await shot(page, "add-friends-picker-phone");
  check((await picker.getByRole("button", { name: "Done" }).innerText()).trim() === "", "Add Friends' Done is a ✓, not the word");
  await picker.getByRole("button", { name: "Done" }).click();
  check(await withRow.getByRole("button", { name: "Remove Jin" }).isVisible() && await friendPage.getByText(/the same for everyone/).isVisible(),
    "+ adds Jin's picture to With: the duel is now for everyone");
  await shot(page, "challenge-friend-group-phone");
  const pickDuel = friendPage.getByRole("button", { name: /^Flashcard Duel/ });
  await pickDuel.click();
  check(await pickDuel.getAttribute("aria-pressed") === "true" && await page.locator(".duel-screen").count() === 0
    && !server.challengeCalls.some((c) => c.fn === "start_challenge"), "tapping a kind picks it (✓) without starting it");
  await shot(page, "challenge-friend-picked-phone");
  await startButton.click();
  await page.locator(".duel-screen").waitFor();
  const start = server.challengeCalls.find((c) => c.fn === "start_challenge");
  check(start?.p_kind === "duel" && JSON.stringify(start.p_friends) === JSON.stringify([FRIEND, JIN]) && start.p_words.length === 5,
    "the duel starts with both friends and 5 words");
  check(await page.locator(".duel-screen [aria-label$='seconds left']").count() === 1 && await page.locator(".duel-screen .hint-button").count() === 1,
    "the duel is played by the settings: a 20-second timer and a hint");
  await page.getByRole("button", { name: "Leave Duel" }).click();
  await page.getByRole("alertdialog", { name: "Leave the Duel?" }).getByRole("button", { name: "Leave" }).click();
  await page.locator(".duel-screen").waitFor({ state: "detached" });
  check(server.challengeCalls.some((c) => c.fn === "submit_duel"), "leaving sends the score");
  // ⚡ Challenge Friends in the Friends row (before Friend Requests and +): pick friends, then a duel or challenge.
  await page.goto(`${site}#profile`);
  await page.reload();
  await page.getByRole("button", { name: "Challenge Friends" }).waitFor();
  const row = page.locator(".friends-actions > .friend");
  const rowLabels = await row.evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
  check(rowLabels[0] === "Challenge Friends" && /^Friend Requests/.test(rowLabels[1] ?? "") && rowLabels[2] === "Add Friend",
    "⚡ Challenge Friends sits before Friend Requests and +");
  const actionsBox = await page.locator(".friends-actions").boundingBox();
  const friendsBox = await page.locator(".friends-row > .friends-scroll").boundingBox();
  const cardBox = await page.locator(".friends-row").boundingBox();
  check(!!actionsBox && !!friendsBox && !!cardBox && actionsBox.y + actionsBox.height <= friendsBox.y + 1
    && Math.abs((actionsBox.x + actionsBox.width / 2) - (cardBox.x + cardBox.width / 2)) < 2
    && Math.abs(friendsBox.width - cardBox.width) < 2,
    "phone: ⚡, 👥 and + sit on their own centred line above the friends, which get the full width");
  await shot(page, "friends-row-phone");
  // On a computer: on a friend's page the friends become a column on the left, so the page fits without scrolling.
  await page.setViewportSize({ width: 1512 * ZOOM, height: 984 * ZOOM });
  await page.locator('.friends-scroll .friend[aria-label^="Minji"]').click();
  const wideSwitcher = page.locator(".friend-switcher");
  await wideSwitcher.waitFor();
  const switchBox = await wideSwitcher.boundingBox();
  const bigPicture = await page.locator(".friend-page").boundingBox();
  check(!!switchBox && !!bigPicture && switchBox.x + switchBox.width <= bigPicture.x && switchBox.height > switchBox.width
    && await wideSwitcher.evaluate((el) => getComputedStyle(el).overflowY === "auto"),
    "laptop: the friends are a column on the left of the friend's page, scrolling on its own");
  const backBox = await page.getByRole("button", { name: "Back to Profile" }).boundingBox();
  check(!!backBox && !!switchBox && Math.abs(switchBox.x - backBox.x) < 8 && switchBox.y >= backBox.y + backBox.height,
    `laptop: the friends column is at the far left, under Back (${Math.round(switchBox?.x ?? 0)} vs ${Math.round(backBox?.x ?? 0)})`);
  const captionColour = await page.locator('.friend-switcher .friend:not(.current) .friend-caption').first().evaluate((el) => getComputedStyle(el).color);
  const textColour = await page.evaluate(() => getComputedStyle(document.body).color);
  check(captionColour === textColour, `friends' names are in the text colour, not grey (${captionColour})`);
  await page.getByRole("button", { name: "Challenge Friend" }).click();
  const wideStart = await page.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: "Start", exact: true }).boundingBox();
  check(!!wideStart && wideStart.y + wideStart.height <= 984 * ZOOM, `laptop: Challenge Friend's Start is on screen without scrolling (${Math.round(wideStart?.y ?? 0)})`);
  await shot(page, "friend-page-laptop");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${site}#profile`);
  await page.reload();
  await page.getByRole("button", { name: "Challenge Friends" }).waitFor();
  await page.getByRole("button", { name: "Challenge Friends" }).click();
  const pickSheet = page.getByRole("dialog", { name: "Challenge Friends" });
  // Measured once the sheet has finished sliding in.
  await pickSheet.waitFor();
  await pickSheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  const pickBox = await pickSheet.boundingBox();
  const pickGear = await pickSheet.getByRole("button", { name: "Challenge Settings" }).boundingBox();
  const pickClose = await pickSheet.getByRole("button", { name: "Close" }).first().boundingBox();
  check(!!pickBox && !!pickGear && !!pickClose && pickGear.x > pickBox.x + pickBox.width / 2 && Math.abs(pickGear.y - pickClose.y) < 4,
    `Challenge Friends: ⚙ at the top right, across from ✕ (${JSON.stringify({ sheet: pickBox, gear: pickGear, close: pickClose })})`);
  const duelChoice = pickSheet.getByRole("button", { name: /^Flashcard Duel/ });
  check(await duelChoice.isDisabled() && await pickSheet.getByRole("button", { name: /^3-Day Endurance Challenge/ }).isDisabled(),
    "the choices stay faded until a friend is picked");
  check(await pickSheet.getByText(/Pick up to/).count() === 0 && await pickSheet.getByRole("checkbox").count() === 0,
    "Challenge Friends has a picture row, no checklist and no 'Pick up to' line");
  const sheetHeight = async () => (await pickSheet.boundingBox())?.height ?? 0;
  const heights = [await sheetHeight()];
  await pickSheet.getByRole("button", { name: "Minji", exact: true }).click();
  heights.push(await sheetHeight());
  await pickSheet.getByRole("button", { name: "Jin", exact: true }).click();
  heights.push(await sheetHeight());
  check(await duelChoice.isDisabled() && await pickSheet.getByText("Finish your current duel with them first.").isVisible(),
    "the same group's open duel blocks a new one");
  await shot(page, "challenge-friends-sheet-phone");
  await pickSheet.getByRole("button", { name: "Jin", exact: true }).click();
  heights.push(await sheetHeight());
  check(heights.every((h) => Math.abs(h - heights[0]) <= 1),
    `the sheet keeps its size while friends are picked (${heights.map(Math.round).join(", ")})`);
  await duelChoice.click();
  await pickSheet.getByRole("button", { name: "Start", exact: true }).click();
  await page.locator(".duel-screen").waitFor();
  const quick = server.challengeCalls.filter((c) => c.fn === "start_challenge").at(-1);
  check(quick?.p_kind === "duel" && JSON.stringify(quick.p_friends) === JSON.stringify([FRIEND]),
    "Challenge Friends: pick a duel, then Start starts it with the friends picked");
  await page.getByRole("button", { name: "Leave Duel" }).click();
  await page.getByRole("alertdialog", { name: "Leave the Duel?" }).getByRole("button", { name: "Leave" }).click();
  await page.locator(".duel-screen").waitFor({ state: "detached" });
  server.friends = [];
  server.challenges = [];
  db.profiles = db.profiles.map((r) => { const { challenge_settings: _, ...rest } = r; return rest; });
});
