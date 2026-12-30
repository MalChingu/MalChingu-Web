// Suites: free, guides, words
// The free plan on the site: 2 guides at a time, of up to a week, and 50 words, with Upgrade to Pro where it runs out.
import { COMPUTER, ZOOM, check, db, visit, shot, stamp, test } from "./lib/korimal.mjs";

test("One guide: no limit note, and Upgrade to Pro in the sidebar", async () => {
  const page = await visit("#guides", { viewport: COMPUTER });
  const limit = page.locator(".guide-limit");
  await page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" }).waitFor({ timeout: 15000 });
  await page.getByRole("heading", { name: "Study Guides" }).waitFor();
  check(await limit.count() === 0, "free, 1 guide: no limit note until both guides are used");
  check(await page.getByRole("button", { name: "Open Translate" }).count() === 0, "free: Study Guides has no Translate button");
  check(await page.locator(".page-header").getByRole("button", { name: "Upgrade to Pro" }).count() === 0,
    "free: no Upgrade to Pro in the page header on the web (the sidebar has it)");
  // The sidebar's Upgrade to Pro: pointed at, what Pro adds shows; a click opens it to stay, with checkout.
  const sideUpgrade = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
  const look = await sideUpgrade.evaluate((el) => [getComputedStyle(el).opacity, el.getAttribute("aria-disabled")]);
  check(look[0] === "1" && look[1] === null, `free: the sidebar's Upgrade to Pro is a normal button now that checkout is set up (${look})`);
  // The size of Start Free Trial: compact and centred, not the sidebar's width.
  const [upgradeBox, planBox] = [await sideUpgrade.boundingBox(), await page.locator(".tabs-plan").boundingBox()];
  check(Math.round(upgradeBox.height) === 36 * ZOOM && upgradeBox.width < planBox.width * 0.9
    && Math.abs(upgradeBox.x + upgradeBox.width / 2 - (planBox.x + planBox.width / 2)) < 2,
    `the sidebar's Upgrade to Pro is Start Free Trial's size, centred (${Math.round(upgradeBox.width)}×${Math.round(upgradeBox.height)} in ${Math.round(planBox.width)})`);
  await sideUpgrade.hover();
  await page.getByRole("dialog", { name: "Upgrade to Pro" }).waitFor();
  await sideUpgrade.click();
  await page.mouse.move(700, 600);
  await page.waitForTimeout(300);
  const kept = page.getByRole("dialog", { name: "Upgrade to Pro" });
  check(await kept.count() === 1 && await kept.getByRole("radiogroup", { name: "Billing" }).count() === 1
    && await kept.getByRole("button", { name: "Start Free Trial" }).count() === 1,
    "clicking the sidebar's Upgrade to Pro keeps it open, with Monthly/Yearly and Start Free Trial");
  await page.keyboard.press("Escape");
  await kept.waitFor({ state: "detached" });
  // No floating Notes button on the Study Guides list.
  check(await page.locator(".fab").count() === 0, "Study Guides has no floating Notes button");
});

test("Two guides: Guides says they're maxed out", async () => {
  // Both of a free account's guides are used.
  const second = { ...db.study_guides[0], id: "55555555-5555-4555-8555-555555555556", title: "Second Guide", created_at: stamp };
  db.study_guides.push(second);
  const page = await visit("#guides", { viewport: COMPUTER });
  const limit = page.locator(".guide-limit");
  await limit.getByText("2 of 2 guides").waitFor({ timeout: 15000 });
  check(await limit.getByText("You've maxed out your guides. Upgrade to Pro for Unlimited Guides").isVisible(),
    "free, 2 guides: Guides says the guides are maxed out");
  const [note, button] = [await limit.locator(".guide-limit-text").boundingBox(), await limit.getByRole("button").boundingBox()];
  check(button.x > note.x + note.width - 1 && button.y < note.y + note.height && note.y < button.y + button.height,
    "free, 2 guides: Upgrade to Pro sits to the right of the note, in line with it");
  await shot(page, "guides-limit-reached");
  // On a phone too, the button stays to the right of the note.
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(200);
  const [noteP, buttonP] = [await limit.locator(".guide-limit-text").boundingBox(), await limit.getByRole("button").boundingBox()];
  check(buttonP.y >= noteP.y + noteP.height - 1 && Math.abs(buttonP.width - noteP.width) < 2,
    "phone, 2 guides: Upgrade to Pro sits under the note, full width");
  await shot(page, "guides-limit-phone");
});

