// Which screens look different from the merged version: `npm run suite ui compare`, or `... compare web` for one platform.
// `node tests/compare.mjs web 5a71f27` compares with that version instead.
//
// Photographs every screen of this version and of the merged one (origin's main branch, built in a folder of its own) with the
// same made-up account, on the same day, and compares the pictures. What's different is in screenshots/compare, side by side,
// with index.html to look through them. It finds changes nobody meant to make; whether one is right is for a person to say.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { build } from "vite";

const { chromium } = createRequire(import.meta.url)("playwright");

const ROOT = fileURLToPath(new URL("..", import.meta.url)), OUT = join(ROOT, "screenshots/compare"), TEMP = join(tmpdir(), "korimal-compare");
const ANDROID = process.env.KORIMAL_ANDROID || resolve(ROOT, "../malchingu-android");
const asked = process.argv.slice(2), platforms = ["web", "android"].filter((p) => asked.includes(p) || !["web", "android"].some((q) => asked.includes(q)));
const AGAINST = asked.find((a) => !["web", "android"].includes(a)) ?? "origin/main";
const say = (text) => console.log(text);

const run = (command, args, options) => new Promise((done) => {
  let out = "";
  const child = spawn(command, args, options);
  child.stdout.on("data", (d) => { out += d; }); child.stderr.on("data", (d) => { out += d; });
  child.on("close", (code) => done({ code, out }));
  child.on("error", (error) => done({ code: -1, out: error.message }));
});
/** The merged version's files, in a folder of their own: the repository itself stays as it is. */
function merged(repository, folder) {
  spawnSync("git", ["fetch", "--quiet", "origin", "main"], { cwd: repository });
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(folder, { recursive: true });
  const files = spawnSync("git", ["archive", AGAINST], { cwd: repository, maxBuffer: 1e9 });
  if (files.status !== 0) throw new Error(`no merged version of ${repository} here: ${files.stderr}`);
  spawnSync("tar", ["-x", "-C", folder], { input: files.stdout, maxBuffer: 1e9 });
  return spawnSync("git", ["log", "-1", "--format=%h %s", AGAINST], { cwd: repository, encoding: "utf8" }).stdout.trim();
}

/** The website: the same walk through every screen, over each version's build. A screen that's new, or gone, shows up as such. */
async function web(before, after) {
  const old = join(TEMP, "web"), version = merged(ROOT, old);
  say(`  Website: against ${version}…`);
  symlinkSync(join(ROOT, "node_modules"), join(old, "node_modules"));
  await build({ root: old, logLevel: "error", build: { outDir: join(old, "dist"), emptyOutDir: true, chunkSizeWarningLimit: 5000 } });
  const files = ["languages-en.mjs", "ui-screens-touch.mjs", "ui-screens-computer.mjs"].map((f) => `tests/browser/${f}`);
  for (const [folder, more] of [[after, {}], [before, { KORIMAL_BUILD: join(old, "dist") }]]) {
    // On the merged version a check may fail (that's what changed); its pictures are what's wanted.
    await run(process.execPath, ["--test", "--test-concurrency=2", ...files], { cwd: ROOT, env: { ...process.env, SHOTS: "1", KORIMAL_SHOTS: folder, ...more } });
  }
}

/** Android: each version's own tests take the pictures, in English and on the smallest phone. */
async function android(before, after) {
  const old = join(TEMP, "android"), version = merged(ANDROID, old);
  say(`  Android: against ${version}…`);
  const settings = join(ANDROID, "local.properties");
  if (existsSync(settings)) cpSync(settings, join(old, "local.properties"));
  for (const [dir, folder] of [[ANDROID, after], [old, before]]) {
    const pictures = join(dir, "app/build/outputs/roborazzi/languages");
    rmSync(pictures, { recursive: true, force: true });
    const { out } = await run(join(dir, "gradlew"), ["testDebugUnitTest", "-Proborazzi.test.record=true", "--rerun", "--tests", "*LanguageShotsEnglishTest", "--continue", "--console=plain"],
      { cwd: dir, env: { ...process.env } });
    if (!existsSync(pictures)) throw new Error(`Android's pictures couldn't be taken:\n${out.split("\n").slice(-12).join("\n")}`);
    mkdirSync(folder, { recursive: true });
    for (const name of readdirSync(pictures).filter((n) => n.endsWith(".png"))) cpSync(join(pictures, name), join(folder, name));
  }
}

/** Pictures by what they show: "en-s24-m07-A guide" is "en-s24-m A guide", whatever number it has. */
function named(folder) {
  const all = new Map();
  for (const file of existsSync(folder) ? readdirSync(folder).sort() : []) {
    const name = file.replace(/\.png$/, "").replace(/^(.*-)([a-z]?)\d+-/, "$1$2 ");
    let key = name;
    for (let n = 2; all.has(key); n++) key = `${name} ${n}`;
    all.set(key, join(folder, file));
  }
  return all;
}

/** In a page: how much of two pictures differs (0 to 1), and both beside each other with the differences in pink. It counts
 *  blocks of 10 × 10 pixels that changed for a good part: a few specks at a letter's edge are how one page differs from itself. */
