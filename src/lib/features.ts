// Features that are built but switched off for now.

/** Pro voice summaries of each guide day (components/VoiceSummary, lib/voiceSummary). Off until pricing is decided:
 *  Google Cloud Text-to-Speech costs about $3 a month per daily listener. To turn them back on:
 *  - set this, `VoiceSummaryAudio.enabled` (iPhone) and `VOICE_SUMMARIES` (Android, ui/guides/VoiceSummaryRow.kt) to true;
 *  - add the Supabase secret VOICE_SUMMARIES=on (connector and voice-summary function) and GOOGLE_TTS_KEY;
 *  - restore the iPhone background-audio Info.plist and the Android foreground-service manifest entries
 *    (MalChingu-Swift#40 and MalChingu-Android#36 added them). */
export const VOICE_SUMMARIES = false;

/** Korimal Max (Pro, and learning several languages): Upgrade to Max in Settings → Languages, and Max in the Terms and the
 *  Privacy Policy. Off, and nowhere to be seen, until there's a second language to change to. To put it on sale:
 *  - first update the iPhone and Android apps, and the connector (mcp/index.ts: word lookups and counts), to show and count
 *    only the language someone is in: today they'd mix My Words from every language;
 *  - put the Groq account on a paid plan: the free one allows 100 requests a day for everyone together, Translate included;
 *  - read a batch of carry-words' translations into the language (its x-push-hook check), and their readings: Japanese ones
 *    are sometimes wrong;
 *  - add the language to LEARNING (lib/language.ts) with its words, and let the database take it (profiles_learning_check).
 *    Settings → Languages and sign-up then let people choose it, and scripts/e2e*.mjs check changing to it. Leave out the
 *    one they speak, and show its words as what they are: `lang`, the voice, past forms, and a reading only where it has one;
 *  - say in Cancel Max that the other languages are put away when it ends, not deleted;
 *  - in Stripe's live customer portal, add Max's product and its two prices, and have a change of plan invoiced right away;
 *  - add the Supabase secret KORIMAL_MAX=on (billing function);
 *  - set this to true, and give the Terms and the Privacy Policy the day's date and what changed (pages/Legal.tsx).
 *    scripts/e2e.mjs and e2e-languages.mjs then check the button and its popup, instead of that nothing says Max. */
export const MAX_ON_SALE = false;
