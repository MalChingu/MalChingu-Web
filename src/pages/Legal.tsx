import type { ReactNode } from "react";
import { Contact, Section } from "../components/Section";
import { ALL_LANGUAGES_OPEN, MAX_ON_SALE, OPENED_ON, VOICE_SUMMARIES } from "../lib/features";

// The Privacy Policy and the Terms of Service: the documents themselves, only in English. korimal.com/privacy and /terms show them
// (site/Documents.tsx). What the questions page says about plans, payments and data comes from here: change them together.

const External = ({ href, children }: { href: string; children: ReactNode }) =>
  <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>;

function Privacy() {
  return (
    <>
      <p>
        Korimal (코리말, formerly Malchingu) is {ALL_LANGUAGES_OPEN ? "an app for learning Korean and other languages," : "a Korean study app"} made
        by RezPoint Inc. ("we", "our") for the web, iPhone, iPad and Android. The iPad app also runs on Macs with an Apple chip. This policy covers all of them: what Korimal
        stores about you, why, and the choices you have. Korimal has no ads and does not sell or rent your information.
      </p>
      <Section title="Information We Collect">
        <p>When you use Korimal, we store:</p>
        <ul>
          <li>Your account: you sign in with Apple or Google. We receive an account identifier and the email address the provider shares, which may be a private relay address, and your name if you choose to share it.</li>
          <li>Your profile: the display name, title and username you choose, and your profile picture: one of Korimal's pictures or, on Korimal Pro, a photo you upload (kept as a small 128-pixel image).</li>
          <li>Your plan: whether your account is {MAX_ON_SALE ? "free, Korimal Pro or Korimal Max" : "free or Korimal Pro"}, and for a subscription its status, whether it is monthly or yearly, and when it renews or its trial ends. Stripe (on korimal.com), Apple (in the iPhone and iPad app) or Google (in the Android app) holds your payment details; we never see or store your card number.</li>
          <li>Your study data: the words you add, your progress on each word, quiz and flashcard answers, daily study totals and streaks, which languages you studied each day, the word of the day quiz, study guides and their tasks, your answers in Practice (what you picked, arranged, wrote or said, and whether it was right), your notes and the translations you save.</li>
          <li>Your settings, such as your language, the language you're learning and when you last changed it, your flashcard setup and notification times.</li>
          <li>Your friends: the friend requests you send and receive, your friendships, the people you block, and the challenges you play with friends and their results.</li>
          <li>Reports: if you report a friend, the reason, when, and the name, username and picture they had at that moment, so it can be reviewed. If you are reported, the same about you; you aren't told who reported you.</li>
          <li>Feedback: if you send feedback about the app, what you wrote, when, and which app (web, iPhone or Android) and version you sent it from.</li>
          <li>Notification tokens: if you allow notifications in the iPhone, iPad or Android app, a token for that device, so we can tell you about friend requests, challenges and duel results.</li>
          <li>How the sample guide on korimal.com is used: which exercise was answered, when, and whether the answer was right, with the page's language and your browser's type and language. Not what was answered, or by whom.</li>
          <li>How korimal.com/start is used, the page that links in our posts, ads and emails lead to: when it's opened, when Start Free or Try Pro is pressed, and the name of the post, ad or email in the link, with the page's language and your browser's type and language. Not who opened it.</li>
        </ul>
        <p>Korimal does not request your contacts, location or phone number, and does not use advertising trackers.</p>
      </Section>
      <Section title="Friends and Challenges">
        <p>Friends are optional. If you use them, here is what other people can see:</p>
        <ul>
          <li>Anyone signed in to Korimal can search for your username and see it with your profile picture and level. They cannot see your name or email address this way.</li>
          <li>Your friends, and people you send a friend request to, also see your display name.</li>
          <li>Nobody is shown your email address. Friends are added by username only.</li>
          <li>Your friends can see which language you're learning: in a Flashcard Duel, each of you gets the same words in the language you learn. So can the others in a duel or challenge with you.</li>
          <li>In a Flashcard Duel, everyone in it sees each other's score and answers once all have played. In an Endurance Challenge (3, 7 or 14 days), everyone in it sees how many answers the others got right, and how many they answered, during those days. A duel or challenge can include up to 5 friends of the person who starts it; everyone in it sees the others' name, username and picture, even if they aren't friends with each other. Friends do not see your words, notes, guides or other study data.</li>
        </ul>
        <ul>
          <li>Your username is set once and can't be changed. Names and usernames that use offensive words can't be saved.</li>
          <li>You can remove a friend, or decline a request or challenge, at any time. Removing a friend ends your challenges with them.</li>
          <li>You can block anyone from their page. Blocking ends your friendship, requests and challenges with them, and neither of you can find or add the other. They aren't told. You can unblock people in Profile, then Settings, then Blocked.</li>
          <li>You can report a friend from their page, for an inappropriate name, username or picture, harassment or spam, or something else. Reporting also blocks them, and they aren't told. If 3 different people report an account, it's suspended (signed out and hidden from everyone) until we review it, usually within 24 hours, and then restore it or delete it.</li>
        </ul>
      </Section>
      <Section title="The Connector (Claude and ChatGPT)">
        <p>
          You can connect Korimal to Claude, an AI assistant made by Anthropic, or ChatGPT, made by OpenAI, so it can write
          study guides and add words for you. The app creates a personal connector link, which is kept with your account so
          all your devices can show it. When you ask the assistant to use Korimal, it can read your language, plan, study
          progress, guides and the notes you added to them, add words, and save or change guides, only through that link. Anyone who
          has the link can do the same, so keep it private.
        </p>
        <p>
          Anything you share in a chat, such as your tutor's notes or screenshots, is handled by the assistant's maker:
          by Anthropic under <External href="https://www.anthropic.com/legal/privacy">Anthropic's Privacy Policy</External>,
          or by OpenAI under <External href="https://openai.com/policies/privacy-policy">OpenAI's Privacy Policy</External>.
          You can turn the connector off at any time in Profile, which stops the link from working in both.
        </p>
      </Section>
      <Section title="Speech, Voice and Translation">
        <ul>
          <li>Listen uses {ALL_LANGUAGES_OPEN ? "a voice" : "a Korean voice"} on your device or in your browser, and the text is not sent to us. Some browsers' voices work online, as in Chrome, so the browser's maker receives the text.</li>
          <li>When you translate something that isn't in your words (in Translate, or a word in the notes), the text, {ALL_LANGUAGES_OPEN ? "your language, the one you're learning" : "your language"} and, for a word in the notes, the line it's in are sent through Korimal's server to Groq, which translates it with an AI model under <External href="https://groq.com/privacy-policy/">Groq's Privacy Policy</External>. Korimal keeps the translation in a shared cache, without who asked, so the same text isn't sent again; it is never stored with your account unless you save it.</li>
          {MAX_ON_SALE && <li>On Korimal Max, when you learn another language, the words in My Words (each with its meanings, its type and an example sentence) and the names of your languages are sent through Korimal's server to Groq, which translates them with an AI model under the same policy. The translations are saved to My Words.</li>}
          <li>When that can't be used, translators that run on your device are used instead: Apple Translation, Google ML Kit on Android, or your browser's built-in translator. ML Kit may download {ALL_LANGUAGES_OPEN ? "the models of your languages" : "its Korean language model"} once.</li>
          <li>When you tap the microphone, what you say is turned into text by your device's or browser's speech recogniser (from Apple, Google or your browser's maker), which may process the audio on their servers under their own policies.</li>
          <li>When you answer by speaking, on a Past Form card or in Practice, your answer (a few seconds of audio) is also recorded and sent through Korimal's server to Groq, along with the expected answer{ALL_LANGUAGES_OPEN && " and which language it's in"}. Groq turns it into text with the Whisper speech model under <External href="https://groq.com/privacy-policy/">Groq's Privacy Policy</External>. On Android, the app asks for the microphone the first time.</li>
          <li>Korimal never stores or logs recordings. The words heard are used to check your answer, and in Practice they are saved as your answer.</li>
          {VOICE_SUMMARIES && <li>Voice summaries (Korimal Pro): the spoken summary that Claude or ChatGPT writes for each day of a guide is sent through Korimal's server to Google Cloud Text-to-Speech, which reads it aloud under the <External href="https://cloud.google.com/terms/cloud-privacy-notice">Google Cloud Privacy Notice</External>. The audio is stored with your account, so it plays again without being made again, and is deleted with the guide or your account.</li>}
        </ul>
      </Section>
      <Section title="How We Use Information">
        <ul>
          <li>To create your account and sign you in</li>
          <li>To save your study data and keep it in sync across your devices</li>
          <li>To check your answers, show your progress, streaks, level and achievements, and pick the words you need to practise</li>
          <li>To send the reminders you turn on, which are scheduled on your device</li>
          <li>To send notifications about friend requests, challenges and duel results, if you allow them</li>
          <li>To run the connector when you use it with Claude or ChatGPT</li>
          <li>To review reports and read the feedback you send</li>
          <li>To see how korimal.com is used and improve it</li>
          <li>To keep the service working and secure</li>
        </ul>
      </Section>
      <Section title="Third-Party Services">
        <ul>
          <li>Supabase stores your account and study data and runs the connector.</li>
          <li>Stripe processes {MAX_ON_SALE ? "Korimal Pro and Korimal Max" : "Korimal Pro"} payments and subscriptions on korimal.com under <External href="https://stripe.com/privacy">Stripe's Privacy Policy</External>. It receives your email address and payment details; we keep only your Stripe customer ID and your plan.</li>
          <li>Apple processes {MAX_ON_SALE ? "subscriptions" : "Korimal Pro"} bought in the iPhone and iPad app, under <External href="https://www.apple.com/legal/privacy/">Apple's Privacy Policy</External>. We receive the subscription's transaction ID and status from Apple, never your Apple Account or payment details.</li>
          <li>Google processes {MAX_ON_SALE ? "subscriptions" : "Korimal Pro"} bought in the Android app through Google Play, under <External href="https://policies.google.com/privacy">Google's Privacy Policy</External>. It receives the ID of your Korimal account with the purchase, so the subscription stays with your account. We receive the purchase's ID and status from Google, never your Google Account or payment details.</li>
          <li>Apple and Google provide sign-in, and on their devices the voice, translation and speech features described above. Apple Push Notification service and Google's Firebase Cloud Messaging deliver notifications to your device; they receive the device token and the notification's text.</li>
          <li>Groq turns spoken answers into text and translates text that isn't in your words{MAX_ON_SALE && ", and on Korimal Max the words in My Words"} (see Speech, Voice and Translation); it receives only the recording and the expected answer, or the text and {ALL_LANGUAGES_OPEN ? "your languages" : "your language"}, not your account details.</li>
          {VOICE_SUMMARIES && <li>Google Cloud Text-to-Speech reads Pro voice summaries aloud (see Speech, Voice and Translation); it receives only the summary's text, not your account details.</li>}
          <li>Anthropic provides Claude, and OpenAI provides ChatGPT, only if you connect them. We also use Claude to review reported accounts: it receives what a report shows (the reported name, username and picture, the reason, when, and the username of the person who reported it).</li>
          <li>Vercel hosts this website and the web app and counts anonymous page views with Vercel Web Analytics, which uses no cookies and does not identify you.</li>
          <li>Amplitude counts the answers in korimal.com's sample guide, and how often korimal.com/start is opened and its buttons are pressed, for us, in the United States, under <External href="https://amplitude.com/privacy">Amplitude's Privacy Policy</External>. It uses no cookies and stores nothing in your browser, and we've turned off saving your IP address.</li>
          <li>Google Fonts provides the website's font, so your browser contacts Google when the web app loads, which shares your IP address with Google.</li>
        </ul>
      </Section>
      <Section title="Data Sharing">
        <p>We do not sell, rent or share your information with advertisers. We share it only with the services above, as needed to run Korimal, with your friends as described in Friends and Challenges, or when the law requires it.</p>
      </Section>
      <Section title="Data Storage and Security">
        <p>
          Your data is sent over encrypted connections and stored by Supabase in the United States, so if you live
          elsewhere it is stored and processed there. Each account can read and change only its
          own data, apart from what it shares with friends as described above. The iPhone, iPad and Android apps also keep
          a copy on the device or Mac they're on, which Offline Mode (Korimal Pro) and the widgets use. A note you haven't
          saved stays on the device or in the browser where you wrote it, until you save it, discard it or sign out.
        </p>
      </Section>
      <Section title="Data Retention and Deletion">
        <p>
          We keep your data while your account exists, except that when {MAX_ON_SALE ? "a subscription" : "Korimal Pro"} ends, what's over the free plan's limits
          is deleted{ALL_LANGUAGES_OPEN && ", and that changing the language you're learning deletes some of it"} (see {MAX_ON_SALE ? "Korimal Pro and Korimal Max" : "Korimal Pro"} in
          the <a href="/terms">Terms of Service</a>). You can delete your words, study
          guides and notes in the app at any time.
        </p>
        <p>
          To delete your account and all of its data, open Profile, then Settings, then Delete Account in any Korimal app
          or on the web, or go to <a href="/delete-account">korimal.com/delete-account</a>. This removes your account,
          words, progress, guides, Practice answers, notes, translations and connector link from
          our servers straight away, along with your username, friendships, blocks, challenges and notification tokens.
          Feedback you've sent stays, without your name or account. Stripe and Apple keep their own records of your
          payments. If you can't sign in,
          email us at the address below and we will delete your account within 30 days. Signing out removes your study
          data from that device and stops its notifications.
        </p>
      </Section>
      <Section title="Your Choices">
        <ul>
          <li>Edit your name and profile picture in Profile.</li>
          <li>Remove or block people, unblock them in Settings, and accept or decline friend requests and challenges.</li>
          <li>Turn notifications, the connector and the microphone on or off.</li>
          <li>Delete your account in Settings.</li>
          <li>Ask us for a copy of your data or to correct it by email.</li>
        </ul>
      </Section>
      <Section title="Children's Privacy">
        <p>Korimal is not directed to children under 13, and we do not knowingly collect information from them. If you believe a child has given us information, contact us and we will delete it.</p>
      </Section>
      <Section title="Changes to This Policy">
        <p>We may update this policy as Korimal changes. When we do, we change the date at the top and say there what changed.</p>
      </Section>
      <Section title="Contact">
        <Contact lead="For privacy questions or requests, email:" />
      </Section>
    </>
  );
}

function Terms() {
  return (
    <>
      <p>
        These terms are an agreement between you and RezPoint Inc. ("we", "our") for your use of Korimal, our{" "}
        {ALL_LANGUAGES_OPEN ? "app for learning Korean and other languages, made" : "Korean study app"} for the web, iPhone, iPad and Android ("the app"), including the iPad app on a Mac. Please read them
        together with the{" "}
        <a href="/privacy">Korimal Privacy Policy</a>.
      </p>
      <Section title="Acceptance of These Terms">
        <p>By creating an account or using Korimal, you agree to these terms. If you do not agree, please do not use the app.</p>
      </Section>
      <Section title="The Service">
        <p>
          Korimal helps you study {ALL_LANGUAGES_OPEN ? "Korean, English, Spanish, Italian, Japanese or Chinese" : "Korean"} with a word of the day, quizzes, flashcards, study guides with Practice, notes,
          translation, challenges with friends and home-screen widgets. It is a study aid: it does not replace a teacher, and we do not promise any particular learning result.
        </p>
      </Section>
      <Section title="Your Account">
        <ul>
          <li>You sign in with Apple or Google, and you are responsible for the security of that account.</li>
          <li>You must be at least 13 years old, or the minimum age to use online services where you live.</li>
          <li>Keep your connector link private: anyone who has it can read your plan, progress, guides and the notes on them, add words, and add or change guides. You can turn it off and create a new one in Profile.</li>
        </ul>
      </Section>
      <Section title="Your Content">
        <p>
          The words, notes, study guides and other content you add stay yours. Your username, profile picture, name and
          level are shown to other people as described in the Privacy Policy, and your challenge results to the friends you
          play with. You give us permission to store, process
          and show that content only as needed to run Korimal for you, such as syncing it across your devices. Please
          add only content you have the right to use.
        </p>
      </Section>
      <Section title="The Connector and AI-Generated Content">
        <p>
          Korimal can connect to Claude, an AI assistant provided by Anthropic, or ChatGPT, provided by OpenAI. Study
          guides, explanations, translations and words written by them are generated automatically and can contain
          mistakes, so check anything important with a teacher or another trusted source. The same goes for the AI Korimal
          uses itself, to translate text and to turn what you say into words. Your use of Claude is also
          governed by <External href="https://www.anthropic.com/legal/consumer-terms">Anthropic's terms</External>, and
          your use of ChatGPT by <External href="https://openai.com/policies/terms-of-use">OpenAI's terms</External>.
        </p>
      </Section>
      <Section title="Acceptable Use">
        <p>You agree not to:</p>
        <ul>
          <li>Break the law or anyone else's rights while using the app</li>
          <li>Try to access another person's account or data</li>
          <li>Interfere with, overload or try to break the service, including through the connector</li>
          <li>Copy, resell or redistribute the app or its built-in word list</li>
          <li>Choose a name, username or profile photo that impersonates someone or is offensive, or use friend requests and challenges to harass anyone. Korimal refuses names and usernames with offensive words, and we may remove ones that break these terms.</li>
        </ul>
      </Section>
      <Section title="Third-Party Services">
        <p>Korimal relies on services from others, including Apple, Google, Supabase, Vercel, Amplitude, Stripe, Groq, Anthropic and OpenAI. Their own terms apply to your use of them, and we are not responsible for them.</p>
      </Section>
      <Section title="Availability and Changes">
        <p>
          We work to keep Korimal available, but it may sometimes be unavailable, and we may change, add or remove
          features. Korimal is free to use; {MAX_ON_SALE ? "Korimal Pro and Korimal Max add" : "Korimal Pro adds"} more for a subscription.
        </p>
      </Section>
      <Section title="Korimal Pro">
        <ul>
          <li>Korimal Pro costs $5.99 a month or $59.99 a year (US dollars) on korimal.com, where Stripe handles the payment. In the iPhone and iPad app you can buy it through the App Store instead, and in the Android app through Google Play, at the price shown there for your country. Wherever you buy it, it works in every Korimal app you sign in to.</li>
          <li>Each account can have one 7-day free trial on korimal.com, the App Store gives each Apple Account one, and Google Play gives each Google Account one. You give a payment method when it starts, and you are charged when it ends unless you cancel before then.</li>
          <li>Pro renews automatically every month or year until you cancel. Cancel anytime in Profile → Settings, with Cancel beside Subscription. Bought in the App Store, it's cancelled in your Apple Account's subscription settings, and bought in Google Play, in Google Play's: Manage in the iPhone, iPad or Android app opens them. In every case, you keep Pro until the end of the period you have paid for, and a free trial ends without a charge.</li>
          <li>When Pro or a free trial ends, your account goes back to the free plan. Your 2 newest study guides and the 50 newest words in My Words stay. The rest are deleted for good, along with the notes, translations and Practice answers saved in those guides. A photo you uploaded is replaced with one of our pictures.</li>
          <li>Offline Mode is part of Korimal Pro in the iPhone, iPad and Android apps, not on the website. Connect at least once every 30 days to keep using it, so the app can check your plan.</li>
          <li>If the price changes, we will tell you before your next renewal, and you can cancel before it applies.</li>
          <li>Payments on korimal.com aren't refundable except where the law requires, but if you think something went wrong, email us and we will look into it. Refunds for App Store purchases are handled by Apple, and for Google Play purchases by Google, under their terms.</li>
          <li>Deleting your account cancels a korimal.com or Google Play subscription straight away. It can't cancel an App Store subscription: cancel that in your Apple Account's settings first.</li>
        </ul>
      </Section>
      {MAX_ON_SALE && (
        <Section title="Korimal Max">
          <ul>
            <li>Korimal Max is everything in Korimal Pro, and you can learn as many languages as you like and change between them at any time. Your guides and words in each one stay, and the words in My Words carry over to the others, translated by AI.</li>
            <li>On the free plan and on Pro you learn one language, and can change it once a month. On the free plan, changing it deletes your study guides and the words in My Words for good. On Pro it deletes the words in My Words that no study guide uses, and your guides come back if you change back. Korimal asks you before it changes. Your streak and stats stay.</li>
            <li>Korimal Max costs $9.99 a month or $99.99 a year (US dollars) on korimal.com, where Stripe handles the payment. In the iPhone and iPad app you can buy it through the App Store instead, and in the Android app through Google Play, at the price shown there for your country. It renews, is cancelled and is refunded like Korimal Pro bought in the same place. The free trial is one for either plan.</li>
            <li>You change from Pro to Max where you bought Pro. On korimal.com and in Google Play, you see what you pay for the rest of the period before you confirm, and a free trial that has started carries on. In the App Store, Apple refunds what's left of Pro.</li>
            <li>When Max ends, your account goes back to the free plan and you keep the language you're in. The other languages are put away, not deleted, and come back with Max. When Pro ends, guides put away in another language are deleted. In each language your 2 newest study guides and the 50 newest words in My Words stay, and the rest are deleted for good, as when Pro ends.</li>
          </ul>
        </Section>
      )}
      <Section title="Ending Your Use and Deleting Your Account">
        <p>
          You can stop using Korimal at any time. To delete your account and its data, use Delete Account in Profile,
          then Settings, in any Korimal app or on the web, or email us if you can't sign in. You can block anyone who
          bothers you, and report a friend who breaks these terms. An account reported by 3 different people is
          suspended until we review it. We may suspend or close accounts that break these terms or put the service or
          other people at risk.
        </p>
      </Section>
      <Section title="Disclaimers">
        <p>
          Korimal is provided "as is" and "as available". To the extent the law allows, we make no warranties that it
          will be error-free, uninterrupted or that its content, including built-in and AI-generated content, is accurate
          or complete.
        </p>
      </Section>
      <Section title="Limitation of Liability">
        <p>
          To the extent the law allows, RezPoint Inc. is not liable for indirect, incidental, special or consequential
          damages, or for any loss of data or study progress, arising from your use of Korimal. Nothing in these terms
          limits rights you have under consumer protection law that cannot be limited.
        </p>
      </Section>
      <Section title="Governing Law">
        <p>These terms are governed by the laws of the Province of Ontario and the federal laws of Canada that apply there, without regard to conflict-of-law rules.</p>
      </Section>
      <Section title="Changes to These Terms">
        <p>We may update these terms. When we do, we change the date at the top and say there what changed. If you keep using Korimal after a change, you accept the updated terms.</p>
      </Section>
      <Section title="Contact">
        <Contact lead="For questions about these terms, email:" />
      </Section>
    </>
  );
}

/** The documents. `updated` is the day each was last changed and `changed` what that version changed: it's the only notice of a
 *  change, so keep both in step with the text. What the other languages and Max changed has the day they opened (lib/features.ts). */
const OPENED = ALL_LANGUAGES_OPEN && MAX_ON_SALE;
export const DOCUMENTS = {
  privacy: {
    Text: Privacy, title: "Korimal Privacy Policy", updated: "Last Updated: Jan 1, 2027",
    changed: `What Changed: in the Android app, subscriptions are bought through Google Play instead of Stripe. On Dec 31: Amplitude counts which exercises are answered in the sample guide, and how korimal.com/start is used, without cookies. ${OPENED ? `On ${OPENED_ON}: you can learn other languages than Korean, so what's translated or spoken is sent with the names of your languages, and on Korimal Max the words in My Words are translated by AI. Before that: friends can see which language you're learning, and we keep which languages you study each day.`
      : "On Dec 26: friends can see which language you're learning. On Dec 25: we keep which languages you study each day, and when you last changed the language you're learning. On Dec 24: the languages you choose, where they're kept and who receives them. On Dec 23: Practice and spoken answers, how your connector link is kept, how reports are reviewed, Offline Mode, and the iPad app on Macs."}`,
  },
  terms: {
    Text: Terms, title: "Korimal Terms of Service", updated: "Last Updated: Jan 1, 2027",
    changed: `What Changed: in the Android app, subscriptions are bought, cancelled and refunded through Google Play instead of Stripe. On Dec 31: Amplitude is one of the services Korimal relies on. ${OPENED ? `On ${OPENED_ON}: learning other languages than Korean, what changing the language deletes on the free plan and on Pro, and Korimal Max: its price, where you buy it, how it ends, and what stays.`
      : "On Dec 23: what happens when Korimal Pro ends, Offline Mode, mistakes in AI translations and answer checks, and the iPad app on Macs."}`,
  },
};
