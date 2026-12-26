import { StrictMode, type ComponentType } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { openLanguage } from "./lib/language";
import { isLanguage } from "./lib/languages";

// The parts of a public page that need the app's own code: signing in, deleting an account, and the sample guide. The page has them
// already, as they first look; this puts the working ones in their place.

const ISLANDS: Record<string, () => Promise<ComponentType>> = {
  "sign-in": () => import("./pages/SignIn").then((m) => m.SignIn),
  "delete-account": () => import("./pages/DeleteAccount").then((m) => m.DeleteAccount),
  "sample-guide": () => import("./pages/SampleGuide").then(({ SampleGuide, sampleText }) => sampleText().then((text) => () => <SampleGuide text={text} />)),
};

export async function mount(place: HTMLElement) {
  const language = document.documentElement.lang;
  await openLanguage(isLanguage(language) ? language : "en");
  const Island = await ISLANDS[place.dataset.island!]();
  place.dataset.live = "";
  flushSync(() => createRoot(place).render(<StrictMode><Island /></StrictMode>));
}
