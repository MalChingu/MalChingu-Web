// Suites: guides, connector
// Create Guide: the request for Claude or ChatGPT, and what it needs first.
import { check, visit, test } from "./lib/korimal.mjs";

test("Create Guide: Continue with Claude or ChatGPT", async () => {
  const scheme = "light";
  const page = await visit("#guides", { viewport: { width: 1440, height: 900 } });
  await page.getByRole("button", { name: "Create Guide" }).click();
  await page.waitForTimeout(350);   // it has finished opening
  const tab = (name) => page.getByRole("button", { name, exact: true }).click();
  {
    const first = page.getByText("Connect AI First");
    if (await first.count()) {
      const setUp = page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: "Set Up" });
      const [fb, sb] = [await first.boundingBox(), await setUp.boundingBox()];
      check(!!fb && !!sb && Math.abs((fb.y + fb.height / 2) - (sb.y + sb.height / 2)) < 4 && sb.x > fb.x,
        `${scheme}: Connect AI First has its Set Up button on the same line`);
      check(!(await page.getByRole("dialog", { name: "Create Guide" }).textContent()).includes("Set it up once"),
        `${scheme}: Create Guide no longer says "Set it up once in Profile"`);
    }
  }
  {
    const claude = page.getByRole("button", { name: "Continue in Claude" });
    const gpt = page.getByRole("button", { name: /^Continue in ChatGPT/ });
    const row = page.locator(".continue-in").first();
    const copy = row.getByRole("button", { name: "Copy Request" });
    const card = () => row.evaluate((el) => el.closest(".card").getBoundingClientRect().toJSON());
    const shape = async () => {
      const [cb, gb, c, label, or, cp] = [await claude.boundingBox(), await gpt.boundingBox(), await card(),
        await row.getByText("Continue with", { exact: true }).boundingBox(), await row.getByText("or", { exact: true }).boundingBox(), await copy.boundingBox()];
      const mid = (b) => b.y + b.height / 2;
      return {
        same: Math.abs(cb.width - gb.width) <= 1 && Math.abs(cp.width - gb.width) <= 1,
        actionsLine: Math.abs(mid(cb) - mid(gb)) < 2 && Math.abs(mid(gb) - mid(or)) < 4 && Math.abs(mid(gb) - mid(cp)) < 2,
        order: cb.x < gb.x && gb.x + gb.width <= or.x && or.x + or.width <= cp.x,
        labelLeft: Math.abs(label.x - (c.left + 18)) <= 2, copyRight: Math.abs(cp.x + cp.width - (c.right - 18)) <= 2,
        labelBeside: Math.abs(mid(label) - mid(gb)) < 2,
      };
    };
    check(await claude.locator("svg.assistant-logo").count() === 1 && await gpt.locator("svg.assistant-logo").count() === 1
      && !(await claude.textContent()).trim() && !(await gpt.textContent()).trim() && !(await copy.textContent()).trim(),
      `${scheme}: the buttons are the app logos and a copy icon, without text`);
    check(!(await row.textContent()).replace(/Copy Request|Copied/g, "").includes("*")
      && await page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: /Copy Request/ }).count() === 1,
      `${scheme}: no *, and Copy Request only in the row`);
    check(await row.locator("[title]").count() === 0, `${scheme}: no browser tooltips (title) in the row, only our own`);
    let sh = await shape();
    check(sh.same && sh.actionsLine && sh.order && sh.labelLeft && sh.copyRight,
      `${scheme}: "Continue with" on the left; logos, "or" and the copy icon on one line on the right (${JSON.stringify(sh)})`);
    if ((page.viewportSize()?.width ?? 0) > 600) {
      check(sh.labelBeside, `${scheme}: on a wide screen "Continue with" is centred with the buttons`);
      check(await row.getByRole("tooltip").count() === 1, `${scheme}: only the copy button has a tip`);
      for (const [btn, text] of [[copy, "Copy Request"]]) {
        await btn.hover();
        await page.waitForTimeout(200);
        const tip = btn.locator("xpath=..").getByRole("tooltip");
        const [tb, c, dialog] = [await tip.boundingBox(), await card(),
          await page.getByRole("dialog", { name: "Create Guide" }).evaluate((el) => el.getBoundingClientRect().toJSON())];
        check(await tip.textContent() === text && await tip.evaluate((el) => getComputedStyle(el).opacity === "1")
          && tb.x >= c.left && tb.x + tb.width <= c.right && tb.y >= dialog.top,
          `${scheme}: hovering shows "${text}", fully inside the card`);
        await page.mouse.move(0, 0);
      }
    }
    if (process.env.SHOTS) {
      await gpt.hover(); await page.waitForTimeout(200);
      await row.locator("xpath=..").screenshot({ path: `${process.env.SHOTS}/continue-${scheme}-wide.png` });
      await page.mouse.move(0, 0);
    }
    const before = page.viewportSize();
    await page.setViewportSize({ width: 360, height: 780 });
    sh = await shape();
    {
      const [label, cb, c] = [await row.getByText("Continue with", { exact: true }).boundingBox(), await claude.boundingBox(), await card()];
      check(sh.same && sh.actionsLine && sh.order && sh.labelLeft && cb.y >= label.y + label.height - 1 && Math.abs(cb.x - (c.left + 18)) <= 2
        && (await copy.boundingBox()).x + 64 <= c.right - 18 + 1,
        `${scheme}: on a small phone the buttons are on their own line, left-aligned under "Continue with" (${JSON.stringify(sh)})`);
    }
    if (process.env.SHOTS) await row.screenshot({ path: `${process.env.SHOTS}/continue-${scheme}-narrow.png` });
    if (before) await page.setViewportSize(before);
    await copy.click();
    check(await row.getByRole("button", { name: "Copied" }).isVisible(), `${scheme}: the copy icon copies and reads "Copied"`);
  }
  check(await page.locator("textarea[aria-label='Focus']").getAttribute("rows") === "3", `${scheme}: focus box is three lines`);
  if (await page.getByText("Connect AI First").count()) {
    await page.getByRole("dialog", { name: "Create Guide" }).getByRole("button", { name: "Set Up" }).click();
    await page.waitForTimeout(400);
    const connector = page.locator("#connector");
    check(await page.getByRole("radio", { name: "Settings" }).getAttribute("aria-checked") === "true" && await connector.isVisible()
      && await connector.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top < innerHeight && r.bottom > 0; }),
      `${scheme}: Set Up opens Profile on Settings, at Connector`);
    await tab("Guides");
  }
});