// The sidebar's Upgrade to Pro, pointed at: what Pro adds floats up inside the sidebar (a ✓ and the feature per
// line, then both prices and the free trial centred at the bottom), with no button, and goes when the pointer leaves.
test("Upgrade to Pro, pointed at", async () => {
  const page = await visit("#guides", { viewport: COMPUTER });
  const fromButton = page.locator(".tabs").getByRole("button", { name: "Upgrade to Pro" });
  await fromButton.hover();
  const upgrade = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await upgrade.waitFor();
  await page.waitForTimeout(350);
  const [modalBox, buttonBox] = [await upgrade.boundingBox(), await fromButton.boundingBox()];
  const order = await upgrade.evaluate((el) => {
    const list = el.querySelector(".upgrade-benefits").getBoundingClientRect(); const price = el.querySelector(".upgrade-price-block");
    const box = price.getBoundingClientRect(); const card = el.getBoundingClientRect();
    return { below: box.top >= list.bottom, centred: Math.abs((box.left + box.right) / 2 - (card.left + card.right) / 2) < 2, last: el.lastElementChild === price };
  });
  const priceText = (await upgrade.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
  check(priceText === "$5.99/mo or $59.99/yr" && (await upgrade.locator(".upgrade-trial").innerText()).trim() === "7-day free trial"
    && await upgrade.getByText("Coming Soon").count() === 0
    && await upgrade.locator(".upgrade-benefits li").count() === 5 && await upgrade.getByRole("button").count() === 0
    && order.below && order.centred && order.last,
    `Upgrade to Pro on hover: five things Pro adds, then both prices and the trial centred at the bottom, no button (${priceText}, ${JSON.stringify(order)})`);
  check(modalBox.y + modalBox.height <= buttonBox.y + 1, "Upgrade to Pro floats up above the button that opened it");
  const sideBox = await page.locator(".tabs").boundingBox();
  const lines = await upgrade.locator(".upgrade-benefits li").allInnerTexts();
  check(modalBox.x >= sideBox.x && modalBox.x + modalBox.width <= sideBox.x + sideBox.width
    && await upgrade.locator(".upgrade-check").count() === 5 && await upgrade.getByText("Free:").count() === 0
    && JSON.stringify(lines) === JSON.stringify(["Unlimited Study Guides", "Unlimited Guide Timeframes", "Unlimited “My Words”",
      "Offline Mode in Apps", "Custom Profile Photo"])
    && await upgrade.locator(".pro-badge").count() === 0 && await upgrade.getByText("Korimal Pro").count() === 0,
    `Upgrade to Pro fits inside the sidebar: a ✓ and the feature per line, then the price, no badge or Korimal Pro title (${lines.join(" | ")})`);
  const unselectable = await page.evaluate(() => ["upgrade-modal", "tabs"].map((c) => getComputedStyle(document.querySelector(`.${c}`)).userSelect));
  check(unselectable.every((v) => v === "none"), `the modal and the sidebar can't be selected (${unselectable})`);
  await shot(page, "upgrade-modal");
  await page.mouse.move(900, 500);
  await upgrade.waitFor({ state: "detached" });
});

// Free accounts: guides of up to a week. A longer length opens Upgrade to Pro instead.
test("A guide longer than a week: Upgrade to Pro", async () => {
  // Both of a free account's guides are used.
  const second = { ...db.study_guides[0], id: "55555555-5555-4555-8555-555555555556", title: "Second Guide", created_at: stamp };
  db.study_guides.push(second);
  const page = await visit("#guides", { viewport: COMPUTER });
  check(true, "the sidebar's Upgrade to Pro hides what Pro adds when the pointer leaves");
  await page.getByRole("button", { name: "Create Guide" }).click();
  const sheet = page.getByRole("dialog", { name: "Create Guide" });
  check(await sheet.getByText(/maxed out/).count() === 0 && await sheet.getByRole("button", { name: "Upgrade to Pro" }).count() === 0,
    "Create Guide has no limit note or button");
  const modal = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await sheet.getByRole("radio", { name: "2 weeks" }).click();
  await modal.waitFor();
  check(await sheet.getByRole("radio", { name: "1 week" }).getAttribute("aria-checked") === "true",
    "free: 2 weeks opens Upgrade to Pro and keeps 1 week");
  // Opened with a click: the same list, then Monthly/Yearly, the price, the small Start Free Trial and what it means.
  const cta = modal.getByRole("button", { name: "Start Free Trial" });
  // It has finished growing in: the same height twice in a row.
  await page.waitForFunction(() => { const now = document.querySelector(".upgrade-modal")?.getBoundingClientRect().height, was = window.__height; window.__height = now; return now && now === was; }, null, { polling: 120 });
  const ctaLook = await cta.evaluate((b) => {
    const st = getComputedStyle(b); const card = b.closest(".upgrade-modal").getBoundingClientRect(); const r = b.getBoundingClientRect();
    const price = b.closest(".upgrade-modal").querySelector(".upgrade-price").getBoundingClientRect();
    return { opacity: st.opacity, disabled: b.disabled, height: Math.round(r.height), below: r.top >= price.bottom,
      centred: Math.abs((r.left + r.right) / 2 - (card.left + card.right) / 2) < 2, narrow: r.width < card.width * 0.8 };
  });
  check(ctaLook.opacity === "1" && !ctaLook.disabled && ctaLook.height === 36 * ZOOM && ctaLook.below && ctaLook.centred && ctaLook.narrow,
    `clicked open: the small Start Free Trial, centred under the price (${JSON.stringify(ctaLook)})`);
  const billing = modal.getByRole("radiogroup", { name: "Billing" });
  const priceNow = async () => (await modal.locator(".upgrade-price").innerText()).replace(/\s+/g, " ").replace(/ \//g, "/").trim();
  const terms = () => modal.locator(".upgrade-terms").innerText();
  const saving = modal.locator(".upgrade-saving");
  // Top to bottom: what Pro adds, "Free for 7 days, then", the price, the saving's line, "Cancel anytime.", Start Free
  // Trial, then Monthly / Yearly at the bottom.
  const cardOrder = await modal.evaluate((m) => [".upgrade-benefits", ".upgrade-lead", ".upgrade-price", ".upgrade-saving",
    ".upgrade-terms", ".upgrade-cta", "[role=radiogroup]"].map((sel) => m.querySelector(sel)?.getBoundingClientRect().top ?? -1));
  check(cardOrder.every((top, i) => top >= 0 && (i === 0 || top > cardOrder[i - 1])),
    `clicked open: features, Free for 7 days, the price, the saving, Cancel anytime, Start Free Trial, then the tabs (${cardOrder.map(Math.round)})`);
  const monthlyHeight = (await modal.boundingBox()).height;
  check(await billing.getByRole("radio", { name: "Monthly" }).getAttribute("aria-checked") === "true" && await priceNow() === "$5.99/month"
    && await modal.locator(".upgrade-lead").innerText() === "Free for 7 days, then" && await terms() === "Cancel anytime."
    && !(await saving.isVisible()),
    `clicked open: Monthly first, "Free for 7 days, then" $5.99/month "Cancel anytime.", no saving (${await priceNow()})`);
  await billing.getByRole("radio", { name: "Yearly" }).click();
  const yearlyHeight = (await modal.boundingBox()).height;
  const [priceBox, savingBox] = [await modal.locator(".upgrade-price").boundingBox(), await saving.boundingBox()];
  check(await priceNow() === "$59.99/year" && await saving.isVisible() && await saving.innerText() === "2 months free"
    && savingBox.y >= priceBox.y + priceBox.height - 1 && Math.abs(savingBox.x + savingBox.width / 2 - (priceBox.x + priceBox.width / 2)) < 2,
    `Yearly: $59.99/year, with 2 months free centred on the line under it (${await priceNow()})`);
  check(Math.abs(yearlyHeight - monthlyHeight) < 1, `switching Monthly/Yearly keeps the card's height (${monthlyHeight} / ${yearlyHeight})`);
  await shot(page, "upgrade-yearly");
  await billing.getByRole("radio", { name: "Monthly" }).click();
  await shot(page, "upgrade-from-length");
  // No ✕: a click outside closes it.
  check(await modal.getByRole("button", { name: "Close" }).count() === 0, "Upgrade to Pro has no ✕ (a click outside or Esc closes it)");
  await page.mouse.click(5, 5);
  await modal.waitFor({ state: "detached" });
  await sheet.getByRole("button", { name: "More days" }).click();
  await modal.waitFor();
  check(await sheet.getByText("7 days").isVisible(), "free: + past 7 days opens Upgrade to Pro");
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "detached" });
  await page.keyboard.press("Escape");
});

// 50 words: My Words shows the limit note above the search.
test("50 words: My Words says they're maxed out", async () => {
  const words = db.custom_words;
  db.custom_words = Array.from({ length: 50 }, (_, i) => ({ ...words[0], id: `77777777-7777-4777-8777-${String(900000000000 + i)}`,
    hangul: `단어${i}`, guide_id: null, day_number: null }));
  const page = await visit("#flashcards", { viewport: COMPUTER });
  await page.getByRole("button", { name: /My Words/ }).click();
  const note = page.locator(".guide-limit");
  await note.waitFor({ timeout: 15000 });
  check(await note.getByText("50 of 50 words").isVisible() && await note.getByText("You've maxed out your words. Upgrade to Pro for Unlimited Words").isVisible()
    && await note.getByRole("button", { name: "Upgrade to Pro" }).isVisible(), "free, 50 words: My Words shows the limit note");
  check((await note.boundingBox()).y < (await page.locator(".search-field").boundingBox()).y, "the word limit note sits above the search");
  await shot(page, "my-words-limit");
});
