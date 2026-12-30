// Suites: max, billing
// Also: closed
// Korimal Max: hidden until it's on sale; then its button, popup, checkout and badge.
import { MAX_ON_SALE, check, server, shot, signedIn, site, stripePages, test } from "./lib/korimal.mjs";

// Korimal Max: Pro, and learning several languages. Until it's on sale nothing says Max to anyone who hasn't got it. Then
// Settings → Languages has Upgrade to Max, with a popup like Pro's.
test("Korimal Max", async () => {
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  await context.route(/^https:\/\/(checkout|billing)\.stripe\.com\//, stripePages);
  const page = await context.newPage();
  const proMonthly = { source: "stripe", status: "active", interval: "month", renews_at: "2026-12-27T12:00:00Z", trial_available: false };
  const toSettings = async () => {
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await page.getByRole("button", { name: "Delete Account" }).waitFor({ timeout: 15000 });
  };
  const row = page.locator(".learn-several");
  const says = async () => (await page.locator("body").innerText()).split("\n").filter((line) => /\bMax\b/.test(line));
  const modal = page.getByRole("dialog", { name: "Upgrade to Max" });
  for (const [who, plan, subscription] of [["free", "free", {}], ["pro", "pro", proMonthly]]) {
    [server.plan, server.subscription] = [plan, subscription];
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.goto(`${site}#profile`);
    await page.reload();
    await toSettings();
    if (!MAX_ON_SALE) {
      check(await row.count() === 0 && (await says()).length === 0, `${who}: Settings says nothing of Korimal Max until it's on sale (${await says()})`);
      continue;
    }
    // Beside its text on a wide screen, under it and as wide as the card on a phone.
    const button = row.getByRole("button", { name: "Upgrade to Max" });
    const boxes = () => row.evaluate((el) => [el, ...el.children].map((e) => { const r = e.getBoundingClientRect(); return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }; }));
    const [wideRow, wideText, wideButton] = await boxes();
    check(await row.getByText("Learn several languages").isVisible() && wideButton.left > wideText.right && wideButton.top < wideText.bottom
      && Math.abs(wideButton.right - wideRow.right) < 1, `${who}: Settings → Languages has Upgrade to Max beside its text`);
    await button.hover();
    await modal.waitFor();
    const both = (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
    check(both === "$9.99/mo or $99.99/yr" && await modal.getByRole("button").count() === 0, `${who}: pointed at, it shows Max's prices (${both})`);
    await page.mouse.move(5, 5);
    await modal.waitFor({ state: "detached" });
    for (const width of [360, 390]) {
      await page.setViewportSize({ width, height: 780 });
      const [card, text, under] = await boxes();
      check(under.top >= text.bottom && Math.abs(under.left - card.left) < 1 && Math.abs(under.right - card.right) < 1, `${who}, ${width}px: Upgrade to Max sits under its text, as wide as the card`);
    }
    await button.click();
    await modal.waitFor();
    check(JSON.stringify(await modal.locator(".upgrade-benefits li").allInnerTexts()) === JSON.stringify(["Learn Several Languages", "My Words in Every Language", "Everything in Pro"]),
      `${who}: the popup says what Max adds`);
    const price = async () => (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, "");
    check(await price() === "$9.99/month" && await modal.locator(".upgrade-terms").innerText() === (who === "free" ? "Cancel anytime." : "Renews automatically. Cancel anytime."),
      `${who}: Max's price a month, and its terms (${await price()})`);
    await modal.getByRole("radio", { name: "Yearly" }).click();
    check(await price() === "$99.99/year" && await modal.getByText("2 months free").isVisible(), `${who}: Max's price a year, with 2 months free (${await price()})`);
    await shot(page, `upgrade-max-${who}`);
    server.billingCalls = [];
    await Promise.all([page.waitForURL(/checkout\.stripe\.com/), modal.getByRole("button", { name: who === "free" ? "Start Free Trial" : "Upgrade to Max" }).click()]);
    check(JSON.stringify(server.billingCalls) === JSON.stringify([{ route: "checkout", body: { interval: "year", plan: "max" } }]), `${who}: it asks the billing function for Max, yearly (${JSON.stringify(server.billingCalls)})`);
  }
  for (const document of ["terms", "privacy"]) {
    await page.goto(`${site}${document}`);
    await page.locator(".legal-card h1").waitFor();
    check((await says()).length > 0 === MAX_ON_SALE, `${document}: ${MAX_ON_SALE ? "has" : "says nothing of"} Korimal Max`);
  }

  // Someone on Pro changed to Max: "Setting up Max…" until the account says Max, not just Pro, then the welcome.
  await page.setViewportSize({ width: 1280, height: 860 });
  [server.plan, server.subscription] = ["pro", proMonthly];
  await page.goto(`${site}?checkout=success&plan=max#profile`);
  const welcome = page.getByRole("dialog", { name: "Welcome to Korimal Max" });
  await welcome.getByText("Setting up Max…").waitFor({ timeout: 15000 });
  await page.waitForTimeout(2500);   // it has asked again meanwhile
  check(await welcome.getByText("Setting up Max…").isVisible() && new URL(page.url()).search === "", `Pro isn't Max yet: it waits, and the address is tidied up (${page.url()})`);
  server.subscription = { ...proMonthly, max: true };
  await welcome.getByText("You're on Korimal Max. Thank you!").waitFor({ timeout: 8000 });
  check(await welcome.locator(".upgrade-benefits li").count() === 3 && await welcome.getByText("Max works in every Korimal app.", { exact: false }).isVisible(),
    "once the account says Max: the welcome, and what Max adds");
  await shot(page, "checkout-welcome-max");
  await welcome.getByRole("button", { name: "Done" }).click();
  await welcome.waitFor({ state: "detached" });

  // The badge and the subscription go by Max, and there's no Upgrade to Max any more.
  const badge = page.locator(".tabs .pro-badge");
  check((await badge.innerText()).trim() === "Max", "max: the sidebar's badge says Max");
  // Sparks rise behind it all the time, but for someone who has reduced motion on.
  const rising = () => badge.evaluate((el) => el.getAnimations({ subtree: true }).filter((a) => a.animationName === "spark-rise" && a.playState === "running").length);
  check(await rising() === 30, `max: sparks rise behind the badge's label (${await rising()})`);
  // From the bottom up, and each goes a new way every time (moved on to its next round here, not to wait for it).
  const ways = () => badge.locator(".sparks i").evaluateAll((all) => all.map((i) => i.getAttribute("style")));
  const [height, tops] = await badge.evaluate((el) => [el.clientHeight, [...el.querySelectorAll(".sparks i")].map((i) => Math.round(parseFloat(getComputedStyle(i).top)))]);
  check(tops.every((top) => Math.abs(top - height) <= 1), `max: every spark starts at the badge's bottom edge (${height}: ${[...new Set(tops)]})`);
  const before = await ways();
  await badge.evaluate((el) => el.getAnimations({ subtree: true }).forEach((a) => { if (a.animationName === "spark-rise") a.currentTime += a.effect.getComputedTiming().duration; }));
  await page.waitForTimeout(200);
  const after = await ways();
  check(new Set(before).size === 30 && after.every((way, i) => way !== before[i]), "max: the sparks' ways up are random, and new every time");
  await page.emulateMedia({ reducedMotion: "reduce" });
  check(await rising() === 0 && await badge.locator(".sparks i").evaluateAll((all) => all.every((i) => Number(getComputedStyle(i).opacity) > 0.9)), "max, reduced motion: the sparks rest behind the badge");
  await page.emulateMedia({ reducedMotion: null });
  // Like behind a window: under the label, and cut off at the badge's edges.
  check(await badge.evaluate((el) => getComputedStyle(el).overflow === "hidden" && getComputedStyle(el.querySelector(".sparks")).zIndex === "-1"), "max: the sparks are behind the label and cut off at the badge's edges");
  await badge.hover();
  const adds = page.getByRole("dialog", { name: "Korimal Max" });
  await adds.waitFor();
  const listed = await adds.locator(".upgrade-benefits li").allInnerTexts();
  check(JSON.stringify(listed) === JSON.stringify(["Learn Several Languages", "My Words in Every Language", "Unlimited Study Guides", "Unlimited Guide Timeframes",
    "Unlimited “My Words”", "Offline Mode in Apps", "Custom Profile Photo"]) && await adds.locator(".upgrade-price").count() === 0,
    `max: pointed at, the badge lists what Max adds and each of Pro's features, without a price (${listed.join(" | ")})`);
  await page.waitForTimeout(350);
  const [sidebar, list] = [await page.locator(".tabs").boundingBox(), await adds.boundingBox()];
  check(list.x >= sidebar.x && list.x + list.width <= sidebar.x + sidebar.width && list.y >= 0, "max: the whole list fits inside the sidebar");
  await shot(page, "max-features");
  await page.mouse.move(640, 5);
  await adds.waitFor({ state: "detached" });
  await toSettings();
  const settings = page.locator(".subscription-settings");
  check(await row.count() === 0 && await settings.locator(".subscription-line").innerText() === "$9.99/month, renews Dec 27.",
    `max: Settings has Max's price and renewal, and no Upgrade to Max (${await settings.locator(".subscription-line").innerText()})`);
  await settings.getByRole("button", { name: "Cancel", exact: true }).click();
  const confirm = page.getByRole("alertdialog", { name: "Cancel Korimal Max?" });
  await confirm.waitFor();
  check(await confirm.getByText("You keep Max until Dec 27, then your account goes back to free. You won't be charged again.").isVisible()
    && JSON.stringify(await confirm.getByRole("button").allInnerTexts()) === JSON.stringify(["Keep Max", "Cancel Max"]), "max: Cancel says when Max ends, with Keep Max and Cancel Max");
  await confirm.getByRole("button", { name: "Keep Max" }).click();
  await page.getByRole("button", { name: "Delete Account" }).click();
  await page.getByRole("dialog").getByText("Your Korimal Max subscription is cancelled straight away, and you won't be charged again.").waitFor();
  check(true, "max: Delete Account says Max is cancelled with the account");

  // Max has ended: free again, and Resume is for the plan they had.
  [server.plan, server.subscription] = ["free", { ...proMonthly, status: "canceled", renews_at: "2026-12-04T12:00:00Z", max: true }];
  server.billingCalls = [];
  await page.reload();
  await toSettings();
  check(await settings.locator(".subscription-line").innerText() === "Ended Dec 4." && await badge.count() === 0
    && await page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "max, ended: a free account, and the subscription says when it ended");
  await Promise.all([page.waitForURL(/checkout\.stripe\.com/), settings.getByRole("button", { name: "Resume" }).click()]);
  check(JSON.stringify(server.billingCalls) === JSON.stringify([{ route: "checkout", body: { interval: "month", plan: "max" } }]),
    `max, ended: Resume asks for Max again (${JSON.stringify(server.billingCalls)})`);
});
