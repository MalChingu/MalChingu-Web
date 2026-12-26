// Suites: account
// Profile: the name, picture, plan and level, Feedback, and About the App.
import { PHONE, SIZES, check, db, visit, server, shot, test } from "./lib/korimal.mjs";

for (const [label, viewport] of SIZES) {
  test(`Profile on a ${label}`, async () => {
    db.profiles[0].avatar = "Rocket";
    const page = await visit("#today", { viewport });
    await page.getByRole("button", { name: "Profile", exact: true }).click();
    check(await page.getByRole("dialog", { name: "Set Up Your Profile" }).count() === 0, `${label}: set-up is only once`);
    check(await page.locator(".profile-name").innerText() === "Test Learner", `${label}: profile shows the name`);
    check(await page.getByText("@testlearner").isVisible(), `${label}: profile shows the username`);
    check(await page.getByText("Beginner").isVisible(), `${label}: profile shows the level`);
    const borders = await page.evaluate(() => ({
      card: getComputedStyle(document.querySelector(".profile-card")).borderTopColor,
      badge: getComputedStyle(document.querySelector(".level-tag .level-icon")).color }));
    check(borders.card === borders.badge, `${label}: profile card border matches the level badge (${JSON.stringify(borders)})`);
    if (label === "phone") {
      // Edit Profile: the pencil (or the picture) opens one sheet for the name and the picture.
      await page.getByRole("button", { name: "Change profile picture" }).click();
      const sheet = page.getByRole("dialog", { name: "Edit Profile" });
      check(await sheet.getByText(/@testlearner/).count() === 0 && await sheet.getByRole("textbox").count() === 1,
        "Edit Profile has the name and picture only, not the username");
      check(await sheet.getByRole("radio").count() === 8, "Edit Profile offers the seven presets and the upload tile");
      let chooser = false;
      page.once("filechooser", () => { chooser = true; });
      await sheet.getByRole("radio", { name: "Upload your own photo with Pro" }).click();
      await page.waitForTimeout(300);
      check(!chooser && await sheet.locator('input[type="file"]').count() === 0 && await page.getByRole("dialog", { name: "Upgrade to Pro" }).isVisible(),
        "free: the upload tile opens Upgrade to Pro instead of a file");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog", { name: "Upgrade to Pro" }).waitFor({ state: "detached" });
      check(await sheet.isVisible(), "Esc closes Upgrade to Pro and leaves Edit Profile open");
      await sheet.getByRole("radio", { name: "Coffee" }).click();
      await shot(page, "edit-profile-phone");
      await sheet.getByRole("button", { name: "Save" }).click();
      await sheet.waitFor({ state: "detached" });
      for (let i = 0; i < 50 && db.profiles[0].avatar !== "Coffee"; i++) await page.waitForTimeout(100);
      check(db.profiles[0].avatar === "Coffee", "Edit Profile saves the new picture");
      check((await page.locator(".profile-card img.avatar").getAttribute("src")) === "/profile/Coffee.png", "the profile card shows the new picture");
      await page.getByRole("button", { name: "Edit Profile" }).click();
      const editor = page.getByRole("dialog", { name: "Edit Profile" });
      check(await editor.getByRole("button", { name: "Cancel" }).count() === 0 && await editor.getByRole("button", { name: "Save" }).isDisabled(),
        "Edit Profile has no Cancel, and Save waits for a change");
      await editor.getByLabel("Your name").fill("Test Learner!");
      check(await editor.getByRole("button", { name: "Save" }).isEnabled(), "a change turns Save on");
      await page.keyboard.press("Escape");
      await editor.waitFor({ state: "detached" });
      check(await page.getByText("Take the Tour").count() === 0, "Profile has no Take the Tour");
      // Phones have no sidebar: the plan shows in Profile.
      check(await page.locator(".plan-profile").getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "phone: Upgrade to Pro shows in Profile");
      check(await page.locator(".plan-profile").getByText("1 of 2 guides").isVisible(), "phone: Profile shows the guide count");
      const [text, upgradeBox] = [await page.locator(".plan-profile .plan-card-text").boundingBox(), await page.locator(".plan-profile .button").boundingBox()];
      const card = await page.locator(".plan-profile").boundingBox();
      check(upgradeBox.y >= text.y + text.height && upgradeBox.width > card.width - 60, "phone: Upgrade to Pro sits under the note, as wide as the card");
    } else {
      // Wide screens: Upgrade to Pro at the bottom of the sidebar, above Text Size; not in Profile.
      const upgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
      const above = (await upgrade.boundingBox()).y < (await page.locator(".tab.text-size").boundingBox()).y;
      check(await upgrade.isVisible() && above, "desktop: Upgrade to Pro sits above Text Size in the sidebar");
      check(!(await page.locator(".plan-profile").isVisible()), "desktop: Profile leaves the plan to the sidebar");
    }
  });

  // Feedback: at the bottom of the sidebar on wide screens; a round button at the top right of Profile without one.
  test(`Feedback on a ${label}`, async () => {
    const page = await visit("#profile", { viewport });
    await page.locator(".profile-name").waitFor();
    const headerFeedback = page.locator(".page-header").getByRole("button", { name: "Feedback" });
    if (label === "phone") {
      const headerBox = await page.locator(".page-header").boundingBox();
      const fbBox = await headerFeedback.boundingBox();
      check(!!fbBox && !!headerBox && fbBox.x > headerBox.x + headerBox.width / 2, "phone: Feedback is a round button at the top right of Profile");
      await headerFeedback.click();
    } else {
      check(await headerFeedback.count() === 0, "desktop: Profile has no Feedback button (it's in the sidebar)");
      const fbTab = page.locator(".tabs").getByRole("button", { name: "Feedback" });
      const [fbTabBox, sizeBox] = [await fbTab.boundingBox(), await page.locator(".tab.text-size").boundingBox()];
      check(!!fbTabBox && !!sizeBox && fbTabBox.y < sizeBox.y && sizeBox.y - (fbTabBox.y + fbTabBox.height) < 12,
        "desktop: Feedback sits at the bottom of the sidebar, just above Text Size");
      await fbTab.click();
    }
    const fbSheet = page.getByRole("dialog", { name: "Feedback" });
    const fbSend = fbSheet.getByRole("button", { name: "Send Feedback" });
    const [fbText, fbSendBox] = [await fbSheet.getByLabel("Feedback").boundingBox(), await fbSend.boundingBox()];
    check(await fbSend.isDisabled() && !!fbText && !!fbSendBox && fbSendBox.y > fbText.y + fbText.height,
      `${label}: Feedback has a text box with Send Feedback under it, off until something's written`);
    await fbSheet.getByLabel("Feedback").fill(`Love the duels (${label})`);
    await fbSend.click();
    await fbSheet.getByText("Thanks for your feedback!").waitFor();
    const lastFeedback = server.feedbackCalls.at(-1);
    check(lastFeedback?.p_body === `Love the duels (${label})` && lastFeedback?.p_platform === "web" && !!lastFeedback?.p_version,
      `${label}: Send Feedback saves it with the platform and version, then thanks you`);
    await fbSheet.getByRole("button", { name: "Done" }).click();
    await fbSheet.waitFor({ state: "detached" });
  });
}

