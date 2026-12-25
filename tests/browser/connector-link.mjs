// Suites: connector, account
// The connector's link in Settings.
import { USER, check, db, visit, test } from "./lib/korimal.mjs";

// Connector: one link per account. Creating shows it; the only way to a new one is to turn it off first.
test("The connector's link", async () => {
  const scheme = "light";
  const page = await visit("#profile", { viewport: { width: 1440, height: 900 } });
  const settingsPart = () => page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settingsPart();
  await page.getByRole("button", { name: "Create Connector Link" }).click();
  await page.getByRole("button", { name: "Copy Connector Link" }).waitFor();
  const link = page.locator(".connector-link");
  check((await link.innerText()).trim().endsWith("?key=kt_************") && !(await page.locator("#connector").innerHTML()).includes("e2etestkey")
    && await page.getByRole("button", { name: /Create/ }).count() === 0, `${scheme}: an active link shows with its key hidden, and no button to make another`);
  const [linkBox, copyBox] = [await link.boundingBox(), await link.getByRole("button", { name: "Copy Connector Link" }).boundingBox()];
  check(linkBox.x + linkBox.width - copyBox.x - copyBox.width <= 8, `${scheme}: the link is copied with the icon at the right of its box`);
  // Without the clipboard's permission, what's copied goes through here.
  await page.evaluate(() => { navigator.clipboard.writeText = async (text) => { window.copiedText = text; }; });
  await link.getByRole("button", { name: "Copy Connector Link" }).click();
  await link.getByRole("button", { name: "Copied" }).waitFor();
  check(await page.evaluate(() => window.copiedText) === "https://www.korimal.com/mcp?key=kt_e2etestkey", `${scheme}: the icon copies the whole link`);
  const outlines = await page.getByRole("button", { name: /^(Turn Off Connector|Delete Account)$/ }).evaluateAll((all) =>
    all.map((b) => { const s = getComputedStyle(b); return [s.color, s.borderTopWidth, s.borderTopColor, s.backgroundColor, b.offsetHeight].join(" "); }));
  check(outlines.length === 2 && outlines[0] === outlines[1] && !outlines[0].includes(" 0px "), `${scheme}: Turn Off Connector looks like Delete Account (${outlines.join(" | ")})`);
  await page.getByRole("button", { name: "Turn Off Connector" }).click();
  check(await page.getByRole("alertdialog", { name: "Turn Off the Connector?" }).isVisible(), `${scheme}: turning off the link asks first`);
  await page.getByRole("button", { name: "Turn Off", exact: true }).click();
  await page.getByRole("button", { name: "Create Connector Link" }).waitFor();
  check(db.connector_tokens.length === 0, `${scheme}: turning off removes the link`);
  // A link made on another device shows here too.
  db.connector_tokens = [{ user_id: USER, token: "kt_otherdevice" }];
  await page.reload();
  await settingsPart();
  await page.locator(".connector-link").waitFor({ timeout: 10000 });
  check(!(await page.locator("#connector").innerHTML()).includes("otherdevice"), `${scheme}: a link made on another device shows here, its key hidden too`);
});
