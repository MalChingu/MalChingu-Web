// Features that are built but switched off for now.

/** Pro voice summaries of each guide day (components/VoiceSummary, lib/voiceSummary). Off until pricing is decided:
 *  Google Cloud Text-to-Speech costs about $3 a month per daily listener. To turn them back on:
 *  - set this, `VoiceSummaryAudio.enabled` (iPhone) and `VOICE_SUMMARIES` (Android, ui/guides/VoiceSummaryRow.kt) to true;
 *  - add the Supabase secret VOICE_SUMMARIES=on (connector and voice-summary function) and GOOGLE_TTS_KEY;
 *  - restore the iPhone background-audio Info.plist and the Android foreground-service manifest entries
 *    (MalChingu-Swift#40 and MalChingu-Android#36 added them). */
export const VOICE_SUMMARIES = false;

// Open since Dec 30, 2026. Either can be closed again in a hurry: false here, and for Max also the Supabase secret KORIMAL_MAX=off (billing
// function). Nobody loses anything: accounts keep their language, their words and their plan. The tests know both ways (tests/browser/lib/site.mjs).

/** Korimal Max (Pro, and learning several languages) on sale: Upgrade to Max in Settings → Languages, three plans on korimal.com, and Max in the
 *  Terms and the Privacy Policy. Translate, spoken answers and Max's carried words share the Groq account's daily limit: a paid plan there
 *  comes with the first paying customer. */
export const MAX_ON_SALE = true;

/** Learning English, Spanish, Italian, Chinese and Japanese too, and Korean speakers learning them (lib/languages.ts). Their words
 *  (Tools/languages/learn in malchingu-swift) are still to be read by native speakers. The phone apps show only Korean until they have the
 *  same words, rules and screens. */
export const ALL_LANGUAGES_OPEN = true;
/** The day both opened, as the Privacy Policy and the Terms say it. */
export const OPENED_ON = "Dec 30, 2026";
