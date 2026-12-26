// Suites: security, release
// Only: real
// No secret is in the code, nor in what the site sends to a browser. The website's repository is public, so it also says nothing
// about anyone or about Stripe's own numbers for things.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { check, test } from "./lib/korimal.mjs";
import { REPOSITORIES, filesOf, read } from "./lib/repositories.mjs";
import { built } from "./lib/site.mjs";

/** What a secret looks like. A name for one ("STRIPE_SECRET_KEY") is no secret. */
const SECRETS = {
  "a Stripe key": /\b(sk|rk)_(live|test)_[A-Za-z0-9]{16,}/, "a Stripe webhook secret": /\bwhsec_[A-Za-z0-9]{16,}/, "a Supabase secret key": /\bsb_secret_[\w-]{16,}/,
  "a Groq key": /\bgsk_[A-Za-z0-9]{20,}/, "an Anthropic key": /\bsk-ant-[\w-]{16,}/, "a GitHub token": /\b(gh[pousr]_[A-Za-z0-9]{30,}|github_pat_\w{40,})/, "an AWS key": /\bAKIA[0-9A-Z]{16}\b/,
  "a private key": /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----\s*[A-Za-z0-9+/]{40}/, "a Google service account": /"private_key_id"\s*:\s*"[0-9a-f]{20,}"/,
  "a connector link's key": /[?&]key=kt_[0-9a-f]{20,}/, "a database password": /postgres(?:ql)?:\/\/[^\s:"'`]+:(?!\$|\[|<|\*|password)[^\s@"'`$]{6,}@/,
};
/** A signed key that opens everything: a token whose claims say service_role. */
const opensEverything = (text) => [...text.matchAll(/\beyJ[\w-]{10,}\.(eyJ[\w-]{10,})\.[\w-]{20,}/g)].some(([, claims]) => { try { return JSON.parse(Buffer.from(claims, "base64url").toString()).role === "service_role"; } catch { return false; } });
const TEXT = /\.(ts|tsx|js|mjs|cjs|json|css|html|md|txt|xml|yml|yaml|toml|kt|kts|properties|pro|swift|plist|strings|entitlements|xcprivacy|storekit|xcproj|sql|py|sh|svg|env[\w.]*)$|(^|\/)\.[\w.-]+$/;
const secretsIn = (text) => [...Object.entries(SECRETS).filter(([, pattern]) => pattern.test(text)).map(([what]) => what), ...(opensEverything(text) ? ["Supabase's service key"] : [])];

test("No secret is in the code", async () => {
  for (const name of Object.keys(REPOSITORIES)) {
    const files = filesOf(name).filter((f) => TEXT.test(f)), found = files.flatMap((f) => secretsIn(read(name, f)).map((what) => `${what} in ${f}`));
    check(files.length > 50 && !found.length, `${name}: none in its ${files.length} files${found.length ? ` (${found.join("; ")})` : ""}`);
  }
});

test("Nor in what the site sends", async () => {
  const folder = await built(), files = readdirSync(folder, { recursive: true }).filter((f) => /\.(js|css|html|txt|xml|svg)$/.test(f) && statSync(join(folder, f)).isFile());
  const found = files.flatMap((f) => secretsIn(readFileSync(join(folder, f), "utf8")).map((what) => `${what} in ${f}`));
  check(!found.length, `none in its ${files.length} files${found.length ? ` (${found.join("; ")})` : ""}`);
  check(!files.some((f) => f.endsWith(".map")), "and the code isn't sent along with its comments");
});

test("The public repository says nothing about anyone", async () => {
  const files = filesOf("website").filter((f) => TEXT.test(f) && !/package-lock\.json$/.test(f));
  // Made-up addresses, and the ones people are told to write to.
  const ours = /@((?:\w+\.)?example\.(invalid|com|org)|rezpoint\.xyz|korimal\.com|anthropic\.com|types|vitejs|supabase|media|keyframes|\w+\.svg)/i;
  const addresses = files.flatMap((f) => [...read("website", f).matchAll(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)].map(([a]) => a).filter((a) => !ours.test(a) && !/@\d|\.(png|js|ts|json)$/.test(a)).map((a) => `${a.replace(/^(.).*@/, "$1…@")} in ${f}`));
  check(!addresses.length, `no one's email address${addresses.length ? ` (${addresses.slice(0, 4).join("; ")})` : ""}`);
  const stripe = files.flatMap((f) => [...read("website", f).matchAll(/\b(price|prod|cus|acct|sub|si|in|pi|evt|bpc)_[A-Za-z0-9]{14,}\b/g)].filter(([id]) => /\d/.test(id) && /[A-Z]/.test(id)).map(([id]) => `${id.slice(0, 8)}… in ${f}`));
  check(!stripe.length, `none of Stripe's numbers for our prices or customers${stripe.length ? ` (${stripe.slice(0, 4).join("; ")})` : ""}`);
});
