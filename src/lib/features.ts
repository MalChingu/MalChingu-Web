// Features that are built but switched off for now.

/** Pro voice summaries of each guide day (components/VoiceSummary, lib/voiceSummary). Off until pricing is decided:
 *  Google Cloud Text-to-Speech costs about $3 a month per daily listener. To turn them back on:
 *  - set this, `VoiceSummaryAudio.enabled` (iPhone) and `VOICE_SUMMARIES` (Android, ui/guides/VoiceSummaryRow.kt) to true;
 *  - add the Supabase secret VOICE_SUMMARIES=on (connector and voice-summary function) and GOOGLE_TTS_KEY;
 *  - restore the iPhone background-audio Info.plist and the Android foreground-service manifest entries
 *    (MalChingu-Swift#40 and MalChingu-Android#36 added them). */
export const VOICE_SUMMARIES = false;

/** Korimal Max (Pro, and learning several languages): Upgrade to Max in Settings → Languages, three plans on korimal.com, and Max in the
 *  Terms and the Privacy Policy. Off, and nowhere to be seen, until there's more than one language to learn. Before it's on:
 *  - put the Groq account on a paid plan: Translate shares the free one's daily limit;
 *  - in Stripe's live customer portal, add Max's product and its two prices, and have a change of plan invoiced right away;
 *  - add the Supabase secret KORIMAL_MAX=on (billing function).
 *  Then set this and ALL_LANGUAGES_OPEN to true, with the day in OPENED_ON. The tests then check the button and its popup, instead of that
 *  nothing says Max. */
export const MAX_ON_SALE = false;

/** Learning English, Spanish, Italian, Chinese and Japanese too, and Korean speakers learning them (lib/languages.ts). Off until native speakers
 *  have read their words (Tools/languages/learn in malchingu-swift) and the server takes them (its two migrations of Dec 26 and the functions
 *  mcp, translate, transcribe and carry-words); then all five open at the same time, together with Max. The phone apps show only Korean until
 *  they have the same words, rules and screens. */
export const ALL_LANGUAGES_OPEN = false;
/** The day both went live, as the Privacy Policy and the Terms say it. Set it with the two above. */
export const OPENED_ON = "Dec 31, 2026";
