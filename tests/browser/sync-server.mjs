// Suites: sync, today, guides, free, friends, notes, account
// Only: real
// The site against the real database rules and functions: signing up, two devices on one account, the free plan's limits, a duel
// between two people, a lost connection, and deleting the account.
import { readFileSync } from "node:fs";
import { COMPUTER, PHONE, SESSION_KEY, check } from "./lib/korimal.mjs";
import { SUPABASE, claude, comeBack, open, person, realTest, sql, through } from "./lib/real.mjs";

const WORDS = JSON.parse(readFileSync(new URL("../../src/core/words.json", import.meta.url), "utf8"));
const button = (page, name) => page.getByRole("button", { name, exact: true });
const asks = (page) => page.getByRole("textbox", { name: "Meaning in English", exact: true });
/** Until the database says so (or it doesn't, after a while). */
async function until(text, right) {
  let rows;
  for (let i = 0; i < 60; i++) { rows = await sql(text); if (right(rows)) return rows; await new Promise((done) => setTimeout(done, 100)); }
  return rows;
}

realTest("Signing up, by the database's own rules", async () => {
  await person({ username: "taken_name" });
  const kim = await person(null), page = await open(kim, "#today", { viewport: PHONE });
  const setup = page.getByRole("dialog", { name: "Set Up Your Profile" }), next = setup.getByRole("button", { name: "Continue" });
  await next.click();
  await setup.getByLabel("Your name").fill("Kim Min");
  await next.click();
  const username = setup.getByLabel("Username");
  await username.fill("taken_name");
  await setup.getByText("That username is taken.").waitFor();
  check(await next.isDisabled(), "a username someone has can't be chosen");
  await username.fill(`kim_${kim.id.slice(0, 6)}`);
  await setup.getByText("Available").waitFor();
  await next.click();
  await setup.getByRole("radio", { name: "Rocket" }).click();
  await setup.getByRole("button", { name: "Start Learning" }).click();
  await page.getByRole("dialog", { name: "Tour: Today" }).waitFor();
  const [saved] = await until(`select p.name, p.avatar, p.language, p.learning, u.username from public.profiles p join public.public_profiles u using (user_id) where user_id = '${kim.id}'`, (r) => r.length);
  check(JSON.stringify(saved) === JSON.stringify({ name: "Kim Min", avatar: "Rocket", language: "en", learning: "ko", username: `kim_${kim.id.slice(0, 6)}` }), `everything chosen is saved (${JSON.stringify(saved)})`);
});

