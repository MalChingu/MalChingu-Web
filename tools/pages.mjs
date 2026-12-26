// Makes a real page of every public page of korimal.com, in every language, when the site is built (src/site/render.tsx draws them).
// So they show before any script runs, and can be found by searching. `npm run dev` draws them as they're asked for.
//
// index.html is what they're all made from: its <!--head--> and <!--page--> are filled in here.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";

const NAME = "korimal-pages";
/** The site's own code for the server: none (src/site/noServer.ts). */
const noServer = (root) => ({ name: "korimal-no-server", enforce: "pre", resolveId: (id) => (/(^|\/)lib\/supabase$|^\.\/supabase$/.test(id) ? join(root, "src/site/noServer.ts") : null) });

export function publicPages() {
  let config;
  /** The files that a part of the site needs, by their names in this build: the app, and what the public pages have of it. */
  let files = {};
  /** Another version of the site changes its files as they're read (tests/browser/lib/site.mjs): here too. */
  const others = () => config.plugins.filter((p) => p.name.startsWith("korimal-") && p.name !== NAME);
  const options = (plugins, more) => ({ configFile: false, root: config.root, logLevel: "error", publicDir: false, define: config.define, plugins: [...plugins, ...others()], build: { emptyOutDir: false, ...more } });

  /** The script that runs before anything shows (src/site/early.ts), in one line. */
  async function early() {
    const [{ output }] = [await build(options([], { write: false, lib: { entry: "src/site/early.ts", formats: ["iife"], name: "korimal" } }))].flat();
    return output[0].code.trim().replace(/<\/script/g, "<\\/script");
  }
  /** Draws with the code in src/site/render.tsx, made into something Node can run. In a folder of its own, as the tests build two
   *  versions of the site at the same time. */
  async function drawer() {
    const cache = join(config.root, "node_modules/.cache");
    mkdirSync(cache, { recursive: true });
    const folder = mkdtempSync(join(cache, "korimal-pages-"));
    await build(options([react(), noServer(config.root)], { ssr: "src/site/render.tsx", outDir: folder, minify: false, rollupOptions: { output: { entryFileNames: "render.mjs" } } }));
    try { return await import(pathToFileURL(join(folder, "render.mjs")).href); } finally { rmSync(folder, { recursive: true, force: true }); }
  }

  return {
    name: NAME,
    configResolved(resolved) { config = resolved; },

    // They're on their way before the first script has run, instead of one after another.
    writeBundle(_options, bundle) {
      const chunks = Object.values(bundle).filter((c) => c.type === "chunk");
      const needs = (file, found) => { if (!found.has(file)) { found.add(file); bundle[file]?.imports.forEach((next) => needs(next, found)); } return found; };
      const of = (...modules) => [...modules.reduce((found, module) => needs(chunks.find((c) => c.moduleIds.some((id) => id.endsWith(module))).fileName, found), new Set())];
      files = { app: of("/src/startApp.tsx"), "sign-in": of("/src/islands.tsx", "/src/pages/SignIn.tsx"), "delete-account": of("/src/islands.tsx", "/src/pages/DeleteAccount.tsx"),
        "sample-guide": of("/src/islands.tsx", "/src/pages/SampleGuide.tsx") };
    },
    closeBundle: {
      order: "post",
      async handler() {
        const folder = resolve(config.root, config.build.outDir), page = join(folder, "index.html");
        // Only when the site was built (a test's own server closes too).
        if (config.command !== "build" || config.build.ssr || !existsSync(page)) return;
        const template = readFileSync(page, "utf8"), [first, draw] = await Promise.all([early(), drawer()]);
        for (const [file, text] of Object.entries(draw.drawSite(template, first.replace(/"__APP_FILES__"/, JSON.stringify(files.app)), files))) {
          mkdirSync(dirname(join(folder, file)), { recursive: true });
          writeFileSync(join(folder, file), text);
        }
      },
    },

    configureServer(server) {
      let first;
      server.middlewares.use(async (request, response, next) => {
        const path = new URL(request.url, "http://localhost").pathname;
        if (request.method !== "GET" || !request.headers.accept?.includes("text/html")) return next();
        try {
          const { drawAt } = await server.ssrLoadModule("/src/site/render.tsx");
          const html = drawAt(path, readFileSync(join(config.root, "index.html"), "utf8"), await (first ??= early()));
          if (!html) return next();
          response.setHeader("Content-Type", "text/html");
          response.end(await server.transformIndexHtml(request.url, html));
        } catch (error) { next(error); }
      });
    },
  };
}
