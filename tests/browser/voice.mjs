// Suites: voice, today, flashcards
// Speaking and listening: saying the word of the day, spoken flashcard answers, Whisper, and voice summaries.
import { PHONE, check, db, knownWords, visit, server, shot, signedIn, site, test } from "./lib/korimal.mjs";

// Once the guess is done: a microphone on the right of the result line to practice saying the word, as often
// as you like, with ✓ or ✗ beside it. (A stand-in recogniser "hears" window.__say.)
test("Practice saying the word of the day", async () => {
  const page = await visit("#today", { viewport: PHONE });
  await page.addInitScript(() => {
    class FakeRecognition {
      start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
      stop() { this.onend?.(); }
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
  });
  await page.reload();
  const mic = page.locator(".quiz-result .say-practice .mic");
  await mic.waitFor({ timeout: 15000 });
  const word = (await mic.getAttribute("aria-label")).replace("Practice Saying ", "");
  const [line, micBox] = [await page.locator(".quiz-result").boundingBox(), await mic.boundingBox()];
  check(micBox.x + micBox.width > line.x + line.width - 40 && micBox.y < line.y + line.height && micBox.y + micBox.height > line.y,
    "after the guess, a microphone sits on the right of the result line");
  await page.evaluate((w) => { window.__say = w; }, word);
  await mic.click();
  await page.locator(".say-mark.right").waitFor({ timeout: 5000 });
  const mark = await page.locator(".say-mark.right").evaluate((el) => [getComputedStyle(el).backgroundColor, el.querySelector("svg")?.getAttribute("width"), el.querySelector("svg path")?.getAttribute("d")?.startsWith("M12 21a9")]);
  check(mark[0] === "rgba(0, 0, 0, 0)" && mark[1] === "20" && mark[2], `the ✓ after a try is an outlined check in a circle, 20px, no disc (${mark})`);
  await page.evaluate(() => { window.__say = "바나나우유"; });
  await mic.click();
  await page.locator(".say-mark.wrong").waitFor({ timeout: 5000 });
  await page.evaluate((w) => { window.__say = w; }, word);
  await mic.click();
  await page.locator(".say-mark.right").waitFor({ timeout: 5000 });
  check(true, `saying ${word} shows ✓, something else ✗, and it can be tried again and again`);
  await shot(page.locator(".quiz-result"), "say-practice");
});

// Past Form cards by voice: the microphone is told the answer to expect; a recogniser that refuses that ("phrases-not-
// supported", ending at once) listens again without it, and later taps don't send it.
// Listen: the word's own Korean, in the best Korean voice there is, a little slower. Without a Korean voice there's no Listen, as an
// English one would say it wrong.
test("Listen says the word", async () => {
  const voices = [{ lang: "en-US", name: "Samantha", localService: true }, { lang: "ko-KR", name: "Yuna", localService: true }, { lang: "ko-KR", name: "Yuna (Premium)", localService: true }];
  const browserWith = (list) => (page) => page.addInitScript((all) => {
    window.__said = [];
    window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
    Object.defineProperty(window, "speechSynthesis", { value: { getVoices: () => all, cancel() {}, speak: (u) => window.__said.push([u.text, u.voice?.name, u.lang, u.rate < 1]), addEventListener() {}, removeEventListener() {} } });
  }, list);
  const context = await signedIn({ viewport: PHONE });
  await browserWith(voices)(context);
  const page = await context.newPage();
  await page.goto(`${site}#today`);
  const word = (await page.locator(".wotd .headline-hangul").innerText()).trim();
  await page.locator(".wotd").getByRole("button", { name: "Listen" }).first().click();
  const said = await page.evaluate(() => window.__said);
  check(said.length === 1 && said[0].join() === [word, "Yuna (Premium)", "ko-KR", true].join(), `Listen says ${word} in the best Korean voice, slowly (${JSON.stringify(said)})`);
  const other = await signedIn({ viewport: PHONE });
  await browserWith(voices.slice(0, 1))(other);
  const without = await other.newPage();
  await without.goto(`${site}#today`);
  await without.locator(".wotd .headline-hangul").waitFor();
  check(await without.getByRole("button", { name: "Listen" }).count() === 0, "without a Korean voice there's no Listen");
});

test("Past Form cards by voice", async () => {
  const day = db.guide_sessions[0];
  const { vocabulary, grammar_notes: notes } = day;
  Object.assign(day, { vocabulary: ["가다"], grammar_notes: "- 어제 갔어요. (eoje gasseoyo.) — I went yesterday." });
  db.word_progress = knownWords(150);
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  await context.addInitScript(() => {
    window.__starts = [];
    window.SpeechRecognitionPhrase = class { constructor(phrase, boost) { this.phrase = phrase; this.boost = boost; } };
    class FakeRecognition {
      phrases = [];
      start() {
        const refused = this.phrases.length > 0;
        window.__starts.push(refused ? "phrases" : "plain");
        setTimeout(() => {
          if (refused) this.onerror?.({ error: "phrases-not-supported" });
          else this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] });
          this.onend?.();
        }, 50);
      }
      stop() { this.onend?.(); }
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
    // No microphone to record from: the recogniser alone.
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("none", "NotFoundError"); };
  });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.getByRole("button", { name: "Past Form", exact: true }).click();
  const box = page.locator(".flashcard-input");
  await box.waitFor({ timeout: 10000 });
  await page.evaluate(() => { window.__say = "갔어요"; });
  await page.getByRole("button", { name: "Say the Past Form" }).click();
  await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 5000 });
  await box.fill("");
  await page.getByRole("button", { name: "Say the Past Form" }).click();
  await page.waitForFunction(() => window.__starts.length === 3);
  const starts = await page.evaluate(() => window.__starts);
  check(JSON.stringify(starts) === JSON.stringify(["phrases", "plain", "plain"]),
    `a recogniser that refuses expected answers listens again without them, and isn't sent them again (${starts})`);
  await context.close();
  Object.assign(day, { vocabulary, grammar_notes: notes });
});

