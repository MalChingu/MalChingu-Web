// Suites: ui
// The sidebar on a computer.
import { COMPUTER, check, db, server, shot, signedIn, site, test, visit } from "./lib/korimal.mjs";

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
  // (A border is whole pixels of the screen: at 125% its 2.5 are 2, which is 1.6 of the page's.)
  check(["2px", "1.6px"].includes(border) && off < 1, `sidebar: 2px border and the label centred (border ${border}, ${off.toFixed(2)}px off centre)`);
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

/** Where things are, in window pixels: the middle of each, and the edges of the columns. */
const lay = (page) => page.evaluate(() => {
  const box = (q) => { const b = document.querySelector(q)?.getBoundingClientRect(); return b?.width ? b : null; }, z = Number(document.documentElement.style.zoom || 1);
  const middle = (q) => { const b = box(q); return b && Math.round((b.top + b.bottom) / 2 * 2) / 2; }, at = (e) => { const b = e.getBoundingClientRect(); return [Math.round((b.left + b.right) / 2), Math.round((b.top + b.bottom) / 2)]; };
  const icons = [...document.querySelectorAll(".tabs .tab")].filter((e) => e.offsetWidth).map((e) => at(e.querySelector("svg, img"))), main = box(".guide-main"), menu = box(".tabs");
  return { zoom: z, line: { logo: middle(".tabs-name svg, .tabs-name img"), menu: middle(".tabs-brand .round-button"), back: middle(".page-header > .round-button"), title: middle(".page-header h1"),
    actions: middle(".page-actions .round-button") }, icons, menu: menu && Math.round(menu.width / z), page: main && Math.round(main.width / z), content: Math.round(box(".page-content").top / z) };
});
const openGuide = async (page) => {
  await page.goto(`${site}#guides`);
  await page.locator(".guide-card").first().click();
  await page.locator(".day-card").first().waitFor();
};

// The logo and Korimal, the sidebar's ☰, a page's back button, its title and its buttons are all on one line, whether the title takes one line or
// two, and the page starts at the same height.
test("The logo is in line with the page's header", async () => {
  const [guide] = db.study_guides, long = guide.title;
  for (const [width, zoom] of [[1440], [1920], [1280], [1125], [2560, 1.5]]) {
    const starts = new Set();
    for (const title of ["Lessons 15–16: -의, 우리 & -아서/어서", long, `${long}: ${long}`]) {
      guide.title = title;
      const page = await (await signedIn({ viewport: { width, height: 900 }, zoom })).newPage();
      await openGuide(page);
      const { line, content } = await lay(page), all = Object.values(line).filter((y) => y !== null);
      starts.add(content);
      check(all.length === 5 && Math.max(...all) - Math.min(...all) <= 1, `${width} px, “${title.slice(0, 24)}…”: the logo, ☰, back, the title and ⋯ are on one line (${JSON.stringify(line)})`);
      const fits = await page.locator(".page-header h1").evaluate((h1) => h1.scrollWidth <= h1.clientWidth && h1.getBoundingClientRect().bottom <= document.querySelector(".page-content").getBoundingClientRect().top);
      check(fits, `${width} px: the whole title fits its header`);
    }
    check(starts.size === 1, `${width} px: the page starts at the same height, however long the title is (${[...starts]})`);
  }
  guide.title = long;
  const page = await visit("#stats", { viewport: COMPUTER });
  await page.getByRole("heading", { name: "Stats", exact: true }).waitFor();
  const { line } = await lay(page);
  check(Math.abs(line.logo - line.title) <= 1, `a page without a back button: the logo is in line with its title (${JSON.stringify(line)})`);
});

