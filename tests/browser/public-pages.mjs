// Suites: public, release, account
// Pages for everyone: the sitemap, robots.txt, the canonical address, and korimal.com/delete-account.
import { browser, check, server, shot, signedIn, signedOut, site, test } from "./lib/korimal.mjs";

// korimal.com: the sitemap, robots.txt and canonical address; and /delete-account, the page Google Play links to.
test("korimal.com's public pages", async () => {
  const sitemap = await (await fetch(`${site}sitemap.xml`)).text();
  const robots = await (await fetch(`${site}robots.txt`)).text();
  const html = await (await fetch(site)).text();
  check(!sitemap.includes("vercel.app") && sitemap.includes("<loc>https://www.korimal.com/</loc>")
    && sitemap.includes("<loc>https://www.korimal.com/delete-account</loc>"), "the sitemap uses www.korimal.com and lists /delete-account");
  check(robots.includes("Sitemap: https://www.korimal.com/sitemap.xml") && !robots.includes("vercel.app"), "robots.txt points to korimal.com's sitemap");
  check(html.includes('rel="canonical" href="https://www.korimal.com/"') && !html.includes("vercel.app"), "the page's canonical address is www.korimal.com");

  // /app-return.html: where Stripe sends the Android app's browser tab back to; it opens the app again. Only success,
  // cancel and portal go to the app; anything else is treated as portal (just "Back to Korimal").
  const back = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const pr = await back.newPage();
  const appReturn = async (status) => {
    // It goes straight on to the app (malchingu://), which a test browser never finishes: wait for its content.
    await pr.goto(`${site}app-return.html?status=${encodeURIComponent(status)}`, { waitUntil: "commit" });
    await pr.locator("#back").waitFor();
    return { title: await pr.locator("h1").innerText(), href: await pr.locator("#back").getAttribute("href") };
  };
  const success = await appReturn("success");
  check(success.title === "Thank You!" && success.href === "malchingu://checkout?status=success",
    `app-return after checkout (of Pro or Max): thanks, and Back to Korimal opens the app (${success.title}, ${success.href})`);
  await shot(pr, "app-return");
  const cancelled = await appReturn("cancel");
  check(cancelled.title === "Checkout Cancelled" && cancelled.href === "malchingu://checkout?status=cancel", "app-return after a cancelled checkout");
  const odd = await appReturn("javascript:alert(1)");
  check(odd.title === "All Done" && odd.href === "malchingu://checkout?status=portal", `app-return with anything else: just back to the app (${odd.href})`);
  await back.close();

  // Signed out: the steps, what's deleted, the email for anyone who can't sign in, and sign-in to delete here.
  const out = await signedOut({ viewport: { width: 390, height: 844 } });
  const p1 = await out.newPage();
  await p1.goto(`${site}delete-account`);
  await p1.getByRole("heading", { name: "Delete Your Korimal Account" }).waitFor({ timeout: 15000 });
  check(await p1.getByText("Korimal (코리말), the Korean study app made by RezPoint Inc.", { exact: false }).isVisible()
    && await p1.getByRole("heading", { name: "In the App" }).isVisible() && await p1.getByRole("heading", { name: "What's Deleted" }).isVisible()
    && await p1.getByRole("link", { name: /@rezpoint\.xyz/ }).isVisible()
    && await p1.getByRole("button", { name: "Sign in with Apple" }).isVisible() && await p1.getByRole("button", { name: "Sign in with Google" }).isVisible(),
    "/delete-account opens signed out: the app, the steps, what's deleted, an email, and sign-in to delete here");
  await shot(p1, "delete-account-page", { fullPage: true });
  // On a wider screen, Sign in with Apple and with Google sit side by side on one line.
  await p1.setViewportSize({ width: 1280, height: 860 });
  await p1.waitForTimeout(150);
  const [apple, google] = [await p1.getByRole("button", { name: "Sign in with Apple" }).boundingBox(), await p1.getByRole("button", { name: "Sign in with Google" }).boundingBox()];
  check(Math.abs(apple.y - google.y) < 1 && google.x > apple.x + apple.width, "Delete Account: the two sign-in buttons are on one line");
  await shot(p1.locator(".provider-row"), "delete-account-buttons");
  await p1.setViewportSize({ width: 390, height: 844 });
  for (const page of ["privacy", "terms"]) {
    await p1.goto(`${site}${page}`);
    const top = p1.locator(".legal-links").getByRole("link", { name: "Delete Account" });
    check(await top.isVisible() && await top.getAttribute("href") === "/delete-account" && (await top.boundingBox()).y < 200,
      `the ${page} page has Delete Account at the top`);
    await shot(p1, `legal-top-${page}`);
  }
  await p1.goto(`${site}privacy`);
  check(await p1.locator('.legal-body a[href="/delete-account"]').count() >= 1, "the privacy policy also links to it where it covers deletion");
  const policy = await p1.locator(".legal-body").innerText();
  check(!/invite|add someone by email|email address with no/i.test(policy) && policy.includes("Friends are added by username only."),
    "the privacy policy no longer mentions email invites");
  // What the app does: the link is kept with the account, and Practice saves the words it heard.
  check(!/one-way hash|or what you said/.test(policy) && policy.includes("kept with your account") && policy.includes("in Practice they are saved as your answer"),
    "the privacy policy says how the connector link and spoken answers are kept");
  // public-sample.mjs and public-site.mjs check that it's true.
  check(policy.includes("Amplitude counts the answers in korimal.com's sample guide, and how often korimal.com/start is opened") && policy.includes("It uses no cookies and stores nothing in your browser"),
    "and what Amplitude counts, without cookies");
  await p1.goto(`${site}terms`);
  const terms = await p1.locator(".legal-card").innerText();
  check(terms.includes("What Changed:") && terms.includes("Your 2 newest study guides and the 50 newest words in My Words stay."),
    "the terms say what changed, and what goes when Pro ends");
  await out.close();

  // Signed in: the typed confirmation, then the delete-account function, once.
  const before = server.deleteCalls;
  const inside = await signedIn({ viewport: { width: 390, height: 844 } });
  const p2 = await inside.newPage();
  await p2.goto(`${site}delete-account`);
  const go = p2.getByRole("button", { name: "Delete My Account" });
  await go.waitFor({ timeout: 15000 });
  check(await go.isDisabled(), "signed in: Delete My Account waits for the phrase");
  const phrase = p2.getByRole("textbox", { name: "Type delete my account" });
  await phrase.fill("delete my");
  check(await go.isDisabled(), "and for all of it");
  await phrase.fill("delete my account");
  await go.click();
  await p2.getByText("Your Korimal account and all of its data have been deleted.").waitFor({ timeout: 10000 });
  check(server.deleteCalls === before + 1, "signed in: it deletes the account with the delete-account function, once");
  await inside.close();
});
