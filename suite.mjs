#!/usr/bin/env node
// The Korimal test suite: runs the tests by topic, account, platform or language. The same file is in all three repositories
// (website, iPhone and Android; the server's code is in the iPhone one), and it finds the other two when they're in the same
// folder. TESTING.md says how to use it and how to add to it.
//
//   npm run suite                    the suites          (outside the website's folder: node suite.mjs)
//   npm run suite flashcards pro     two suites, on every platform
//   npm run suite ui android         one platform
//   npm run suite languages it       the site and the apps in one language
//   npm run suite learning es        learning one language
//   npm run suite changed            only what the latest change touches
//   npm run suite all                everything
//
// A test file says which suites it's in, in a line like "// Suites: flashcards, pro" near its top. suites.json says what each
// suite is, and which files of the app it covers.
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, createWriteStream, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { availableParallelism, homedir, loadavg, platform as system, tmpdir } from "node:os";
import { basename, dirname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const LIST = JSON.parse(readFileSync(join(HERE, "suites.json"), "utf8"));
const SUITES = LIST.suites;
const MAC = system() === "darwin";
const PLATFORMS = { web: "Website", server: "Server", android: "Android", iphone: "iPhone" };
const ALSO = { website: "web", site: "web", backend: "server", database: "server", ios: "iphone", ipad: "iphone", english: "en", italian: "it",
  spanish: "es", chinese: "zh-Hans", zh: "zh-Hans", "zh-hans": "zh-Hans", japanese: "ja", korean: "ko", language: "languages", account: "account",
  design: "ui", mcp: "connector", payments: "billing", notifications: "widget", "flash-cards": "flashcards", guide: "guides", word: "words", note: "notes" };
const LANGUAGES = ["en", "it", "es", "zh-Hans", "ja", "ko"];

// ---------------------------------------------------------------- the three repositories

const isWeb = (dir) => existsSync(join(dir, "src/core/words.json")), isApple = (dir) => existsSync(join(dir, "KTalk/KTalkApp.swift")),
  isAndroid = (dir) => existsSync(join(dir, "app/build.gradle.kts")) && existsSync(join(dir, "settings.gradle.kts"));
/** Where each one is: this one, one beside it, or where KORIMAL_WEB, KORIMAL_IPHONE and KORIMAL_ANDROID say. */
const REPOS = (() => {
  const beside = readdirSync(dirname(HERE), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => join(dirname(HERE), d.name));
  const find = (name, is) => [process.env[`KORIMAL_${name}`], HERE, ...beside].find((dir) => dir && is(dir));
  const apple = find("IPHONE", isApple);
  return { web: find("WEB", isWeb), iphone: apple, android: find("ANDROID", isAndroid), server: apple };
})();
const git = (dir, ...args) => spawnSync("git", ["-c", "core.quotePath=false", ...args], { cwd: dir, encoding: "utf8", maxBuffer: 1e8 }).stdout ?? "";

/** The repository's own files: tracked ones, and new ones git doesn't ignore. */
const filesOf = (dir) => [...new Set(git(dir, "ls-files", "--cached", "--others", "--exclude-standard").split("\n"))].filter((f) => f && existsSync(join(dir, f))).sort();

/** Whether a path matches "src/pages/{Today,Stats}.tsx", "ui/today/**" and the like. Android's are also written from its code's
 *  or its resources' folder, to keep them short. */
const ANDROID_CODE = "app/src/main/java/com/rezpoint/malchingu/", ANDROID_MAIN = "app/src/main/";
const patterns = new Map();
function matches(pattern, path, platform) {
  if (!patterns.has(pattern)) {
    const source = pattern.replace(/[.+^$()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\0").replace(/\*/g, "[^/]*").replace(/\0/g, ".*")
      .replace(/\{([^}]*)\}/g, (_, list) => `(?:${list.split(",").join("|")})`);
    patterns.set(pattern, new RegExp(`^${source}$`));
  }
  const paths = platform === "android" ? [path, ...[ANDROID_CODE, ANDROID_MAIN].filter((b) => path.startsWith(b)).map((b) => path.slice(b.length))] : [path];
  return paths.some((p) => patterns.get(pattern).test(p));
}
const matchesAny = (list, path, platform) => (list ?? []).some((pattern) => matches(pattern, path, platform));
const onServer = (path) => path.startsWith("supabase/");

// ---------------------------------------------------------------- the tests

const TESTS = {
  web: [/^src\/.*\.test\.tsx?$/, /^tests\/browser\/[^/]+\.mjs$/, /^tests\/live\/[^/]+\.mjs$/],
  server: [/^supabase\/.*_test\.ts$/],
  android: [/^app\/src\/test\/.*\.kt$/],
  iphone: [/^KTalkTests\/.*\.swift$/, /^KTalkUITests\/.*\.swift$/],
};
/** Where tests keep what they share. */
const HELPERS = [/^src\/.*__tests__\//, /^tests\/(?!faults)/, /^supabase\/tests\/(?!faults)/, /^supabase\/functions\/\w+\/fixtures\//, /^app\/src\/test\/(?!faults)/, /^KTalk(UI)?Tests\/(?!faults)/];
/** The test classes in a Kotlin file (not an abstract one, which others build on). */
const kotlinClasses = (code) => [...code.matchAll(/^(?:@\w+(?:\(.*?\))? )*class (\w+)/gm)].map((m) => m[1]);
const isTest = { android: (code) => /@Test\b|\) : EveryScreen\(|Test : EveryScreen\(/.test(code) && kotlinClasses(code).length > 0, iphone: (code) => /@Test\b|func test\w+\(/.test(code) };

/** Every test file: { platform, path, suites, code }. A file without its line, or with a suite nobody knows, is a problem. */
function allTests(problems = []) {
  return Object.entries(TESTS).flatMap(([platform, kinds]) => {
    const dir = REPOS[platform];
    if (!dir) return [];
    return filesOf(dir).filter((path) => kinds.some((kind) => kind.test(path))).flatMap((path) => {
      const code = readFileSync(join(dir, path), "utf8");
      if (isTest[platform] && !isTest[platform](code)) return [];   // helpers and sample data
      const line = /^\s*(?:\/\/|\*)\s*Suites:\s*(.+)$/m.exec(code.slice(0, 1500))?.[1];
      const suites = (line ?? "").split(",").map((s) => s.trim()).filter(Boolean);
      const unknown = suites.filter((s) => !SUITES[s]);
      if (!suites.length) problems.push(`${PLATFORMS[platform]}: ${path} doesn't say which suites it's in. Add a line like "// Suites: flashcards" at its top.`);
      if (unknown.length) problems.push(`${PLATFORMS[platform]}: ${path} is in a suite that doesn't exist: ${unknown.join(", ")}.`);
      return [{ platform, path, suites, code }];
    });
  });
}

/** Files of the app that no suite covers. */
function uncovered() {
  return Object.keys(PLATFORMS).flatMap((platform) => {
    const dir = REPOS[platform];
    if (!dir) return [];
    const lists = [LIST.everything[platform], LIST.nothing[platform], ...Object.values(SUITES).map((s) => s.covers[platform])];
    return filesOf(dir).filter((path) => (platform === "server") === onServer(path) || platform === "web" || platform === "android")
      .filter((path) => !TESTS[platform].some((kind) => kind.test(path)) && !lists.some((list) => matchesAny(list, path, platform)))
      .map((path) => `${PLATFORMS[platform]}: no suite covers ${path}. Add it to suites.json.`);
  });
}

/** Each platform's faults for `prove`: what to break on purpose, and the suite that should notice. */
const faultsOf = (platform) => {
  const path = REPOS[platform] && join(REPOS[platform], { web: "tests", server: "supabase/tests", iphone: "KTalkTests", android: "app/src/test" }[platform], "faults.json");
  return path && existsSync(path) ? JSON.parse(readFileSync(path, "utf8")).faults : [];
};
const canBreak = (text, fault) => text.split(fault.from).length === 2;
/** Faults whose code has changed since, so they can't be put in any more. */
const staleFaults = () => Object.keys(PLATFORMS).flatMap((platform) => faultsOf(platform)
  .filter((f) => { const file = join(REPOS[platform], f.file); return !existsSync(file) || !canBreak(readFileSync(file, "utf8"), f); })
  .map((f) => `${PLATFORMS[platform]}: faults.json, "${f.what}": ${f.file} no longer has the code it breaks. Bring its "from" and "to" up to date.`));

const kebab = (name) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
/** Files that have to be the same in all three repositories (rules, words, texts, the design guide, this suite), and what's
 *  known to be missing on one platform. */
function sharedFiles() {
  const rows = [];
  for (const { web, iphone, android } of LIST.shared) {
    if (!web?.includes("*")) { rows.push([web, iphone, android]); continue; }
    const [folder, end] = [dirname(web), basename(web).slice(1)];
    for (const name of readdirSync(join(REPOS.web, folder)).filter((n) => n.endsWith(end))) {
      // A whole folder: its files have the same names everywhere.
      if (!end) { rows.push([`${folder}/${name}`, iphone.replace("*", name), android.replace("*", name)]); continue; }
      const short = name.slice(0, -end.length);
      if (end === ".json" && short.includes(".")) continue;
      rows.push([`${folder}/${name}`, iphone.replace("*", kebab(short)), android.replace("*", kebab(short))]);
    }
  }
  const problems = [], gaps = [];
  const content = (dir, path) => {
    const text = readFileSync(join(dir, path), "utf8");
    if (!path.endsWith(".json") || path.endsWith("suites.json")) return text;
    const { _about, ...rest } = JSON.parse(text);
    return JSON.stringify(Array.isArray(JSON.parse(text)) ? JSON.parse(text) : rest);
  };
  for (const [web, iphone, android] of rows) {
    // What only the two apps have (the app icons): Android's is compared with the iPhone's.
    const [from, first, whose] = web ? [REPOS.web, web, "the website's"] : [REPOS.iphone, iphone, "the iPhone app's"];
    for (const [platform, path] of web ? [["iphone", iphone], ["android", android]] : [["android", android]]) {
      if (!from || !REPOS[platform] || !path) continue;
      const there = existsSync(join(REPOS[platform], path));
      if (there && content(from, first) === content(REPOS[platform], path)) continue;
      const gap = web && LIST.gaps.find((g) => g.platform === platform && matches(g.shared, web));
      if (gap) gaps.push(`${PLATFORMS[platform]}: ${gap.missing}`);
      else problems.push(there ? `${path} on ${PLATFORMS[platform]} isn't the same as ${whose} ${first}. Copy the newer one over.`
        : `${PLATFORMS[platform]} has no copy of ${whose} ${first} (${path}).`);
    }
  }
  return { count: rows.length, problems, gaps: [...new Set(gaps)] };
}

// ---------------------------------------------------------------- running things

const LOGS = join(tmpdir(), "korimal-suite", createHash("sha256").update(HERE).digest("hex").slice(0, 8));
const CPUS = Number(process.env.KORIMAL_CPUS) || availableParallelism();
const children = new Set();
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => { children.forEach((c) => c.kill()); process.exit(130); });

/** Runs a program with its output in a log: { code, out, log, seconds }. */
function run(name, command, args, { cwd, env = {}, minutes = 10, ...rest } = {}) {
  return new Promise((done) => {
    const log = join(LOGS, `${name.replace(/[^\w.-]+/g, "-")}.log`), file = createWriteStream(log), began = Date.now();
    let out = "";
    const child = spawn(command, args, { cwd, env: { ...process.env, ...env }, ...rest });
    children.add(child);
    const timer = setTimeout(() => { out += `\nStopped: it took longer than ${minutes} minutes.`; child.kill("SIGKILL"); }, minutes * 60_000);
    const hear = (data) => { out += data; file.write(data); };
    child.stdout?.on("data", hear); child.stderr?.on("data", hear);
    const end = (code) => { clearTimeout(timer); children.delete(child); file.end(() => done({ code, out, log, seconds: (Date.now() - began) / 1000 })); };
    child.on("error", (error) => { out += error.message; end(-1); });
    child.on("close", (code) => end(code ?? -1));
  });
}

/** Runs jobs several at a time: a job's weight says how much of the computer it takes (1 is a processor). Long ones first, by how
 *  long they took last time. */
async function pool(jobs, capacity = CPUS) {
  const note = join(LOGS, "times.json"), times = existsSync(note) ? JSON.parse(readFileSync(note, "utf8")) : {};
  const waiting = [...jobs].sort((a, b) => (times[b.name] ?? 30) - (times[a.name] ?? 30));
  let free = capacity;
  await new Promise((done) => {
    const next = () => {
      if (!waiting.length && free === capacity) return done();
      for (let i = 0; i < waiting.length; i++) {
        const weight = Math.min(waiting[i].weight ?? 1, capacity);
        if (weight > free) continue;
        const [job] = waiting.splice(i--, 1);
        free -= weight;
        const began = Date.now();
        job.start().finally(() => { times[job.name] = Math.round((Date.now() - began) / 1000); free += weight; next(); });
      }
    };
    next();
  });
  writeFileSync(note, JSON.stringify(times));
}

const unescape = (s) => s.replace(/&#(x?)([\da-f]+);/gi, (_, x, n) => String.fromCodePoint(parseInt(n, x ? 16 : 10)))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
/** The tests in a JUnit report, which is what Gradle, Deno and Swift write: { file, test, ok, skipped, message }. */
function readJUnit(xml) {
  return [...xml.matchAll(/<testcase\b([^>]*?)(\/>|>([\s\S]*?)<\/testcase>)/g)].map(([, attributes, , inside = ""]) => {
    const get = (name) => unescape(new RegExp(`\\b${name}="([^"]*)"`).exec(attributes)?.[1] ?? "");
    const bad = /<(?:failure|error)\b([^>]*?)(?:\/>|>([\s\S]*?)<\/(?:failure|error)>)/.exec(inside);
    const message = bad && unescape((/\bmessage="([^"]*)"/.exec(bad[1])?.[1] || bad[2] || "failed"));
    return { file: get("classname").split(".").pop(), test: get("name"), ok: !bad, skipped: /<skipped\b/.test(inside), message };
  });
}

const which = (name) => spawnSync(MAC || system() === "linux" ? "which" : "where", [name], { encoding: "utf8" }).stdout?.trim().split("\n")[0] || null;
const firstThatExists = (...paths) => paths.find((p) => p && existsSync(p)) ?? null;
/** Tools the suite brings itself (Deno, a Postgres), once per computer, outside the repositories. */
const TOOLS = join(process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache"), "korimal-suite");

// ---------------------------------------------------------------- the website

/** Whether a browser test is about one of the languages asked for (languages-it.mjs, learning-es.mjs), or about none. */
const isAsked = (path, languages) => { const [, its] = /(?:languages|learning)-([\w-]+)\.mjs$/.exec(path) ?? []; return !languages.length || !its || languages.includes(its); };

async function runWeb(tests, { all, suites, languages }) {
  const dir = REPOS.web, results = [], cannot = [];
  if (!existsSync(join(dir, "node_modules"))) return { results, cannot: ["the website's packages aren't installed: run `npm install` in its folder"] };
  const units = tests.filter((t) => t.path.startsWith("src/")), browser = tests.filter((t) => /^tests\/(browser|live)\//.test(t.path));
  const jobs = [];
  const bin = (name) => join(dir, "node_modules/.bin", name);
  if (units.length) {
    jobs.push({ name: "web-units", weight: 2, start: async () => {
      const report = join(LOGS, "web-units.json");
      rmSync(report, { force: true });
      const { out } = await run("web-units", bin("vitest"), ["run", "--reporter=json", `--outputFile=${report}`, ...units.map((t) => t.path)], { cwd: dir, env: { KORIMAL_LANGUAGES: languages.join(",") } });
      if (!existsSync(report)) return results.push({ file: "vitest", test: "the unit tests", ok: false, message: out.trim().split("\n").slice(-12).join("\n") });
      for (const file of JSON.parse(readFileSync(report, "utf8")).testResults) {
        const name = relative(dir, file.name).split(sep).join("/");
        if (!file.assertionResults.length && file.status === "failed") results.push({ file: name, test: "starting", ok: false, message: file.message });
        for (const a of file.assertionResults) results.push({ file: name, test: a.fullName, ok: a.status !== "failed", skipped: ["pending", "skipped", "todo"].includes(a.status), message: a.failureMessages?.[0]?.split("\n    at ")[0] });
      }
    } });
    // The site's types; and in the browser tests, which have none, names that don't exist or aren't used.
    for (const [name, project, only] of [["the site's code has no type errors", "."], ["the browser tests use no unknown names", "tests/browser", /TS(2304|2552|6133|6192|6198):/]]) {
      jobs.push({ name: `web-types-${basename(project) || "site"}`, start: async () => {
        const { code, out } = await run(`web-types-${project === "." ? "site" : "tests"}`, bin("tsc"), ["--noEmit", "--incremental", "false", "-p", project], { cwd: dir });
        const wrong = out.split("\n").filter((l) => /error TS/.test(l) && (!only || only.test(l)));
        results.push({ file: "types", test: name, ok: !wrong.length && (only || code === 0), message: wrong.slice(0, 8).join("\n") || out.trim().slice(0, 800) });
      } });
    }
  }
  if (browser.length) {
    // The copy with only Korean to learn and no Max, for the tests that know both ways ("// Also: closed").
    const versions = browser.flatMap((t) => [[t, "real"], ...((all || suites.includes("max")) && /^\/\/ Also: closed$/m.test(t.code) ? [[t, "closed"]] : [])])
      .filter(([t]) => isAsked(t.path, languages));
    const built = await run("web-build", process.execPath, ["tests/browser/lib/site.mjs", ...new Set(versions.map(([, v]) => v))], { cwd: dir });
    if (built.code) return { results: [{ file: "build", test: "the site builds", ok: false, message: built.out.trim().split("\n").slice(-12).join("\n") }], cannot };
    // The dates suite runs some tests again on days that go wrong more easily: "// Days: 2028-02-29T10:00, Europe/Rome 2027-03-28T01:50".
    if (all || suites.includes("dates")) for (const t of browser) {
      for (const day of /^\/\/ Days: (.+)$/m.exec(t.code)?.[1].split(", ") ?? []) versions.push([t, "real", day]);
    }
    // The site against the real rules (tests/browser/lib/real.mjs) needs what the server's tests need.
    const real = browser.some((t) => t.code.includes("./lib/real.mjs")) && REPOS.server ? { DENO: await deno(), DENO_DIR: denoCache(), KORIMAL_TOOLS: TOOLS, KORIMAL_IPHONE: REPOS.server } : {};
    for (const [test, version, day] of versions) {
      const name = `web-${basename(test.path, ".mjs")}${version === "closed" ? "-closed" : ""}${day ? `-${day.replace(/\W+/g, "-")}` : ""}`;
      const [, place, moment] = /^(?:(\w+\/\w+) )?(\S+)$/.exec(day ?? "") ?? [];
      // The languages open several windows at the same time. What measures time has the computer to itself.
      jobs.push({ name, weight: /^\/\/ Alone$/m.test(test.code) ? CPUS : /\/(languages|learning|ui-screens)-/.test(test.path) ? CPUS / 3 : 1, start: async () => {
        const notes = join(LOGS, `${name}.jsonl`), began = Date.now();
        rmSync(notes, { force: true });
        const { code, out, log } = await run(name, process.execPath, [test.path], { cwd: dir, env: { KORIMAL_RESULTS: notes, KORIMAL_SITE: version, NODE_NO_WARNINGS: "1",
          ...real, ...(moment ? { KORIMAL_TODAY: moment } : {}), ...(place ? { TZ: place } : {}) } });
        const seen = existsSync(notes) ? readFileSync(notes, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];
        for (const c of seen) results.push({ file: basename(test.path, ".mjs") + (version === "closed" ? " (closed)" : day ? ` (${day})` : ""), test: `${c.test}: ${c.check}`, ok: c.ok });
        if (code && !seen.some((c) => !c.ok)) results.push({ file: basename(test.path), test: "running", ok: false, message: `${out.trim().split("\n").slice(-12).join("\n")}\n(${log}, ${Math.round((Date.now() - began) / 1000)} s)` });
      } });
    }
  }
  await pool(jobs);
  return { results, cannot };
}

// ---------------------------------------------------------------- the server (in the iPhone repository)

const denoCache = () => process.env.DENO_DIR ?? join(TOOLS, "deno-cache");
/** Deno, which the server's functions run in: this computer's, or one the suite keeps for itself. */
async function deno() {
  const own = join(TOOLS, "deno/node_modules/deno/deno");
  const found = firstThatExists(process.env.DENO, which("deno"), own);
  if (found) return found;
  mkdirSync(join(TOOLS, "deno"), { recursive: true });
  await run("get-deno", "npm", ["install", "--prefix", join(TOOLS, "deno"), "--no-save", "--no-audit", "--no-fund", "deno@2.9.10"], { cwd: TOOLS });
  return firstThatExists(own);
}

async function runServer(tests) {
  const dir = REPOS.server, results = [];
  const program = await deno();
  if (!program) return { results, cannot: ["Deno, which runs the server's functions, couldn't be downloaded"] };
  const reports = join(LOGS, "server");
  rmSync(reports, { recursive: true, force: true });
  mkdirSync(reports, { recursive: true });
  const env = { DENO_DIR: denoCache(), DENO_NO_UPDATE_CHECK: "1", KORIMAL_TOOLS: TOOLS, NO_COLOR: "1" };
  const [{ code, out, log }, types] = await Promise.all([
    run("server", program, ["run", "-A", "--config", "supabase/tests/deno.json", "supabase/tests/run.ts", `--reports=${reports}`, ...tests.map((t) => t.path)], { cwd: dir, env }),
    run("server-types", program, ["check", "--config", "supabase/tests/deno.json", ...readdirSync(join(dir, "supabase/functions")).filter((f) => !f.startsWith("_")).map((f) => `supabase/functions/${f}/index.ts`)], { cwd: dir, env })]);
  results.push({ file: "types", test: "the functions have no type errors", ok: types.code === 0, message: types.out.split("\n").filter((l) => /ERROR|at file/.test(l)).slice(0, 8).join("\n") });
  for (const file of readdirSync(reports)) results.push(...readJUnit(readFileSync(join(reports, file), "utf8")).map((r) => ({ ...r, file: basename(file, "_test.xml") })));
  // A file that couldn't even start has no report of its own.
  for (const [, file, why] of out.matchAll(/^Uncaught error from (\S+) FAILED[\s\S]*?^error: (.+)$/gm)) results.push({ file: basename(file, "_test.ts"), test: "starting", ok: false, message: why });
  if (code && !results.some((r) => !r.ok)) results.push({ file: "deno", test: "running the server's tests", ok: false, message: `${out.trim().split("\n").slice(-15).join("\n")}\n(${log})` });
  const cannot = [...new Set([...out.matchAll(/^CANNOT RUN: (.+)$/gm)].map((m) => m[1]))];
  return { results, cannot };
}

// ---------------------------------------------------------------- Android

async function runAndroid(tests, { all, suites, languages }) {
  const dir = REPOS.android, results = [];
  const properties = existsSync(join(dir, "local.properties")) ? /^sdk\.dir=(.+)$/m.exec(readFileSync(join(dir, "local.properties"), "utf8"))?.[1] : null;
  const sdk = firstThatExists(process.env.ANDROID_HOME, process.env.ANDROID_SDK_ROOT, properties, join(homedir(), "Library/Android/sdk"), join(homedir(), "Android/Sdk"), join(homedir(), "android-sdk"));
  if (!sdk) return { results, cannot: ["Android: this computer has no Android SDK (Android Studio brings one, or set ANDROID_HOME)"] };
  const java = firstThatExists(process.env.JAVA_HOME, "/Applications/Android Studio.app/Contents/jbr/Contents/Home", "/usr/lib/jvm/java-25-openjdk-amd64", "/usr/lib/jvm/java-21-openjdk-amd64");
  const names = tests.flatMap((t) => kotlinClasses(t.code).filter((n) => /Test$/.test(n)).map((n) => `${/^package ([\w.]+)/m.exec(t.code)[1]}.${n}`));
  const reports = join(dir, "app/build/test-results/testDebugUnitTest");
  rmSync(reports, { recursive: true, force: true });
  const lint = all || ["ui", "release"].some((s) => suites.includes(s));
  const args = ["testDebugUnitTest", ...(all ? [] : names.flatMap((n) => ["--tests", n])), "--continue", "--console=plain", ...(lint ? ["lintDebug"] : [])];
  const { code, out, log } = await run("android", join(dir, "gradlew"), args, { cwd: dir, minutes: 20,
    env: { ANDROID_HOME: sdk, ...(java ? { JAVA_HOME: java } : {}), KORIMAL_LANGUAGES: languages.join(",") } });
  if (existsSync(reports)) for (const file of readdirSync(reports).filter((f) => f.endsWith(".xml"))) results.push(...readJUnit(readFileSync(join(reports, file), "utf8")));
  const found = join(dir, "app/build/reports/lint-results-debug.xml");
  if (lint && existsSync(found)) {
    const errors = [...readFileSync(found, "utf8").matchAll(/<issue\s+id="([^"]+)"\s+severity="(?:Error|Fatal)"\s+message="([^"]+)"/g)].map(([, id, message]) => `${id}: ${unescape(message)}`);
    results.push({ file: "lint", test: "Android's own checks find no mistakes", ok: !errors.length, message: errors.slice(0, 8).join("\n") });
  }
  if (code && !results.some((r) => !r.ok)) {
    const why = out.split("\n").filter((l) => /^e: |What went wrong|^> |error:|Could not/.test(l)).slice(0, 10).join("\n");
    results.push({ file: "gradle", test: "building the Android app and its tests", ok: false, message: `${why || out.trim().split("\n").slice(-12).join("\n")}\n(${log})` });
  }
  return { results, cannot: [] };
}

// ---------------------------------------------------------------- iPhone and iPad

async function runApple(tests, { all, languages }) {
  const dir = REPOS.iphone;
  const units = tests.filter((t) => t.path.startsWith("KTalkTests/")), screens = tests.filter((t) => t.path.startsWith("KTalkUITests/"));
  if (MAC && which("xcodebuild")) return runXcode(dir, units, screens, languages);
  const results = [], cannot = [];
  // Everything but the views builds without a Mac.
  const only = screens.length ? ["iPhone: its screens need a Mac with Xcode"] : [];
  const folder = readdirSync(homedir()).filter((n) => /^swift-\d/.test(n)).sort().pop();
  const swift = firstThatExists(which("swift"), folder && join(homedir(), folder, "usr/bin/swift"));
  if (!swift) return { results, cannot: [...only, "iPhone: this computer has no Swift, so not even its rules could be tested"] };
  cpSync(join(dir, "Tools/CommandLine.Package.swift"), join(dir, "Package.swift"));
  // A file that's an iPhone's from its first line on can't be built here.
  const here = units.filter((t) => !/^#if (canImport\(UIKit\)|os\(iOS\))/.test(t.code.replace(/^(\s*\/\/.*\n|\s*\n)+/, "")));
  const left = units.filter((t) => !here.includes(t));
  if (left.length) only.push(`iPhone: ${left.map((t) => basename(t.path)).join(", ")} ${left.length === 1 ? "needs" : "need"} a Mac with Xcode`);
  if (!here.length) return { results, cannot: only };
  const report = join(LOGS, "swift.xml"), seen = report.replace(/\.xml$/, "-swift-testing.xml");
  rmSync(seen, { force: true });
  const filter = all ? [] : ["--filter", `KTalkTests\\.(${suitesOf(here).join("|")})/`];
  const { code, out, log } = await run("iphone", swift, ["test", "--xunit-output", report, ...filter], { cwd: dir, minutes: 20, env: { PATH: `${dirname(swift)}:${process.env.PATH}` } });
  if (existsSync(seen)) results.push(...readJUnit(readFileSync(seen, "utf8")));
  for (const [, name, message] of out.matchAll(/✘ Test "?(.+?)"? recorded an issue at [^\n]*?: (.+)/g)) {
    const r = results.find((x) => !x.ok && (x.test === name || x.test === `${name}()` || x.test.startsWith(name.replace(/\(\)$/, ""))));
    if (r) r.message = message;
  }
  if (code && !results.some((r) => !r.ok)) results.push({ file: "swift", test: "building the iPhone app's code and tests", ok: false,
    message: `${out.split("\n").filter((l) => /error:/.test(l)).slice(0, 8).join("\n") || out.trim().split("\n").slice(-10).join("\n")}\n(${log})` });
  return { results, cannot: [...cannot, ...only] };
}
/** The names of the Swift suites in these files. */
const suitesOf = (tests) => [...new Set(tests.flatMap((t) => [...t.code.matchAll(/^(?:@\w+(?:\([^\n]*?\))? )*(?:final )?(?:struct|class|actor) (\w+)/gm)].map((m) => m[1])))];

/** Simulators of the suite's own, so yours stay as they are: made for this run, and gone after it. */
const OWN_SIMULATOR = "Korimal suite";
function simulators() {
  const asked = (...what) => JSON.parse(spawnSync("xcrun", ["simctl", "list", ...what, "--json"], { encoding: "utf8", maxBuffer: 1e8 }).stdout || "{}");
  const remove = () => Object.values(asked("devices").devices ?? {}).flat().filter((d) => d.name.startsWith(OWN_SIMULATOR))
    .forEach((d) => { spawnSync("xcrun", ["simctl", "shutdown", d.udid]); spawnSync("xcrun", ["simctl", "delete", d.udid]); });
  remove();   // left behind by a run that was stopped
  const runtime = (asked("runtimes").runtimes ?? []).filter((r) => r.isAvailable && /iOS/.test(r.name)).sort((a, b) => a.version.localeCompare(b.version, "en", { numeric: true })).pop();
  const types = runtime?.supportedDeviceTypes ?? [];
  const make = (name, ...kinds) => {
    const type = kinds.map((kind) => types.filter((t) => kind.test(t.name)).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).pop()).find(Boolean);
    if (!type) return null;
    const udid = spawnSync("xcrun", ["simctl", "create", `${OWN_SIMULATOR} ${name}`, type.identifier, runtime.identifier], { encoding: "utf8" }).stdout.trim();
    return udid && { name, udid, model: type.name };
  };
  /** Starts one and waits until it's done setting itself up: a new one keeps the whole Mac busy at first, and tests would run out of time. */
  const start = async ({ udid }) => {
    spawnSync("xcrun", ["simctl", "bootstatus", udid, "-b"]);
    for (let waited = 0; loadavg()[0] > CPUS * 1.5 && waited < 180; waited += 5) await new Promise((done) => setTimeout(done, 5000));
  };
  const stop = ({ udid }) => { spawnSync("xcrun", ["simctl", "shutdown", udid]); spawnSync("xcrun", ["simctl", "delete", udid]); };
  return { make, start, stop, remove };
}

async function runXcode(dir, units, screens, languages) {
  const results = [], cannot = [], own = simulators();
  try {
    const phone = own.make("iPhone", /^iPhone \d+$/, /^iPhone/);
    if (!phone) return { results, cannot: ["iPhone: Xcode has no iPhone simulator"] };
    const where = join(LOGS, "DerivedData"), project = ["-project", "KTalk.xcodeproj", "-scheme", "KTalk", "-derivedDataPath", where];
    const built = await run("iphone-build", "xcodebuild", ["build-for-testing", ...project, "-destination", `platform=iOS Simulator,id=${phone.udid}`], { cwd: dir, minutes: 30 });
    if (built.code) return { results: [{ file: "xcodebuild", test: "building the iPhone app and its tests", ok: false,
      message: `${built.out.split("\n").filter((l) => /error:/.test(l)).slice(0, 8).join("\n")}\n(${built.log})` }], cannot };
    // The app's own tests and each feature on a normal iPhone; every screen ("// Devices: all") on a small one and an iPad too.
    const everywhere = screens.filter((t) => /^\/\/ Devices: all$/m.test(t.code));
    const small = everywhere.length ? own.make("small iPhone", /^iPhone SE \(3rd/, /^iPhone \d+ mini$/, /^iPhone \d+e$/) : null, pad = everywhere.length ? own.make("iPad", /^iPad mini \(/, /^iPad (Air|Pro) 11-inch/, /^iPad/) : null;
    for (const [device, name] of [[small, "small iPhone"], [pad, "iPad"]]) if (everywhere.length && !device) cannot.push(`iPhone: Xcode has no simulator for a ${name}`);
    // One after another: two simulators at once are too much for a Mac with 8 cores.
    for (const [device, tests] of [[phone, [...units, ...screens]], [small, everywhere], [pad, everywhere]]) {
      if (!device || !tests.length) continue;
      await own.start(device);
      const bundle = join(LOGS, `iphone-${device.name.replace(/\W/g, "-")}.xcresult`);
      rmSync(bundle, { recursive: true, force: true });
      const only = tests.flatMap((t) => suitesOf([t]).map((s) => `-only-testing:${t.path.split("/")[0]}/${s}`));
      const { code, out, log } = await run(basename(bundle, ".xcresult"), "xcodebuild", ["test-without-building", ...project, "-destination", `platform=iOS Simulator,id=${device.udid}`, "-parallel-testing-enabled", "NO", "-resultBundlePath", bundle, ...only],
        { cwd: dir, minutes: 120, env: { TEST_RUNNER_KORIMAL_LANGUAGES: languages.join(",") } });
      const report = JSON.parse(spawnSync("xcrun", ["xcresulttool", "get", "test-results", "tests", "--path", bundle], { encoding: "utf8", maxBuffer: 1e8 }).stdout || "{}"), mine = [];
      const visit = (node, suite) => {
        if (node.nodeType === "Test Case") {
          const messages = []; const collect = (n) => { if (n.nodeType === "Failure Message") messages.push(n.name); (n.children ?? []).forEach(collect); }; collect(node);
          return mine.push({ file: `${suite}${tests === everywhere || everywhere.some((t) => suitesOf([t]).includes(suite)) ? ` (${device.model})` : ""}`, test: node.name, ok: node.result !== "Failed", skipped: node.result === "Skipped", message: messages.join("\n") });
        }
        (node.children ?? []).forEach((child) => visit(child, node.nodeType === "Test Suite" ? node.name : suite));
      };
      (report.testNodes ?? []).forEach((node) => visit(node, ""));
      if (code && !mine.some((r) => !r.ok)) mine.push({ file: "xcodebuild", test: `running on ${device.model}`, ok: false, message: `${out.trim().split("\n").slice(-10).join("\n")}\n(${log})` });
      results.push(...mine);
      own.stop(device);
    }
  } finally { own.remove(); }
  return { results, cannot };
}

const RUNNERS = { web: runWeb, server: runServer, android: runAndroid, iphone: runApple };

// ---------------------------------------------------------------- what to run

/** The files that changed since the branch left the main one, with what isn't committed; on the main one, since the commit before. */
function changedFiles(dir) {
  const main = ["origin/main", "origin/master", "main", "master"].find((b) => git(dir, "rev-parse", "--verify", "-q", b).trim());
  const base = main && git(dir, "merge-base", "HEAD", main).trim(), head = git(dir, "rev-parse", "HEAD").trim();
  const open = git(dir, "status", "--porcelain").trim();
  const from = base && base !== head ? base : open ? "HEAD" : "HEAD~1";
  const list = [...git(dir, "diff", "--name-only", from).split("\n"), ...git(dir, "ls-files", "--others", "--exclude-standard").split("\n")];
  return [...new Set(list.filter(Boolean))];
}

/** What a change touches: suites per platform, whole platforms, and test files that changed themselves. */
function touched(tests) {
  const why = [], chosen = new Set(), dirs = { web: REPOS.web, android: REPOS.android, iphone: REPOS.iphone };
  // The languages whose own texts changed; with anything else in the languages suite or the learning one, all of them.
  const spoken = new Set(), inLanguages = (suites) => suites.includes("languages") || suites.includes("learning");
  let all = false;
  for (const [repo, dir] of Object.entries(dirs)) {
    if (!dir) continue;
    for (const path of changedFiles(dir)) {
      const platform = repo === "iphone" && onServer(path) ? "server" : repo;
      const own = tests.find((t) => t.platform === platform && t.path === path);
      if (own) { chosen.add(own); all ||= inLanguages(own.suites); why.push([platform, path, "itself"]); continue; }
      // A test's own files (shared cases, sample data, helpers): the tests that name them, or all of them.
      const named = HELPERS.some((folder) => folder.test(path)) && tests.filter((t) => t.platform === platform && !t.suites.includes("live") && t.code.includes(basename(path).replace(/\.\w+$/, "")));
      if (named?.length) { named.forEach((t) => { chosen.add(t); all ||= inLanguages(t.suites); }); why.push([platform, path, plural(named.length, "test file")]); continue; }
      const everything = matchesAny(LIST.everything[platform], path, platform) || (named && /\.(mjs|ts|swift|kt|json|sql)$/.test(path));
      const suites = Object.keys(SUITES).filter((s) => matchesAny(SUITES[s].covers[platform], path, platform) && s !== "live");
      const isShared = suites.includes("languages") && /(?:languages|texts|sample)\/([\w-]+?)(\.words|\.app)?\.json$/.exec(path)?.[1];
      if (isShared && !everything) spoken.add(isShared); else if (everything || inLanguages(suites)) all = true;
      if (everything || suites.length) why.push([platform, path, everything ? "everything there" : suites.join(", ") + (isShared ? ` (${isShared})` : "")]);
      tests.filter((t) => t.platform === platform && !t.suites.includes("live") && (everything || t.suites.some((s) => suites.includes(s)))).forEach((t) => chosen.add(t));
      // A suite whose tests are all somewhere else (what goes to the stores is checked beside the website).
      const elsewhere = suites.filter((s) => !tests.some((t) => t.platform === platform && t.suites.includes(s)));
      tests.filter((t) => t.suites.some((s) => elsewhere.includes(s))).forEach((t) => chosen.add(t));
      // The server's rules are what the site and the apps rely on, but they're tested where they live.
    }
  }
  return { tests: [...chosen], why, languages: all ? [] : [...spoken] };
}

// ---------------------------------------------------------------- talking

const paint = process.stdout.isTTY && !process.env.NO_COLOR ? { bold: (s) => `\x1b[1m${s}\x1b[0m`, red: (s) => `\x1b[31m${s}\x1b[0m`, green: (s) => `\x1b[32m${s}\x1b[0m`, dim: (s) => `\x1b[2m${s}\x1b[0m` }
  : { bold: String, red: String, green: String, dim: String };
const say = (text = "") => console.log(text);
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en")} ${n === 1 ? one : many}`;
const time = (seconds) => (seconds < 60 ? `${Math.round(seconds)} s` : `${Math.floor(seconds / 60)} min ${Math.round(seconds % 60)} s`);

/** The suites, and how many test files each has on each platform. */
function list(tests) {
  say(paint.bold("\nThe Korimal test suite\n"));
  say("  npm run suite flashcards         one suite, on every platform");
  say("  npm run suite free android       on one platform: web, iphone, android or server");
  say("  npm run suite languages it       the site and the apps in one language: en, it, es, zh-Hans, ja or ko");
  say("  npm run suite learning es        learning one language");
  say("  npm run suite ui compare         which screens look different from the merged version");
  say("  npm run suite changed            only what the latest change touches (changed list: only says what that is)");
  say("  npm run suite all                everything");
  say("  npm run suite prove              breaks Korimal on purpose, to see that the suites notice\n");
  const count = (suite, platform) => tests.filter((t) => t.platform === platform && t.suites.includes(suite)).length;
  const columns = Object.keys(PLATFORMS);
  say(`  ${"".padEnd(12)}${columns.map((p) => PLATFORMS[p].padStart(9)).join("")}   test files`);
  let group = "";
  for (const [name, { group: its, about, platforms = columns }] of Object.entries(SUITES)) {
    if (its !== group) say(`\n  ${paint.bold(group = its)}`);
    const cells = columns.map((p) => (!REPOS[p] ? "?" : !platforms.includes(p) ? "·" : count(name, p) || "none").toString().padStart(9)).join("");
    say(`  ${name.padEnd(12)}${cells}   ${paint.dim(about.length > 108 ? `${about.slice(0, 105)}…` : about)}`);
  }
  const missing = Object.keys(PLATFORMS).filter((p) => !REPOS[p]);
  if (missing.length) say(`\n  ? Not found beside this folder: ${missing.map((p) => PLATFORMS[p]).join(", ")}. Set KORIMAL_${missing[0].toUpperCase()} to its folder.`);
  say("");
}

function report(rows, cannot, gaps, seconds) {
  say("");
  const bad = rows.flatMap(({ platform, results }) => results.filter((r) => !r.ok).map((r) => ({ platform, ...r })));
  for (const { platform, results, seconds: took } of rows) {
    const failed = results.filter((r) => !r.ok).length, skipped = results.filter((r) => r.skipped).length;
    const says = failed ? paint.red(`${failed} failed`) : results.length ? paint.green("all right") : "nothing to run";
    say(`  ${PLATFORMS[platform] ?? platform}`.padEnd(14) + plural(results.length - skipped, platform === "web" ? "check" : "test").padStart(13) + `   ${says}`.padEnd(process.stdout.isTTY ? 28 : 18) + time(took).padStart(12) + (skipped ? paint.dim(`   ${skipped} skipped`) : ""));
  }
  if (bad.length) {
    say(paint.bold(paint.red(`\n  ${plural(bad.length, "thing")} wrong:\n`)));
    for (const r of bad.slice(0, 30)) {
      say(`  ${paint.red("✘")} ${PLATFORMS[r.platform] ?? r.platform} · ${r.file} · ${r.test}`.slice(0, 600));
      if (r.message) say(r.message.trim().split("\n").slice(0, 14).map((l) => `      ${l.slice(0, 400)}`).join("\n"));
    }
    if (bad.length > 30) say(`  … and ${bad.length - 30} more`);
  }
  if (cannot.length) say(`\n  Couldn't run here:\n${cannot.map((c) => `    ${c}`).join("\n")}`);
  if (gaps.length) say(`\n  Missing on one platform:\n${gaps.map((g) => `    ${g}`).join("\n")}`);
  say(`\n  ${bad.length ? paint.red("Not all right.") : paint.green("All right.")} ${time(seconds)}. The logs are in ${LOGS}\n`);
  return bad.length;
}

// ---------------------------------------------------------------- proving that the suites notice

/** Breaks a copy of Korimal in one way at a time (faults.json in each repository) and runs the suite that should notice. The
 *  website and the server take turns in several copies at the same time. */
async function prove(platforms, wanted) {
  const rows = [];
  for (const platform of platforms) {
    const dir = REPOS[platform], faults = faultsOf(platform).filter((f) => !wanted.length || wanted.includes(f.suite));
    if (!faults.length) continue;
    const results = [], began = Date.now(), { bring, copies: most = 1 } = LIST.prove[platform], copies = Math.min(most, faults.length, Math.max(1, CPUS >> 1));
    say(`  ${PLATFORMS[platform]}: ${plural(faults.length, "fault")}…`);
    const waiting = [...faults];
    // A test that always fails would notice everything, so first: is it all right as it is? (Copies wait for the first one.)
    let ready, whole = new Promise((done) => { ready = done; });
    await Promise.all(Array.from({ length: copies }, async (_, n) => {
      // A copy of the files, with what's already built and installed, so it starts quickly.
      const copy = join(tmpdir(), "korimal-suite", `prove-${platform}-${n + 1}`);
      rmSync(copy, { recursive: true, force: true });
      mkdirSync(copy, { recursive: true });
      git(copy, "init", "-q");   // the suite finds its files with git
      for (const file of filesOf(dir)) { mkdirSync(dirname(join(copy, file)), { recursive: true }); cpSync(join(dir, file), join(copy, file)); }
      for (const extra of bring) if (existsSync(join(dir, extra))) cpSync(join(dir, extra), join(copy, extra), { recursive: true, verbatimSymlinks: true });
      // The copy's own runner, with logs of its own, and the real other repositories beside it.
      const beside = { KORIMAL_WEB: REPOS.web ?? "", KORIMAL_IPHONE: REPOS.iphone ?? "", KORIMAL_ANDROID: REPOS.android ?? "", [`KORIMAL_${platform === "server" ? "IPHONE" : platform.toUpperCase()}`]: copy };
      const suite = (name, words, cpus) => run(name, process.execPath, [join(copy, "suite.mjs"), ...words, platform], { cwd: copy, minutes: 30, env: { ...beside, KORIMAL_PROVING: "1", KORIMAL_CPUS: String(cpus), NO_COLOR: "1" } });
      if (n === 0) {
        const { code, out } = await suite(`prove-${platform}-unbroken`, [[...new Set(faults.map((f) => f.suite))].join(",")], CPUS);
        if (code) { waiting.length = 0; results.push({ file: "unbroken", test: "the suites are all right before anything is broken", ok: false, message: out.split("\n").filter((l) => l.includes("✘")).slice(0, 6).join("\n") || out.trim().slice(-600) }); }
        ready();
      }
      await whole;
      for (let fault; (fault = waiting.shift());) {
        const file = join(copy, fault.file), before = readFileSync(file, "utf8");
        if (!canBreak(before, fault)) { results.push({ file: fault.suite, test: fault.what, ok: false, message: `${fault.file} no longer has this once, so it can't be broken: ${fault.from}` }); continue; }
        writeFileSync(file, before.replace(fault.from, () => fault.to));
        const { code, out } = await suite(`prove-${platform}-${fault.suite}`, [fault.suite, ...(fault.words ?? [])], Math.max(1, Math.floor(CPUS / copies)));
        const noticed = code === 1 && !/· (vitest|gradle|swift|deno|build|types) · /.test(fault.compiles === false ? "" : out);
        const by = out.split("\n").filter((l) => l.includes("✘")).slice(0, 2).map((l) => l.trim()).join("\n");
        results.push({ file: fault.suite, test: fault.what, ok: noticed, message: noticed ? undefined : code === 0 ? (/nothing to run|Nothing to run/.test(out) ? "No test ran." : "Nothing noticed it.") : `It stopped for another reason:\n${out.trim().split("\n").slice(-14).join("\n")}` });
        say(`    ${noticed ? paint.green("noticed") : paint.red("NOT noticed")}  ${fault.suite.padEnd(11)} ${fault.what}${noticed ? paint.dim(`\n                           by ${by.split("\n")[0].slice(2, 170)}`) : ""}`);
        writeFileSync(file, before);
      }
      rmSync(copy, { recursive: true, force: true });
    }));
    rows.push({ platform, results, seconds: (Date.now() - began) / 1000 });
  }
  return rows;
}

// ---------------------------------------------------------------- the command

async function main(words) {
  mkdirSync(LOGS, { recursive: true });
  const problems = [], tests = allTests(problems);
  const asked = words.flatMap((w) => w.split(",")).filter(Boolean).map((w) => ALSO[w.toLowerCase()] ?? (LANGUAGES.includes(w) || SUITES[w] ? w : w.toLowerCase()));
  if (!asked.length || asked.join() === "list") {
    list(tests);
    const wrong = [...problems, ...uncovered()];
    wrong.slice(0, 12).forEach((p) => say(`  ✘ ${p}`));
    if (wrong.length > 12) say(`  … and ${wrong.length - 12} more`);
    return 0;
  }

  const suites = asked.filter((w) => SUITES[w]), platforms = asked.filter((w) => PLATFORMS[w]), languages = asked.filter((w) => LANGUAGES.includes(w));
  const known = new Set([...suites, ...platforms, ...languages, "all", "changed", "prove", "compare", "list"]);
  const unknown = asked.filter((w) => !known.has(w));
  if (unknown.length) {
    say(`\n  There's no suite, platform or language called ${unknown.map((w) => `"${w}"`).join(" or ")}. \`npm run suite\` lists them.\n`);
    return 2;
  }
  if (languages.length && !suites.length) suites.push("languages");
  const everywhere = platforms.length ? platforms : Object.keys(PLATFORMS), began = Date.now();

  if (asked.includes("prove")) {
    say(paint.bold("\nBreaking Korimal on purpose, in a copy, to see whether the suites notice\n"));
    return report(await prove(everywhere, suites), [], [], (Date.now() - began) / 1000) ? 1 : 0;
  }
  if (asked.includes("compare")) return compare(everywhere);

  const all = asked.includes("all");
  let chosen = tests.filter((t) => all ? !t.suites.includes("live") : t.suites.some((s) => suites.includes(s)));
  let title = all ? "everything" : [...suites, ...languages].join(", ");
  if (asked.includes("changed")) {
    const { tests: these, why, languages: spoken } = touched(tests);
    if (!languages.length) languages.push(...spoken);
    chosen = [...new Set([...these, ...(suites.length ? chosen : [])])];
    title = "what changed";
    say("");
    why.slice(0, 40).forEach(([platform, path, reason]) => say(`  ${PLATFORMS[platform].padEnd(8)} ${path}  →  ${reason}`));
    if (why.length > 40) say(`  … and ${why.length - 40} more files`);
    if (!why.length) say("  Nothing in the app or its tests has changed.");
  }
  chosen = chosen.filter((t) => everywhere.includes(t.platform));
  say(paint.bold(`\nKorimal: ${title}${platforms.length ? ` on ${platforms.map((p) => PLATFORMS[p]).join(" and ")}` : ""}`));

  if (asked.includes("list")) {
    for (const p of everywhere) {
      const its = chosen.filter((t) => t.platform === p && isAsked(t.path, languages));
      if (its.length) say(`  ${PLATFORMS[p].padEnd(9)}${plural(its.length, "file")}: ${its.map((t) => basename(t.path).replace(/(\.test)?\.\w+$/, "")).join(", ")}`);
    }
    say("");
    return 0;
  }

  // The suite itself, first: it takes no time.
  const rows = [], cannot = [], here = everywhere.map((p) => `${PLATFORMS[p]}: `);
  const own = [...problems, ...(process.env.KORIMAL_PROVING ? [] : [...uncovered(), ...staleFaults()])].filter((p) => here.some((h) => p.startsWith(h)));
  const shared = REPOS.web && (REPOS.iphone || REPOS.android) && !process.env.KORIMAL_PROVING ? sharedFiles() : { count: 0, problems: [], gaps: [] };
  rows.push({ platform: "The suite", seconds: 0, results: [
    ...(own.length ? own.map((p) => ({ file: "suites.json", test: p, ok: false })) : [{ file: "suites.json", test: "every test has a suite, and every part of the app is covered", ok: true }]),
    ...(shared.problems.length ? shared.problems.map((p) => ({ file: "shared files", test: p, ok: false })) : shared.count ? [{ file: "shared files", test: "the same in all the repositories", ok: true }] : [])] });
  for (const platform of ["web", "server", "android", "iphone"]) {
    const its = chosen.filter((t) => t.platform === platform);
    if (!REPOS[platform] && everywhere.includes(platform) && (all || platforms.length || suites.length)) cannot.push(`${PLATFORMS[platform]}: its folder isn't beside this one (set KORIMAL_${platform === "server" ? "IPHONE" : platform.toUpperCase()})`);
    if (!its.length) continue;
    say(paint.dim(`  ${PLATFORMS[platform]}: ${plural(its.length, "file")}…`));
    const started = Date.now();
    const got = await RUNNERS[platform](its, { all, suites: asked.includes("changed") ? [...new Set(its.flatMap((t) => t.suites))] : suites, languages });
    rows.push({ platform, results: got.results, seconds: (Date.now() - started) / 1000 });
    cannot.push(...got.cannot);
  }
  if (suites.includes("live") && !process.env.KORIMAL_LIVE_PASSWORD) cannot.push("The real server's accounts: KORIMAL_LIVE_PASSWORD isn't set (TESTING.md says how)");
  if (suites.includes("live") && !process.env.KORIMAL_LIVE) cannot.push("The real server's database and functions: KORIMAL_LIVE isn't set (supabase/tests/live_test.ts says how)");
  if (rows.length === 1) say("  Nothing to run.");
  return report(rows, cannot, all || suites.length ? shared.gaps : [], (Date.now() - began) / 1000) ? 1 : 0;
}

/** Pictures of every screen, side by side with the merged version's: tests/compare.mjs and Android's own. */
async function compare(platforms) {
  const script = REPOS.web && join(REPOS.web, "tests/compare.mjs");
  if (!script || !existsSync(script)) { say("\n  Comparing pictures needs the website's folder beside this one.\n"); return 2; }
  const child = spawn(process.execPath, [script, ...platforms.filter((p) => ["web", "android"].includes(p))], { stdio: "inherit", cwd: REPOS.web, env: { ...process.env, KORIMAL_ANDROID: REPOS.android ?? "" } });
  children.add(child);
  return new Promise((done) => child.on("close", (code) => { children.delete(child); done(code ?? 1); }));
}

process.exitCode = await main(process.argv.slice(2));
if (statSync(LOGS, { throwIfNoEntry: false }) && process.env.KORIMAL_KEEP_LOGS === "0") rmSync(LOGS, { recursive: true, force: true });