// ☰ shrinks the sidebar to its icons, which stay where they were, and the page gets the room. It stays that way until it's pressed again.
test("The sidebar shrinks to its icons", async () => {
  const context = await signedIn({ viewport: { width: 1440, height: 900 } }), page = await context.newPage();
  await openGuide(page);
  const before = await lay(page), menu = page.locator(".tabs");
  const [mine, backs] = await page.evaluate(() => [".tabs-brand .round-button", ".page-header > .round-button"].map((q) => { const e = document.querySelector(q), s = getComputedStyle(e);
    return [s.width, s.height, s.backgroundColor, s.borderRadius, s.boxShadow, s.color, e.querySelector("svg").getBoundingClientRect().width].join(" "); }));
  check(mine === backs, `☰ looks like the back button (${mine} / ${backs})`);
  await page.getByRole("button", { name: "Minimize Sidebar" }).click();
  const after = await lay(page);
  check(after.menu === 76 && after.page - before.page === before.menu - 76, `the sidebar is 76 px wide instead of ${before.menu}, and the page has the rest (${before.page} → ${after.page} px)`);
  check(after.icons.length === 7 && after.icons.every(([x, y], i) => Math.abs(x - before.icons[i][0]) <= 1 && Math.abs(y - before.icons[i][1]) <= 1), `every icon stays where it was (${JSON.stringify([before.icons, after.icons])})`);
  check(Math.abs(after.line.menu - after.line.back) <= 1, "☰ stays in line with the back button");
  // Each says what it is: to a screen reader, and beside it when it's pointed at.
  const tab = menu.getByRole("button", { name: "Flashcards", exact: true }), name = tab.locator("span").last(), shown = () => name.evaluate((e) => Number(getComputedStyle(e).opacity));
  check(await menu.getByRole("button").evaluateAll((all) => all.filter((b) => b.offsetWidth).every((b) => (b.getAttribute("aria-label") || b.textContent).trim())), "every icon has its name");
  check(await shown() === 0, "names are out of sight");
  await tab.hover();
  await page.waitForTimeout(250);
  const [label, side] = [await name.boundingBox(), await menu.boundingBox()];
  check(await shown() === 1 && label.x >= side.x + side.width - 1, "a name shows beside the sidebar when its icon is pointed at");
  await shot(page, "sidebar-icons");
  // Upgrade to Pro (or the plan's badge) opens beside it, whole.
  await menu.getByRole("button", { name: "Upgrade to Pro" }).hover();
  const list = page.getByRole("dialog", { name: "Upgrade to Pro" });
  await list.waitFor();
  await page.waitForTimeout(400);
  const opened = await list.boundingBox();
  check(opened.x >= side.x + side.width && opened.width > 300 && opened.y >= 0 && opened.y + opened.height <= 900, `Upgrade to Pro opens beside the sidebar (${JSON.stringify(opened)})`);
  await page.mouse.move(720, 450);
  // It's a sidebar still, on every page, after a reload too.
  await tab.click();
  await page.getByRole("heading", { name: "Flashcards", exact: true }).waitFor();
  await page.reload();
  await page.locator(".tabs .tab.on").waitFor();
  check((await lay(page)).menu === 76, "it stays shrunk, on every page and after a reload");
  await page.getByRole("button", { name: "Open Sidebar" }).click();
  check((await lay(page)).menu === before.menu && await name.evaluate((e) => getComputedStyle(e).position) === "static", "☰ opens it again");
  // Zoomed in so far that it opens over the page, it's whole, and ☰ in it closes it.
  await page.evaluate(() => { localStorage.setItem("korimal.menu", "closed"); localStorage.setItem("malchingu.zoom", "2"); });
  await page.reload();
  await page.getByRole("button", { name: "Menu", exact: true }).click();
  await page.waitForTimeout(300);
  check(await menu.getByText("Flashcards", { exact: true }).evaluate((e) => getComputedStyle(e).opacity) === "1" && await menu.getByText("Korimal", { exact: true }).isVisible(), "over the page it's whole");
  await menu.getByRole("button", { name: "Close", exact: true }).click();
  check(await menu.waitFor({ state: "hidden", timeout: 3000 }).then(() => true, () => false), "and its ☰ closes it");
});

