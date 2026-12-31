// What Amplitude is told, once main.tsx has started it: the exercises answered on the sample guide (pages/SampleGuide.tsx), and how /start does. No
// cookies, and nothing about who it is. The Privacy Policy says all of it (pages/Legal.tsx): change them together.

/** Tells it of something that happened. `leaving`: the page is about to go, so it's sent at once, in the way that outlives a page. */
export function track(event: string, details: Record<string, unknown>, leaving = false) {
  if (import.meta.env.VITE_AMPLITUDE_API_KEY) void import("@amplitude/analytics-browser/lite").then(({ track: tell, flush, setTransport }) => {
    if (leaving) setTransport("beacon");
    tell(event, details);
    if (leaving) flush();
  }).catch(() => { /* main.tsx says so */ });
}

/** /start: that it's opened, that Start Free or Try Pro is pressed, and which link led there (?utm_source=instagram&utm_campaign=new-year). Only a simple name
 *  counts, so that nobody's address gets through with a link from an email. */
export function countStart() {
  if (!document.querySelector("[data-start]")) return;
  const asked = new URLSearchParams(window.location.search), named = (key: string) => /^[\w.-]{1,60}$/.exec(asked.get(key) ?? "")?.[0];
  const details = { language: document.documentElement.lang, source: named("utm_source"), campaign: named("utm_campaign") };
  track("Landing Page Opened", details);
  document.addEventListener("click", (e) => {
    const button = (e.target as Element).closest(".site-main a.button");
    if (button?.matches(".prominent.when-out")) track("Start Free Pressed", details, true);
    if (button?.matches(".try-pro")) track("Try Pro Pressed", details, true);
  });
}
