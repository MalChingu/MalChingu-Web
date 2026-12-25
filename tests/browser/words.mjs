// Suites: words
// My Words: selecting and deleting.
import { check, db, visit, shot, signedIn, site, test } from "./lib/korimal.mjs";

// My Words: select several words and delete them together.
test("Selecting words and deleting them", async () => {
  const context = await signedIn({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.goto(`${site}#flashcards`);
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByRole("button", { name: "Select Words" }).click();
  check(await page.getByRole("button", { name: "Delete", exact: true }).isDisabled(), "delete is off until a word is selected");
  await page.getByRole("button", { name: "Select All" }).click();
  check(await page.getByRole("heading", { name: "2 Selected" }).isVisible(), "Select All picks every word");
  await page.getByRole("button", { name: "Delete 2 Words" }).click();
  check(await page.getByRole("alertdialog", { name: "Delete 2 Words?" }).isVisible(), "deleting several words asks first");
  await page.getByRole("button", { name: "Cancel" }).click();
  const before = db.custom_words.map((w) => ({ ...w }));
  check(db.custom_words.length === 2, "cancel keeps the words");
  await page.getByRole("checkbox", { name: "Select 역" }).click();   // untick one
  await page.getByRole("button", { name: "Delete 1 Word" }).click();
  await page.getByRole("button", { name: "Delete", exact: true }).click();
  await page.getByRole("heading", { name: "My Words" }).waitFor();
  // The list updates at once; wait for the delete itself to reach the (fake) server.
  for (let i = 0; i < 50 && db.custom_words.length === 2; i++) await page.waitForTimeout(100);
  const gone = before.filter((w) => !db.custom_words.some((k) => k.id === w.id)).map((w) => w.hangul);
  check(gone.length === 1 && gone[0] === "바다", `only the selected word is deleted (${gone})`);
  check(await page.getByText("역").first().isVisible() && await page.getByRole("checkbox").count() === 0,
    "the rest stay, and selecting ends");
  await shot(page, "my-words-after-delete");
});

test("Selecting a word counts it", async () => {
  const scheme = "light";
  const page = await visit("#flashcards", { viewport: { width: 1440, height: 900 } });
  await page.getByRole("button", { name: /My Words/ }).click();
  await page.getByRole("button", { name: "Select Words" }).click();
  await page.getByRole("checkbox", { name: "Select 바다" }).click();
  check(await page.getByRole("heading", { name: "1 Selected" }).isVisible(), `${scheme}: selecting a word counts it`);
  await page.getByRole("button", { name: "Done Selecting" }).click();
});