test("The Max and Pro badges in the shrunk sidebar", async () => {
  /** The sidebar's border: how wide it is on each side (2 px, which are 2 of the screen's at 125%, so 1.6 of the page's) and its colours, or null without one of its own. */
  const edge = (page) => page.locator(".tabs").evaluate((e) => { const s = getComputedStyle(e, "::before"); return s.content === "none" ? null : [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth, s.backgroundImage].join(" "); });
  for (const plan of ["pro", "max"]) {
    [server.plan, server.subscription] = ["pro", { source: "stripe", status: "active", interval: "month", renews_at: "2027-01-27T12:00:00Z", trial_available: false, max: plan === "max" }];
    const context = await signedIn({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() => localStorage.setItem("korimal.menu", "closed"));
    const page = await context.newPage();
    await page.goto(`${site}#today`);
    const badge = page.locator(".tabs .pro-badge");
    await badge.waitFor();
    const [inner, outer] = [await badge.boundingBox(), await page.locator(".tabs").boundingBox()];
    check(inner.x > outer.x && inner.x + inner.width < outer.x + outer.width && await badge.evaluate((b) => { const [name, box] = [b.querySelector("span"), b].map((e) => e.getBoundingClientRect()); return name.left > box.left && name.right < box.right; }) && (await badge.innerText()).trim().toLowerCase() === plan, `${plan}: its badge fits the shrunk sidebar`);
    // Its border has the badge's colours, all the way around, only while it's shrunk.
    const colours = await badge.evaluate((b) => getComputedStyle(b).backgroundImage);
    check(await edge(page) === `1.6px 1.6px 1.6px 1.6px ${colours}`, `${plan}: the shrunk sidebar's border has the badge's colours (${await edge(page)})`);
    // Max's flows around it, all the time, over the still one: one half goes down and the other up.
    const flow = page.locator(".tabs .plan-flow"), moving = () => page.locator(".tabs").evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.animationName === "flow-around" && a.playState === "running")
      .map((a) => { const { direction, iterations } = a.effect.getTiming(); return `${direction} ${iterations}`; }).sort().join(", "));
    if (plan === "pro") check(await flow.count() === 0 && await moving() === "", "pro: it's still");
    else {
      check(await flow.isVisible() && await moving() === "normal Infinity, reverse Infinity", `max: the border flows (${await moving()})`);
      // The easter egg: a double click on the badge stops the flow where it is, and the next one lets it go on. The sparks don't mind.
      const at = () => flow.locator("i").first().evaluate((e) => getComputedStyle(e, "::before").transform), sparks = () => badge.evaluate((e) => e.getAnimations({ subtree: true }).filter((a) => a.animationName === "spark-rise" && a.playState === "running").length);
      await badge.click();
      check(await moving() !== "", "max: one click doesn't stop it");
      await page.waitForTimeout(600);   // (not the first half of a double click)
      await badge.dblclick();
      await page.waitForTimeout(100);   // it stops with the next frame
      const stopped = await at();
      await page.waitForTimeout(250);
      check(await moving() === "" && await at() === stopped && await flow.isVisible() && await sparks() === 30, "max: a double click on the badge stops the border where it is");
      await badge.dblclick();
      await page.waitForTimeout(250);
      check(await moving() !== "" && await at() !== stopped, "max: and another lets it go on");
      // Two hints of the sparks' red, always opposite each other: where one is on the left, turned around the sidebar's middle, is where the other is
      // on the right. (Seen in a picture, at three moments when they're on its sides.)
      const reddest = async (part) => {
        await page.locator(".tabs").evaluate((e, part) => e.getAnimations({ subtree: true }).filter((a) => a.animationName === "flow-around").forEach((a) => { a.pause(); a.currentTime = part * a.effect.getTiming().duration; }), part);
        const { x, y, width, height } = await page.locator(".tabs").boundingBox(), clip = { x: Math.round(x), y: Math.round(y), width: Math.round(width), height: Math.round(height) };
        const picture = (await page.screenshot({ clip })).toString("base64");
        return page.evaluate(async (picture) => {
          const image = new Image(); image.src = `data:image/png;base64,${picture}`; await image.decode();
          const canvas = Object.assign(document.createElement("canvas"), { width: image.width, height: image.height }), pen = canvas.getContext("2d"); pen.drawImage(image, 0, 0);
          const side = (x) => { const { data } = pen.getImageData(x, 0, 1, image.height), red = (y) => data[y * 4] - data[y * 4 + 2]; let best = 0; for (let y = 1; y < image.height; y++) if (red(y) > red(best)) best = y; return { y: best, red: red(best) }; };
          return { left: side(0), right: side(image.width - 1), height: image.height };
        }, picture);
      };
      const seen = [];
      for (const part of [0.3, 0.55, 0.8]) seen.push(await reddest(part));
      check(seen.every(({ left, right, height }) => left.red > 100 && right.red > 100 && Math.abs(left.y + right.y - height) <= 8), `max: with two hints of the sparks' red, always opposite each other (${seen.map(({ left, right, height }) => `${left.y} and ${right.y} of ${height}`).join("; ")})`);
      check(seen[0].right.y < seen[1].right.y && seen[1].right.y < seen[2].right.y, "max: down on the right, up on the left");
      await page.emulateMedia({ reducedMotion: "reduce" });
      check(!(await flow.isVisible()) && !!(await edge(page)), "max, reduced motion: the still border, as on Pro");
      await page.emulateMedia({ reducedMotion: null });
    }
    await shot(page, `sidebar-icons-${plan}`);
    await page.getByRole("button", { name: "Open Sidebar" }).click();
    check(await edge(page) === null && !(await flow.isVisible()), `${plan}: opened, it has none`);
  }
  [server.plan, server.subscription] = ["free", {}];
  const page = await (await signedIn({ viewport: { width: 1440, height: 900 } })).newPage();
  await page.goto(`${site}#today`);
  await page.getByRole("button", { name: "Minimize Sidebar" }).click();
  await page.locator(".tabs .upgrade-button").waitFor();
  check(await edge(page) === null, "free: the shrunk sidebar has a border like any card's");
});

