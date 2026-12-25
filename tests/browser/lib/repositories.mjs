// The three repositories beside each other, for what has to agree between them. One that isn't here is left out.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { ROOT } from "./site.mjs";

export const REPOSITORIES = Object.fromEntries(Object.entries({ website: ROOT, iPhone: process.env.KORIMAL_IPHONE || resolve(ROOT, "../malchingu-swift"),
  Android: process.env.KORIMAL_ANDROID || resolve(ROOT, "../malchingu-android") }).filter(([, folder]) => existsSync(folder)));
/** Every file of a repository but the ignored ones: tracked, and new ones that would be. */
export const filesOf = (name) => spawnSync("git", ["ls-files", "--cached", "--others", "--exclude-standard"], { cwd: REPOSITORIES[name], encoding: "utf8", maxBuffer: 1e8 })
  .stdout.split("\n").filter((f) => f && existsSync(join(REPOSITORIES[name], f)));
export const read = (name, file) => readFileSync(join(REPOSITORIES[name], file), "utf8");
