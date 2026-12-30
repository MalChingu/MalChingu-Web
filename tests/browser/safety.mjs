// Suites: friends, account
// Reporting and blocking, a suspended account, and deleting your own.
import { FRIEND, SESSION_KEY, ZOOM, check, pageTitled, server, shot, signedIn, signedOut, site, stamp, test } from "./lib/korimal.mjs";

// Report: only a friend can be reported (a request has Block, not Report). It asks why (four reasons), then thanks
// you; reporting also blocks them.
test("Reporting a friend", async () => {
  server.friends = [
    { id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
      name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp },
    { id: "99999999-9999-4999-8999-999999999989", user_id: "99999999-9999-4999-8999-999999999992", direction: "incoming", status: "pending",
      username: "jin", name: "Jin", avatar: "Bolt", level: "beginner", email: null, created_at: stamp },
  ];
  server.blocked = [];
  server.reportCalls = [];
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.getByRole("button", { name: /^Friend Requests/ }).click();
  await page.getByRole("dialog", { name: "Friend Requests" }).locator(".request-open", { hasText: "Jin" }).click();
  const request = pageTitled(page, "Incoming Friend Request");
  await request.waitFor();
  await request.getByRole("button", { name: "Jin Options" }).click();
  let menu = page.getByRole("menu", { name: "Jin Options" });
  check(await menu.getByRole("menuitem", { name: "Block" }).isVisible() && await menu.getByRole("menuitem", { name: "Report" }).count() === 0,
    "a friend request's ⋯ menu has Block but not Report (only friends can be reported)");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Back to Profile" }).click();
  await request.waitFor({ state: "detached" });
  await page.locator('.friends-scroll .friend[aria-label="Minji"]').click();
  const friendPage = pageTitled(page, "Minji");
  await friendPage.waitFor();
  check(await friendPage.getByRole("button", { name: /^(Remove Friend|Block|Report)$/ }).count() === 0
    && await friendPage.getByText("Duels", { exact: true }).isVisible() && await friendPage.getByText("Challenges", { exact: true }).isVisible(),
    "a friend's page shows your record (Duels, Challenges), with no red buttons on the page");
  await shot(page, "friend-page");
  await friendPage.getByRole("button", { name: "Minji Options" }).click();
  menu = page.getByRole("menu", { name: "Minji Options" });
  const items = await menu.getByRole("menuitem").allInnerTexts();
  check(JSON.stringify(items.map((t) => t.trim())) === JSON.stringify(["Remove Friend", "Block", "Report"]),
    `the ⋯ menu holds Remove Friend, Block and Report (${JSON.stringify(items)})`);
  await shot(page, "friend-menu");
  await menu.getByRole("menuitem", { name: "Report" }).click();
  const ask = page.getByRole("alertdialog", { name: "Report Minji?" });
  await ask.waitFor();
  const reasons = await ask.getByRole("group", { name: "Reason" }).getByRole("button").allInnerTexts();
  check(JSON.stringify(reasons) === JSON.stringify(["Inappropriate name or username", "Inappropriate picture", "Harassment or spam", "Something else"])
    && await ask.getByText("We'll review it. They're blocked too, and aren't told.").isVisible(),
    `Report asks why, with four reasons (${JSON.stringify(reasons)})`);
  await page.waitForTimeout(300);   // it has finished fading in
  await shot(page, "report-friend");
  await ask.getByRole("button", { name: "Inappropriate picture" }).click();
  const thanks = page.getByRole("alertdialog", { name: "Thanks" });
  await thanks.waitFor();
  check(server.reportCalls.length === 1 && server.reportCalls[0].p_user === FRIEND && server.reportCalls[0].p_reason === "picture"
    && await thanks.getByText("We'll look into it. Minji is blocked, and isn't told.").isVisible(),
    `reporting sends the reason and thanks you (${JSON.stringify(server.reportCalls)})`);
  await thanks.getByRole("button", { name: "Done" }).click();
  await thanks.waitFor({ state: "detached" });
  check(await page.getByRole("heading", { name: "Profile", level: 1 }).isVisible(), "Done goes back to Profile");
  check(server.blocked.length === 1 && server.blocked[0].user_id === FRIEND && !server.friends.some((f) => f.user_id === FRIEND)
    && await page.locator('.friends-scroll .friend[aria-label="Minji"]').count() === 0,
    "Done closes Thanks; they're blocked and gone from your friends");
});

// Suspended (3 different friends reported the account): opening the app signs out, and the sign-in page says why.
// A sign-in that Supabase refused because the account is banned comes back with the same message.
test("A suspended account", async () => {
  server.suspended = true;
  let context = await signedIn({ viewport: { width: 1280, height: 860 } });
  let page = await context.newPage();
  await page.goto(`${site}#today`);
  await page.getByText("Your account is suspended while we review reports about it.").waitFor({ timeout: 15000 });
  check(await page.getByRole("button", { name: "Sign in with Google" }).isVisible()
    && await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY) === null,
    "suspended: signed out, and the sign-in page says the account is suspended while reports are reviewed");
  await shot(page, "suspended");
  await context.close();
  server.suspended = false;
  context = await signedOut({ viewport: { width: 1280, height: 860 } });
  page = await context.newPage();
  await page.goto(`${site}?error=access_denied&error_code=user_banned&error_description=User+is+banned`);
  await page.getByText("Your account is suspended while we review reports about it.").waitFor({ timeout: 15000 });
  check(!page.url().includes("error"), `a sign-in refused because the account is banned: the same message, and the address is tidied (${page.url()})`);
});

