import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { openLanguage } from "./lib/language";
import { StoreProvider } from "./lib/store";
import { supabase } from "./lib/supabase";
import { AFTER_SIGN_IN_KEY } from "./pages/DeleteAccount";

/** The app, in place of the home page. */
export function startApp() {
  document.title = "Korimal";
  document.getElementById("site")?.remove();
  // Signed in from /delete-account but landed here (the sign-in's return address): back to it.
  let back: string | null = null;
  try { back = localStorage.getItem(AFTER_SIGN_IN_KEY); localStorage.removeItem(AFTER_SIGN_IN_KEY); } catch { /* none */ }
  if (back) void supabase.auth.getSession().then(({ data }) => { if (data.session) window.location.replace(back); });
  // A sign-in's code is taken out of the address by Supabase, but only when it could use it. Opened again (a reload, a tab that's restored), it's been used.
  void supabase.auth.getSession().finally(() => {
    const at = new URL(window.location.href);
    if (!at.searchParams.has("code")) return;
    at.searchParams.delete("code");
    window.history.replaceState(window.history.state, "", at.pathname + at.search + at.hash);
  });
  // The language first, so the page doesn't show in another one for a moment.
  void openLanguage().then(() => createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <StoreProvider>
        <App />
      </StoreProvider>
    </StrictMode>,
  ));
}
