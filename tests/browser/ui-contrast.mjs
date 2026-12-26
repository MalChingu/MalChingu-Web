// Suites: ui
// Every screen and dialog: text people can read, pages equally wide, and nothing spilling sideways on a phone.
import { AXE, PHONE, check, visit, shot, signedIn, signedOut, site, test } from "./lib/korimal.mjs";

test("Every screen and dialog: contrast, width and a phone's edges", async () => {
  const scheme = "light";
  const page = await visit("#today", { viewport: { width: 1440, height: 900 } });
  const audit = async (where, picture) => {
    await page.waitForTimeout(350);   // let sheets and dialogs finish animating in
    await page.addScriptTag({ content: AXE });
    const result = await page.evaluate(async () =>
      (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.flatMap((v) =>
        v.nodes.map((n) => `${n.target.join(" ")}: ${n.any.map((a) => a.message).join(" ")}`)));
    check(result.length === 0, `${scheme} · ${where}: text contrast${result.length ? "\n    " + result.slice(0, 6).join("\n    ") : ""}`);
    if (picture) await shot(page, `theme-${scheme}-${picture}`);
  };
  const tab = (name) => page.getByRole("button", { name, exact: true }).click();
  const widths = {};
  const width = async (name) => { widths[name] = Math.round((await page.locator(".page-content").first().boundingBox()).width); };
  await page.getByRole("heading", { name: /Welcome Back/ }).waitFor({ timeout: 15000 });
  await audit("Today", "today"); await width("Today");

  await tab("Flashcards");
  await audit("Flashcards", "flashcards"); await width("Flashcards");
  const chosen = await page.locator('.segmented [aria-checked="true"]').first().evaluate((el) => {
    const st = getComputedStyle(el);
    return [st.backgroundColor, st.color];
  });
  check(chosen[0] === "rgb(21, 19, 43)" && chosen[1] === "rgb(244, 243, 251)",
    `${scheme}: chosen tab is dark with light text (${chosen})`);
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await audit("Flashcard card", "flashcard");
  await page.getByRole("button", { name: "I don't know" }).click();
  await audit("Flashcard answer");
  await page.getByRole("button", { name: "Close" }).click();
  await page.getByRole("button", { name: /My Words/ }).click();
  await audit("My Words", "my-words");
  await page.getByRole("button", { name: "How to Add Words" }).click();
  await audit("How to Add Words sheet", "help");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Select Words" }).click();
  await page.getByRole("checkbox", { name: "Select 바다" }).click();
  check(await page.getByRole("heading", { name: "1 Selected" }).isVisible(), `${scheme}: selecting a word counts it`);
  await audit("My Words selecting", "my-words-select");
  await page.getByRole("button", { name: "Done Selecting" }).click();

  await tab("Guides");
  await audit("Guides", "guides"); await width("Guides");
  await page.getByRole("button", { name: "Create Guide" }).click();
  await audit("Create Guide sheet", "create-guide");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await audit("Guide detail", "guide"); await width("Guide detail");
  await page.getByRole("button", { name: "Guide Options" }).click();
  check(await page.getByRole("menuitem", { name: "Edit Guide" }).isVisible(), `${scheme}: the ⋯ menu offers Edit Guide`);
  await page.getByRole("menuitem", { name: "Delete Guide" }).click();
  await audit("Delete confirmation", "confirm");
  await page.getByRole("button", { name: "Cancel" }).click();
  // A day's vocabulary is a section that starts closed.
  await page.getByRole("button", { name: "Vocabulary · 1" }).click();
  await page.locator(".guide-main .word-row").first().click();
  await audit("Word page", "word");
  await page.keyboard.press("Escape");

  await tab("Stats");
  await audit("Stats", "stats"); await width("Stats");
  await tab("Profile");
  await audit("Profile", "profile"); await width("Profile");
  await page.getByRole("button", { name: "Sign Out" }).click();
  await audit("Sign-out confirmation");
  await page.getByRole("button", { name: "Cancel" }).click();
  // Profile → Settings: appearance, username, word of the day, voice and the connector.
  const settingsPart = () => page.getByRole("radio", { name: "Settings", exact: true }).click();
  await settingsPart();
  await audit("Profile settings", "profile-settings");
  await page.getByRole("button", { name: "Create Connector Link" }).click();
  await page.getByRole("button", { name: "Copy Connector Link" }).waitFor();
  await audit("Profile with a connector link");
  check(new Set(Object.values(widths)).size === 1, `${scheme}: every page has the same content width (${JSON.stringify(widths)})`);

  // Phone: nothing should spill off the side of any page.
  await page.setViewportSize({ width: 375, height: 812 });
  for (const name of ["Today", "Flashcards", "Guides", "Stats", "Profile"]) {
    await tab(name);
    await page.waitForTimeout(200);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(overflow <= 0, `${scheme} · phone ${name}: no sideways scrolling${overflow > 0 ? ` (${overflow}px too wide)` : ""}`);
  }
});

test("The sign-in page's contrast, on a light and a dark device", async () => {
  for (const scheme of ["light", "dark"]) {
    const page = await (await signedOut({ viewport: { width: 1280, height: 900 }, colorScheme: scheme })).newPage();
    await page.goto(`${site}login`);
    await page.getByRole("button", { name: "Sign in with Apple" }).waitFor();
    await page.addScriptTag({ content: AXE });
    const bad = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ["color-contrast"] })).violations.length);
    check(bad === 0, `${scheme} · sign-in page: text contrast`);
    await page.close();
  }
});

// No dark mode: a dark device (or an old saved Dark choice) still gets the light look, and there's no Appearance setting.
test("No dark mode", async () => {
  const context = await signedIn({ viewport: PHONE, colorScheme: "dark" });
  await context.addInitScript(() => localStorage.setItem("malchingu.theme", "dark"));
  const page = await context.newPage();
  const look = () => page.evaluate(() => ({ base: getComputedStyle(document.documentElement).getPropertyValue("--base").trim(),
    scheme: getComputedStyle(document.documentElement).colorScheme, body: getComputedStyle(document.body).backgroundColor }));
  await page.goto(`${site}#today`);
  await page.getByRole("heading", { name: "Welcome Back, Test" }).waitFor({ timeout: 15000 });
  const today = await look();
  check(today.base === "#f4f3fb" && today.scheme === "light" && today.body === "rgb(244, 243, 251)",
    `a dark device still gets the light look (${JSON.stringify(today)})`);
  await shot(page, "today-on-dark-device");
  await page.goto(`${site}#profile`);
  await page.getByRole("radio", { name: "Settings", exact: true }).click({ timeout: 15000 });
  await page.getByText("Word of the Day", { exact: true }).waitFor();
  check(await page.getByText("Appearance", { exact: true }).count() === 0, "Profile → Settings has no Appearance setting");
});
