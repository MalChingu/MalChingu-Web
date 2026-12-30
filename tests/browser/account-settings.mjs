// Suites: account
// Also: closed
// Profile → Settings: the languages and the word of the day.
import { LEARNING, SIZES, check, db, visit, shot, test } from "./lib/korimal.mjs";

for (const [label, viewport] of SIZES) {
  test(`Settings on a ${label}`, async () => {
    const page = await visit("#profile", { viewport });
    await page.getByRole("radio", { name: "Settings", exact: true }).click();
    await page.getByText("Connector", { exact: true }).waitFor();
    check(await page.getByText("Add a custom connector there (ChatGPT calls it a custom MCP server), name it Korimal and paste the link.").isVisible(),
      "Profile's Connector says how, for Claude and ChatGPT alike");
    check(await page.getByRole("button", { name: "Create a New Link" }).count() === 0, `${label}: no way to replace an active link`);
    // Word of the Day: no note under it, and Show Word In is a select on a phone ("Romanization" doesn't fit a third of
    // the card) and the segmented control on a wide screen.
    check(await page.getByText("Everyone gets the same built-in word each day.").count() === 0, `${label}: Word of the Day has no note under it`);
    if (label === "phone") {
      const showIn = page.getByLabel("Show Word In");
      check(await showIn.evaluate((el) => el.tagName) === "SELECT" && await page.getByRole("radiogroup", { name: "Show Word In" }).count() === 0,
        "phone: Show Word In is a select");
      await showIn.selectOption("romanization");
      for (let i = 0; i < 30 && db.profiles[0]?.display !== "romanization"; i++) await page.waitForTimeout(100);
      check(db.profiles[0]?.display === "romanization" && await showIn.inputValue() === "romanization", `phone: choosing Romanization saves it (${db.profiles[0]?.display})`);
      await showIn.selectOption("both");
      for (let i = 0; i < 30 && db.profiles[0]?.display !== "both"; i++) await page.waitForTimeout(100);
      // A 320px phone: the label stays on one line, with the select beside it or, if there isn't room, under it.
      await page.setViewportSize({ width: 320, height: 640 });
      await showIn.selectOption("romanization");
      // The chosen text plus the select's padding (its arrow sits in the right padding) fits in the select's width.
      const fits = await showIn.evaluate((el) => {
        const st = getComputedStyle(el);
        const ctx = document.createElement("canvas").getContext("2d");
        ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
        const need = ctx.measureText(el.selectedOptions[0].text).width + parseFloat(st.paddingLeft) + parseFloat(st.paddingRight);
        return el.clientWidth + 0.5 >= need && el.getBoundingClientRect().right <= window.innerWidth
          && el.previousElementSibling.getBoundingClientRect().height < 30;
      });
      check(fits, "phone: on a 320px phone Show Word In stays on one line and the select fits");
      await shot(page.locator(".show-word-in"), "show-word-in-320");
      await showIn.selectOption("both");
      await page.setViewportSize(viewport);
      await shot(page.locator(".show-word-in"), "show-word-in-390");
    } else {
      check(await page.getByRole("radiogroup", { name: "Show Word In" }).getByRole("radio", { name: "Romanization" }).isVisible()
        && await page.getByRole("combobox", { name: "Show Word In" }).count() === 0, "desktop: Show Word In is the segmented control");
    }
    await page.waitForLoadState("networkidle");
    check(db.profiles[0].word_notification === true && db.profiles[0].word_notification_minutes === 540,
      "app-only settings kept intact");
    check(!("settings" in db.profiles[0]), "settings are saved as columns, not a JSON object");
  });
}

test("The languages in Settings", async () => {
  const scheme = "light";
  const page = await visit("#profile", { viewport: { width: 1440, height: 900 } });
  await page.locator(".profile-name").waitFor();
  const selectsOnAbout = await page.locator("select").count();
  await page.getByRole("radio", { name: "Settings", exact: true }).click();
  await page.locator(".language-row").first().waitFor();
  check(selectsOnAbout === 0 && await page.locator("select").count() === 2 && await page.locator(".language-row select").count() === 2,
    `${scheme}: the only selects are the two languages, in Settings`);
  check(await page.getByRole("combobox", { name: "Your Language", exact: true }).inputValue() === "en"
    && await page.getByRole("combobox", { name: "Language to Learn", exact: true }).isDisabled() === !LEARNING[1]
    && await page.locator(".card").first().getByText("Languages", { exact: true }).isVisible(),
    `${scheme}: Settings starts with Languages: Your Language, and Language to Learn${LEARNING[1] ? "" : " locked"}`);
  check(await page.locator(".language-row option[disabled]").count() === 0 && await page.getByRole("button", { name: "Switch", exact: true }).isDisabled(),
    `${scheme}: every language can be picked, and Switch waits until something is`);
});