// The Profile tab uses the learner's picture when there is one; an old default picture shows the default preset.
test("The Profile tab's picture", async () => {
  const scheme = "light";
  db.profiles[0].avatar = "Rocket";
  const page = await visit("#profile", { viewport: { width: 1440, height: 900 } });
  await page.locator("img.tab-avatar").first().waitFor({ timeout: 10000 });
  check(await page.locator("img.tab-avatar").first().evaluate((img) => img.complete && img.naturalWidth > 0), `${scheme}: profile tab shows the picture`);
  // The picture is the other tabs' icon size, so it isn't bigger and its label lines up with theirs.
  const tabSizes = await page.evaluate(() => [document.querySelector("img.tab-avatar").getBoundingClientRect().height,
    document.querySelector(".tabs .tab:not(.profile-tab) .tab-icon svg").getBoundingClientRect().height]);
  check(tabSizes[0] === tabSizes[1], `${scheme}: the profile tab's picture is the icons' size (${tabSizes})`);
  db.profiles[0].avatar = "default:3";
  await page.reload();
  await page.locator("img.tab-avatar").first().waitFor({ timeout: 10000 });
  check((await page.locator("img.tab-avatar").first().getAttribute("src")) === "/profile/Astro.png", `${scheme}: an old default picture shows the default preset`);
});

test("About the App", async () => {
  const page = await visit("#profile", { viewport: PHONE });
  const about = page.locator(".card", { has: page.getByText("About the App", { exact: true }) });
  await about.waitFor({ timeout: 15000 });
  const aboutText = await about.innerText();
  check(aboutText.includes("Korimal") && !aboutText.includes("Built-In Words") && !aboutText.includes("My Words"),
    `About the App shows no word counts (${JSON.stringify(aboutText)})`);
  // The version and "© year RezPoint Inc." (a link to RezPoint's site) end the card; there's no Credits card.
  const year = new Date().getFullYear();
  const rezpoint = about.getByRole("link", { name: "RezPoint Inc." });
  check(aboutText.includes(`© ${year} RezPoint Inc.`) && await rezpoint.getAttribute("href") === "https://rezpoint.xyz/"
    && await page.getByText("Credits", { exact: true }).count() === 0 && await page.getByText("Design & Development").count() === 0,
    `About the App ends with © ${year} RezPoint Inc., linked, and there's no Credits card`);
  const meta = async () => about.evaluate((card) => {
    const [version, copyright] = [...card.querySelectorAll(".about-meta > span")].map((e) => e.getBoundingClientRect());
    const box = card.getBoundingClientRect();
    const row = card.querySelector(".about-meta").getBoundingClientRect();
    const centre = (r) => Math.round(r.left + r.width / 2 - (box.left + box.width / 2));
    return { below: copyright.top >= version.bottom, sameLine: Math.abs(version.top - copyright.top) < 2,
      offsets: [centre(version), centre(copyright)],
      gaps: [version.left - row.left, copyright.left - version.right, row.right - copyright.right].map(Math.round) };
  });
  // RezPoint Inc. is a link in the same muted text as the version, not the accent colour or bold.
  const linkLook = await about.evaluate((card) => {
    const [link, text] = [card.querySelector(".about-meta a"), card.querySelector(".about-meta > span")].map(getComputedStyle);
    return { same: link.color === text.color && link.fontWeight === text.fontWeight, underline: link.textDecorationLine };
  });
  check(linkLook.same && linkLook.underline === "none", `RezPoint Inc. isn't highlighted (${JSON.stringify(linkLook)})`);
  const phone = await meta();
  check(phone.below && phone.offsets.every((o) => Math.abs(o) <= 2), `phone: the copyright sits under the version, both centred (${JSON.stringify(phone)})`);
  await shot(about, "about-phone");
  await page.setViewportSize({ width: 1280, height: 860 });
  await page.waitForTimeout(300);
  const wide = await meta();
  check(wide.below && wide.offsets.every((o) => Math.abs(o) <= 2),
    `wide: the copyright is on its own line under the version too, both centred (${JSON.stringify(wide)})`);
  await shot(about, "about-wide");
});
