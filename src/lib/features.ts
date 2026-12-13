// Features that are built but switched off for now.

/** Pro voice summaries of each guide day (components/VoiceSummary, lib/voiceSummary). Off until pricing is decided:
 *  Google Cloud Text-to-Speech costs about $3 a month per daily listener. To turn them back on:
 *  - set this, `VoiceSummaryAudio.enabled` (iPhone) and `VOICE_SUMMARIES` (Android, ui/guides/VoiceSummaryRow.kt) to true;
 *  - add the Supabase secret VOICE_SUMMARIES=on (connector and voice-summary function) and GOOGLE_TTS_KEY;
 *  - restore the iPhone background-audio Info.plist and the Android foreground-service manifest entries
 *    (MalChingu-Swift#40 and MalChingu-Android#36 added them). */
export const VOICE_SUMMARIES = false;