// Safety: Block from a friend's page, the Blocked list and Unblock in Settings, the name filter, the pictures, and
// Delete Account (typing "delete my account" first), which signs out.
test("Blocking, the name filter, and Delete Account", async () => {
  server.friends = [{ id: "99999999-9999-4999-8999-999999999990", user_id: FRIEND, direction: "outgoing", status: "accepted", username: "minji",
    name: "Minji", avatar: "Rocket", level: "beginner", email: null, created_at: stamp }];
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.locator(".friend").first().click();
  const friendPage = pageTitled(page, "Minji");
  await friendPage.getByRole("button", { name: "Minji Options" }).click();
  await page.getByRole("menu", { name: "Minji Options" }).getByRole("menuitem", { name: "Block" }).click();
  const ask = page.getByRole("alertdialog", { name: "Block Minji?" });
  check(await ask.getByText(/They aren't told/).isVisible(), "Block asks first and says they aren't told");
  await ask.getByRole("button", { name: "Block" }).click();
  await friendPage.waitFor({ state: "detached" });
  check(server.friends.length === 0 && server.blocked.length === 1 && server.blocked[0].user_id === FRIEND, "blocking ends the friendship and lists them as blocked");
  await page.getByRole("radio", { name: "Settings" }).click();
  const blockedRow = page.getByRole("button", { name: /Blocked/ });
  check((await blockedRow.innerText()).includes("1"), "Settings → Account shows Blocked with a count of 1");
  await blockedRow.click();
  const blocked = page.getByRole("dialog", { name: "Blocked" });
  check(await blocked.getByText("Minji", { exact: true }).isVisible() && await blocked.getByText("@minji", { exact: true }).isVisible(), "Blocked lists the person");
  await shot(page, "blocked");
  await blocked.getByRole("button", { name: "Unblock" }).click();
  await blocked.getByText("You haven't blocked anyone.").waitFor();
  check(server.blocked.length === 0, "Unblock removes them from the list");
  await page.keyboard.press("Escape");
  await blocked.waitFor({ state: "detached" });

  // The name filter and the pictures (Camera in, Car out).
  await page.getByRole("radio", { name: "About" }).click();
  await page.getByRole("button", { name: "Edit Profile" }).click();
  const edit = page.getByRole("dialog", { name: "Edit Profile" });
  check(await edit.getByRole("radio", { name: "Camera" }).count() === 1 && await edit.getByRole("radio", { name: "Car" }).count() === 0,
    "the pictures include Camera and not Car");
  const [first, second] = [await edit.getByRole("radio").nth(0).boundingBox(), await edit.getByRole("radio").nth(1).boundingBox()];
  check(second.x - first.x < 80 * ZOOM, `the pictures sit close together on a wide screen (${Math.round(second.x - first.x)}px apart)`);
  await edit.getByRole("textbox", { name: "Your name" }).fill("Big Bitch");
  check(await edit.getByText("Choose a different name.").isVisible() && await edit.getByRole("button", { name: "Save" }).isDisabled(),
    "an offensive name is refused: a message, and Save stays off");
  await edit.getByRole("textbox", { name: "Your name" }).fill("Kshitij");
  check(await edit.getByText("Choose a different name.").count() === 0 && await edit.getByRole("button", { name: "Save" }).isEnabled(),
    "a name that only contains a word's letters (Kshitij) is fine");
  await page.keyboard.press("Escape");
  await edit.waitFor({ state: "detached" });

  // Delete Account and Sign Out: the same height as the Connector buttons.
  const signOutHeight = (await page.getByRole("button", { name: "Sign Out" }).boundingBox()).height;
  await page.getByRole("radio", { name: "Settings" }).click();
  const deleteHeight = (await page.getByRole("button", { name: "Delete Account" }).boundingBox()).height;
  const connectorHeight = (await page.getByRole("button", { name: /^(Create Connector Link|Turn Off Connector)$/ }).first().boundingBox()).height;
  check(Math.abs(signOutHeight - connectorHeight) < 0.5 && Math.abs(deleteHeight - connectorHeight) < 0.5,
    `Sign Out and Delete Account are as tall as the Connector buttons (${signOutHeight}, ${deleteHeight}, ${connectorHeight})`);
  await page.getByRole("button", { name: "Delete Account" }).scrollIntoViewIfNeeded();
  await shot(page, "profile-settings-buttons");
  await page.getByRole("button", { name: "Delete Account" }).click();
  const sure = page.getByRole("dialog", { name: "Delete Your Account?" });
  const confirm = sure.getByRole("button", { name: "Delete Account" });
  check(await confirm.isDisabled(), "Delete Account stays off until the phrase is typed");
  await sure.getByRole("textbox").fill("delete my");
  check(await confirm.isDisabled(), "and until all of it is");
  await sure.getByRole("textbox").fill("delete my account");
  check(await confirm.isEnabled(), "typing delete my account turns it on");
  await shot(page, "delete-account");
  await confirm.click();
  await page.getByRole("button", { name: "Sign in with Apple" }).waitFor({ timeout: 10000 });
  check(server.deleteCalls === 1, "Delete Account calls the delete-account function once and signs out");
});
