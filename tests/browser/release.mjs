// Suites: release, security
// Only: real
// What goes to korimal.com and the stores: one version number, links that lead somewhere, languages everywhere, and what Apple and
// Google ask for. The iPhone's and Android's files are read from their repositories beside this one.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { COMPUTER, check, signedOut, site, test, visit } from "./lib/korimal.mjs";
import { REPOSITORIES, filesOf, read } from "./lib/repositories.mjs";

const { iPhone, Android } = REPOSITORIES, version = JSON.parse(read("website", "package.json")).version;
const LANGUAGES = [...new Set([...read("website", "src/lib/languages.ts").matchAll(/code: "([\w-]+)", name/g)].map((m) => m[1]))];

test("One version number everywhere", async () => {
  const page = await visit("#profile", { viewport: COMPUTER });
  await page.getByText(/^Version \d/).waitFor();
  check(await page.getByText(`Version ${version}`).count() === 1, `the website says Version ${version}`);
  if (iPhone) {
    const all = [...read("iPhone", "KTalk.xcodeproj/project.xcproj").matchAll(/"MARKETING_VERSION": "([^"]+)"/g)].map((m) => m[1]);
    check(all.length >= 2 && all.every((v) => v === version), `the iPhone app and its widget are ${version} too (${[...new Set(all)].join(", ")})`);
  }
  if (Android) {
    const [, name] = /versionName = "([^"]+)"/.exec(read("Android", "app/build.gradle.kts"));
    check(name === version, `and so is the Android app (${name})`);
  }
});

test("Links lead somewhere", async () => {
  // Every page of korimal.com the apps, the server's texts and the site itself point to.
  const links = new Set();
  for (const name of Object.keys(REPOSITORIES)) for (const f of filesOf(name).filter((f) => /\.(ts|tsx|kt|swift|xml|html|json)$/.test(f) && !/test|Test|fixtures|suite/.test(f))) {
    for (const [, path] of read(name, f).matchAll(/https:\/\/www\.korimal\.com\/([\w.-]+)/g)) links.add(path);
  }
  const context = await signedOut({ viewport: COMPUTER }), page = await context.newPage();
  for (const path of [...links].filter((p) => p !== "mcp")) {
    if (/\.(html|xml|txt|png|svg|ico)$/.test(path)) { check((await fetch(site + path)).ok, `korimal.com/${path} is there`); continue; }
    await page.goto(site + path);
    await page.locator(".legal-card h1").waitFor();
    check(true, `korimal.com/${path} is a page of its own`);
  }
  check(links.has("privacy") && links.has("terms") && links.has("mcp"), `the privacy policy, the terms and the connector are linked (${[...links].join(", ")})`);
  // The files a browser or a store looks for by itself.
  const html = await (await fetch(site)).text();
  for (const [, file] of html.matchAll(/(?:href|content)="(?:https:\/\/www\.korimal\.com)?\/([\w.-]+\.(?:png|ico|svg))"/g)) check((await fetch(site + file)).ok, `${file}, named in index.html, is there`);
  const rules = JSON.parse(read("website", "vercel.json"));
  check(rules.rewrites.some((r) => r.source === "/mcp" && r.destination.endsWith("/functions/v1/mcp")), "korimal.com/mcp goes on to the connector");
  const sent = Object.fromEntries((rules.headers ?? []).filter((h) => h.source === "/(.*)").flatMap((h) => h.headers.map((x) => [x.key.toLowerCase(), x.value])));
  check(sent["x-frame-options"] === "DENY" && sent["x-content-type-options"] === "nosniff" && !!sent["referrer-policy"], "no other site can show Korimal inside a page of its own, to get someone to press Delete Account");
});

test("Each app knows every language", async () => {
  check(LANGUAGES.length >= 6, `the website has ${LANGUAGES.join(", ")}`);
  const texts = LANGUAGES.filter((c) => c !== "en");
  if (iPhone) check(texts.every((c) => existsSync(join(iPhone, `Shared/languages/${c}.json`))), "the iPhone app has all their texts");
  if (Android) check(texts.every((c) => existsSync(join(Android, `app/src/main/resources/languages/${c}.json`)) && existsSync(join(Android, `app/src/main/res/values-${c === "zh-Hans" ? "b+zh+Hans" : c}`))), "and the Android app, its widget included");
});

