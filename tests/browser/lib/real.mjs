// The site against the real rules: the private copy of the backend from the iPhone repository (supabase/tests/serve.ts), with
// every migration, the real access rules and the real functions. For what the stand-in (server.mjs) can't show: two devices on
// one account, limits, friends, and a dropped connection. Needs that repository beside this one, and Deno; without them its
// tests are skipped, and say so.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { after } from "node:test";
import { SESSION_KEY, SUPABASE, sharedTest, signedOut, site } from "./korimal.mjs";
import { ROOT } from "./site.mjs";

const REPOSITORY = process.env.KORIMAL_IPHONE || resolve(ROOT, "../malchingu-swift"), SERVER = "supabase/tests/serve.ts";
const DENO = process.env.DENO || spawnSync("which", ["deno"], { encoding: "utf8" }).stdout.trim();
const why = !existsSync(resolve(REPOSITORY, SERVER)) ? "the iPhone repository isn't beside this one" : !DENO ? "there's no Deno here" : false;

let child = null, address = null;
if (!why) {
  child = spawn(DENO, ["run", "-A", "--config", "supabase/tests/deno.json", SERVER], { cwd: REPOSITORY, env: { ...process.env, DENO_NO_UPDATE_CHECK: "1", NO_COLOR: "1" } });
  let said = "";
  address = new Promise((ready, stop) => {
    const hear = (data) => { said += data; const at = /READY (\S+)/.exec(said)?.[1]; if (at) ready(at); };
    child.stdout.on("data", hear); child.stderr.on("data", hear);
    child.on("exit", (code) => stop(new Error(`the private server didn't start (${code}): ${said.trim().split("\n").slice(-6).join("\n")}`)));
  });
  address.catch(() => {});
  after(async () => { child.stdin.end(); await new Promise((done) => child.on("exit", done)); });
}

/** A test with the real rules. */
export const realTest = (name, run) => sharedTest(name, why ? { on: `private server, and ${why}: not` } : {}, async () => { await address; await run(); });

const ask = async (body) => {
  const response = await fetch(`${await address}/korimal`, { method: "POST", body: JSON.stringify(body) }), said = await response.json();
  if (!response.ok) throw new Error(said.message);
  return said;
};
/** Someone who has signed up: { id, name, username, session }. `null`: someone who signs in for the first time. */
export const person = (more = {}) => ask({ person: more });
/** Looks at the database. */
export const sql = (text) => ask({ sql: text });
/** Claude, using someone's connector link. */
export const claude = (who, tool, input) => ask({ connector: who.id, tool, input });

/** Passes a request of the site on to the private server. */
export const through = async (route) => {
  const request = route.request(), url = new URL(request.url()), headers = { ...request.headers() };
  for (const name of ["host", "origin", "referer", "content-length", "accept-encoding"]) delete headers[name];
  const body = request.postDataBuffer();
  const response = await fetch(`${await address}${url.pathname}${url.search}`, { method: request.method(), headers, body: body ?? undefined });
  const said = Object.fromEntries([...response.headers].filter(([k]) => !/^(content-encoding|content-length|transfer-encoding|connection)$/.test(k)));
  await route.fulfill({ status: response.status, headers: { ...said, "access-control-allow-origin": "*", "access-control-expose-headers": "*" }, body: Buffer.from(await response.arrayBuffer()) }).catch(() => {});
};

/** A device someone is signed in on: a window of its own. */
export async function device(who, options = {}) {
  const context = await signedOut({ server: through, ...options,
    storageState: { cookies: [], origins: [{ origin: site.slice(0, -1), localStorage: [{ name: SESSION_KEY, value: JSON.stringify(who.session) }] }] } });
  return context;
}
/** The same, on a page. */
export async function open(who, at = "#today", options) {
  const page = await (await device(who, options)).newPage();
  await page.goto(`${site}${at}`);
  return page;
}
/** Coming back to a page after looking at something else, which loads what's new. */
export async function comeBack(page) {
  await page.waitForTimeout(1100);   // returns this close together count as one
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
}
export { SUPABASE };
