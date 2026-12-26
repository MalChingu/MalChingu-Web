import { createClient } from "@supabase/supabase-js";
import { SESSION_KEY } from "./session";

// The same Supabase project as the iPhone/iPad app. The publishable key is safe to ship:
// every table is protected by row-level security.
export const SUPABASE_URL = "https://nxlsnpzfbazwlccxtwpt.supabase.co";
const SUPABASE_KEY = "sb_publishable_9G82LPPiH9TnoSOfoQkxQg_4OWTAPtj";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storageKey: SESSION_KEY, flowType: "pkce", persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

/** The connector (Claude and ChatGPT), served from Malchingu's own site (Vercel passes it on to the Supabase function, see
 *  vercel.json), so Claude shows Malchingu's icon for it rather than Supabase's. Links made with the Supabase address
 *  keep working. */
export const CONNECTOR_BASE_URL = "https://www.korimal.com/mcp";