// Past Form cards and Whisper: the answer is recorded too (a fake microphone: a tone, then quiet) and sent to the
// transcribe function with the answer to expect; its text is checked first, ahead of the browser's guess. When
// Whisper can't be used, the browser's guess is used, and a browser without a recogniser still gets a microphone.
test("Past Form cards and Whisper", async () => {
  const day = db.guide_sessions[0];
  const { vocabulary, grammar_notes: notes } = day;
  Object.assign(day, { vocabulary: ["가다"], grammar_notes: "- 어제 갔어요. (eoje gasseoyo.) — I went yesterday." });
  db.word_progress = knownWords(150);
  const context = await signedIn({ viewport: { width: 1280, height: 860 } });
  await context.addInitScript(() => {
    class FakeRecognition {
      start() { setTimeout(() => { this.onresult?.({ results: [[{ transcript: window.__say ?? "" }]] }); this.onend?.(); }, 50); }
      stop() { this.onend?.(); }
    }
    window.SpeechRecognition = FakeRecognition;
    window.webkitSpeechRecognition = FakeRecognition;
    navigator.mediaDevices.getUserMedia = async () => {
      const audio = new AudioContext();
      const tone = audio.createOscillator();
      const level = audio.createGain();
      level.gain.value = 0.5;
      const out = audio.createMediaStreamDestination();
      tone.connect(level).connect(out);
      tone.start();
      setTimeout(() => { level.gain.value = 0; }, 700);
      return out.stream;
    };
  });
  let sent = null;
  let whisperSays = ["갔어요"];
  await context.route("https://nxlsnpzfbazwlccxtwpt.supabase.co/functions/v1/transcribe", async (route) => {
    sent = route.request().postDataJSON();
    if (whisperSays === null) return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "unavailable" }) });
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ said: whisperSays }) });
  });
  const page = await context.newPage();
  await page.goto(`${site}#guides`);
  await page.getByRole("button", { name: /Travel Basics/ }).click();
  await page.getByRole("button", { name: "Past Form", exact: true }).click();
  const box = page.locator(".flashcard-input");
  await box.waitFor({ timeout: 10000 });
  // The browser hears 가요 (wrong); Whisper hears 갔어요, which goes in the box.
  await page.evaluate(() => { window.__say = "가요"; });
  await page.getByRole("button", { name: "Say the Past Form" }).click();
  await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 15000 });
  check(sent && sent.audio.length > 100 && /^audio\//.test(sent.mime) && sent.expected.includes("갔어요"),
    `Past Form: the recording goes to Whisper with the answer to expect, and its text is used first (${sent && sent.mime}, ${sent && JSON.stringify(sent.expected)})`);
  whisperSays = null;
  await box.fill("");
  await page.evaluate(() => { window.__say = "갔어요"; });
  await page.getByRole("button", { name: "Say the Past Form" }).click();
  await page.waitForFunction(() => document.querySelector(".flashcard-input")?.value === "갔어요", null, { timeout: 15000 });
  check(true, "Past Form: when Whisper can't be used, the browser's own guess is used");
  {
    // A browser without a speech recogniser (Firefox): Past Form cards still get a microphone, through Whisper.
    const plain = await signedIn({ viewport: { width: 1280, height: 860 } });
    await plain.addInitScript(() => { delete window.SpeechRecognition; delete window.webkitSpeechRecognition; });
    const p2 = await plain.newPage();
    await p2.goto(`${site}#guides`);
    await p2.getByRole("button", { name: /Travel Basics/ }).click();
    await p2.getByRole("button", { name: "Past Form", exact: true }).click();
    await p2.locator(".flashcard-input").waitFor({ timeout: 10000 });
    check(await p2.getByRole("button", { name: "Say the Past Form" }).isVisible(), "without a speech recogniser, Past Form cards still have a microphone (Whisper)");
    await plain.close();
  }
  Object.assign(day, { vocabulary, grammar_notes: notes });
});

// Voice summaries are off for now (lib/features.ts): a day with a summary shows neither the player nor the locked
// Listen button, on Pro or on free, and nothing asks the voice-summary function for audio.
test("Voice summaries are off for now", async () => {
  const day = db.guide_sessions[0];
  day.voice_summary = "Today we learn 안녕하세요, which means hello. Say it out loud: hello. [pause] 안녕하세요.";
  const calls = server.voiceCalls.length;
  for (const plan of ["pro", "free"]) {
    server.plan = plan;
    const context = await signedIn({ viewport: { width: 1280, height: 860 } });
    const page = await context.newPage();
    await page.goto(`${site}#guides`);
    await page.getByRole("button", { name: /Travel Basics/ }).click();
    await page.locator(".day-card").first().waitFor({ timeout: 10000 });
    await page.waitForTimeout(300);
    check(await page.locator(".voice-summary, .voice-locked").count() === 0,
      `voice summaries are off: a ${plan} account's guide day with a summary shows no player and no Listen button`);
    await context.close();
  }
  check(server.voiceCalls.length === calls, "voice summaries are off: nothing asks the voice-summary function for audio");
  server.plan = "free";
  delete day.voice_summary;
});
