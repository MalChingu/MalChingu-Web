import { inject } from "@vercel/analytics";
import { applyZoom } from "./lib/zoom";
import { startPage } from "./site/live";
import "./styles.css";

// Every page of korimal.com is there before this runs (tools/pages.mjs). The first script in its head has said whether it's the app
// for someone who's signed in (`in-app`, site/early.ts), which is loaded only then, or one of the public pages.

applyZoom();
// Page views for Vercel Web Analytics (enabled in the Vercel project). No cookies.
inject();

if (document.documentElement.classList.contains("in-app")) void import("./startApp").then((app) => app.startApp());
else startPage();
