import { Icon } from "../components/Icon";
import { Rich } from "../components/Rich";
import { FREE_GUIDE_DAYS, FREE_GUIDES, FREE_WORDS } from "../core/plan";
import { TRIAL_DAYS } from "../core/subscription";
import { listText, msg, sentences, t } from "../core/text";
import { ALL_LANGUAGES_OPEN, MAX_ON_SALE } from "../lib/features";
import { learningName } from "../lib/language";
import { LEARNING, taughtTo, type LanguageCode } from "../lib/languages";
import { pathFor, type PageName } from "./pages";

// /faq: what people ask before they start, and once they pay. What's said about plans, payments and data is what the Terms and the
// Privacy Policy say (pages/Legal.tsx): change them together.

export interface QuestionInfo {
  /** Its place on the page: /faq#cancel. */
  id: string;
  group: "start" | "study" | "plans" | "data";
  question: string;
  /** Its paragraphs. A {link} in one is a link to a page. */
  answer: string[];
  links?: Record<string, [PageName, string]>;
}

const GROUPS: Record<QuestionInfo["group"], string> = { start: msg("Getting Started"), study: msg("Studying"), plans: msg("Plans and Payments"), data: msg("Your Account and Data") };

export const QUESTIONS: QuestionInfo[] = [
  { id: "what", group: "start", question: msg("What is Korimal?"),
    answer: [msg("Korimal (코리말) is an app for learning Korean. It turns the notes from your lessons into a study guide with a plan for each day, and keeps you going in between with a word of the day, flashcards and practice.")] },
  { id: "how", group: "start", question: msg("How do my notes become a study guide?"),
    answer: [msg("You connect Claude or ChatGPT to Korimal once, with a link from your profile. Then you send it your notes, as text, a PDF, a photo or a screenshot, and say how many days you have. It writes the guide and saves it in Korimal, with notes, exercises and words for each study day."),
      msg("{sample} shows what you get.")], links: { sample: ["sample-guide", msg("The sample guide")] } },
  { id: "tutor", group: "start", question: msg("Do I need a tutor?"),
    answer: [msg("No. A page of a textbook, an article or a list of words works too. You can also just say what you want to learn, like the past tense or words for a trip.")] },
  { id: "ai", group: "start", question: msg("Which AI does it work with?"),
    answer: [msg("Claude and ChatGPT, with your own account. Their free plans are enough."),
      msg("Without either you still have the word of the day, flashcards with 1,000 built-in words, Translate, notes and stats.")] },
  { id: "apps", group: "start", question: msg("Is there an app for my phone?"),
    answer: [msg("Korimal works in the browser on any phone, tablet or computer, and everything you do is on all of them. Apps for iPhone, iPad and Android are on the way.")] },
  { id: "level", group: "study", question: msg("Is it for beginners?"),
    answer: [msg("It's for every level. The built-in words go from beginner to advanced, and Claude or ChatGPT sees your level in Korimal before it writes a guide.")] },
  { id: "hangul", group: "study", question: msg("Do I have to know Hangul?"),
    answer: [msg("It helps, but you can start without it. Korean is shown with how it's read, in our alphabet, and you can turn that off when you don't need it any more.")] },
  { id: "languages", group: "study", question: msg("Which languages is Korimal in?"),
    answer: [ALL_LANGUAGES_OPEN ? msg("English, Italian, Spanish, Simplified Chinese, Japanese and Korean. The meanings, the hints and the guides you make are in your language too.")
      : msg("English, Italian, Spanish, Simplified Chinese and Japanese. The meanings, the hints and the guides you make are in your language too.")] },
  ...(ALL_LANGUAGES_OPEN ? [{ id: "others", group: "study", question: msg("Can I learn another language?"),
    answer: [msg("Yes: {others}. Each has 1,000 built-in words, and guides, flashcards and Translate work the same way."),
      msg("You learn one language at a time and can change it once a month. Korimal tells you first what that deletes. With Korimal Max you can learn several, and everything stays.")] } satisfies QuestionInfo] : []),
  { id: "free", group: "plans", question: msg("Is Korimal free?"),
    answer: [msg("Yes. A free account holds {guides} study guides at a time, up to {days} days each, and {words} words of your own. Flashcards, the word of the day, Practice and challenges with friends have no limit."),
      msg("{pricing} compares the plans.")], links: { pricing: ["pricing", msg("The pricing page")] } },
  { id: "trial", group: "plans", question: msg("How does the free trial work?"),
    answer: [msg("A subscription is free for the first {trial} days, once for each account. You add a way to pay when you start, and you pay when the trial ends unless you cancel before then.")] },
  ...(MAX_ON_SALE ? [{ id: "max", group: "plans", question: msg("What does Max add to Pro?"),
    answer: [msg("You can learn as many languages as you like and change between them at any time. Your guides and words in each one stay, and the words in My Words carry over to the others, translated by AI.")] } satisfies QuestionInfo] : []),
  { id: "cancel", group: "plans", question: msg("How do I cancel my subscription?"),
    answer: [msg("In Korimal, open Profile, then Settings, and press Cancel beside Subscription. If you subscribed in one of the phone apps, press Manage there instead. You keep your plan until the end of the period you've paid for, and a free trial ends without a charge.")] },
  { id: "ends", group: "plans", question: msg("What happens to my guides when my subscription ends?"),
    answer: [msg("Your account goes back to the free plan. Your {guides} newest study guides and your {words} newest words stay. The rest are deleted for good."),
      ...(MAX_ON_SALE ? [msg("When Max ends, your other languages are put away, not deleted. They come back with Max.")] : [])] },
  { id: "refund", group: "plans", question: msg("Can I get a refund?"),
    answer: [msg("Payments aren't refundable except where the law says so. If you think something went wrong, {contact} and we'll look into it.")], links: { contact: ["contact", msg("write to us")] } },
  { id: "privacy", group: "data", question: msg("Who can see my notes?"),
    answer: [msg("Only you. Friends see your name, username, picture and level, and the results of the challenges you play together. Korimal has no ads and doesn't sell your information."),
      msg("What you send to Claude or ChatGPT is handled by the company that makes it. {privacy} says what goes where.")], links: { privacy: ["privacy", msg("The Privacy Policy")] } },
  { id: "delete", group: "data", question: msg("How do I delete my account?"),
    answer: [msg("In Korimal, open Profile, then Settings, then Delete Account, or do it on {page}. Your account and everything in it are deleted straight away.")], links: { page: ["delete-account", msg("the Delete Account page")] } },
];