if (iPhone) test("What the App Store asks for", async () => {
  const project = read("iPhone", "KTalk.xcodeproj/project.xcproj"), privacy = read("iPhone", "KTalk/PrivacyInfo.xcprivacy"), rights = read("iPhone", "KTalk/KTalk.entitlements");
  for (const [key, what] of [["NSMicrophoneUsageDescription", "the microphone"], ["NSSpeechRecognitionUsageDescription", "speech recognition"]]) {
    check(new RegExp(`INFOPLIST_KEY_${key}": "Korimal [^"]{30,}"`).test(project), `it says why it asks for ${what}`);
  }
  // Something the phone asks for that has no reason stops the app when it's used.
  const code = filesOf("iPhone").filter((f) => /^(KTalk|KTalkWidgets|Shared)\/.*\.swift$/.test(f)).map((f) => read("iPhone", f)).join("\n");
  for (const [uses, key] of [[/AVCaptureDevice|UIImagePickerController\.SourceType\.camera/, "NSCameraUsageDescription"], [/CLLocationManager/, "NSLocationWhenInUseUsageDescription"], [/PHPhotoLibrary\.requestAuthorization/, "NSPhotoLibraryUsageDescription"],
    [/CNContactStore/, "NSContactsUsageDescription"], [/ATTrackingManager/, "NSUserTrackingUsageDescription"]]) check(!uses.test(code) || project.includes(key), `nothing is asked for without a reason (${key})`);
  check(/NSPrivacyTracking<\/key>\s*<false\/>/.test(privacy) && (privacy.match(/<key>NSPrivacyCollectedDataType<\/key>/g) ?? []).length >= 5, "its privacy manifest lists what's kept, and no tracking");
  check(rights.includes("com.apple.developer.applesignin"), "Sign in with Apple is offered, as Apple asks of an app with Sign in with Google");
  check(/"INFOPLIST_KEY_ITSAppUsesNonExemptEncryption": "NO"/.test(project), "its encryption is declared");
  const icons = filesOf("iPhone").filter((f) => /AppIcon/i.test(f));
  check(icons.length > 0, `it has its icon (${icons.length} files)`);
  check(/"INFOPLIST_KEY_UIUserInterfaceStyle": "Light"/.test(project), "light only, as the design guide says");
  // App Review: what's bought in the app is bought through the App Store, and can be restored.
  check(/Restore Purchases/.test(code) && /Product\.products\(for/.test(code), "Pro is bought through the App Store, with Restore Purchases");
});

if (Android) test("What Google Play asks for", async () => {
  const gradle = read("Android", "app/build.gradle.kts"), manifest = read("Android", "app/src/main/AndroidManifest.xml");
  const [, target] = /targetSdk = (\d+)/.exec(gradle);
  check(+target >= 36, `it's made for an Android Google still takes new apps for (${target})`);
  // A permission more is a question more in Play's Data safety form, and for people to think about.
  const known = ["INTERNET", "ACCESS_NETWORK_STATE", "RECORD_AUDIO", "POST_NOTIFICATIONS", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_MEDIA_PLAYBACK", "RECEIVE_BOOT_COMPLETED"];
  const asked = [...manifest.matchAll(/uses-permission[^>]*android:name="android\.permission\.(\w+)"/g)].map((m) => m[1]);
  check(asked.every((p) => known.includes(p)), `it asks for nothing new (${asked.filter((p) => !known.includes(p)).join(", ") || `${asked.length} permissions, all known`})`);
  check(/android:allowBackup="false"/.test(manifest) && !/usesCleartextTraffic="true"|android:debuggable="true"/.test(manifest), "someone's data isn't copied to a backup, or sent in the open");
  const exported = [...manifest.matchAll(/android:name="(\.[\w.]+)"[^>]*android:exported="true"/g)].map((m) => m[1]);
  check(exported.every((n) => [".MainActivity", ".widget.WidgetConfigActivity", ".widget.WordWidgetReceiver", ".notifications.BootReceiver"].includes(n)), `other apps can only open what they should (${exported.join(", ")})`);
  const icon = read("Android", "app/src/main/res/mipmap-anydpi/ic_launcher.xml");
  check(["background", "foreground", "monochrome"].every((part) => icon.includes(`<${part}`)), "its icon has all three parts, for themed icons too");
  check(/optimization \{\s*enable = true/.test(gradle), "the version for the store is made small");
});
