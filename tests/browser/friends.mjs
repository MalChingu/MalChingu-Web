// Suites: friends
// Friends: requests, and a friend's page.
import { FRIEND, check, pageTitled, server, shot, signedIn, site, stamp, test } from "./lib/korimal.mjs";

// Friend requests: the row holds friends only; Friend Requests (beside +) counts requests to you and lists them with
// the ones you sent, each with ✓ (accept) or ✕ (cancel) beside its arrow; the rest of a row opens its page
// ("Incoming Friend Request" / "Sent Friend Request", with no name in the title and no extra line). Friends are
// added by username only.
test("Friend requests", async () => {
  const person = (n, id, direction, status, username, name, avatar) => ({ id: `99999999-9999-4999-8999-99999999998${n}`, user_id: id,
    direction, status, username, name, avatar, level: "beginner", email: null, created_at: stamp });
  const requestsFixture = [
    person(0, FRIEND, "outgoing", "accepted", "minji", "Minji", "Rocket"),
    person(1, "99999999-9999-4999-8999-999999999992", "incoming", "pending", "lightspeed", "LightSpeed", "Bolt"),
    person(2, "99999999-9999-4999-8999-999999999994", "incoming", "pending", "sora", "Sora", "Astro"),
    person(3, "99999999-9999-4999-8999-999999999993", "outgoing", "pending", "hana", "Hana", "Coffee"),
    person(4, "99999999-9999-4999-8999-999999999995", "outgoing", "pending", "jun", "Jun", "Game"),
    person(5, "99999999-9999-4999-8999-999999999996", "incoming", "pending", "dami", "Dami", "Chess"),
  ];
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 860 }]) {
    server.friends = requestsFixture.map((f) => ({ ...f }));
    const phone = viewport.width < 900;
    const context = await signedIn({ viewport });
    const page = await context.newPage();
    await page.goto(`${site}#profile`);
    const requestsButton = page.getByRole("button", { name: /^Friend Requests/ });
    await requestsButton.waitFor({ timeout: 15000 });
    await page.locator(".friends-scroll .friend").first().waitFor();
    const size = phone ? "phone" : "desktop";
    const row = await page.locator(".friends-scroll .friend").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")));
    check(row.length === 1 && row[0] === "Minji", `${size}: the friends row holds friends only (${row.join(", ")})`);
    const [requestsBox, addBox] = [await requestsButton.boundingBox(), await page.getByRole("button", { name: "Add Friend" }).boundingBox()];
    check(await requestsButton.getAttribute("aria-label") === "Friend Requests, 3 new" && (await requestsButton.innerText()).trim() === "3"
      && Math.abs(requestsBox.y - addBox.y) < 1 && requestsBox.x < addBox.x && addBox.x - (requestsBox.x + requestsBox.width) < 20,
      `${size}: Friend Requests sits just left of +, with 3 for the requests to you`);
    await shot(page.locator(".friends-row"), `friends-row-${size}`);
    if (!phone) { await context.close(); continue; }
    await requestsButton.click();
    const list = page.getByRole("dialog", { name: "Friend Requests" });
    await list.waitFor();
    const names = (group) => list.getByRole("region", { name: group }).locator(".request-open").allInnerTexts();
    const [incoming, sent] = [await names("Incoming"), await names("Sent")];
    check(incoming.length === 3 && incoming[0].includes("LightSpeed") && sent.length === 2 && sent[0].includes("Hana"),
      `Friend Requests lists the requests to you, then the ones you sent (${incoming} | ${sent})`);
    check(await list.getByRole("button", { name: "Accept LightSpeed" }).isVisible() && await list.getByRole("button", { name: "Decline LightSpeed" }).isVisible()
      && await list.getByRole("button", { name: "Cancel Request to Hana" }).isVisible()
      && await list.getByRole("button", { name: /^Cancel Request to LightSpeed|^Accept Hana|^Decline Hana/ }).count() === 0,
      "each request to you has ✓ (accept) and ✕ (decline) beside its arrow, each one you sent has ✕ (cancel)");
    // Outlined marks in green and red, not filled circles.
    const marks = await list.locator(".request-row", { hasText: "LightSpeed" }).locator(".quick-button").evaluateAll((els) => els.map((el) => {
      const st = getComputedStyle(el); return [el.getAttribute("aria-label"), st.backgroundColor, st.color, el.querySelector("svg")?.getAttribute("fill")];
    }));
    check(marks.length === 2 && marks[0][0] === "Accept LightSpeed" && marks[1][0] === "Decline LightSpeed"
      && marks.every((m) => m[1] === "rgba(0, 0, 0, 0)" && m[3] === "none") && marks[0][2] === "rgb(21, 128, 61)" && marks[1][2] === "rgb(198, 40, 40)",
      `✓ then ✕, outlined in green and red with no fill (${JSON.stringify(marks)})`);
    await page.waitForTimeout(450);   // the sheet has finished sliding up
    const [quick, arrow, cancel] = [await list.getByRole("button", { name: "Decline LightSpeed" }).boundingBox(),
      await list.locator(".request-row", { hasText: "LightSpeed" }).locator("svg").last().boundingBox(),
      await list.getByRole("button", { name: "Cancel Request to Hana" }).boundingBox()];
    check(quick.x + quick.width <= arrow.x && arrow.x - (quick.x + quick.width) < 24 && Math.abs((quick.y + quick.height / 2) - (arrow.y + arrow.height / 2)) < 2,
      `✕ sits just left of the arrow (${JSON.stringify([quick, arrow])})`);
    check(Math.abs(quick.x - cancel.x) < 1, `an incoming ✕ lines up with a sent ✕ (${quick.x} vs ${cancel.x})`);
    await shot(page, "friend-requests");
    // ✓ accepts and ✕ cancels straight from the list, which stays open.
    await list.getByRole("button", { name: "Accept Sora" }).click();
    await list.locator(".request-open", { hasText: "Sora" }).waitFor({ state: "detached" });
    check(server.friends.find((f) => f.username === "sora")?.status === "accepted" && await list.isVisible()
      && await page.getByRole("dialog", { name: "Incoming Friend Request" }).count() === 0, "✓ accepts right there, without opening the request");
    await list.getByRole("button", { name: "Decline Dami" }).click();
    await list.locator(".request-open", { hasText: "Dami" }).waitFor({ state: "detached" });
    check(!server.friends.some((f) => f.username === "dami") && await list.isVisible(), "✕ declines a request to you right there");
    await list.getByRole("button", { name: "Cancel Request to Jun" }).click();
    await list.locator(".request-open", { hasText: "Jun" }).waitFor({ state: "detached" });
    check(!server.friends.some((f) => f.username === "jun") && await list.isVisible(), "✕ cancels a request you sent right there");
    // The rest of the row (here its arrow) opens the request.
    await list.locator(".request-row", { hasText: "LightSpeed" }).locator("svg").last().click();
    const request = pageTitled(page, "Incoming Friend Request");
    await request.waitFor();
    check(await list.count() === 0, "tapping the row (its arrow) opens the request (a page of its own) and closes the list");
    check(await request.getByText("LightSpeed", { exact: true }).isVisible() && await request.getByText("@lightspeed").isVisible()
      && await request.getByText(/wants to be your friend/).count() === 0
      && await request.getByRole("heading", { name: "LightSpeed" }).count() === 0,
      "the request's page is titled Incoming Friend Request: the name under the picture, no 'wants to be your friend'");
    await page.waitForTimeout(450);
    await shot(page, "incoming-friend-request");
    await request.getByRole("button", { name: "Accept", exact: true }).click();
    await pageTitled(page, "LightSpeed").waitFor();
    check(server.friends.find((f) => f.username === "lightspeed")?.status === "accepted", "Accept makes them a friend (the page becomes theirs)");
    await page.getByRole("button", { name: "Back to Profile" }).click();
    await page.locator(".friends-scroll .friend").nth(2).waitFor();
    check(await requestsButton.getAttribute("aria-label") === "Friend Requests" && await page.locator(".friend-count").count() === 0,
      "with no requests to you, Friend Requests has no count");
    await requestsButton.click();
    await page.getByRole("dialog", { name: "Friend Requests" }).locator(".request-open", { hasText: "Hana" }).click();
    const sentCard = pageTitled(page, "Sent Friend Request");
    await sentCard.waitFor();
    check(await sentCard.getByText(/Request sent/).count() === 0 && await sentCard.getByRole("button", { name: "Cancel Request" }).isVisible(),
      "a request you sent opens as Sent Friend Request: no 'Request sent' line, just Cancel Request");
    await page.waitForTimeout(450);
    await shot(page, "sent-friend-request");
    await page.getByRole("button", { name: "Back to Profile" }).click();
    await sentCard.waitFor({ state: "detached" });
    // Add Friend: usernames only.
    await page.getByRole("button", { name: "Add Friend" }).click();
    const add = page.getByRole("dialog", { name: "Add Friend" });
    const field = add.getByRole("textbox", { name: "Username" });
    await field.fill("pal@example.com");
    check(await field.getAttribute("placeholder") === "Username" && await add.getByText("Add friends by their username.").isVisible()
      && await add.getByRole("button", { name: /Send Request/ }).count() === 0, "Add Friend takes a username only: an email gets a note, no Send Request");
    await context.close();
  }
});

