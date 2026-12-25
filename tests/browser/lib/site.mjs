// The site the browser tests open: this checkout, built and served as `vite preview` does. In two versions:
//
//   real     the site as it is.
//   onsale   the site as it will be with a second language to learn (Spanish) and Korimal Max on sale, so what's hidden
//            today is tested before anyone sees it. Only the copy is changed, never the code (see ON_SALE).
//
// Each version is built again only when the code changed, into node_modules/.cache, so `dist` isn't touched.
//
//   node tests/browser/lib/site.mjs            builds both
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { build, preview } from "vite";

export const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const CACHE = join(ROOT, "node_modules/.cache/korimal-suite");
const read = (file) => readFileSync(join(ROOT, file), "utf8");

/** Which version this run checks (KORIMAL_SITE=onsale for the other one). */
export const VERSION = process.env.KORIMAL_SITE === "onsale" ? "onsale" : "real";

const NAMES = { it: "Spagnolo", es: "Español", "zh-Hans": "西班牙语", ja: "スペイン語", ko: "스페인어" };
const swap = (from, to) => (code, file) => {
  if (code.split(from).length !== 2) throw new Error(`${file} no longer has "${from}" once: update ON_SALE in tests/browser/lib/site.mjs`);
  return code.replace(from, to);
};
/** What the on-sale copy changes. The languages' files get the new language's name. */
const ON_SALE = {
  "src/lib/features.ts": [swap("export const MAX_ON_SALE = false;", "export const MAX_ON_SALE = true;")],
  "src/lib/language.ts": [swap('export type LearningCode = "ko";', 'export type LearningCode = "ko" | "es";'),
    swap('[{ code: "ko", name: msg("Korean") }]', '[{ code: "ko", name: msg("Korean") }, { code: "es", name: msg("Spanish") }]')],
  ...Object.fromEntries(Object.entries(NAMES).map(([code, name]) => [`src/core/languages/${code}.json`,
    [(text) => JSON.stringify({ ...JSON.parse(text), Spanish: name })]])),
};
/** A source file as this version has it. */
export const source = (file, version = VERSION) => ((version === "onsale" && ON_SALE[file]) || []).reduce((code, change) => change(code, file), read(file));

/** Whether Korimal Max is on sale (src/lib/features.ts), and the languages to learn, [code, name] each (src/lib/language.ts):
 *  the checks follow both. */
export const MAX_ON_SALE = /^export const MAX_ON_SALE = true;/m.test(source("src/lib/features.ts"));
export const LEARNING = [...source("src/lib/language.ts").matchAll(/\{ code: "([\w-]+)", name: msg\("(\w+)"\) \}/g)].map(([, code, name]) => [code, name]);

const plugin = { name: "korimal-on-sale", enforce: "pre", transform(code, id) {
  const file = relative(ROOT, id.split("?")[0]).split(sep).join("/");
  return ON_SALE[file] ? ON_SALE[file].reduce((text, change) => change(text, file), code) : null;
} };

/** Everything a build is made from, as one short code: the same code, the same build. */
function madeFrom() {
  const hash = createHash("sha256");
  const add = (path) => {
    const full = join(ROOT, path);
    if (!existsSync(full)) return;
    if (statSync(full).isDirectory()) return readdirSync(full).sort().forEach((name) => name !== "__tests__" && add(`${path}/${name}`));
    hash.update(path).update(readFileSync(full));
  };
  ["src", "public", "index.html", "vite.config.ts", "package.json", "package-lock.json", "tests/browser/lib/site.mjs"].forEach(add);
  return hash.digest("hex").slice(0, 16);
}

/** Builds a version unless it's up to date, and says where it is. Test files that start at the same time wait for the one
 *  that got there first. */
export async function built(version = VERSION) {
  if (process.env.KORIMAL_BUILD) return process.env.KORIMAL_BUILD;   // another version of the site (tests/compare.mjs)
  const folder = join(CACHE, version), note = join(CACHE, `${version}.txt`), lock = join(CACHE, `${version}.lock`), code = madeFrom();
  const done = () => existsSync(note) && readFileSync(note, "utf8") === code && existsSync(join(folder, "index.html"));
  mkdirSync(CACHE, { recursive: true });
  for (let waited = 0; !done(); waited += 200) {
    try { mkdirSync(lock); } catch {
      // Left behind by a run that was stopped: nothing takes longer than this.
      if (waited > 90_000) rmSync(lock, { recursive: true, force: true });
      await new Promise((next) => setTimeout(next, 200));
      continue;
    }
    try {
      await build({ root: ROOT, logLevel: "error", plugins: version === "onsale" ? [plugin] : [], build: { outDir: folder, emptyOutDir: true, chunkSizeWarningLimit: 5000 } });
      writeFileSync(note, code);
    } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  return folder;
}

/** Serves a version on a free port, inside the calling script, so it can't outlive the run, however that ends. */
export async function serve(version = VERSION) {
  const outDir = await built(version);
  const server = await preview({ root: ROOT, logLevel: "error", build: { outDir }, preview: { port: 0, host: "localhost" } });
  return { url: server.resolvedUrls.local[0], close: () => server.close() };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await Promise.all(["real", "onsale"].map(async (version) => { const began = Date.now(); await built(version); console.log(`${version}: ready (${((Date.now() - began) / 1000).toFixed(1)} s)`); }));
}
