// Suites: account, free
// Also: closed
// The sign-in page, signing up, and the tour.
import { LEARNING, PHONE, check, db, visit, shot, signedIn, signedOut, site, test } from "./lib/korimal.mjs";

test("The sign-in page", async () => {
  const page = await (await signedOut({ viewport: { width: 390, height: 844 } })).newPage();
  await page.goto(`${site}login`);
  await page.getByRole("button", { name: "Sign in with Apple" }).waitFor();
  check(true, "sign-in page renders");
  await shot(page, "sign-in");
});

// Your languages, your name, a username (for good), then a picture; then a tour of the four pages.
test("Signing up", { account: "new" }, async () => {
  const viewport = PHONE;
  const page = await (await signedIn({ viewport })).newPage();
  // Until onboarding shows, the app itself (its tabs, Today) never flashes up first.
  await page.addInitScript(() => {
    window.__sawApp = false;
    new MutationObserver(() => {
      if (!document.querySelector('[role="dialog"][aria-label="Set Up Your Profile"]') && document.querySelector(".tabs, .today-head, .page-header")) window.__sawApp = true;
    }).observe(document, { childList: true, subtree: true });
  });
  await page.goto(`${site}#today`);
  const setup = page.getByRole("dialog", { name: "Set Up Your Profile" });
  await setup.waitFor({ timeout: 15000 });
  check(await page.evaluate(() => window.__sawApp) === false, "a new account goes straight to setting up, without the app showing first");
  // The first page: Your Language is filled in (the page's own), and Language to Learn is Korean, which can't be changed
  // while it's the only one.
  const yours = setup.getByRole("combobox", { name: "Your Language", exact: true });
  const learning = setup.getByRole("combobox", { name: "Language to Learn", exact: true });
  check(await setup.getByRole("heading", { name: "Welcome to Korimal" }).isVisible() && await yours.inputValue() === "en" && await yours.isEnabled()
    && await learning.isDisabled() === !LEARNING[1] && await learning.inputValue() === "ko"
    && (await learning.locator("option").allInnerTexts()).join() === LEARNING.map(([, name]) => name).join(),
    `sign-up starts with Your Language filled in, and Language to Learn on Korean${LEARNING[1] ? "" : ", locked"}`);
  check((await yours.locator("option").allInnerTexts()).join() === "English,Italiano,Español,简体中文,日本語,한국어", "each language is listed by its own name");
  check(await setup.locator("option[disabled]").count() === 0 && await setup.getByRole("button", { name: "Continue", exact: true }).isEnabled(), "every language can be picked, and the two it starts with are different");
  const arrows = await Promise.all([yours, learning].map((el) => el.evaluate((s) => getComputedStyle(s).backgroundImage !== "none")));
  check(arrows[0] && arrows[1] === !!LEARNING[1], `only a select that can be changed has an arrow (${arrows})`);
  check(await setup.getByRole("button", { name: "Sign in with a Different Account" }).isVisible()
    && await setup.getByRole("button", { name: "Back", exact: true }).count() === 0, "Sign in with a Different Account is under Continue on the first page");
  const look = await setup.locator(".onboarding-card").evaluate((el) => [getComputedStyle(el).backgroundColor, el.classList.contains("glass")]);
  check(look[0] === "rgba(0, 0, 0, 0)" && !look[1], `onboarding sits on the page, with no card (${look})`);
  await shot(page, "onboarding-languages");
  await setup.getByRole("button", { name: "Continue" }).click();
  await setup.getByRole("heading", { name: "Your Name" }).waitFor();
  check(await setup.getByLabel("Your name").inputValue() === "" && await setup.getByRole("button", { name: "Continue" }).isDisabled(),
    "the name starts empty, for you to type");
  check(await setup.getByText("Friends see your name", { exact: false }).count() === 0
    && await setup.getByRole("button", { name: "Sign in with a Different Account" }).count() === 0, "the name step has nothing under the field");
  await setup.getByLabel("Your name").fill("Test Learner");
  await setup.getByRole("button", { name: "Continue" }).click();
  await setup.getByText("Available").waitFor();
  const suggested = await setup.getByLabel("Username").inputValue();
  check(suggested === "testlearner", `onboarding suggests a username from the name (${suggested})`);
  check(await setup.getByText("This cannot be changed later.").isVisible(), "the username step says it can't be changed later");
  await shot(page, "onboarding-username");
  await setup.getByRole("button", { name: "Continue" }).click();
  await setup.getByRole("heading", { name: "Choose a Picture" }).waitFor();
  check(await setup.getByText("Friends see it next to your name", { exact: false }).count() === 0, "the picture step has nothing under its title");
  const choices = setup.getByRole("radiogroup", { name: "Profile picture" }).getByRole("radio");
  check(await choices.count() === 8 && await setup.getByRole("radio", { name: "Upload your own photo with Pro" }).isVisible(),
    "the picture step offers the seven presets and an upload tile (Pro)");
  check(await setup.locator('[role="radio"][aria-checked="true"]').count() === 1, "one picture is picked for you");
  check(await setup.locator('input[type="file"]').count() === 0, "a free account can't upload a photo");
  await setup.getByRole("radio", { name: "Rocket" }).click();
  check(await setup.getByRole("radio", { name: "Rocket" }).getAttribute("aria-checked") === "true", "tapping a picture picks it");
  check(await setup.getByRole("button", { name: "Shuffle" }).count() === 0, "there's no Shuffle button");
  // Back is the arrow at the card's top left.
  check(await setup.getByRole("button", { name: "Back", exact: true }).count() === 1, "Back is one arrow, not a button beside Continue");
  await setup.getByRole("button", { name: "Back", exact: true }).click();
  await setup.getByRole("heading", { name: "Choose a Username" }).waitFor();
  await setup.getByRole("button", { name: "Continue" }).click();
  await setup.getByRole("heading", { name: "Choose a Picture" }).waitFor();
  check(await setup.getByRole("radio", { name: "Rocket" }).getAttribute("aria-checked") === "true", "going back keeps the chosen picture");
  check(await setup.locator(".onboarding-avatar img").evaluate((img) => img.complete && img.naturalWidth === 128), "the picture loads");
  await shot(page, "onboarding-picture");
  // A small phone (320px): the pictures shrink together and stay whole circles (none squeezed at a row's end).
  await page.setViewportSize({ width: 320, height: 640 });
  await page.waitForTimeout(150);
  const boxes = await setup.locator(".avatar-choice").evaluateAll((els) => els.map((el) => { const r = el.getBoundingClientRect(); return [Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; }));
  check(boxes.length === 8 && boxes.every(([w, h]) => Math.abs(w - h) < 0.5) && new Set(boxes.map(([w]) => w)).size === 1,
    `on a 320px phone every picture is a whole circle, all the same size (${boxes.map(([w, h]) => `${w}×${h}`).join(" ")})`);
  await shot(page, "onboarding-picture-320");
  await page.setViewportSize(viewport);
  await setup.getByRole("button", { name: "Start Learning" }).click();
  await setup.waitFor({ state: "detached" });
  check(db.public_profiles[0]?.username === "testlearner", "the username is saved");
  const saved = db.profiles[0].avatar;
  check(saved === "Rocket", `the picture is saved by its preset key (${saved})`);
  check(db.profiles[0].language === "en" && db.profiles[0].learning === "ko", "sign-up saves both languages");
  const tour = page.getByRole("dialog", { name: /^Tour:/ });
  await tour.waitFor();
  for (const stop of ["Today", "Flashcards", "Guides", "Stats"]) {
    check(await page.getByRole("dialog", { name: `Tour: ${stop}` }).isVisible(), `the tour shows ${stop}`);
    await tour.getByRole("button", { name: stop === "Stats" ? "Done" : "Next" }).click();
  }
  await tour.waitFor({ state: "detached" });
  for (let i = 0; i < 60 && !db.profiles[0].tour_done; i++) await page.waitForTimeout(50);
  check(db.profiles[0].tour_done === true, "the tour is shown once");
});

// Onboarding's first step: Sign in with a Different Account signs out, back to the sign-in page.
test("Sign in with a Different Account", { account: "new" }, async () => {
  const page = await visit("#today", { viewport: PHONE });
  const setup = page.getByRole("dialog", { name: "Set Up Your Profile" });
  await setup.waitFor({ timeout: 15000 });
  await setup.getByRole("button", { name: "Sign in with a Different Account" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 10000 });
  check(await setup.count() === 0, "Sign in with a Different Account signs out to the sign-in page");
});

// The suggested username can come in the very moment they start typing. It's selected, so what they type replaces it: "kim99", not
// "testlearnerkim99".
test("Typing a username of their own as the suggested one comes", { account: "new" }, async () => {
  const context = await signedIn({ viewport: PHONE }), page = await context.newPage();
  let answer = () => {};
  const held = new Promise((go) => { answer = go; });
  await context.route(/rpc\/username_available/, async (route) => { await held; await route.fallback(); });
  await page.goto(`${site}#today`);
  const setup = page.getByRole("dialog", { name: "Set Up Your Profile" }), next = setup.getByRole("button", { name: "Continue" }), field = setup.getByLabel("Username");
  await next.click();
  await setup.getByLabel("Your name").fill("Test Learner");
  await next.click();
  await field.waitFor();
  check(await field.inputValue() === "" && await field.evaluate((el) => el === document.activeElement), "the field is empty and ready to type in until there's a suggestion");
  answer();
  await page.waitForFunction(() => document.querySelector(".username-field input").value === "testlearner");
  await page.keyboard.type("kim99");
  check(await field.inputValue() === "kim99", `typing replaces the suggestion (${await field.inputValue()})`);
  await setup.getByText("Available").waitFor();
});
