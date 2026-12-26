// Suites: ui
// The sidebar on a computer.
import { COMPUTER, check, visit, shot, test } from "./lib/korimal.mjs";

// The sidebar: capsules, a tint on hover, the chosen page outlined (Profile in the level's colour).
test("The sidebar's buttons", async () => {
  const page = await visit("#guides", { viewport: COMPUTER });
  await page.getByRole("heading", { name: "Study Guides" }).waitFor();
  // Sidebar buttons: a 2px border like the profile card's, and the label centred against the icon.
  const tab = page.locator(".tab.on").first();
  const [tabBox, labelBox, border] = await tab.evaluate((el) => {
    const label = [...el.children].find((c) => !c.classList.contains("tab-icon"));
    const r = el.getBoundingClientRect(); const l = label.getBoundingClientRect();
    return [{ y: r.y, h: r.height }, { y: l.y, h: l.height }, getComputedStyle(el).borderTopWidth];
  });
  const off = Math.abs((labelBox.y + labelBox.h / 2) - (tabBox.y + tabBox.h / 2));
  check(border === "2px" && off < 1, `sidebar: 2px border and the label centred (border ${border}, ${off.toFixed(2)}px off centre)`);
  const flashTab = page.locator(".tabs").getByRole("button", { name: "Flashcards", exact: true });
  await flashTab.hover();
  await page.waitForTimeout(250);
  check(await flashTab.evaluate((b) => getComputedStyle(b).backgroundColor) !== "rgba(0, 0, 0, 0)", "a sidebar button tints on hover");
  await page.locator(".tabs").getByRole("button", { name: "Profile", exact: true }).click();
  await page.mouse.move(900, 500);
  await page.waitForTimeout(250);
  const profileTab = await page.locator(".tabs .profile-tab").evaluate((b) => ({ border: getComputedStyle(b).borderTopColor,
    radius: getComputedStyle(b).borderTopLeftRadius, level: getComputedStyle(document.querySelector(".level-tag .level-icon")).color }));
  check(profileTab.border === profileTab.level && parseFloat(profileTab.radius) > 20, `the Profile button is a capsule outlined in the level's colour (${JSON.stringify(profileTab)})`);
  await page.locator(".tabs").getByRole("button", { name: "Stats", exact: true }).click();
  await page.mouse.move(900, 500);
  await page.waitForTimeout(300);
  const statsTab = await page.locator(".tabs .tab.on").evaluate((b) => getComputedStyle(b).borderTopColor);
  const accent = await page.evaluate(() => { const p = document.createElement("span"); p.style.color = "var(--accent)"; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; });
  check(statsTab === accent, "the chosen page is outlined in purple");
  await shot(page, "sidebar", { clip: { x: 0, y: 0, width: 320, height: 860 } });
});
