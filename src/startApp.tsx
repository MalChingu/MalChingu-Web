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
  // The language first, so the page doesn't show in another one for a moment.
  void openLanguage().then(() => createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <StoreProvider>
        <App />
      </StoreProvider>
    </StrictMode>,
  ));
}
