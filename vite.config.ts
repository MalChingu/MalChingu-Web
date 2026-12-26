import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";
import { version } from "./package.json";
import { publicPages } from "./tools/pages.mjs";

export default defineConfig({
  plugins: [react(), publicPages()],
  // Shown in Profile → About.
  define: { __APP_VERSION__: JSON.stringify(version) },
  server: { port: 5173 },
  // design.test.ts reads the stylesheet, which tests get empty otherwise.
  test: { css: true },
  build: {
    rollupOptions: {
      output: {
        // Keep the libraries and the word list in their own cached files.
        manualChunks: { react: ["react", "react-dom", "react-dom/client"], supabase: ["@supabase/supabase-js"] },
      },
    },
  },
});
