// Suites: sync, today, flashcards, account
// Loading, saving, and more than one device or tab.
import { PHONE, SESSION_KEY, SUPABASE, USER, answer, check, db, server, signedIn, site, test } from "./lib/korimal.mjs";

// Loading: while the data is on its way, pages show a spinner instead of half-loaded content.
test("Loading shows a spinner", async () => {
  const context = await signedIn({ viewport: { width: 390, height: 844 } });
  let slow = true;
  await context.route(SUPABASE, async (route) => {
    if (slow && route.request().url().includes("/rest/v1/")) await new Promise((r) => setTimeout(r, 1500));
    return answer(route);
  });
  const page = await context.newPage();
  await page.goto(`${site}#today`);
  await page.locator(".loading-spinner").waitFor({ timeout: 5000 });
  check(await page.getByRole("status", { name: "Loading" }).isVisible() && await page.getByText("Word of the Day").count() === 0,
    "Today shows a spinner, not the word, until the data arrives");
  const spin = await page.locator(".loading-spinner span").evaluate((el) => [getComputedStyle(el).animationName, getComputedStyle(el).borderRadius]);
  check(spin[0] === "spin" && spin[1] === "50%", `loading is a turning circular spinner (${spin})`);
  await page.getByText("Word of the Day").waitFor({ timeout: 10000 });
  check(await page.locator(".loading-spinner").count() === 0, "the spinner goes once the word of the day has loaded");
  slow = false;
  for (const name of ["Flashcards", "Guides", "Stats", "Profile"]) {
    await page.getByRole("button", { name, exact: true }).click();
    check(await page.locator(".loading-spinner").count() === 0, `${name}: no spinner once loaded`);
  }
  slow = true;
  await page.reload();
  await page.locator(".loading-spinner").waitFor({ timeout: 5000 });
  check(await page.locator(".loading-spinner").isVisible() && await page.locator(".profile-name").count() === 0,
    "Profile also waits with a spinner while loading");
  await page.locator(".profile-name").waitFor({ timeout: 10000 });
});

// The account was deleted on another device. Opening the app here (its sign-in still saved, no username on the
// server any more) goes to the sign-in page, not onboarding, with no error; so does a save refused because the
// account is gone.
test("The account was deleted on another device", async () => {
  const savedProfiles = db.public_profiles;
  db.public_profiles = [];
  server.userGone = true;
  let context = await signedIn({ viewport: { width: 1280, height: 860 } });
  let page = await context.newPage();
  await page.goto(`${site}#today`);
  await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 15000 });
  check(await page.getByText("Welcome to Korimal").count() === 0 && await page.locator(".toast").count() === 0
    && await page.getByText(/violates|foreign key|Sync failed/i).count() === 0,
    "deleted on another device: opening the app goes to sign-in, not onboarding, with no error");
  check(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY) === null,
    "deleted on another device: this browser's saved sign-in is cleared");
  await context.close();
  server.userGone = false;
  db.public_profiles = savedProfiles;

  // Signed in and set up; then the account is deleted elsewhere and the next save is refused.
  context = await signedIn({ viewport: { width: 1280, height: 860 } });
  page = await context.newPage();
  await page.goto(`${site}#today`);
  await page.getByRole("checkbox", { name: "Read the greetings list" }).waitFor({ timeout: 15000 });
  server.userGone = true;
  server.savesFail = true;
  await page.getByRole("checkbox", { name: "Read the greetings list" }).click();
  await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 8000 });
  check(await page.locator(".toast").count() === 0 && await page.getByText(/violates|foreign key|Couldn't/i).count() === 0,
    "a save refused because the account is gone: sign-in, with no error");
});