// Right of a guide's ⋯: its right sidebar (Translate and Days) goes and comes back. Without it, Translate has its round button above Notes, as it
// has when the page is zoomed in, and neither is over the page. Where there's no room for the sidebar, the button isn't there.
test("A guide's right sidebar closes", async () => {
  for (const [width, height] of [[1440, 900], [2200, 1200]]) {
    const page = await (await signedIn({ viewport: { width, height } })).newPage();
    await openGuide(page);
    const hide = page.getByRole("button", { name: "Hide Translate and Days" }), show = page.getByRole("button", { name: "Show Translate and Days" }), side = page.locator(".guide-side");
    const [more, button] = [await page.getByRole("button", { name: "Guide Options" }).boundingBox(), await hide.boundingBox()];
    check(button.x > more.x + more.width && button.y === more.y && button.width === more.width, `${width} px: the button is right of ⋯, and the same size`);
    check(await page.locator(".fab-translate").count() === 0 && await side.locator(".translate-card").isVisible(), `${width} px: Translate is in the sidebar`);
    const before = await lay(page);
    await hide.click();
    await page.locator(".fab-translate").waitFor();
    const after = await lay(page), [main, translate, notes] = [await page.locator(".guide-main").boundingBox(), await page.locator(".fab-translate").boundingBox(), await page.getByRole("button", { name: "Open Notes" }).boundingBox()];
    check(await side.count() === 0 && after.page > before.page + 200, `${width} px: it's gone, and the page has the room (${before.page} → ${after.page} px)`);
    check(translate.x >= main.x + main.width && notes.x >= main.x + main.width && translate.y + translate.height < notes.y && notes.x + notes.width <= width, `${width} px: Translate's button is above Notes, and neither is over the page`);
    check(Math.abs(after.line.actions - before.line.actions) <= 1, "the header stays as it was");
    await shot(page, `guide-side-closed-${width}`);
    // Both open above both buttons.
    for (const [opener, name] of [["Open Translate", "Translate"], ["Open Notes", "Notes"]]) {
      await page.getByRole("button", { name: opener }).click();
      const panel = page.getByRole("dialog", { name, exact: true });
      await panel.waitFor();
      await page.waitForTimeout(250);
      const box = await panel.boundingBox();
      check(box.y + box.height <= translate.y && box.y >= 0, `${width} px: ${name} opens above both buttons`);
      await page.getByRole("button", { name: opener }).click();
      await panel.waitFor({ state: "detached" });
    }
    await page.reload();
    await openGuide(page);
    check(await show.isVisible() && await side.count() === 0, `${width} px: it stays closed after a reload`);
    await show.click();
    await side.waitFor();
    check((await lay(page)).page === before.page && await page.locator(".fab-translate").count() === 0, `${width} px: and it's back as it was`);
    // Less room than both sidebars need: the days are under the page, whatever was chosen, and there's nothing to close.
    await hide.click();
    await page.setViewportSize({ width: 1280, height: 900 });
    await side.waitFor();
    check(await show.count() + await hide.count() === 0 && await page.locator(".fab-translate").isVisible(), "1280 px: no button, and the days are under the page");
    await page.setViewportSize({ width: 390, height: 844 });
    check(await show.count() + await hide.count() === 0 && await page.getByRole("button", { name: "Minimize Sidebar" }).count() === 0, "a phone has neither button");
  }
});
