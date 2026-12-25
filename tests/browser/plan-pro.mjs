// Suites: pro, guides, account
// Pro on the site: no limits, the badge, Translate beside +, and a photo of your own.
import { COMPUTER, check, db, visit, server, shot, test } from "./lib/korimal.mjs";

test("Pro: a badge, no limits, and Translate beside +", async () => {
  server.plan = "pro";
  const page = await visit("#guides", { viewport: COMPUTER });
  const limit = page.locator(".guide-limit");
  const badge = page.locator(".tabs .pro-badge");
  await badge.waitFor({ timeout: 15000 });
  check((await badge.boundingBox()).y < (await page.locator(".tab.text-size").boundingBox()).y, "pro: the sidebar shows a Pro badge above Text Size");
  check(await limit.count() === 0 && await page.getByRole("button", { name: "Upgrade to Pro" }).count() === 0, "pro: no limit note or Upgrade button (header included)");
  // Translate is beside + here, for Pro (and Max); a free account has it in a guide only.
  const headerButtons = await page.locator(".page-actions button").evaluateAll((all) => all.map((b) => b.ariaLabel));
  check(headerButtons.join(", ") === "Open Translate, Create Guide", `pro: Study Guides has Translate beside + (${headerButtons.join(", ")})`);
  await page.getByRole("button", { name: "Open Translate" }).click();
  await page.getByRole("dialog", { name: "Translate" }).locator("textarea").waitFor();
  await shot(page, "guides-translate");
  await page.getByRole("dialog", { name: "Translate" }).getByRole("button", { name: "Close" }).click();
  await page.getByRole("dialog", { name: "Translate" }).waitFor({ state: "detached" });
  await shot(page, "guides-pro");
  // The Pro badge shines when pointed at and opens what Pro adds, without the price or a button.
  await badge.hover();
  await page.waitForTimeout(400);
  const shine = await badge.evaluate((el) => getComputedStyle(el, "::after").transform);
  check(shine !== "none" && !shine.includes("-"), `pro: pointing at the badge sweeps a shine across it (${shine})`);
  check(await badge.locator(".sparks").count() === 0, "pro: the badge has no sparks, which are Max's");
  // Pointing at the badge shows what Pro adds (inside the sidebar, a ✓ and the feature on each line, no price, no
  // buttons); it goes when the pointer leaves.
  const features = page.getByRole("dialog", { name: "Korimal Pro" });
  await features.waitFor();
  await page.waitForTimeout(350);
  const [side, card] = [await page.locator(".tabs").boundingBox(), await features.boundingBox()];
  check(await features.locator(".upgrade-benefits li").count() === 5 && await features.locator(".upgrade-check").count() === 5
    && await features.locator(".upgrade-price-block, .upgrade-checkout, .upgrade-price").count() === 0
    && await features.getByRole("button").count() === 0 && await features.getByText("Free:").count() === 0
    && await features.locator(".pro-badge").count() === 0 && await features.getByText("Korimal Pro").count() === 0,
    "pro: hovering the badge shows what Pro adds: a ✓ and the feature per line, no price, no buttons, no ✕");
  check(card.x >= side.x && card.x + card.width <= side.x + side.width, "pro: what Pro adds fits inside the sidebar");
  await shot(page, "pro-features");
  await page.mouse.move(700, 400);
  await features.waitFor({ state: "detached" });
  check(true, "pro: it goes when the pointer leaves the badge");
});

// Pro: upload your own photo in Edit Profile; it's saved as a small JPEG.
test("Pro: a photo of your own", async () => {
  server.plan = "pro";
  const page = await visit("#guides", { viewport: COMPUTER });
  const before = db.profiles[0].avatar;
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByRole("button", { name: "Change profile picture" }).click();
  const editor = page.getByRole("dialog", { name: "Edit Profile" });
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), editor.getByRole("radio", { name: "Upload your own photo" }).click()]);
  await picker.setFiles("public/profile/Chess.png");
  await editor.locator(".onboarding-avatar img[src^='data:image/jpeg']").waitFor();
  check(await editor.getByRole("radio", { name: "Your photo. Choose another" }).getAttribute("aria-checked") === "true"
    && await editor.locator('[role="radio"][aria-checked="true"]').count() === 1, "pro: the upload tile shows the photo, chosen instead of a preset");
  await shot(page, "edit-profile-pro");
  await editor.getByRole("button", { name: "Save" }).click();
  // Wait for the save itself to reach the (fake) server, not just for the network to go quiet.
  for (let i = 0; i < 50 && db.profiles[0].avatar === before; i++) await page.waitForTimeout(100);
  const photo = db.profiles[0].avatar ?? "";
  check(photo.startsWith("/9j/") && photo.length < 24000, `pro: the photo is saved as a small JPEG (${photo.length} characters)`);
  check((await page.locator(".profile-card img.avatar").getAttribute("src")).startsWith("data:image/jpeg"), "pro: the profile card shows the photo");
});
