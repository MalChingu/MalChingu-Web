import { inject } from "@vercel/analytics";
import { applyMenu } from "./lib/sidebars";
import { startZoom } from "./lib/zoom";
import { startPage } from "./site/live";
import "./styles.css";

// Every page of korimal.com is there before this runs (tools/pages.mjs). The first script in its head has said whether it's the app
// for someone who's signed in (`in-app`, site/early.ts), which is loaded only then, or one of the public pages.

const inApp = document.documentElement.classList.contains("in-app");
startZoom();
applyMenu();
// Page views for Vercel Web Analytics (enabled in the Vercel project). No cookies.
inject();

if (inApp) void import("./startApp").then((app) => app.startApp());
else startPage();

// Amplitude counts the exercises answered on the sample guide (pages/SampleGuide.tsx), for the project whose key is VITE_AMPLITUDE_API_KEY
// (.env.local on a computer, an environment variable on Vercel). Nothing else: no cookies, nothing kept in the browser, no pages or clicks, and
// no IP address. The Privacy Policy says so (pages/Legal.tsx): change them together. The page loads its own code first, and works without this.
const amplitudeKey = import.meta.env.VITE_AMPLITUDE_API_KEY;
if (!amplitudeKey) console.error("[amplitude] VITE_AMPLITUDE_API_KEY is not set — no events will be sent");
else void (async () => {
  const { MemoryStorage } = await import("@amplitude/analytics-core"), { init } = await import("@amplitude/analytics-browser/lite");
  await init(amplitudeKey, {
    autocapture: false,
    identityStorage: "none",                      // no cookies: whoever opens a page counts as someone new
    storageProvider: new MemoryStorage(),         // what's still to be sent, which would be in local storage
    remoteConfig: { fetchRemoteConfig: false },   // settings made in Amplitude can't switch more on
    enableDiagnostics: false,
    trackingOptions: { ipAddress: false },
  }).promise;
})().catch((error) => console.error("[amplitude] couldn't start", error));