async function different([before, after]) {
  const load = async (data) => createImageBitmap(await (await fetch(data)).blob());
  const [a, b] = await Promise.all([load(before), load(after)]);
  const w = Math.max(a.width, b.width), h = Math.max(a.height, b.height);
  const pixels = (image) => { const c = new OffscreenCanvas(w, h), g = c.getContext("2d", { willReadFrequently: true }); g.fillStyle = "#fff"; g.fillRect(0, 0, w, h); g.drawImage(image, 0, 0); return g.getImageData(0, 0, w, h); };
  const x = pixels(a), y = pixels(b), marks = new ImageData(w, h);
  const blocks = new Uint16Array(Math.ceil(w / 10) * Math.ceil(h / 10)), across = Math.ceil(w / 10);
  const apart = (p, i, q, k) => Math.max(Math.abs(p[i] - q[k]), Math.abs(p[i + 1] - q[k + 1]), Math.abs(p[i + 2] - q[k + 2]));
  // Letters can land a pixel further from run to run: what's there again right beside it hasn't changed.
  const beside = (p, i, q) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = i + (dy * w + dx) * 4; if (k >= 0 && k < q.length && apart(p, i, q, k) <= 40) return true; }
    return false;
  };
  for (let i = 0; i < x.data.length; i += 4) {
    const off = apart(x.data, i, y.data, i) > 20 && !(beside(x.data, i, y.data) && beside(y.data, i, x.data));
    if (off) { const n = i / 4; blocks[Math.floor(Math.floor(n / w) / 10) * across + Math.floor((n % w) / 10)]++; }
    for (let k = 0; k < 3; k++) marks.data[i + k] = off ? [230, 0, 120][k] : 255 - (255 - y.data[i + k]) * 0.25;
    marks.data[i + 3] = 255;
  }
  const c = new OffscreenCanvas(w * 3 + 40, h), g = c.getContext("2d");
  g.fillStyle = "#777"; g.fillRect(0, 0, c.width, h);
  g.putImageData(x, 0, 0); g.putImageData(y, w + 20, 0); g.putImageData(marks, w * 2 + 40, 0);
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: "image/png" })).arrayBuffer());
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return { share: blocks.filter((n) => n >= 30).length / blocks.length, picture: btoa(text) };
}

const began = Date.now();
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const again = !!process.env.KORIMAL_AGAIN;   // compares the last run's pictures once more (for work on this file)
if (!again) rmSync(TEMP, { recursive: true, force: true });
say("\nWhat looks different from the merged version\n");
const rows = [], browser = await chromium.launch();
for (const platform of platforms) {
  if (platform === "android" && !existsSync(ANDROID)) { say("  Android: its folder isn't beside the website's."); continue; }
  const [before, after] = ["before", "after"].map((n) => join(TEMP, `${platform}-${n}`));
  if (!again) try { await (platform === "web" ? web : android)(before, after); } catch (error) { say(`  ${platform}: ${error.message}`); continue; }
  const [old, now] = [named(before), named(after)], both = [...now.keys()].filter((k) => old.has(k));
  const data = (path) => `data:image/png;base64,${readFileSync(path).toString("base64")}`;
  const waiting = [...both];
  await Promise.all(Array.from({ length: 3 }, async () => {
    const page = await browser.newPage();
    for (let key = waiting.shift(); key; key = waiting.shift()) {
      const { share, picture } = await page.evaluate(different, [data(old.get(key)), data(now.get(key))]);
      if (!share) continue;
      const file = `${platform}-${key.replace(/[^\w.-]+/g, "-")}.png`;
      writeFileSync(join(OUT, file), Buffer.from(picture, "base64"));
      rows.push({ platform, key, share, file });
    }
    await page.close();
  }));
  const only = (a, b) => [...a.keys()].filter((k) => !b.has(k));
  say(`  ${both.length} screens compared, ${rows.filter((r) => r.platform === platform).length} look different${only(now, old).length ? `, ${only(now, old).length} only in this version` : ""}${only(old, now).length ? `, ${only(old, now).length} only in the merged one` : ""}.`);
}
await browser.close();
rows.sort((a, b) => b.share - a.share);
const percent = (share) => `${(share * 100).toFixed(share < 0.01 ? 2 : 1)}%`;
writeFileSync(join(OUT, "index.html"), `<!doctype html><meta charset="utf-8"><title>What looks different</title>
<style>body{font:15px system-ui;margin:24px;background:#f4f3fb;color:#15132b}img{max-width:100%;border-radius:8px}h2{font-size:17px;margin:32px 0 8px}</style>
<h1>What looks different from the merged version</h1><p>Left: merged. Middle: this version. Right: the differences, in pink.</p>
${rows.map((r) => `<h2>${r.platform}: ${r.key} (${percent(r.share)})</h2><img loading="lazy" src="${encodeURI(r.file)}">`).join("\n") || "<p>Nothing.</p>"}\n`);
for (const r of rows.slice(0, 25)) say(`    ${percent(r.share).padStart(6)}  ${r.platform}: ${r.key}`);
if (rows.length > 25) say(`    … and ${rows.length - 25} more`);
say(`\n  ${rows.length ? "Side by side in screenshots/compare/index.html." : "Nothing looks different."} ${Math.round((Date.now() - began) / 1000)} s.\n`);
if (!process.env.KORIMAL_KEEP) rmSync(TEMP, { recursive: true, force: true });
