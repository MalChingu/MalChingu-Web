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
 *  - first teach the iPhone and Android apps the language (`Learning` in each): for now they show only what's in Korean, with
 *    nothing to change to. And the connector (mcp/index.ts: word lookups and counts), to count only the one someone is in;
 *  - put the Groq account on a paid plan: Translate shares the free one's daily limit;
 *  - read a batch of carry-words' translations into the language, and their readings: Japanese ones are sometimes wrong;
 *  - add the language to LEARNING (lib/languages.ts) with its words, and let the database take it (profiles_learning_check).
 *    Settings → Languages and sign-up then let people choose it (`npm run suite max` already checks changing to it, on a copy). Show its words as
 *    what they are: past forms, and a reading for Japanese and Chinese (their language and voice are there: Word.learning);
 *  - duels between friends who learn different languages work on the website (core/duelWords.ts). The phone apps know the rule, but
 *    show only cards in Korean;
 *  - korimal.com's public pages (src/site) speak of learning Korean: say both. The pages that Korean gets then, by itself, are signing
 *    in and the documents; the others need their texts (site/texts/ko.json), a sample guide of the other language, and pictures;
 *  - Korean can then be picked as Your Language, and its texts are there already. Still to do: let the database take it, but never
 *    as both (profiles_language_check); notifications (private.push_say), Translate and the connector in Korean; the words'
 *    meanings in it, and what a typed answer can do without (core/learner.ts); the language's own name where a text says
 *    "Korean" (Korean Voice, Say Korean); and a ko.lproj in the iPhone app;
 *  - say in Cancel Max that the other languages are put away when it ends, not deleted;
 *  - in Stripe's live customer portal, add Max's product and its two prices, and have a change of plan invoiced right away;
 *  - add the Supabase secret KORIMAL_MAX=on (billing function);
 *  - set this to true, and give the Terms and the Privacy Policy the day's date and what changed (pages/Legal.tsx).
 *    The tests then check the button and its popup, instead of that nothing says Max. */
export const MAX_ON_SALE = false;

/** Learning English, Spanish, Italian, Chinese and Japanese too, and Korean speakers learning them (lib/languages.ts). Off until native speakers
 *  have read their words and the server takes them; then all five open at the same time, together with Max. */
export const ALL_LANGUAGES_OPEN = false;
/** The day both went live, as the Privacy Policy and the Terms say it. Set it with the two above. */
export const OPENED_ON = "Dec 31, 2026";