// A friend's page: your record together, the latest duel (tapping it opens its review: each word with both
// answers), on a small phone.
test("A friend's page", async () => {
  server.friends = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
    name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
  { id: "99999999-9999-4999-8999-999999999988", user_id: "99999999-9999-4999-8999-999999999987", direction: "incoming", status: "accepted",
    username: "jin", name: "Jin", avatar: "Chess", level: "beginner", email: null, created_at: stamp }];
  const words = ["b-가다", "b-오다", "b-먹다"];
  server.challenges = [{ id: "c1", kind: "duel", status: "active", sent: true, friend_id: FRIEND, friend_username: "minji", friend_name: "Minji",
    friend_avatar: "Rocket", words, start_day: null, end_day: null, my_score: 2, their_score: 1, my_done: true, their_done: true,
    my_correct: 0, my_total: 0, their_correct: 0, their_total: 0, created_at: stamp,
    my_answers: [{ word_id: "b-가다", answer: "to go", correct: true }, { word_id: "b-오다", answer: "to come", correct: true }, { word_id: "b-먹다", answer: "", correct: false }],
    their_answers: [{ word_id: "b-가다", answer: "go", correct: true }, { word_id: "b-오다", answer: "to leave", correct: false }, { word_id: "b-먹다", answer: "drink", correct: false }] }];
  server.friendStats = [{ friend_id: FRIEND, duel_wins: 4, duel_losses: 2, duel_ties: 1, week_wins: 1, week_losses: 0, week_ties: 0 }];
  const context = await signedIn({ viewport: { width: 360, height: 780 }, deviceScaleFactor: 2 });
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.locator('.friends-scroll .friend[aria-label="Minji"]').click();
  const friendPage = pageTitled(page, "Minji");
  await friendPage.waitFor();
  check(await friendPage.getByText("4W · 2L · 1T").isVisible() && await friendPage.getByText("1W · 0L", { exact: true }).isVisible(),
    "a friend's page shows your duel and challenge record");
  await shot(page, "friend-page-phone");
  await friendPage.getByRole("button", { name: /^Review Duel/ }).click();
  const review = pageTitled(page, "Duel Review");
  await review.waitFor();
  check(await review.locator(".duel-review-row").count() === 3 && await review.getByText("to leave").isVisible()
    && await review.getByText("I don't know").isVisible() && await review.getByText("You win!").isVisible(),
    "tapping the duel opens its review: each word with both answers");
  await shot(page, "duel-review-phone", { fullPage: true });
  await page.getByRole("button", { name: "Back to Minji" }).click();
  await friendPage.waitFor();
  check(await friendPage.getByRole("button", { name: "Clear" }).count() === 0, "a finished duel has no Clear link");
  await friendPage.getByRole("button", { name: "Delete Duel" }).click();
  await friendPage.getByRole("button", { name: /^Review Duel/ }).waitFor({ state: "detached" });
  check(server.challenges.length === 0, "🗑 deletes the finished duel from your page");
  // The friends row at the top: the friend shown is outlined; tapping another shows theirs on the same page.
  const switcher = friendPage.getByRole("navigation", { name: "Friends" });
  check(await switcher.getByRole("button").count() === 2 &&
    await switcher.getByRole("button", { name: "Minji" }).getAttribute("aria-current") === "page", "a friend's page has the friends row, with them marked");
  await shot(page, "friend-switcher-phone");
  await switcher.getByRole("button", { name: "Jin" }).click();
  const jinPage = pageTitled(page, "Jin");
  await jinPage.waitFor();
  check(await jinPage.getByText("@jin").isVisible() &&
    await jinPage.getByRole("navigation", { name: "Friends" }).getByRole("button", { name: "Jin" }).getAttribute("aria-current") === "page",
    "tapping another friend in the row shows their page");
  await jinPage.getByRole("button", { name: /^Back/ }).first().click();
  await page.getByRole("heading", { name: "Profile", level: 1 }).waitFor();
  check(true, "Back from the switched page goes back to Profile");
});
