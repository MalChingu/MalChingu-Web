import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { version } from "./package.json";
import { publicPages } from "./tools/pages.mjs";

/** The libraries' files, which a browser keeps when only the site has changed. What several of them use is a file too: the home page would load
 *  all of React and Supabase otherwise, for the little that Amplitude shares with them. */
const LIBRARIES: [string, RegExp][] = [["shared", /commonjsHelpers|\/node_modules\/tslib\//], ["react", /\/node_modules\/(react|react-dom|scheduler)\//],
  ["supabase", /\/node_modules\/@supabase\//]];

export default defineConfig({
  plugins: [react(), publicPages()],
  // Shown in Profile → About.
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5173 },
  // design.test.ts reads the stylesheet, which tests get empty otherwise.
  test: { css: true },
  build: {
    rollupOptions: {
      output: { manualChunks: (id: string) => LIBRARIES.find(([, files]) => files.test(id))?.[0] },
    },
  },
});
