// The site the browser tests open: this checkout, built, and served by the rules of vercel.json as korimal.com is. In two versions:
//
//   real     the site as it is.
//   closed   the site with its switches off (src/lib/features.ts): only Korean to learn, and nothing about Korimal Max. So closing them again
//            in a hurry is known to work. Only the copy is changed, never the code (see CLOSED). For tests that say "// Also: closed".
//
// Each version is built again only when the code changed, into node_modules/.cache, so `dist` isn't touched.
//
//   node tests/browser/lib/site.mjs            builds both
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { build } from "vite";

export const ROOT = fileURLToPath(new URL("../../..", import.meta.url));
const CACHE = join(ROOT, "node_modules/.cache/korimal-suite");
// Amplitude's key in every version that's built here (src/main.tsx): nobody's, whatever .env.local says, so no run reaches the real project.
process.env.VITE_AMPLITUDE_API_KEY = "0".repeat(32);
const read = (file) => readFileSync(join(ROOT, file), "utf8");

/** Which version this run checks (KORIMAL_SITE=closed for the other one). */
export const VERSION = process.env.KORIMAL_SITE === "closed" ? "closed" : "real";

const swap = (from, to) => (code, file) => {
  if (code.split(from).length !== 2) throw new Error(`${file} no longer has "${from}" once: update CLOSED in tests/browser/lib/site.mjs`);
  return code.replace(from, to);
};
/** What the closed copy changes. */
const CLOSED = {
  "src/lib/features.ts": [swap("export const MAX_ON_SALE = true;", "export const MAX_ON_SALE = false;"), swap("export const ALL_LANGUAGES_OPEN = true;", "export const ALL_LANGUAGES_OPEN = false;")],
};
/** A source file as this version has it. */
export const source = (file, version = VERSION) => ((version === "closed" && CLOSED[file]) || []).reduce((code, change) => change(code, file), read(file));

/** Whether Korimal Max is on sale and every language can be learned (src/lib/features.ts), and the languages to learn, [code, name] each, in
 *  the select's order (src/lib/languages.ts): the checks follow all of it. */
export const MAX_ON_SALE = /^export const MAX_ON_SALE = true;/m.test(source("src/lib/features.ts"));
export const ALL_OPEN = /^export const ALL_LANGUAGES_OPEN = true;/m.test(source("src/lib/features.ts"));
export const LEARNING = [...source("src/lib/languages.ts").matchAll(/\{ code: "([\w-]+)", name: msg\("(\w+)"\), speech/g)].map(([, code, name]) => [code, name]).filter(([code]) => ALL_OPEN || code === "ko");

const plugin = { name: "korimal-closed", enforce: "pre", transform(code, id) {
  const file = relative(ROOT, id.split("?")[0]).split(sep).join("/");
  return CLOSED[file] ? CLOSED[file].reduce((text, change) => change(text, file), code) : null;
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
  ["src", "public", "tools", "index.html", "vite.config.ts", "package.json", "package-lock.json", "tests/browser/lib/site.mjs"].forEach(add);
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
      await build({ root: ROOT, logLevel: "error", plugins: version === "closed" ? [plugin] : [], build: { outDir: folder, emptyOutDir: true, chunkSizeWarningLimit: 5000 } });
      writeFileSync(note, code);
    } finally { rmSync(lock, { recursive: true, force: true }); }
  }
  return folder;
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".ico": "image/x-icon", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8" };
/** What Vercel answers at an address: a file (`file`), a longer or shorter address (`to`), or a page that says there's nothing here. */
export function answerAt(folder, path) {
  const rules = JSON.parse(read("vercel.json")), is = (file) => existsSync(join(folder, file)) && statSync(join(folder, file)).isFile();
  const headers = Object.fromEntries((rules.headers ?? []).filter((h) => new RegExp(`^${h.source}$`).test(path)).flatMap((h) => h.headers.map((x) => [x.key, x.value])));
  if (path !== "/" && path.endsWith("/") && rules.trailingSlash === false) return { status: 308, headers, to: path.replace(/\/+$/, "") || "/" };
  for (const file of [path, `${path}/index.html`]) if (path !== "/" ? is(file) : is("index.html") && file !== path) return { status: 200, headers, file };
  // A version from before there were pages for each address (tests/compare.mjs) has one for all of them.
  return is("404.html") ? { status: 404, headers, file: "404.html" } : { status: 200, headers, file: "index.html" };
}

/** Serves a version on a free port, inside the calling script, so it can't outlive the run, however that ends. Texts and code are
 *  packed for the way, as Vercel does. */
export async function serve(version = VERSION) {
  const folder = await built(version), packed = new Map();
  const pack = (file) => { if (!packed.has(file)) packed.set(file, gzipSync(readFileSync(join(folder, file)))); return packed.get(file); };
  const server = createServer((request, response) => {
    const { pathname, search } = new URL(request.url, "http://localhost"), { status, headers, file, to } = answerAt(folder, decodeURIComponent(pathname));
    const type = to ? "" : TYPES[extname(file)] ?? "application/octet-stream", packs = /text|script|json|xml/.test(type) && /gzip/.test(request.headers["accept-encoding"] ?? "");
    response.writeHead(status, { ...headers, ...(to ? { Location: to + search } : { "Content-Type": type }), ...(packs ? { "Content-Encoding": "gzip" } : {}),
      ...(pathname.startsWith("/assets/") ? { "Cache-Control": "public, max-age=31536000, immutable" } : { "Cache-Control": "public, max-age=0, must-revalidate" }) });
    response.end(to || request.method === "HEAD" ? undefined : packs ? pack(file) : readFileSync(join(folder, file)));
  });
  await new Promise((ready) => server.listen(0, "localhost", ready));
  return { url: `http://localhost:${server.address().port}/`, close: () => { server.closeAllConnections(); return new Promise((done) => server.close(done)); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await Promise.all((process.argv.length > 2 ? process.argv.slice(2) : ["real", "closed"]).map(async (version) => { const began = Date.now(); await built(version); console.log(`${version}: ready (${((Date.now() - began) / 1000).toFixed(1)} s)`); }));
}
