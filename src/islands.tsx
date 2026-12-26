import { StrictMode, type ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { openLanguage } from "./lib/language";
import { isLanguage, taughtTo } from "./lib/languages";

// The parts of a public page that need the app's own code: signing in, deleting an account, and the sample guide. The page has them
// already, as they first look; this puts the working ones in their place.

const ISLANDS: Record<string, () => Promise<ComponentType>> = {
  "sign-in": () => import("./pages/SignIn").then((m) => m.SignIn),
  "delete-account": () => import("./pages/DeleteAccount").then((m) => m.DeleteAccount),
  "sample-guide": () => import("./pages/SampleGuide").then(({ SampleGuide, sampleText }) => sampleText().then((text) => () => <SampleGuide text={text} />)),
};

export async function mount(place: HTMLElement) {
  const { lang } = document.documentElement, language = isLanguage(lang) ? lang : "en", name = place.dataset.island!;
  // Only the sample guide has something in the language it teaches, whatever this browser's last account learned.
  await openLanguage(language, name === "sample-guide" ? taughtTo(language) : "ko");
  const Island = await ISLANDS[name]();
  place.dataset.live = "";
  flushSync(() => createRoot(place).render(<StrictMode><Island /></StrictMode>));
}
