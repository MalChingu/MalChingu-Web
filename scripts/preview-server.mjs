// The site the browser checks open (e2e.mjs and e2e-live.mjs): this checkout's build, served as `vite preview` does.
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { preview } from "vite";

/** Serves dist/ at http://localhost:<port>. The server runs inside the calling script, not as a process of its own, so
    it can't outlive the run, however that ends. If it can't start, the script stops here: whatever is already on the
    port may be another checkout's build. */
export async function servePreview(port) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  // Vite itself only checks this when it's run from the command line.
  if (!existsSync(new URL("../dist/index.html", import.meta.url))) stop("There's no build to check. Run `npm run build` first.");
  try {
    return await preview({ root, preview: { port, strictPort: true } });
  } catch (error) {
    if (!error.message.includes("already in use")) throw error;
    stop(`Port ${port} is already in use, and this script serves the build there itself. `
      + `Stop what's using it (\`lsof -i :${port}\` shows what), then run this again.`);
  }
}

function stop(message) {
  console.error(message);
  process.exit(1);
}