/** What's filled in: the app's own numbers, and the languages to learn besides the one these pages are about. */
const blanks = (language: LanguageCode) => ({ guides: FREE_GUIDES, days: FREE_GUIDE_DAYS, words: FREE_WORDS, trial: TRIAL_DAYS,
  others: listText(LEARNING.filter((l) => l.code !== language && l.code !== taughtTo(language)).map((l) => learningName(l.code))) });

/** An answer as plain text, for search engines. */
export const plainAnswer = ({ answer, links = {} }: QuestionInfo, language: LanguageCode) =>
  sentences(...answer.map((text) => t(text, { ...blanks(language), ...Object.fromEntries(Object.entries(links).map(([name, [, label]]) => [name, t(label)])) })));

export function Question({ question: { id, question, answer, links = {} }, language }: { question: QuestionInfo; language: LanguageCode }) {
  const parts = Object.fromEntries(Object.entries(links).map(([name, [page, label]]) => [name, <a href={pathFor(page, language)}>{t(label)}</a>]));
  return (
    <details id={id} className="question">
      <summary><span className="grow">{t(question)}</span><Icon name="chevron" size={18} className="chev" /></summary>
      <div className="question-answer">{answer.map((text) => <p key={text}><Rich text={t(text, blanks(language))} parts={parts} /></p>)}</div>
    </details>
  );
}

export function Faq({ language }: { language: LanguageCode }) {
  return (
    <>
      <header className="site-head">
        <h1>{t("Questions and Answers")}</h1>
        <p className="lead"><Rich text={t("If yours isn't here, {contact}.")} parts={{ contact: <a href={pathFor("contact", language)}>{t("write to us")}</a> }} /></p>
      </header>
      {(Object.keys(GROUPS) as QuestionInfo["group"][]).map((group) => (
        <section key={group} className="site-section">
          <h2>{t(GROUPS[group])}</h2>
          <div className="glass card questions" data-moves>
            {QUESTIONS.filter((q) => q.group === group).map((q) => <Question key={q.id} question={q} language={language} />)}
          </div>
        </section>
      ))}
    </>
  );
}