realTest("Two devices on one account", async () => {
  const kim = await person(), phone = await open(kim, "#today", { viewport: PHONE }), computer = await open(kim, "#today", { viewport: COMPUTER });
  await Promise.all([asks(phone).waitFor(), asks(computer).waitFor()]);
  // Today's quiz: a miss on the phone shows on the computer, and is given up there.
  await asks(phone).fill("zzz");
  await button(phone, "Check answer").click();
  await phone.getByText("Not quite. 2 tries left.").waitFor();
  await until(`select mistakes from public.daily_quiz where user_id = '${kim.id}'`, (r) => r[0]?.mistakes === 1);
  await comeBack(computer);
  await computer.getByText("Not quite. 2 tries left.").waitFor();
  check(true, "a miss on the phone shows on the computer");
  await button(computer, "I don't know, show the answer").click();
  await computer.locator(".quiz-result").waitFor();
  await until(`select recorded from public.daily_quiz where user_id = '${kim.id}'`, (r) => r[0]?.recorded);
  await comeBack(phone);
  await phone.locator(".quiz-result").waitFor();
  const [day] = await sql(`select reviews, correct, quiz_answers from public.study_days where user_id = '${kim.id}'`);
  check(day.reviews === 1 && day.quiz_answers === 1, `finished on one device, it's finished on both and counted once (${JSON.stringify(day)})`);
  // Flashcards on both, turn by turn: each adds to what the other saved.
  for (const page of [phone, computer]) { await page.goto(page.url().replace(/#.*/, "#flashcards")); await button(page, "Start").click(); }
  let answered = 0;
  for (const page of [phone, computer, phone, phone, computer]) {
    await button(page, "I don't know").click();
    answered++;
    await until(`select flashcard_answers as n from public.study_days where user_id = '${kim.id}'`, (r) => r[0].n === answered);
    await button(page, "Next card").click();
  }
  const [both] = await sql(`select reviews, flashcard_answers, dont_know from public.study_days where user_id = '${kim.id}'`);
  check(both.flashcard_answers === 5 && both.reviews === 6, `flashcards on both, turn by turn, add up (${JSON.stringify(both)})`);
});

realTest("A guide from Claude, its tasks and notes on two devices, and the free plan's limits", async () => {
  const kim = await person(), phone = await open(kim, "#guides", { viewport: PHONE });
  await phone.getByRole("heading", { name: "Study Guides" }).waitFor();
  const day = (n) => ({ day: n, title: `Day ${n}`, goals: ["Say hello"], grammar_notes: "안녕하세요 (annyeonghaseyo) — Hello.", tasks: ["Read the notes (5 min)", "Say it out loud"],
    practice: [{ title: "Pick", items: [{ prompt: "Hello", mode: "choice", options: ["안녕하세요", "감사합니다"], answer: "안녕하세요" }] }], vocabulary: [] });
  await claude(kim, "save_study_guide", { title: "Greetings", overview: "- Hello", days: [day(1), day(2)] });
  await comeBack(phone);
  await phone.getByText("Greetings", { exact: true }).click();
  await phone.getByRole("checkbox", { name: "Read the notes (5 min)" }).click();
  await until(`select done from public.guide_tasks where user_id = '${kim.id}' and position = 0`, (r) => r[0]?.done);
  const computer = await open(kim, "#guides", { viewport: COMPUTER });
  await computer.getByText("Greetings", { exact: true }).click();
  check(await computer.getByRole("checkbox", { name: "Read the notes (5 min)" }).isChecked(), "a task ticked on the phone is ticked on the computer");
  // A note from the computer, on the phone.
  await computer.locator(".fab").last().click();
  await button(computer, "Add Note").click();
  await computer.locator(".note-rich").click();
  await computer.keyboard.type("Said it twice");
  await button(computer, "Save Note").click();
  await until(`select body from public.user_notes where user_id = '${kim.id}'`, (r) => r.length);
  await comeBack(phone);
  await phone.locator(".fab").last().click();
  await phone.getByText("Said it twice").waitFor();
  check(true, "a note written on the computer is on the phone");
  // Two guides are what Free holds, wherever they come from.
  await claude(kim, "save_study_guide", { title: "Second", overview: "- Two", days: [day(1)] });
  const third = await claude(kim, "save_study_guide", { title: "Third", overview: "- Three", days: [day(1)] }).catch((e) => String(e.message));
  const [{ n }] = await sql(`select count(*)::int as n from public.study_guides where user_id = '${kim.id}'`);
  check(/holds 2 study guides at a time/.test(third) && n === 2, `a third guide is refused on Free (${n} guides)`);
  await phone.goto(phone.url().replace(/#.*/, "#guides"));
  await phone.reload();
  await phone.locator(".guide-limit").waitFor();
  check(await phone.locator(".guide-card").count() === 2, "and the page says both free guides are used");
});

realTest("Two friends: a request, and a duel", async () => {
  const kim = await person({ name: "Kim" }), leo = await person({ name: "Leo" });
  const [a, b] = await Promise.all([open(kim, "#profile", { viewport: COMPUTER }), open(leo, "#profile", { viewport: PHONE })]);
  await button(a, "Add Friend").click();
  await a.getByRole("dialog").getByRole("textbox").fill(leo.username);
  await button(a, `Add @${leo.username}`).click();
  await until(`select status from public.friendships where from_user = '${kim.id}'`, (r) => r.length);
  await a.keyboard.press("Escape");
  await comeBack(b);
  await button(b, "Friend Requests, 1 new").click();
  await button(b, "Accept Kim").click();
  await until(`select status from public.friendships where from_user = '${kim.id}'`, (r) => r[0].status === "accepted");
  await comeBack(a);
  await a.locator('.friends-scroll .friend[aria-label^="Leo"]').click();
  await button(a, "Challenge Friend").click();
  await a.getByRole("group", { name: "Challenge Friend" }).getByRole("button", { name: /^Flashcard Duel/ }).click();
  await button(a, "Start").click();
  const play = async (page, right) => {
    for (let n = 1; n <= 10; n++) {
      await page.getByRole("heading", { name: `${n} / 10`, exact: true }).waitFor();
      if (n <= right) {
        const shown = await page.locator(".flashcard:not(.leaving) .headline-hangul").innerText(), { meanings } = WORDS.find((w) => w.hangul === shown);
        await page.locator(".flashcard input").fill(meanings[0].replace(/\s*\(.*\)$/, ""));
        await button(page, "Submit answer").click();
      } else await button(page, "I don't know").click();
      await button(page, n === 10 ? "Finish round" : "Next card").click();
    }
  };
  await play(a, 3);
  await until(`select score from public.challenge_players where user_id = '${kim.id}'`, (r) => r[0]?.score !== null);
  await b.keyboard.press("Escape");
  await comeBack(b);
  await b.locator('.friends-scroll .friend[aria-label^="Kim"]').click();
  await button(b, "Play Duel").click();
  await play(b, 5);
  const scores = await until(`select u.username, p.score from public.challenge_players p join public.public_profiles u using (user_id) where user_id in ('${kim.id}', '${leo.id}') order by score`, (r) => r.every((x) => x.score !== null));
  check(JSON.stringify(scores.map((s) => s.score)) === "[3,5]", `both scores are in (${JSON.stringify(scores)})`);
  await comeBack(a);
  await a.getByText(/Leo 5/).first().waitFor();
  check(await a.getByText("0W · 1L").count() === 1, "and the one who lost sees it in their record");
});

realTest("A connection that goes away for a while", async () => {
  const kim = await person(), page = await open(kim, "#flashcards", { viewport: PHONE });
  const answered = (n) => until(`select flashcard_answers as n, reviews from public.study_days where user_id = '${kim.id}'`, (r) => r[0]?.n === n);
  const none = (route) => route.abort("internetdisconnected");
  const away = async () => { await page.context().unroute(SUPABASE); await page.context().route(SUPABASE, none); };
  const back = async () => { await page.context().unroute(SUPABASE); await page.context().route(SUPABASE, through); };
  await button(page, "Start").click();
  // For a few seconds: the site tries again by itself, and nobody notices.
  await away();
  await button(page, "I don't know").click();
  await button(page, "Next card").click();
  await page.waitForTimeout(1500);
  await back();
  await button(page, "I don't know").click();
  const [day] = await answered(2);
  check(day?.n === 2 && day.reviews === 2 && await page.locator(".toast").count() === 0, `answers given while it was away for a moment are saved, once each (${JSON.stringify(day)})`);
  // Between reading the day's numbers and saving them: it saves again a moment later.
  let lost = 0;
  await page.context().unroute(SUPABASE);
  await page.context().route(SUPABASE, (route) => (route.request().method() === "POST" && /study_days|word_progress/.test(route.request().url()) && lost < 2 ? (lost++, none(route)) : through(route)));
  await button(page, "Next card").click();
  await button(page, "I don't know").click();
  const [between] = await answered(3);
  check(lost === 2 && between?.n === 3 && await page.getByText("couldn't be saved").count() === 0, `a save that got lost is sent again (${JSON.stringify(between)}, lost ${lost})`);
  // For longer: it says so. What's answered next is saved as usual.
  await away();
  await button(page, "Next card").click();
  await button(page, "I don't know").click();
  await page.getByText("Your last answer couldn't be saved. Check your connection.").waitFor();
  await back();
  await button(page, "Next card").click();
  await button(page, "I don't know").click();
  const [later] = await answered(4);
  check(later.n === 4 && later.reviews === 4, `after a longer while it says so, and the next one is saved (${JSON.stringify(later)})`);
});

realTest("A sign-in that ran out renews itself", async () => {
  const kim = await person({ seconds: 5 }), page = await open(kim, "#today", { viewport: PHONE });
  await asks(page).waitFor();
  await page.waitForTimeout(6000);
  await page.reload();
  await asks(page).waitFor();
  const [now, then] = [await page.evaluate((key) => JSON.parse(localStorage.getItem(key)).expires_at, SESSION_KEY), kim.session.expires_at];
  check(now > then, "an hour later they're still signed in, with a new sign-in");
});

realTest("Deleting the account", async () => {
  const kim = await person(), page = await open(kim, "#profile", { viewport: PHONE });
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await button(page, "Delete Account").click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("textbox").fill("delete my account");
  await sheet.getByRole("button", { name: "Delete Account", exact: true }).click();
  await button(page, "Sign in with Google").waitFor();
  const [{ n }] = await sql(`select count(*)::int as n from auth.users where id = '${kim.id}'`);
  check(n === 0 && await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY) === null, "the account is gone from the server, and this browser is signed out");
});