// Coming back to the tab fires visibilitychange and focus together, in either order: everything loads once, not twice.
// Either one alone (focus, when the window regains it with the tab already showing) still loads everything. A load the
// app asks for itself isn't held back by a return just before it, and coming back signs out an account deleted on
// another device meanwhile.
test("Coming back to the tab", async () => {
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  let asked = [];   // what the page asks Supabase for: tables, rpc/ functions, and user (the account check)
  await context.route(SUPABASE, (route) => {
    asked.push(new URL(route.request().url()).pathname.replace(/^\/(rest|auth)\/v1\//, ""));
    return answer(route);
  });
  const page = await context.newPage();
  await page.goto(`${site}#profile`);
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Create Connector Link" }).waitFor({ timeout: 15000 });
  // Over a second, so the next return isn't taken for this one, and until nothing more goes out.
  const settle = async () => {
    await page.waitForTimeout(1200);
    for (let seen = 0; seen !== asked.length;) { seen = asked.length; await page.waitForTimeout(200); }
  };
  /** Fires the events in one go (then presses a button straight away, if given) and lists what the page asks for. */
  const comeBack = async (events, button) => {
    asked = [];
    await page.evaluate(([names, label]) => {
      for (const name of names) (name === "focus" ? window : document).dispatchEvent(new Event(name, { bubbles: true }));
      if (label) [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === label).click();
    }, [events, button]);
    await settle();
    return [...asked].sort();
  };
  await settle();
  const focus = await comeBack(["focus"]);
  const shown = await comeBack(["visibilitychange"]);
  const everything = (paths) => new Set(paths).size === paths.length
    && ["profiles", "guide_tasks", "practice_attempts", "rpc/my_friends", "user", "rpc/my_account_status"].every((p) => paths.includes(p));
  check(everything(focus) && everything(shown), `focus or visibilitychange alone loads everything, once (${focus.length} and ${shown.length} requests)`);
  for (const events of [["visibilitychange", "focus"], ["focus", "visibilitychange"]]) {
    const both = await comeBack(events);
    check(everything(both) && both.join() === focus.join(),
      `${events.join(" and ")} together load everything once, not twice (${both.length} requests, ${new Set(both).size} different)`);
  }
  // Create Connector Link, refused because another device just made one, loads again to show it.
  db.connector_tokens = [{ user_id: USER, token: "kt_otherdevice" }];
  const refused = await comeBack(["visibilitychange", "focus"], "Create Connector Link");
  check(refused.filter((p) => p === "guide_tasks").length === 2 && await page.locator(".connector-link").isVisible(),
    "a load the app asks for itself still runs right after coming back to the tab");
  db.connector_tokens = [];
  server.userGone = true;
  await comeBack(["visibilitychange", "focus"]);
  await page.getByRole("button", { name: "Sign in with Google" }).waitFor({ timeout: 8000 });
  check(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY) === null && await page.locator(".toast").count() === 0,
    "deleted on another device: coming back to the tab signs out, with no error");
});

// A flashcard answer on a shaky connection: when the word's saved progress can't be read, nothing is saved over it.
test("A flashcard answer on a shaky connection", async () => {
  const day = db.guide_sessions[0];
  const [vocabulary, progressBefore, daysBefore] = [day.vocabulary, db.word_progress, db.study_days];
  day.vocabulary = ["바다"];
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  const page = await context.newPage();
  const saves = [];
  page.on("request", (r) => { if (r.method() === "POST" && /rest\/v1\/(word_progress|study_days)/.test(r.url())) saves.push(r.url()); });
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.getByRole("button", { name: "Meaning", exact: true }).click();
  await page.locator(".flashcard-input").waitFor({ timeout: 10000 });
  await context.route(/rest\/v1\/word_progress\?.*word_id=eq/, (route) => route.fulfill({ status: 400, contentType: "application/json", body: '{"message":"no answer"}' }));
  await page.locator(".flashcard-input").fill("sea");
  await page.keyboard.press("Enter");
  await page.getByText("Couldn't save your answer. Please try again.").waitFor({ timeout: 10000 });
  check(saves.length === 0, `an answer whose saved progress can't be read is reported, and nothing is saved over it (${saves.length} saves)`);
  await context.close();
  day.vocabulary = vocabulary;
  [db.word_progress, db.study_days] = [progressBefore, daysBefore];
});

// A finished quiz is counted once, even with the site open in two tabs (or reloaded mid-save).
test("A finished quiz in two tabs", async () => {
  const quiz = db.daily_quiz[0];
  quiz.recorded = false;
  const before = db.study_days[0].quiz_answers;
  const context = await signedIn({ viewport: PHONE });
  const [a, b] = await Promise.all([context.newPage(), context.newPage()]);
  await Promise.all([a.goto(`${site}#today`), b.goto(`${site}#today`)]);
  await Promise.all([a.locator(".quiz-result").waitFor(), b.locator(".quiz-result").waitFor()]);
  await a.waitForTimeout(1500);
  check(db.study_days[0].quiz_answers === before + 1 && quiz.recorded === true,
    `two open tabs count the finished quiz once (${before} → ${db.study_days[0].quiz_answers})`);
});
