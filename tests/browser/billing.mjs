// Suites: billing, pro
// Paying on the site: Stripe's checkout and back, the subscription in Settings, cancelling and resuming.
import { ZOOM, check, server, shot, signedIn, site, stripePages, test } from "./lib/korimal.mjs";

// Korimal Pro through Stripe: Start Free Trial goes to Stripe's checkout (monthly or yearly); the way back shows Welcome
// to Korimal Pro once the plan says Pro; Profile shows the subscription with Manage Subscription (Stripe's portal).
test("Korimal Pro through Stripe", async () => {
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  await context.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, stripePages);
  const page = await context.newPage();
  server.billingCalls = [];
  await page.goto(`${site}#today`);
  const sideUpgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
  await sideUpgrade.waitFor({ timeout: 15000 });
  await sideUpgrade.click();
  const modal = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await modal.getByRole("radio", { name: "Yearly" }).click();
  // Refused (already Pro, say): the reason shows under the button, which works again.
  server.checkoutError = "You already have Pro. Manage it in Profile.";
  await modal.getByRole("button", { name: "Start Free Trial" }).click();
  await modal.getByRole("alert").waitFor();
  check(await modal.getByRole("alert").innerText() === server.checkoutError && await modal.getByRole("button", { name: "Start Free Trial" }).isEnabled()
    && page.url().startsWith(site.slice(0, -1)), "checkout refused: the reason shows in the popup and Start Free Trial works again");
  await shot(page, "upgrade-checkout-error");
  server.checkoutError = null;
  await Promise.all([page.waitForURL(/checkout\.stripe\.com/), modal.getByRole("button", { name: "Start Free Trial" }).click()]);
  check(server.billingCalls.length === 2 && server.billingCalls.every((c) => c.route === "checkout" && c.body.interval === "year"),
    `Start Free Trial asks the billing function for a yearly checkout and goes to Stripe's page (${JSON.stringify(server.billingCalls)})`);

  // Back from Stripe before its webhook has made the account Pro: Setting up Pro…, then the welcome once it has.
  server.plan = "free";
  await page.goto(`${site}?checkout=success#profile`);
  const welcome = page.getByRole("dialog", { name: "Welcome to Korimal Pro" });
  await welcome.getByText("Setting up Pro…").waitFor({ timeout: 15000 });
  check(!page.url().includes("checkout=") && page.url().endsWith("#profile"), `the way back takes ?checkout= out of the address (${page.url()})`);
  await shot(page, "checkout-waiting");
  server.plan = "pro";
  server.subscription = { source: "stripe", status: "trialing", interval: "year", renews_at: "2026-12-04T12:00:00Z", trial_end: "2026-12-04T12:00:00Z",
    trial_available: false };
  await welcome.getByText("Your 7-day free trial has started. It ends Dec 4, then $59.99/year.").waitFor({ timeout: 8000 });
  check(await welcome.locator(".upgrade-benefits li").count() === 5 && await welcome.getByText("Setting up Pro…").count() === 0,
    "once the plan says Pro: the welcome gives the trial's end and the price, then what Pro adds");
  await shot(page, "checkout-welcome");
  await welcome.getByRole("button", { name: "Done" }).click();
  await welcome.waitFor({ state: "detached" });

  // Profile → About on a wide screen: no Pro card (the sidebar has the Pro badge, Settings the subscription).
  const card = page.locator(".plan-profile");
  check(!(await card.isVisible()) && await page.locator(".tabs .pro-badge").isVisible(),
    "pro through Stripe, wide screen: About has no Pro card, and the sidebar has the Pro badge");

  // Settings → Account: Blocked, then the subscription (Manage and Cancel Subscription), then Delete Account.
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  const settings = page.locator(".subscription-settings");
  await settings.waitFor();
  const subLine = settings.locator(".subscription-line");
  const [blockedBox, subBox, deleteBox] = [await page.getByRole("button", { name: /Blocked/ }).boundingBox(), await settings.boundingBox(),
    await page.getByRole("button", { name: "Delete Account" }).boundingBox()];
  check(blockedBox.y < subBox.y && subBox.y + subBox.height <= deleteBox.y && await subLine.innerText() === "Free trial until Dec 4, then $59.99/year.",
    `Settings → Account: the subscription sits between Blocked and Delete Account, with where it stands (${await subLine.innerText()})`);
  // The renewing icon, the title with its line lined up under the title's text, and Manage and Cancel on the right.
  const subLayout = await settings.evaluate((el) => {
    const box = (q) => el.querySelector(q).getBoundingClientRect();
    const [title, line, buttons, row] = [box(".subscription-title"), box(".subscription-line"), box(".subscription-buttons"), el.getBoundingClientRect()];
    return { aligned: Math.abs(title.left - line.left) < 1, right: Math.abs(buttons.right - row.right) < 2 && buttons.left > title.right,
      beside: buttons.top < line.bottom && buttons.bottom > title.top,
      icon: el.querySelector(".subscription-icon path")?.getAttribute("d")?.startsWith("M20 11a8") ?? false };
  });
  check(subLayout.aligned && subLayout.right && subLayout.beside && subLayout.icon,
    `wide screen: the line sits under the title's text, Manage and Cancel are on the right beside them, and the icon renews (${JSON.stringify(subLayout)})`);
  check(JSON.stringify(await settings.getByRole("button").allInnerTexts()) === JSON.stringify(["Manage", "Cancel"]),
    "the buttons say Manage and Cancel, without \"Subscription\"");
  await settings.scrollIntoViewIfNeeded();
  await shot(page, "settings-subscription");
  // Cancel asks first: Keep Pro changes nothing.
  await settings.getByRole("button", { name: "Cancel", exact: true }).click();
  const confirm = page.getByRole("alertdialog", { name: "Cancel Korimal Pro?" });
  await confirm.waitFor();
  check(await confirm.getByText("Your free trial ends Dec 4 and you won't be charged.").isVisible()
    && await confirm.getByRole("button", { name: "Keep Pro" }).isVisible(),
    "Cancel asks first: the trial ends without a charge, with Keep Pro");
  await page.waitForTimeout(250);   // it has finished rising in
  const oneLine = await confirm.evaluate((el, zoom) => [...el.querySelectorAll(".confirm-buttons .button")].every((b) => b.getBoundingClientRect().height <= 48 * zoom), ZOOM);
  check(oneLine, "the dialog's Keep Pro and Cancel Pro each fit on one line");
  await shot(page, "cancel-subscription");
  await confirm.getByRole("button", { name: "Keep Pro" }).click();
  await confirm.waitFor({ state: "detached" });
  check(!server.billingCalls.some((c) => c.route === "cancel"), "Keep Pro cancels nothing");
  await settings.getByRole("button", { name: "Cancel", exact: true }).click();
  await confirm.getByRole("button", { name: "Cancel Pro" }).click();
  await settings.getByRole("button", { name: "Resume" }).waitFor({ timeout: 8000 });
  check(server.billingCalls.at(-1).route === "cancel" && await subLine.innerText() === "Free trial, ends Dec 4. It won't renew.",
    `cancelled: billing/cancel, then the line says it won't renew and Resume shows (${await subLine.innerText()})`);
  await settings.getByRole("button", { name: "Resume" }).click();
  await settings.getByRole("button", { name: "Cancel", exact: true }).waitFor({ timeout: 8000 });
  check(server.billingCalls.at(-1).route === "resume" && await subLine.innerText() === "Free trial until Dec 4, then $59.99/year.",
    "Resume: billing/resume, and it renews again");
  // Delete Account says a website subscription goes with the account.
  await page.getByRole("button", { name: "Delete Account" }).click();
  const deleting = page.getByRole("dialog", { name: "Delete Your Account?" });
  await deleting.waitFor();
  check(await deleting.getByText("Your Korimal Pro subscription is cancelled straight away, and you won't be charged again.").isVisible(),
    "Delete Account: a website subscription is cancelled straight away, and it says so");
  await page.keyboard.press("Escape");
  await deleting.waitFor({ state: "detached" });
  // Manage (card, invoices, monthly or yearly) is Stripe's portal.
  await Promise.all([page.waitForURL(/billing\.stripe\.com/), settings.getByRole("button", { name: "Manage" }).click()]);
  check(server.billingCalls.at(-1).route === "portal", "Manage opens Stripe's portal through the billing function");

  // A cancelled checkout shows nothing. Pro given by hand has no subscription to show (wide screens leave it to the sidebar).
  await page.goto(`${site}?checkout=cancel#profile`);
  await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
  await page.waitForTimeout(300);
  check(await page.getByRole("dialog").count() === 0 && !page.url().includes("checkout="), "a cancelled checkout: no popup, and the address is tidied up");
  server.subscription = {};
  await page.reload();
  await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Delete Account" }).waitFor();
  check(!(await card.isVisible()) && await page.locator(".subscription-settings").count() === 0,
    "Pro given by hand: no Subscription in Settings, and Profile leaves the plan to the sidebar");

  // Bought in the Android app (Google Play): managed there, and it goes with the account.
  server.subscription = { source: "google", status: "active", interval: "month", renews_at: "2027-11-28T12:00:00Z", trial_available: false };
  await page.reload();
  await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settings.waitFor();
  check(await subLine.innerText() === "Renews Nov 28." && await settings.getByText("Manage through Google Play").isVisible() && await settings.getByRole("button").count() === 0,
    `Settings, Google Play subscription: the renewal, that it's managed there, and no buttons (${await subLine.innerText()})`);
  await page.getByRole("button", { name: "Delete Account" }).click();
  await deleting.waitFor();
  check(await deleting.getByText("Your Korimal Pro subscription is cancelled straight away, and you won't be charged again.").isVisible(),
    "Delete Account, Google Play subscription: it's cancelled with the account");
  await page.keyboard.press("Escape");
  await deleting.waitFor({ state: "detached" });

  // Bought in the iPhone/iPad app (the App Store): About still has no card on a wide screen. Settings has the
  // renewal (no price: the App Store charges each country its own) and where to cancel it (only Apple can), and
  // Delete Account warns that it keeps billing.
  const appleSteps = "Manage through Apple Account";
  server.subscription = { source: "apple", status: "active", interval: "year", renews_at: "2027-11-28T12:00:00Z", trial_available: false };
  await page.reload();
  await page.locator(".tabs .pro-badge").waitFor({ timeout: 15000 });
  check(!(await card.isVisible()), "pro through the App Store, wide screen: About has no Pro card");
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settings.waitFor();
  check(await subLine.innerText() === "Renews Nov 28." && await settings.getByText(appleSteps).isVisible() && await settings.getByRole("button").count() === 0,
    `Settings, App Store subscription: the renewal, where to cancel it in Apple's settings, and no buttons (${await subLine.innerText()})`);
  await settings.scrollIntoViewIfNeeded();
  await shot(page, "settings-subscription-apple");
  await page.getByRole("button", { name: "Delete Account" }).click();
  await deleting.waitFor();
  check(await deleting.getByText("Deleting your account doesn't cancel your App Store subscription or free trial. Apple keeps billing until you cancel it.").isVisible()
    && await deleting.getByText(appleSteps).isVisible() && await deleting.getByRole("button", { name: "Delete Account" }).isDisabled(),
    "Delete Account, App Store subscription: it warns that Apple keeps billing and says where to cancel (deleting still works)");
  await page.waitForTimeout(350);
  await shot(page, "delete-apple-subscription");
  await page.keyboard.press("Escape");
  await deleting.waitFor({ state: "detached" });
  // Cancelled in Apple's settings (it won't renew): still managed (or resumed) in the Apple Account, so the line stays.
  server.subscription = { ...server.subscription, cancel_at_period_end: true };
  await page.reload();
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settings.waitFor();
  check(await subLine.innerText() === "Ends Nov 28. It won't renew." && await settings.getByText(appleSteps).isVisible(),
    `Settings, App Store subscription set to end: "Manage through Apple Account" still shows (${await subLine.innerText()})`);

  // A phone (no sidebar): the card in Profile, with the renewal date once the trial is over; Settings has the controls.
  server.subscription = { source: "stripe", status: "active", interval: "month", renews_at: "2026-12-27T12:00:00Z", trial_available: false };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await card.waitFor({ timeout: 15000 });
  const line = card.locator(".plan-card-text .small").first();
  check(await line.innerText() === "$5.99/month, renews Dec 27.", `phone, pro through Stripe: the renewal line (${await line.innerText()})`);
  await card.scrollIntoViewIfNeeded();
  await shot(page, "profile-subscription-phone");
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settings.waitFor();
  const phoneLayout = await settings.evaluate((el) => {
    const row = el.getBoundingClientRect();
    const buttons = el.querySelector(".subscription-buttons").getBoundingClientRect();
    const text = el.querySelector(".subscription-text").getBoundingClientRect();
    return { fit: [...el.querySelectorAll("button")].every((b) => b.getBoundingClientRect().right <= row.right + 1),
      under: buttons.top >= text.bottom - 1,
      centred: Math.abs((buttons.left + buttons.right) / 2 - (row.left + row.right) / 2) < 3 };
  });
  check(phoneLayout.fit && phoneLayout.under && phoneLayout.centred && await settings.getByRole("button", { name: "Cancel", exact: true }).isVisible(),
    `phone, Settings: Manage and Cancel are centred under the text and fit inside the card (${JSON.stringify(phoneLayout)})`);
  await settings.scrollIntoViewIfNeeded();
  await shot(page, "settings-subscription-phone");
});
