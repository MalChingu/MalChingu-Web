# Korimal Design Guide

The one reference for how Korimal looks on the web, Android and iPhone/iPad. Read it before any UI change, and
update it when the design changes. It's identical in all three repos (`malchingu-web`, `malchingu-android`,
`malchingu-swift`); change all three copies together.

## 1. Principles

- **One app, three platforms.** Every feature ships on all three with the same words, order and colours.
- **The web and Android share one look:** a soft gradient wash, frosted white "glass" cards and capsule buttons.
  Android copies the web rather than Material's defaults. Don't use Material colour roles (`secondary`,
  `secondaryContainer`, `tertiary`) or tonal or elevated buttons unless this guide names them.
- **iPhone and iPad follow Apple:** Liquid Glass (`.glassEffect`, `.buttonStyle(.glass)` /
  `.glassProminent`), system fonts, SF Symbols, native forms, sheets and popovers. Keep the same content, order and
  colours as the others, but let Apple's controls look like Apple's.
- **Light only.** There is no dark mode on any platform.
- **Title Case** for titles, buttons, tabs and menu items in English ("Usage and Tenses", "Sign in with a Different
  Account"). The other languages use sentence case ("Uso e tempi verbali"). Sentences end with a full stop.
- **Room on a phone.** Every screen sits comfortably at 360 px (a Galaxy S24) and 390 px (an iPhone) wide, in every
  language (Phones, in section 4).
- **Quiet chrome.** Nothing is pinned over the content except the tab bar. On the web and Android, page titles scroll
  away with the page. On an iPad the five tabs are at the top, all in sight in every language, with no button for a sidebar beside
  them: it would list the same five.

## 2. Colour

### Tokens

| Token | Hex | Web | Android | Apple | Use |
|---|---|---|---|---|---|
| Base | `#F4F3FB` | `--base` | `colors.base` | system background | Page background under the wash |
| Text | `#15132B` | `--text` | `onSurface` | `.primary` | Body text |
| Text 2 | `#15132B` 60% | `--text-2` | `onSurfaceVariant` (`#55526B`) | `.secondary` | Secondary text, section labels, placeholders |
| Accent | `#5B4FE9` (fill), `#4338CA` (text) | `--accent-fill`, `--accent` | `primary` (fill), `colors.accentText` (text) | the AccentColor asset (`#5B4FE9`, never system blue) and `Color.brand`; no app-wide `.tint`, which turns neutral `.glass` buttons purple | The main action, links, chosen tab, focus |
| Accent soft | `#5B4FE9` 16% | `--accent-soft` | `primary` 16% | `.tint.opacity(0.16)` | Round + / requests buttons, chosen tab background |
| Green | `#15803D` | `--green`, `--green-fill` | `colors.green`, `colors.greenFill` | `.green` | **Right only** (see rules) |
| Red | `#C62828` | `--red`, `--red-fill` | `colors.red`, `colors.redFill` | `.red` | Wrong, destructive, cancel or decline marks |
| Yellow (text) | `#A16207` | `--yellow` | `colors.yellow` | `QuizResultBanner.unknownText` | Didn't Know text and icon |
| Yellow (fill) | `#EAB308` | `--warning-fill` | `UNKNOWN_YELLOW` | `.yellow` | "I don't know" button, Didn't Know bars, a full limit card's outline |
| Orange | `#B45309` | `--orange` | `colors.orange` | `.orange` | Advanced level, hint bulb, a known word's streak flame |
| Teal | `#0F766E` | `--teal` | `colors.teal` | `.teal` | Upper Beginner level **only** |
| Purple | `#7E22CE` | `--purple` | `colors.purple` | `.purple` | Intermediate level |
| Glass | white 62% with backdrop blur and 170% saturation (web) / white 50% with no blur (Android, the same look), 75–80% edge | `--glass`, `--glass-border` | `colors.card`, `colors.cardBorder` | `.glassEffect` | Cards. Tinted by the wash, never solid white |
| Field | `#FFFFFF`, solid (nothing shows through, so it is exactly white on every platform) | `--field` | `colors.field` | `Color.field` | Every answer box (Today's quiz, flashcards, Past Form) and every hint (Today's and a flashcard's), text fields, segmented tracks. One white everywhere: never grey, never tinted blue or purple |
| Glass strong | white 82%, 75% edge | `--glass-strong` | `GlassButton` | `.glass` | Neutral buttons, round neutral buttons |
| Wash | `#5B4FE9` 28% → `#22B8C7` 17% → `#EC4899` 14% (135°) | `--wash` | `colors.wash` | `AppBackground` | Behind every page |
| Pro gradient | `#5B4FE9` → `#22B8C7` | `--brand-gradient` | `proGradient` | `PlanBadge.gradient` | Pro and Max badges and labels, initials placeholder |

Levels: Beginner green, Upper Beginner teal, Intermediate purple, Advanced orange. A level badge is its colour at
16–18% behind a graduation cap in the full colour.

### Rules

- **Green means "right"** and nothing else:
  - the outlined ✓ marks (a quiz's Correct!, Pro feature checks, a friend request's accept);
  - the round green ✓ buttons that submit an answer or save (Check answer, Submit answer, Save Note).
  - **Never a full-width or text button, and never a tinted button background.** That is how the green "Usage and
    Tenses" button happened.
- **Red is for wrong, destructive or "no":**
  - Incorrect and ✕ marks;
  - Sign Out (filled);
  - Delete Account, Cancel Request, Turn Off Connector and Change Language (red outline);
  - Remove Friend, Block and Report in a friend's ⋯ menu (red menu items);
  - decline and cancel ✕ marks.
- **Purple (accent) is for the one main action on a screen** (Continue, Accept, Challenge Friend, Get the Korean
  Voice), links, and anything chosen or focused.
- **Teal and the other level colours are for levels only.** Don't reuse them for buttons, cards or states.
- On Android, Material's `secondary`, `secondaryContainer` and `tertiary` roles (teal and pink) are not part of the
  design. Don't use components that default to them (`FilledTonalButton`, `ElevatedButton`, tonal chips); a round button in a row is
  `RoundButton`, purple.
- **Text can be read:** 4.5 to 1 against what's behind it, 3 to 1 for large text and icons (what `npm run suite ui` checks). Three
  are paler by choice: white on the Pro gradient, small green or red text straight on the page (3.9), and Apple's own colours on
  the iPhone: its green, orange and red, and the grey of `Color.secondary` (never `.secondary` inside something grey already, which
  fades it twice).
  On a tinted card (the Notes panel, a guide's callouts, a dialogue's right side, the web's Upgrade pop-up) Text 2 is 72% instead of
  60%. "Didn't know" is never written in the yellow of its button, which can't be read on white.

## 3. Type

- **Web:** Montserrat (400–800) for text. The system's rounded face (`--font-display`) for big numbers and Hangul
  headlines. Hangul falls back to Apple SD Gothic Neo or Noto Sans KR.
- **Android:** the system face (Roboto), with Material 3's type scale and the weights in `Theme.kt`.
- **Apple:** SF and SF Rounded (`design: .rounded`) for big numbers.

| Role | Web | Android | Apple |
|---|---|---|---|
| Page title | 2rem / 800 (2.6rem wide) | `headlineLarge` Bold | large navigation title |
| Centered page title (guides) | 1.1rem / 700 | `titleLarge` Bold | `.headline` |
| Card title / H2 | 1.4rem / 800 | `titleLarge` SemiBold | `.title3.bold()` |
| Answer / meaning line | 1.45rem / 650 | `headlineSmall` | `.title2.weight(.semibold)` |
| Body | 16px / 400 | `bodyLarge` | `.body` |
| Button | 16px / 600 (large 1.05rem) | `GlassButton` 16sp SemiBold (large 17sp) | `.headline` |
| Small / caption | 0.85rem | `bodySmall` | `Font.small` (`.footnote`) |
| Section label | 0.75rem / 600, uppercase, +0.05em, Text 2 | `SectionLabel` (`labelMedium`, uppercase) | `Section` header, `.textCase(nil)` |

- **Page titles (web, `FitTitle`)** stay on one line, getting smaller down to 60%. A longer one takes two lines, getting
  smaller down to 40%. Never cut off, and never a word broken in two.
- **Korean breaks between words**, never inside one, on every page (`word-break: keep-all`, set once on the page).
- **Chinese and Japanese pages (web):** Montserrat for Latin letters and digits, then the device's own Chinese or
  Japanese face (PingFang SC, Hiragino Sans, Noto). Korean keeps its own face there. Chinese may break between any two
  characters, Japanese between phrases where the browser knows them (`auto-phrase`).
- **Small centred notes, section labels and the titles of korimal.com's public pages (web)** break into even lines, not one with a
  word left under it (`text-wrap: balance`).

## 4. Buttons

Every button is a capsule (fully rounded). A screen has at most one prominent button.

| Kind | Looks | Use | Web | Android | Apple |
|---|---|---|---|---|---|
| Prominent | Accent fill, white text | The one main action | `Button kind="prominent"` | `Button` (primary) | `.glassProminent` |
| Glass (neutral) | White 82% glass, thin white edge, soft shadow, dark text | Everything else: Usage and Tenses, Decline, Cancel, Play Sample, the Continue with logo and copy buttons, Open Guide, Practice All Vocabulary | `Button` (default `glass`) | `GlassButton` | `.glass` |
| Danger | Red text, red 1.5px outline, no fill | Delete Account, Cancel Request, Turn Off Connector, Change Language (in its question) | `kind="danger"`, `.delete-account`, `ConfirmDialog outlined` | `OutlinedRedButton` | `.redOutline` |
| Destructive | Red fill, white text | Sign Out, confirming a delete | `kind="destructive"`, `.sign-out` | `Button` with `colors.redFill` | `.borderedProminent` + `.red` / `role: .destructive` |
| Compact | 36px tall, 16px sides, no shadow | In a row next to text (Unblock, Play Duel) | `compact` | `GlassButton(compact = true)` | `.controlSize(.small)` |
| Large | 52px tall | Full-width actions under a card's content | `large full` | `GlassButton(large = true)`, 52dp min | `.controlSize(.large)` |
| Round icon | 36–60px circle, white icon | Red ✕ / green ✓ answer buttons, accent →, glass for neutral page actions (+, ?, ⋯, Back, the top bar's ✕): white glass with a black icon, never purple (on iPhone the bar's buttons get `.tint(.primary)`) | `RoundButton` | `RoundIconButton` + `RoundTint` | circle `.glass` / `roundButton` |
| Quick mark | Outlined ✓ / ✕ circle icon, no fill, 40px target | Accept / decline / cancel beside a row's arrow; ✓ before ✕, and every ✕ in one column | `QuickButton` | `QuickButton` (Friends.kt) | `quickButton` |
| Text link | Accent text, no box. Small ones (Hint, Try Again, Restore Purchases) have room for a finger around them | Secondary navigation (Sign in with a Different Account, RezPoint Inc.) | `.link`, `<a>` | `TextButton` | `.buttonStyle(.plain)` + `.tint`; small: `SmallButton` (`muted` in grey) |
| Upgrade / checkout | Prominent with ⚡. Web: opens the popup, whose Start Free Trial goes to Stripe's checkout. iPhone, iPad: the same, through the App Store. Android: the sheet, through Google Play | Upgrade to Pro, Start Free Trial | `UpgradeButton`, `.upgrade-cta` | `UpgradeButton`, `Checkout` (Plan.kt) | `UpgradeButton`, `ProCheckout` |
| Provider | Google: white, `#747775` edge, dark text. Apple: black, white text | Sign-in only | `.google-button`, `.apple-button` | sign-in screen | two capsules drawn by the app: Apple's own button doesn't follow the app's language |

- **Continue with** (Create Guide's Request, How to Add Words' Example Request): "Continue with" in grey on the left,
  centred with the buttons on the right: two glass logo buttons (Claude's orange mark, and the ChatGPT mark in the text
  colour), "or" in grey, and a glass copy button (copy icon; a ✓ after copying), all the same width (64), no text. Each
  logo copies the request and opens a new chat with it. The copy button has a tip, our own only (no browser tooltip):
  "Copy Request" ("Copied" after), on hover or keyboard focus (web, iPad) or a long press (a popover on iPhone, a tooltip
  on Android). It sits over the button's right edge so it stays inside the card. On narrow cards (under 400; phones), or whenever they don't fit beside the label (measured by the buttons'
  real width), the buttons go on their own line, left-aligned under the label.
- **Today's guide card:** the guide and day, the day's title, its tasks, then Open Guide (glass), centred in the card.
- **Card:** glass, radius 26px (web, Apple) / 28dp (Android `GlassCard`), padding 18–20, 12 between rows, full
  width. A section label goes at the top when the card has a heading. White things in a card (glass buttons, fields)
  must stand out from it; if a card looks solid white, it's too opaque.
- **Empty states:** centred text in a card ("No Words Yet", "No notes yet"), never left-aligned.
- **Rows in a card:** at least 44 tall, dividers in `--divider` (Text at 9%). A row that opens something ends in a
  muted ›.
- **Page layout:** 16px/dp side gutter, 16 between cards, content up to 720 wide (760 on the web's main column).
- **Phones (the web under 600 px, Android under 600 dp, iPhone):** nothing is squeezed to stay on one line.
  - A button that goes with a text sits under it, across the card: the Free card and a full limit card (Upgrade to Pro),
    Create Guide's Set Up, Practice's Check in Translate. On wider screens it's beside the text.
  - Controls in a group share the same left and right edges. Selects beside their labels take 65% of the row (New Note,
    My Notes; on a wide screen the web makes each as wide as the longest choice in its own list, so it never changes size, and
    they line up on the right). Where a label may be too long for that, every select in the card goes under its label, across the card,
    and the label is small and Text 2 (Languages, Show Word In). An iPhone's are the list's own rows: the label on the left,
    the choice ending at the card's right edge, and a long one (a guide's title) is cut there, never the label.
  - Two buttons that belong together are equally wide and fill the row (Decline and Accept). A dialog's two go under each other
    when they don't fit. Vocabulary's flashcard buttons don't: each is as wide as its text, whether there's one or six. If they
    all fit on their label's line they're beside it, at the right, else all of them are under it, from the left.
  - A short label, a tab or a segment never wraps because of what's beside it.
- **Big enough to tap:** on a touch screen everything that can be tapped takes a finger at least 40 px around it (web), 48 dp (Android) or
  44 points (Apple), also when it looks smaller: a small link or icon has room around it that counts. Android's note toolbar and rows of
  small buttons are as wide as they fit, up to 48.
- **Larger text (the phone's own setting):** nothing is cut off or runs into something else, up to twice the size. A label with a fixed
  place (a tab's name, an answer box's placeholder, the chart's days) gets just small enough to fit, and a circle grows with the number
  in it. A switch's label may take two lines on a phone, never on a wider screen.
- **Sheets:** one at a time; never open a sheet from a sheet. Anything that lists things to open becomes its own page
  (Friend Requests) so the item opens as the only sheet. A sheet has a header with ✕ on the left, a centered title,
  and any button on the right (Done) as wide as its text, never clipped.
  On iPhone, iPad and Android, Profile → Settings → Blocked is a page of its own too (back, the title, the list in a
  card; its empty state in a card); the web shows it as a sheet.
  A sheet's background is the page's wash over the base (web `.sheet`, Android `Modifier.sheetWash()`, Apple the system
  sheet's glass), never a flat colour.
  **Feedback** (a sheet titled "Feedback"): a text box (up to 2,000 characters, placeholder "What do you like, what's
  not working, or what would you add?"), then a full-width prominent Send Feedback under it, faded until something's
  written; after sending, "Thanks for your feedback!" and Done. It's saved to the feedback table. On the web's wide
  screens it opens from Feedback at the bottom of the sidebar (a tab-like row just above Text Size); on iPhone, iPad,
  Android and the web without the sidebar, from a round feedback icon at the top right of Profile.
- **The sidebar (web, computers):** 300 px wide (280 in a small window), as wide as a guide's right sidebar, with the same 32 px
  between each and the page. At its top the logo, Korimal and ☰, a round glass button like a page's back button, on one line with
  the page's header (8, below). ☰ shrinks it to 76 px, only its icons, so the page has more room, and opens it again. Every icon
  stays exactly where it was; ☰ takes the logo's line, the plan's badge keeps only its word, and Upgrade to Pro is a round button with its bolt. An
  icon's name shows beside it (white on the text colour) when it's pointed at or reached with Tab, and what a plan adds
  opens beside the sidebar. With Pro or Max its border is 2 px in the badge's colours (the Pro gradient) while it's shrunk. Max's
  flows: the colours go around it, down on the right and up on the left, once in 10 s, with two short hints of the sparks' red (`#FF3D1F`,
  `--ember`) in the purple, always opposite each other. With Reduce Motion it's still, like Pro's. An easter egg: a double click on Max's badge stops the flow, and the next
  one lets it go on. This browser remembers whether the sidebar is shrunk (`lib/sidebars.ts`).
- **Text Size (web, computers):** the sidebar's last row: 100, 125, 150 and 200%, one after the other. Shift with + or − is a
  size up or down (not while someone types). The page is at 100% until someone picks another, and phones always are.
- **Text Size without the sidebar (web):** in a window too small for it (under 1125 px at 125%, or a laptop's at 150% or 200%) ☰ opens it, and a
  round accent button at the bottom left shows only a magnifying glass with + in its lens (`zoomIn`), centred, and moves to the next size
  (its label says the size). The page's column leaves room on both sides for the floating buttons, which sit in the
  middle of the space between the content and the window's edge: Text Size on the left, a guide's Translate and Notes
  on the right, never over the content.
- **Floating buttons (web):** 48 px with a 22 px icon, a little bigger than a page's back and ⋯ buttons (40 px), and
  growing with the Text Size like them. On wide screens with the sidebar they sit under the last button of the page's header, lined
  up with the content's right edge; a guide whose right sidebar is closed leaves 64 px for them, so they're never over it. A window
  with room beside the content (1536 px and up at 100%, 1910 at 125%) puts them just beside it
  instead, 20 px from its right edge and level with the bottom of the sidebar and a guide's side column, never over
  the content. Notes and Translate
  open their panel and close it when pressed again; a click anywhere else on the page closes it too (a note with
  unsaved text is kept, see below). Translate's Saved Translations
  closes Translate and opens the Notes panel on Translations (iPhone and iPad: the guide's Notes sheet on
  Translations). The panels are at most as tall as the window (16 px from its top). A note's panel has a grip on its
  top edge (36 × 4 px, accent under the pointer): dragging it, or ↑ and ↓ on it, makes the note's text box taller or
  shorter. The box's own corner does too, up to the window's height less 300 px. The height is remembered in this browser.
- **Unsaved note (all apps):** closing the Notes panel or sheet any way (a click or tap outside, the Notes button, ✕,
  Esc, a swipe down) keeps a note with unsaved text. The Notes button then has the red dot, reads "Open Unsaved Note",
  and opens that note again, also from another page or after the page or app was closed. The Guides page and My Notes
  have no Notes button of their own; they show it while a note waits. Saving clears it, and a note that couldn't be saved is
  kept too. ← in a note with unsaved text, opening another note, and My Notes' Discard Changes or Discard Note (a red
  link under the note) ask "Discard Unsaved Note?" first (Discard, Keep Editing). On iPhone and iPad, opening another note
  shows the one that's waiting, with the question over it. There's one such note per account, on that device only. Signing
  out deletes it, and the question before it says so.
- **Upgrade to Pro popup (web):** Pro is sold through Stripe on the website, through the App Store in the iPhone and
  iPad app, and through Google Play in the Android app.
  - what Pro adds (outlined green ✓ per line) first, then the price at the bottom, centred;
  - on hover (the sidebar's Upgrade to Pro), the price is both plans ("$5.99/mo or $59.99/yr") and "7-day free trial"
    under it, with no button, because it closes when the pointer leaves;
  - clicked open (the Upgrade to Pro button, a locked Create Guide length, the Pro photo tile), top to bottom: the
    terms split around the price in small muted text, "Free for 7 days, then" (nothing once the trial is used), the
    chosen price, a "2 months free" pill on its own line under it (worked out from the two prices; on Monthly the line
    is kept but empty, so the card's height never changes), "Cancel anytime." ("Renews automatically. Cancel anytime."
    without the trial), the compact Start Free Trial (Upgrade to Pro once the trial is used), then the Monthly /
    Yearly segmented control at the bottom. An error shows in red under it;
  - the apps show their store's price for the person's country. The iPhone and iPad add Restore Purchases and the Terms and
    Privacy links at the very bottom (App Review asks for them);
  - the Pro badge on hover: just what Pro adds;
  - what Pro adds, in this order everywhere: Unlimited Study Guides, Unlimited Guide Timeframes, Unlimited “My Words”,
    Offline Mode ("Offline Mode in Apps" on the web, which hasn't got it), Custom Profile Photo. (Voice
    Summaries of Each Day goes before Offline Mode once voice summaries are on.)
- **Korimal Max** ($9.99 a month, $99.99 a year) is everything in Pro, and learning several languages. It's sold like Pro on every
  platform (`MAX_ON_SALE` in the website's `src/lib/features.ts` takes it off again there):
  - **Upgrade to Max** is at the bottom of Settings → Languages for Free and Pro: a divider, "Learn several languages",
    and the button beside it (on phones under it, across the card). It's also in the question before they change the
    language they learn (section 5), and nowhere else;
  - it opens the same popup (a sheet in the apps) as Upgrade to Pro, with Max's prices and three lines: Learn Several Languages, My
    Words in Every Language, Everything in Pro. Someone on Pro goes on to Stripe's page, which shows the difference before they
    pay it. In the App Store, Apple gives back what's left of Pro. Google Play takes the difference for the rest of the period, and a
    free week that has started goes on. Neither gives a second free week;
  - a subscription is changed where it was bought. With Pro from elsewhere, the iPhone's sheet says "Your Pro subscription was bought
    outside the App Store, so it can't be changed to Max here." in place of the prices, and Android's the same of Google Play; the
    website says to do it on the iPhone or iPad, or on the Android phone;
  - an account on Max has Max's name and price in every text about its subscription ("Welcome to Korimal Max", "Cancel
    Korimal Max?", Keep Max). Resume starts the plan they had;
  - its badge is Pro's, saying Max, with **sparks** so the two aren't taken for each other. It's like a window onto a
    campfire: small glowing specks in red and orange (`#FF3D1F`, `#FF5A1C`, `#FF7A1A`, `#FF9D2B`, with a light centre) drift
    up from its bottom edge, behind the seal and the label, sway, flicker and fade. They're cut off at the badge's edges, so
    none shows outside it. Where each starts, how far it gets, its sway, size and colour are random, and new every time. 30
    in the sidebar, 13 on the small badge on phones. With Reduce Motion some rest where they are;
  - on hover (a tap on phones) the badge lists all the account has: Learn Several Languages, My Words in Every Language, then
    each of Pro's lines, not Everything in Pro.
- **Upgrade sheet (iPhone, iPad):** the same as the clicked popup, in a sheet as tall as what it shows (not the whole
  screen; it scrolls on a screen too short for it): features, then checkout. The price part (the terms, the price and
  the pill) swipes between Monthly and Yearly, like Profile's About and Settings; the tabs at the bottom follow, and
  tapping one slides to it. Start Free Trial buys whichever is showing.
- **Upgrade sheet (Android):** the same as the web's clicked popup, in a sheet, with the full-width Start Free Trial,
  and the price part swiping between Monthly and Yearly like the iPhone's. Start Free Trial opens
  Google Play's payment sheet over it ("Opening…" meanwhile), and Welcome to Korimal Pro takes the sheet's place once
  it's bought. Why it didn't work, or what it waits for, shows in red under the tabs. Until Google Play has said its
  prices there's a spinner in their place, then, if it has none, "Pro isn't available right now. Please try again.";
  the button can't be pressed meanwhile.
- **Pro in Profile → About:** iPhone, iPad and Android have no Pro card, only the Pro or Max badge beside the level. A tap
  on it opens a sheet titled Korimal Pro (or Max), as tall as its list of all the account has; the web
  on wide screens has the badge in the sidebar, so About has nothing. The subscription is in Settings → Account. The
  web on phones (no sidebar) keeps a card: for a free account "Free", "1 of 2 guides" and Upgrade to Pro under them,
  across the card; for Pro the badge, then a small muted line on the subscription ("Free trial until Dec 4, then
  $59.99/year.", "$5.99/month, renews Dec 27.", "Ends Dec 27. It won't renew."; a failed payment says where to update
  the card), "Subscribed through the App Store. Manage it on your iPhone or iPad." for an App Store one, "Subscribed
  through Google Play. Manage it in the Play Store." for a Google Play one, or "No limit on study guides." for Pro given
  by hand. Pro's has no buttons. The stores' lines have no price on the web (they charge each country its own).
- **Subscription (Profile → Settings → Account):** between Blocked and Delete Account, while there's a subscription,
  and still once it (or a free trial) has ended or been cancelled: then the line says "Ended Dec 4." and the buttons
  are Manage (on the web for a website subscription, in the Apple apps for an App Store one, on Android for a Google Play
  one) and **Resume**, which starts Pro again (the website's checkout on the web, the Upgrade sheet in the apps). The recurring icon (circular arrows: web `repeat`, Apple
  `arrow.triangle.2.circlepath`, Android `Autorenew`), then "Subscription" with the status line under it, lined up
  with the title's text (not the icon). The buttons sit on the right, centred against the title and line, on larger
  screens (the web wider than a phone, iPad, Android tablets), and centred under the text on phones. Buttons never
  say "Subscription":
  - **Stripe (the website):** web: compact glass **Manage** (Stripe's portal: card, invoices, monthly or yearly) and
    **Cancel**, or **Resume** once it's set to end. The apps: Cancel only (no Resume or portal there: App Review and
    Google Play don't allow taking up an outside payment);
  - **App Store:** Apple apps: **Manage** opens Apple's subscription settings (the system sheet), with no line about
    it. Web and Android: "Manage through Apple Account"
    in small muted text under the status line, also once it's set to end (it's resumed there too);
  - **Google Play:** Android: **Manage** opens the subscription's page in the Play Store. Web and Apple apps: "Manage through
    Google Play" in the same place, with no buttons;
  - **Cancel asks first:** "Cancel Korimal Pro?", when Pro ends ("You keep Pro until Dec 27, then your account goes
    back to free. You won't be charged again." / "Your free trial ends Dec 4 and you won't be charged."), then Keep Pro
    and a red Cancel Pro. A website subscription ends with the paid period; a trial ends without a charge. No pause.
- **When Pro ends** (cancelled, unpaid or expired, a free trial included; not while a payment is being retried), the
  account goes back to the free plan's limits at once: a photo of your own becomes one of the preset pictures, picked
  at random; only the 2 newest study guides and the 50 newest words in My Words are kept (the oldest go first), and guides
  put away in another language go too. After Max, each language keeps its own 2 and 50. The database does it, so it's the
  same on every device.
- **After buying:** a "Welcome to Korimal Pro" sheet: the trial's end date and price, what Pro adds, and a large Done.
  On the web and Android it first says "Setting up Pro…" with a spinner until the plan says Pro.
- **Delete Account (every platform, and korimal.com/delete-account):** above "Type delete my account", in semibold,
  what happens to the subscription: one from the website or Google Play "is cancelled straight away, and you won't be charged again"; an App
  Store one still set to renew "doesn't cancel… Apple keeps billing until you cancel it", with Manage (Apple apps) or
  "Manage through Apple Account" (web, Android). Deletion is never blocked.
- **Report (a friend's page, friends only):** Report with a flag (web `flag`, Apple `flag`, Android `Flag`), red, in
  the ⋯ menu under Block. Requests (incoming or sent) have no Report: strangers can only be blocked. Report asks
  "Report Jin?", "We'll review it. They're blocked too, and aren't told.", then the four reasons, one per line
  (Inappropriate name or username, Inappropriate picture, Harassment or spam, Something else) and Cancel. A reason
  reports and blocks them, the page goes back, and "Thanks" says "We'll look into it. Jin is blocked, and isn't told."
  with Done. 3 different people's reports suspend an account until it's reviewed (restored or deleted) through the
  Korimal connector, by the reviewer accounts only.
- **A suspended account goes to sign-in, everywhere:** the same check as a deleted account's (on open and coming back
  to the front, plus a sign-in that Supabase Auth refuses as banned) signs it out, and the sign-in page says in red
  "Your account is suspended while we review reports about it." until a sign-in is tried. It's hidden from everyone
  meanwhile (search, requests, friend lists, challenges).
- **A deleted account (on another device) goes to sign-in, everywhere:** each app asks Supabase Auth whether the
  account still exists when it opens or comes back to the front, before showing onboarding (onboarding waits for the
  answer), and when a save is refused by a foreign key on user_id. If it's gone, the app forgets its sign-in and local
  copy and shows the sign-in page, with no message. Offline counts as "still there".
- **Offline Mode (Pro; iPhone, iPad and Android, not the website):** what the phone keeps a copy of works with no
  connection (flashcards, quizzes, the word of the day, stats, guides, notes, words, Listen), and changes are sent once
  it's back. Every page title has the Offline label meanwhile (Page headers, below).
  - **On Free**, opening the app with no connection shows a page over everything, open sheets too: a crossed-out cloud in
    the accent colour (Apple: crossed-out Wi-Fi, `wifi.slash`, as Apple's cloud symbols are only for iCloud), "You're
    Offline", "Offline Mode is part of Korimal Pro." and Try Again (purple, filled). It goes by itself once there's a
    connection, and what was open is as they left it. Opening is launching, or coming back after 5 minutes: a
    connection that drops while they study never shuts them out.
  - Only the phone itself having no connection counts, never our server being down.
  - The plan is kept on the phone and trusted for 30 days after it was last checked, or until a cancelled subscription
    ends. After 30 days the page says "Connect once so Korimal can check your plan." A plan the phone doesn't know yet
    lets them in. (`OfflineAccess` and `offline-cases.json`, the same in both phone apps.)
  - **Sign Out** with changes that haven't been sent says so first: "You're offline. Your latest changes haven't been
    sent yet, and signing out deletes them."
- **No technical errors on screen:** background syncing never shows its failures (they're logged and retried). What
  you did gets a short plain sentence ("Couldn't save the note. Please try again."), never database text; the
  friends functions' own messages ("No one has that username.") still show. On a phone with no connection, "You're
  offline." takes the place of "Please try again." The sign-in page shows only sign-in problems ("Sign-in didn't work.
  Please try again.").
- **An answer isn't lost to a bad connection (web):** a save that doesn't get through is sent again after 1, 3 and 6 seconds, for the day
  it was given, and nothing shows. Only after that: "Your last answer couldn't be saved. Check your connection." (The apps keep
  it on the phone.)

## 5. Languages

- **Your Language** is English, Italian, Spanish, Simplified Chinese, Japanese or Korean. Everything but the Korean is in it:
  Korimal's own words, meanings, example sentences, hints, the answers they type, Translate, dates, and what Claude
  writes. Guides, notes and words saved before stay as they are. The Privacy Policy and the Terms are in English, with
  one line on top that says so in the reader's language.
- **Language to Learn** has all six: Korean, English, Italian, Spanish, Chinese and Japanese. Sign-up starts on Korean, and on English for
  Korean speakers.
- **Never the same one twice.** Both lists offer every language, none faded. While the two are the same, "Pick two different
  languages." shows, small and muted, and Switch (Continue in sign-up) is faded.
- **Where they're chosen.** Each language goes by its own name (Italiano, 简体中文), so everyone finds theirs, and the page
  changes in place:
  - **the sign-in page:** a globe and a select at the top right, Your Language only. It opens in the browser's or the
    phone's language if Korimal has it, else in English. On the web every public page has it (section 13);
  - **sign-up**, now 4 steps: the first is "Welcome to Korimal" with Your Language, Language to Learn and Continue, then
    the name, the username and the picture;
  - **Profile → Settings → Languages**, the first card: the same two, and **Switch** (prominent, with Translate's ⇄) right under
    them. It changes to what's picked: nothing changes before it's pressed. It's as wide as the two boxes: across the card on a
    phone, at the right under them on a wide screen, where a line about them goes at its left. It's faded until something else is
    picked. Your Language alone changes any time, without a question.
- **On a phone** the widget, the notifications and Listen's and the microphone's names are in it too. iPhone and iPad: the
  app follows a language picked for Korimal in Apple's Settings, and what Apple shows itself (the widget's options, the
  question before the first use of the microphone) follows the app's from its next launch. Notifications from the server
  are in the language of the person who gets them.
- **What each language shows:**

    | Learning | Under a word | A word's forms | Under a sentence |
    |---|---|---|---|
    | Korean | how it's read | 갔어요, 가요, 갈 거예요 | how it's read |
    | English | how it's said, for some (below) | went, goes, will go | nothing |
    | Spanish, Italian | a noun with its article: la biblioteca | with "I": fui, voy, voy a ir | nothing |
    | Japanese | how it's read | 行きました, 行きます (it has no future) | how it's read |
    | Chinese | túshūguǎn | none, so there are no Past Form cards | its pinyin |

  - **How it's read is what beginner's books in the reader's own language show** (`core/readings.ts`, shared):

    | Learning | Speakers of | |
    |---|---|---|
    | Korean | English, Italian, Spanish, Chinese | our letters: gada |
    | Korean | Japanese | katakana: カダ |
    | Japanese | English, Italian, Spanish | kana and our letters: としょかん · toshokan (a sentence only our letters) |
    | Japanese | Korean, Chinese | kana: としょかん (a sentence with a space between its words) |
    | Chinese | everyone | pinyin |
    | English | Chinese, Japanese | phonetic symbols: /ˈlaɪbreri/ |
    | English | Italian, Spanish, Korean | nothing |

    It's the same everywhere a reading shows: words, sentences, hints, notes, exercises, Translate. What's kept is the same for all of them,
    and the app works out the rest. "Romanization" further down in this guide means this line.
  - **Nothing says "Korean" for another language:** a text names the language ("Past form in Spanish"), or shows a sample of it.
  - Words of the language are marked as its own everywhere, titles included, so they get its font: Japanese and Chinese have their system
    fonts on every page, as Montserrat has none of their characters. They wrap anywhere; Listen never stands alone on a line.
  - **Show Word In** (Hangul, romanization or both) and a guide's **Show Romanization** are only there for a language with another writing:
    Show Readings in Japanese, Show Pinyin in Chinese.
  - In a guide's notes everything in the language is bold, so it's what can be tapped. Particles and endings are explained like Korean's.
  - The word of the day skips words that are written the same in the learner's own language.
- **Learning several languages.**
  - **One language on screen at a time.** Every guide, word, note and saved translation belongs to a language, and only the
    ones in the language they're learning show.
  - **Separate for each language:** level, accuracy, answers, words practiced and mastered, best streaks, and the free
    plan's 2 guides and 50 words.
  - **Shared:** the day streak, Days Studied, the 14-day chart and friends. Each day also keeps which languages it counted
    for (at least one right answer in it, like the streak), so we can say "40 days of Korean in 2026".
  - **Changing it**, in Settings → Languages. The database holds everyone to it:

    | | Free | Pro | Max |
    |---|---|---|---|
    | How often | once a month | once a month | any time |
    | My Words | deleted | those no guide uses are deleted | carry over, translated |
    | Study guides | deleted | put away with their words | put away |
    | Streak and stats | stay | stay | stay |

    The first change has no wait, and the choice at sign-up isn't a change. Swapping the two (Korean from English, to English from
    Korean) is the month's change too, as the one they learn changes with it. What's put away comes back with its language.
    When Max ends, they keep the language they're in, and the others are put away, not deleted.
  - **Free and Pro are asked first,** after Switch: "Change to Spanish?", what's deleted with its numbers, what comes back or stays, and
    "You can change again in 30 days." When Your Language changes too, it's "Change Your Languages?", and starts with "Korimal will
    be in 한국어, and you'll learn Spanish." Under a divider: what Max keeps, with Upgrade to Max. Then Cancel (what they picked stays,
    but nothing changes) and Change Language, outlined in red like Delete Account. After a change the select is locked (grey text and no arrow), with "You can
    change it again on Jan 24." by Switch. On Max, Switch just changes it.
  - **My Words on Max** are translated a few at a time and show up as they come, with one muted line and a globe above them:
    "Translating 34 words to Spanish…", or how many are still to come when it can't be done now. Words that are built in for
    the language, or that it has no everyday word for, are left out. A translated word says what it was under its meaning
    ("Translated from 도서관, Korean"), and one in our alphabet (Spanish) has no reading, as it would be the same again.
    Deleting a word deletes it only in the language they're in, and says so.
- **Tone:** tu in Italian, tú in Spanish (Latin American, and answers from Spain count too), 你 in Chinese, です・ます in
  Japanese, 해요 in Korean (and no particle after a blank that could end either way: "단어 카드 대결: {friend}").
- **Every new text is in all six languages** and works in the longest: Italian and Spanish often need a third more room
  than English. Every app's tests fail while one is missing. `npm run suite languages` opens every
  screen in each language: the web's on two phones and a laptop, Android's at 360 dp, the iPhone's on three devices.

## 6. Controls

- **Segmented control:** a field-coloured capsule track. The chosen segment is inverted (Text fill, Base text).
  Three or more choices that don't fit a phone become a select ("Show Word In"). On the web a segment is as wide as its
  label with 12 px on each side, and they share what's left. Four that don't fit on one line make two rows of two
  (Create Guide's Timeframe). An iPhone's segments are equally wide; only the Timeframe's four are as wide as their labels
  need.
- **Select:** one shared style per platform. Web: the global `select` rule (`--select-pad`, see `CLAUDE.md`; a locked
  one has no arrow); Android: `SelectRow`; Apple: menu `Picker`, and `SelectRow` in a card.
- **Switch rows:** the label wraps rather than running up to the switch (24dp gap on Android).
- **Text fields:** capsule, the Field colour, no outline until focused (then the accent at 16%; red for a wrong
  answer), no autocorrect for answers and usernames, and the placeholder in Text 2 (set it: Safari's own placeholder
  grey is much lighter, which makes the white box look faded). Apple's placeholder can't be restyled (pale on iPhone), so answer
  boxes draw their own (`answerPlaceholder`). Never Material's grey outline or a
  `surface` fill.
- **Answer boxes** (Today's quiz, a word's quiz, flashcards, Past Form) are one size everywhere: 44px tall with 1.1rem
  text on the web, `titleMedium` on Android, `.title3` at 44pt on Apple. A flashcard's is centred; it isn't bigger.
- **The keyboard:** on phones and tablets (Android, iPhone, iPad, the web on a touch screen) nothing focuses an answer
  box on its own, so the on-screen keyboard only comes up when the box is tapped. With a mouse and keyboard (the web on
  a computer) a flashcard's box is ready to type in.
- **Small meanings in hints:** at the levels that get them, every word of a hint has its meaning under it in the learner's language, but the
  one being asked about.
  - It's the meaning the word has in that sentence: 차 is "tea" in "차를 마실 거예요", and 써요 "to wear" with 안경. The sentence's
    translation tells which (`meaningIn`), and a verb's can come from the noun before it (`hintWords.json`).
  - An ending is in brackets behind it, as "(past)" always was: 매워서 "spicy (so)", 자리예요 "seat (is)" (`koreanForms`).
  - Claude gives them for the sentences it writes, word by word. Without them the app works them out; a word it doesn't know has none.
- **Word levels:** every word has one of the learner levels: Beginner, Upper Beginner, Intermediate, Advanced.
  Built-in words take theirs from the National Institute of Korean Language's Basic Korean Dictionary grades (초급
  split into Beginner and Upper Beginner, 중급 Intermediate, 고급 Advanced; phrases the dictionary doesn't grade are
  judged on the same scale). Claude gives one to each word it adds to My Words; words added before levels have none.
  Levels aren't shown on words; they choose the word of the day and filter flashcards.
- **Built-in words:** 1,000 (421 Beginner, 279 Upper Beginner, 167 Intermediate, 133 Advanced), built from
  `Tools/words/*.txt` in the iPhone repo by `wordgen`, one line per word ending in its level, and copied unchanged to
  the web and Android. English, Italian, Spanish, Chinese and Japanese have about 1,200 everyday words each, with levels on their own
  language's scale, built from `Tools/languages/learn` there. The database's table has a language, a word and a level per row.
- **Profile's About the App:** the logo, Korimal, then the version and "© <current year> RezPoint Inc." (RezPoint Inc.
  a link to its site in the same muted text, not highlighted; underlined on hover on the web), each on its own centred
  line, version first, on every screen. No word counts, and no Credits card.
- **App icon (iPhone and Android):** four, each phone its own. Pro and Max choose; the website has none.
  - **Default** (everyone): the logo. **Dark Mode** (Pro): a black background, the bubble in the logo's gradient, black rings. **Rainbow** (Pro):
    the logo on `#FF3B30` → `#FF9500` → `#FFCC00` → `#34C759` → `#22B8C7` → `#5B4FE9` → `#C04BE0`, corner to corner. **Max** (Max): the logo with
    the Max badge's sparks on its background. All in `app-icons.json`; `Design/make-icons.js` in the iPhone repo draws the home screen's icons
    from it, and the apps draw the logo from it.
  - A double tap on the logo in About the App opens **App Icon**, a bottom sheet: the icons at 72 (84 on Android) with their names under them, two
    by two (four across where there's room), the chosen one ringed in the accent like a profile picture. One that isn't included has the plan's
    pill on its corner ("Pro", "Max") and opens Upgrade. A single tap still only blinks. A screen reader has the logo as a button, App Icon.
  - The logo in About the App and on the splash is the chosen icon. The sign-in and sign-up pages keep the default.
  - Without the plan it came with, the icon is the default again. iOS says itself that the icon changed; on Android the new one is on the home
    screen once the app is left, as changing it closes the app.
- **Word of the Day by level:** everyone at a level gets the same built-in word each day, from that level's words.
  A level with fewer than 365 words also uses the level directly below it, never further (shared rule `levelPool`):
  Beginner 421, Upper Beginner 700, Intermediate 446, Advanced 300.
  The learner's level is worked out from known words, as in Stats. A quiz already saved for today keeps its word, so
  moving up a level mid-day doesn't change it. Reminders and widgets use the same word (a widget set to a word type
  picks that type from the level's words).
- **Quick Round,** a card above New Round, has rounds that start with one tap: **Repeat Last Round** (↻, "10 cards") and
  **Recently Added Words** (My Words' icon, "4 from the last 7 days"). Both are glass, with the icon and two lines at the left, side by
  side where they fit and under each other on a phone. Each is there only while there's something to practice, and the card only with
  one of them.
  - A repeated round has the same cards, in the same forms and with the same timer, in a new order. The device keeps it, for the
    account that's signed in. A word deleted since is left out, and a duel isn't kept.
  - Recently Added Words takes what was added to My Words in the last 7 days, as many as Cards per Round says.
- **New Round grows with the learner's level** (`core/rounds.ts`, shared). Under Word Types come Word Level (All, then every level up to
  their own) and Forms (Dictionary, Past, Present; not in Chinese), as chips to pick several of. Both are saved with the account:

  | The learner is | Word Level | Forms |
  |---|---|---|
  | Beginner | not there, as All would be the same as Beginner | not there |
  | Upper Beginner | All, Beginner, Upper Beginner | not there |
  | Intermediate | All, Beginner, Upper Beginner, Intermediate | Dictionary, Past, Present |
  | Advanced | All and all four | Dictionary, Past, Present |

  - All means every level up to theirs, so a round never has built-in words from above it.
  - Both are for the built-in words. Someone's own words are in every round they pick them for, whatever their level, as they were added.
    So with My Words chosen, neither row is there.
  - A choice saved before that their level doesn't have counts as not made.
- **A flashcard round is a deck:** up to two blank card backs peek out under the card in front, each 10 lower and a
  little narrower (95%, then 90%, anchored at the bottom), fewer as the round runs out (none on the last card).
  Moving on (→, Next, Enter, or a swipe once the answer shows), the card swipes off to that side, tilting, and drops
  behind the deck as it fades, while the next card rises from the first back into place (about 0.4s). With reduced
  motion, the next card just appears. Submitting or "I don't know" turns the card over in place.
  In little room the card stays under the header and never goes behind the keyboard's buttons. On the iPhone everything is lower then
  (a small iPhone, and any with the keyboard up, where the line about swiping goes too), and where that isn't enough the page scrolls to
  the buttons, as on Android.
- **Round Complete ends** with New Round (prominent, Flashcards' icon; Back to Guide or Back to Friends when it came from there) and
  Repeat Round (glass, ↻), side by side where they fit. Not after a duel, which is played once.
- **Round Complete's streak badges** show what the round did: a green flame and the new number when the round raised
  a word's streak, a red flame when it lowered it ("Streak up to 3" / "Streak down to 0"). A streak that didn't move
  (0 stays 0, or a duel, which doesn't touch streaks) shows the badge as everywhere else.
- **Flashcard shortcuts (web)** work while typing in the answer box. Alt+H (⌥H on a Mac keyboard) shows the hint;
  Alt+L (⌥L) also listens to its sentence; Ctrl+L (⌃L) listens to the card and Ctrl+D (⌃D) is "I don't know". The
  round's ? button lists them. Android with a keyboard has Enter, Alt+H and Alt+L.
- **A button waiting for input** (the ✓ before anything is typed) is faded to 45%, keeping its colour and icon. Never
  invisible: a disabled `.glassProminent` can lose its tint, so Apple fades it with `.opacity` instead of
  `.disabled`, and the action ignores an empty answer.

## 7. Icons and marks

- Outlined circle marks show a result:
  - ✓ green: Correct!, right;
  - ✕ red: Incorrect, wrong, decline or cancel;
  - ? yellow: Didn't Know.
- A quiz result is two lines: line 1 is the mark and the status (Correct! / Didn't Know / Incorrect) with the
  practice mic on the right; line 2 is the answer. Never "The answer is …".
- **Listen** is a speaker in the accent purple in all three apps, like the microphone. In a phone's row of round buttons
  (My Notes) it matches the buttons beside it.
- **The voice** (Profile → Settings, on phones) has the language in its title ("Spanish Voice"). An iPhone's standard Korean voice doesn't
  pronounce Korean well enough to learn from, so Korean is only read aloud with Apple's enhanced one: until then Listen opens the steps to
  get it. The other languages are read by the best voice there is, and Get a Better Voice stands under Play Sample while that's the
  standard one.
- **The practice mic** says whether you said the word right, as often as you like: each try shows a green ✓ or a red ✗
  beside it. It uses the device's own speech recognition, and nothing is saved or scored. It hides where the device can't
  listen.
- **Under a word** (Today's word of the day and a word's sheet): Listen, centred, on its own.
- **A friends row** (Profile, the top of a friend's page, and the friend pickers): each friend is a 52 picture with a
  caption under it in the main text colour (black, not grey), 68 wide, with 4 between friends. The caption is the first name (or @username) whole up to 12 characters, else 11 and "…",
  in a size that fits: 12 for up to 7 letters, 11 for 8, 10 for 9–10, 9 for 11–12, 8 beyond (Hangul and other wide
  letters count as two). The shared rule is `friendCaption` (friends cases, "captions"). A ring outside the picture
  (purple, 2.5) marks the friend whose page is showing, or a picked friend, whose caption turns purple and bold;
  a picked one also has a small purple ✓ at its bottom right.
- **Profile's Friends row:** friends' pictures (scrolling sideways), then three round 52 buttons in each platform's
  own style (iPhone and iPad liquid glass tinted purple, Android Material filled tonal in purple, the web accent-tinted):
  ⚡ Challenge Friends (only when you have a friend), 👥 Friend Requests (with its red count) and + Add Friend. On
  phones (iPhone, Android under 600dp, the web without the sidebar) the three buttons sit on their own centred line
  above the friends, who get the full width; elsewhere they end the friends' line. ⚡ opens
  "Challenge Friends" (a page on iPhone, iPad and Android, a sheet on the web): a friends row to pick from (tap a
  picture to pick it, again to unpick; up to 5, then the rest fade), then the same two choices and Start as Challenge
  Friend on a friend's page. No explanatory line. The choices fade with "Pick at least one friend." until someone is
  picked.
  Each choice keeps the height of its longest text (its other texts sit hidden underneath), so picking or unpicking
  friends never resizes the sheet or the friend page.
- **A friend's page:** a page of its own (pushed, with Back), never a sheet, opened from a friend's bubble or a row in
  Friend Requests. On a friend's page, a row of your friends' pictures and first names runs across the top (scrolling sideways; on a
  wide web window it's a column at the far left instead, under Back, sticky and scrolling on its own, so the page fits
  without scrolling), as on Profile; the friend shown is outlined in purple, and tapping another shows theirs on the same page (Back still
  goes back to where you came from). Top right, a round ⋯ ("Jin Options") opens a menu: Remove Friend, Block and Report, all red text
  with no icons, each asking first as before. A request has only Block (incoming) or nothing (sent; Cancel Request stays a red-outlined
  button on the page). From the top:
  - the picture, the name, @username and the level badge;
  - for a friend, the record together as two plain lines, not in a card: a small-caps label (DUELS, CHALLENGES) and
    "4W · 2L · 1T" (the T only when there's a tie). The server keeps the counts, so deleting a duel doesn't change
    them;
  - Decline / Accept for an incoming request, Cancel Request for a sent one;
  - every duel and challenge this friend is in (1-on-1 or a group), newest first, as a plain list from edge to edge (no
    card), a thin divider between rows, like Mail's (a native list on iPhone and iPad). One of each kind per group of
    players: starting a new one deletes the last one of that kind for that group. A row: the icon, the title
    (Flashcard Duel, or "3-Day", "7-Day" or "14-Day Endurance Challenge"), for a group "With Ana and Ben", then the status in
    grey ("Ana 9 · You 7 · Ben 5 · Ana wins"; a group lists the best first), and ›. On iPhone, iPad and Android a row
    keeps only ⚡ Play (purple, round, a duel you haven't played) and Accept (a challenge invite) on its right; tapping
    the row opens its page. The web keeps its row buttons: a round glass leave icon (a door and an arrow; Cancel Duel, Cancel Challenge) and ⚡,
    each named for screen readers and with a tooltip; Decline, Accept and Leave stay text;
  - **Swipe left (iPhone, iPad, Android)**, as in Mail and Gmail: one red action, by state. Unfinished duel: Cancel
    Duel. A challenge you started that hasn't begun: Cancel Challenge. An invite: Decline. A running challenge you're
    in: Leave. Anything finished: Delete (a trash; only from your own view). The row sits on the page's background,
    so nothing red shows until it moves;
  - **Cancel Duel** on any duel not everyone has played, for every player. It asks first ("Cancel the
    Duel?", "It's deleted for both of you / everyone and doesn't count in your record", Cancel Duel / Keep);
  - a duel set up by a newer app than yours says "Update Korimal to play this duel." and has no Play Duel;
  - Challenge Friend (purple). On iPhone, iPad and Android it opens a page of its own: Back at the top left leaves it
    without starting anything, ⚙ (Challenge Settings) at the top right. On the web it opens on the friend's page, with no ✕:
    it closes when something starts, on switching friend, on leaving the page, or with Esc. From the top: **With**, on one line: the small-caps
    label, each player's picture (36; this friend always, the others with a small ✕ and a tap takes them out), then a
    round glass + (Add Friends) while there's room, which opens a sheet, "Add Friends" (✕ at the top left, a purple ✓ for Done at the top right, never the word), with a friends row to pick from
    (up to 5 friends in all); the two choices (Flashcard Duel, and the Endurance Challenge named by its length, e.g. "7-Day Endurance Challenge"),
    white glass cards with a soft shadow, never grey, whose text follows your challenge settings ("5 words, the same
    for everyone… 20 seconds a card, hints on."); one that can't be started now (one still open with the same group)
    keeps the same card, can't be picked, and its icon and name fade, but not the line that says why. **Pick, then Start:** tapping a choice picks it
    (a purple ring and a ✓ in its circle; tap again to unpick), and a purple **Start** at the bottom, faded until a
    choice is picked, starts it: a duel opens its round straight away, a challenge is sent. Start fills the bottom on its own. On the web
    ⚙ sits at the top right: at the right end of the With row on a friend's page, and in the header of the Challenge
    Friends sheet (across from ✕).
- **Challenge Settings** (the ⚙ in Challenge Friend): a sheet, a purple ✓ (Done) at the top right, never the word, with no explanation
  text. Two small-caps titles: DUEL SETTINGS over Hints: One per Card (switch), Time per Card (Off, 10 s, 20 s, 30 s)
  and Cards per Duel (5, 10, 15, 20); ENDURANCE SETTINGS over Challenge Length (3, 7, 14 Days). Each segmented control
  has its name over it in grey. Saved with the account, separate from Flashcards' own settings; the defaults are no hints, no timer, 10
  cards and 7 days. A duel or challenge keeps the rules of whoever started it.
- **Examples (Usage and Tenses, a word's sheet):** Listen sits on the right of the example, in line with it and
  centred against its lines; never on a line of its own, never left-aligned.
- **A duel's or challenge's page** (iPhone, iPad, Android; tapping a row): titled Flashcard Duel or N-Day Endurance Challenge,
  with the row's swipe action (Cancel Duel, Cancel Challenge, Decline, Leave or Delete) as a red icon at the top right, never text: the leave icon (a door and an arrow), or a trash for Delete;
  after it runs, the page goes back. A duel you haven't played or a challenge shows its players, status and ⚡ Play
  Duel or Decline / Accept in a card. A duel you've played shows its review, below.
- **Friends who learn different languages** duel with the same words, each in the language they learn: one sees 가다, the other "ir",
  and each types what it means in their own language. The most right answers win.
  - The words are then built-in ones that every language has a short word of its own for (426 of the 1,000, in `learn/duels.json`, made by
    `Tools/languages/learn/build.mjs`). What's right is any meaning of the word shown: "hacer" is to do and to make.
  - Such a card is like any other in that language: what's under the word, its hint and its Listen.
  - Challenge Friend says "Each of you gets them in the language you learn.", and for an Endurance Challenge "Answers in every language
    count."
- **Duel Review:** tapping a duel you've played (the row ends in ›) opens a page: "You 6 – 2 Jin" and who won (or
  "Waiting for Jin to play"); a group shows everyone's score, best first, instead. Then a card with a row per word: the
  Korean, its romanization · meaning and Listen, then "You" and each other player's answer with ✓ or ✗ ("I don't
  know" for none). Others' answers show only once everyone has played: "Not played yet" for one who hasn't, "Shown
  once everyone has played" for one who has. Someone who had the words in another language has theirs in grey before what they
  typed: "jugar → to play".
- **Deleting a finished duel or challenge (no Clear):** swipe the row left on iPhone, iPad and Android (Delete, above),
  or its page's Delete. A trash button at the row's end on the web. It goes at once, only for you.
- **A word's streak** (word lists, Best Streaks): a flame and the current streak, grey; orange (filled on iPhone, iPad
  and Android) once the word is known (right 3 times in a row at some point; it stays known after a miss); a green
  seal with a check, symmetrical, once mastered (5 in a row now).
  - It says whether they know what the word means. So an answer in a guide's form (Past Form, -서 (so)) leaves it alone, and so does a wrong one
    on a Past or Present card: it counts for the day only (`countsForWord`, shared).
- Streak star (Today): 70 px on the web, the day count inside at 19% of the star's size (15% for three digits). In the apps'
  top corner it's 52 dp and 48 pt, with the count at 22% (17%), so it's as easy to read.
- **The Day Streak** (the star, the practice reminder, the connector) counts days with at least one right answer:
  Today's quiz, flashcards or a guide's flashcards. A wrong answer or "I don't know" alone doesn't keep it, but still
  counts everywhere else in Stats (Days Studied, the last 14 days, words practised, accuracy). Stats shows the
  **Longest Day Streak** instead: the most such days in a row there have ever been, the current run included.
  A duel is a game with a friend: its answers count only for the duel, not for the Day Streak, a word's streak or
  Stats.
  Today's practice reminder stays on until today has a right answer.
- Red dot (13px with a 2px card-coloured ring) means something is waiting. A red count capsule shows how many
  (Friend Requests).
- Web icons: `components/Icon.tsx` (2px strokes, round caps). Android: Material Rounded (filled) and Outlined (marks).
  Apple: SF Symbols, plain and `.circle` variants for marks.

## 8. Page headers

- **Web:** `Page` header (`.page-header`): Back on the left, round actions on the right, a 2rem title. It scrolls with
  the page. On a computer it's always 104 px high (`--head`) with everything in its middle, so Back, the title, the actions and the
  sidebar's logo and ☰ are on one line, and every page starts at the same height. The title is 2.6rem and gets smaller to stay on one line; a
  longer one takes two lines, small enough for the same 104 px.
- **Android:** `Page` (`ui/Page.kt`): the same. The header is the list's first item and scrolls away; nothing is
  pinned. Behind the status bar is a strip of the page's own background (`washBackground()`, lined up with the
  window), so it can't be seen and scrolled cards disappear under the clock. Never a lighter or white band.
- **Apple:** the system large title, which collapses into the navigation bar. One too long for its line gets just small
  enough to fit (`fitTitle`), never cut off.
- **Today (iPhone, iPad, Android):** the greeting is its title, on the same line as every other page's, and the streak star is
  at the top right, where they have their buttons. A name too long for that line goes on the next one, whole: "Welcome Back," and
  under it "Maximilian-Alexander". The web's phones centre the greeting, with the star under it.
- **A guide's centred title (Android, iPhone)** takes two lines between the buttons, getting smaller until they hold it.
- **Offline (iPhone, iPad, Android):** while the phone has no connection, a small muted capsule with a crossed-out cloud
  (Apple: `wifi.slash`) and "Offline" stands beside the title, or centred under it where the title is centred (a guide's
  page). On iPhone and iPad it's under a large title, where a subtitle goes, and on Android under one that needs its line.
- **Free accounts:** Upgrade to Pro, compact and centered right under the title, only on pages with a Pro limit (Study
  Guides, My Words). Not on My Notes. On the web's wide screens, it's in the sidebar instead (above the
  profile), compact and centred: the same size as Start Free Trial.

## 9. Words

- **Statuses:** Correct!, Correct after N misses., Incorrect, Didn't Know.
- **Plan words:** Upgrade to Pro, Start Free Trial, Monthly, Yearly, 2 months free, Manage Subscription, Cancel
  Subscription, Resume Subscription, Keep Pro, Restore Purchases, Welcome to Korimal Pro, Opening Checkout…, Pro.
- **Friends:** Incoming Friend Request, Sent Friend Request, Friend Requests (Incoming / Sent), Add Friend
  (usernames only).
- **Translate (the web's card, a sheet on phones and tablets):** Korean ⇄ Your Language ("English" below stands for it).
  Both can be typed or said.
  - **Where it is:** in the guide's right sidebar on a wide web page (1140 px and up, less when it's zoomed) while that's open.
    Anywhere narrower (a phone, a tablet, the web zoomed in), a Translate button on the guide page opens the whole
    card: on the web the round button above Notes (a sheet under 900 px, a floating panel above that; no card at the
    bottom of the page), on iPhone/iPad a Translate button (`translate`) in the toolbar that opens a sheet (Done to
    close), on Android a round Translate button (`Translate`) before Guide Options that opens a bottom sheet. Each has
    your words, the AI translation, Listen and Save (to My Notes → Translations, tagged with the guide and day).
  - **On Study Guides, with Pro and Max:** a round Translate button (the same sign, 文 and A) left of +, which opens the same
    card in a sheet (a floating panel on a wide web page). What's saved from there has no guide.
  - A form's own meaning comes before its grammar note: 했어요 shows "Past of 하다" then **to do**.
    Any other form of a word the app has is explained from it too, as in the notes: 많아서 is "많다 + -서 (so)" then **to be many**.
    The bold line is always what the word means. A noun's particle is above it, with what it means (학교에서 is "학교 + 에서 (at / from)"
    then **school**); a topic, subject or object marker isn't named (기분이 is "기분 + 이" then **mood**), only where it's the reason an
    answer is wrong.
  - **From Your Words opens the word**, in both directions: the explanation is a row at least 44 px (48 dp) high with a
    muted chevron at its right, and a tap opens Usage and Tenses for the word it comes from (마셨어요 opens 마시다). On
    the phones that page is a sheet over Translate. An ending or particle on its own (은/는) has no word, so it's plain
    text with no chevron.
  - **Typing picks the direction:** Hangul is Korean → English, any other letters English → Korean. Once the swap button has
    picked it, that decides until the text is cleared.
  - Romanized Korean ("gayo", "yeohaeng") is read as the Korean it spells: the Korean, its romanization and Listen on
    top, the direction switches to Korean → English, then its English (from your words, else the translator).
  - It stays English when every word is English in your words, when it's one syllable ("son" is son, not 손), or once
    the swap button has picked English.
  - When the translator turns romanized text into Korean, that Korean shows the same way, with its English.
  - **Where a translation comes from:** your words first; else the AI translation (the translate function, on
    Groq); else the device's own translator (Apple Translation, ML Kit on Android, the browser's in Chrome and Edge).
    Translate works in every browser this way.
  - **An AI translation** shows the translation, then, when there is one, a muted line "Dictionary form: **가다** ·
    to go" and a one-line note on what the ending or particle adds, then a small muted "AI translation" label
    (0.75rem, Text 2), so learners know it can now and then be wrong.
  - When neither can translate: "Couldn't translate this right now." (on a phone with no connection, "Couldn't
    translate this. You're offline.").
  - **AI translations a day:** 30 for each account, 100 on Max (the translate function counts them). Text that was translated
    before doesn't count. After that the device's own translator is used, and where there's none (most browsers, a phone
    that hasn't downloaded it) it says so, on the web and Android also in the word pop-up (an iPhone's opens Apple's
    translator): "You've used up today's AI translations. You'll get more in 5 hours."
  - **Offline (phones):** your words answer as always, else the phone's own translator once it has Korean. For Pro,
    Android downloads it by itself on Wi-Fi; on iPhone and iPad, where Apple's translator asks first, Pro has Download
    for Offline at the bottom of Translate until then.
- **Word pop-up in the notes (all apps):** a purple form that is a line's whole example sentence shows the English the
  line already gives, with a small muted "From the notes" under it, and no Translate (`noteMeaning`, shared). Any
  other purple form not in your words shows Not in your words and Translate.
  Translate asks the AI with the form's line as context (only the Korean of a bullet), then shows its translation with
  the same dictionary form, note and "AI translation" label; the device's translator is used when the AI can't answer. A
  translated word keeps its translation until the app is closed: opened again, the pop-up shows it at once.
- **A guide's overview folds (all apps):** its points sit under an **Overview** row in the guide's card, with a list icon
  (web `listBullet`, Apple `list.bullet`, Android `FormatListBulleted`) and the same arrow as a day's Notes and Practice.
  It's open before the guide starts and on its first day, closed from Day 2 on, and that isn't remembered. The progress
  bar, "x of y tasks · z words" and All Vocabulary Flashcards sit below it and always show.
- **The guide's right sidebar (web, wide screens):** Translate on top, then Days, always beside the page while it
  scrolls. A round button right of ⋯ closes it and opens it again: an arrow that leaves (`leave`), or one that comes in (`enter`)
  while it's closed. Then the page has its room, the arrows beside "Day 2 of 7" go from day to day, and Translate has its round
  button above Notes. This browser remembers it, for every guide. Where there's no room for it (under 1140 px, or zoomed in)
  Days is under the page, Translate has its button, and there's nothing to close. The column always reaches down to 32 px above the window's bottom (under the title at first, the window's
  height less 64 px once it sticks) and never scrolls itself: Days fills the rest and its list scrolls inside the card;
  a long translation scrolls inside Translate. Neither shows a scrollbar, like every other scrolling area. When the
  Notes button sits over the Days card's corner, the list keeps room at its end so the last day can scroll clear of
  it; with the button beside the content, it keeps none and only scrolls when its days don't fit.
- **Tables in guide notes (all apps):** a pipe table (a header row, then a `|---|` row) is drawn as a table of at
  most 5 columns: the header row tinted with the accent at 16% and bold, the other cells white, thin divider lines,
  12pt corners. A column is as wide as its longest line needs. A cell is at most about 13em (190pt) wide and wraps (one with an example 16em on the web); a cell's "(romanization)" or meaning ("마시다 (to
  drink)") after its Korean shows as a muted second line (`cellParts`, shared). Whole examples in a cell, and several forms
  ("가다 → 갔어요 (gasseoyo) · 좋다 → 좋았어요 (joasseoyo)"), show like any other example (Examples, below), each under the one
  before it (`cellExamples`, shared); a form that has no romanization in the table gets none. A table too wide for the card scrolls
  sideways inside its own box; the page never scrolls sideways. On small phones the web's cells and text are a little
  tighter, so three short columns fit without scrolling. A pipe line with no `|---|` row under it stays an
  ordinary line.
- **Right-click in a guide day (web):** Goals & Tasks, Notes, Practice and Vocabulary share one small menu: Add Note to
  that section, and Copy and Translate for what's selected. On an answer to tap (a chip, a row or a tile), whose text
  can't be selected, they take its Korean. A text box keeps the browser's own menu, and so does Shift + right-click.
- **Practice (a guide day's exercises, and its only exercise section):** a "Practice · N" section after Notes, closed at
  first like the others, with the day's overall "right / total" at its right (green once all are right). Each part
  shows its title, "X / Y correct" at the right (green once complete), its instructions muted, then its items, each a
  card (a numbered accent circle, the prompt, and Hint at the right when there is one, which shows a muted 💡 line).
  On phones the answer (chips, rows, tiles, microphone, marks) uses the card's whole width under the prompt, 10 px
  apart, with 12 px inside the card; on wider screens it lines up under the prompt's text.
  A section's instructions are one short muted line (the connector allows 80 characters, no examples). Chips and
  marks only change on hover where there is a mouse.
  - **Nothing needs typing** (many learners have no Korean keyboard). Options and tiles come in an order fixed per
    item (`practiceShuffle`, shared, seeded with the day's id and the item), the same on every device and visit.
  - **Choice items (quick picks):** the options under the prompt, as chips or rows (`choiceRows`, shared):
    - **Chips** when every option is 10 characters or shorter: pills (white, thin edge, bold Korean). The edge has to be seen on a
      white card: Text at 16% on Android. After a pick,
      Listen follows them.
    - **Rows** when an option is longer or has romanization: each option a white rounded field across the card (12 px
      corners, a thin divider border), 6 px apart. The "(romanization)" at the end of a "Translate: …" option goes muted
      on a line of its own under the Korean (`optionParts`, shared). After a pick, Listen is at the right row's right end.
    - A prompt with a blank (`집__ 있어요`) shows an underlined gap in the accent colour that takes the pick.
    - A pick is saved and locks the item: it turns green (✓) or red (✗), and the others fade to about half. A wrong pick
      also marks the right one: a chip is outlined green (2 px), a row turns green (✓). Try Again under it opens the item
      for another pick, which replaces the saved one; a right pick stays.
    - **Why it's wrong** is between the options and Try Again, small and muted with the hint's bulb: the guide's own reason (`why`), else
      the rule that decides it ("파티 ends in a vowel, so it's -였어요. After a consonant it's -이었어요."), else what both words mean, each on
      a line, the picked one in red and the right one in green. Nothing shows when neither the guide nor the app is sure (`whyWrong`, shared).
    - The wrong options are near misses (the wrong particle, tense, verb form or a similar word, or one such slip in a
      whole sentence). The connector refuses two options that read the same out loud (아니에요 and 안이에요).
  - **Tiles items:** an answer line (a white field, dashed and empty at first) with the round accent ✓ (Check, faded
    until a tile is placed) at its right, and the tiles as pills under it. A tapped tile moves into the line
    (accent-tinted) and leaves the row below; tapping it in the line puts it back. ✓ checks the order exactly (trap
    tiles left over don't matter): the line turns green (✓, with Listen) or red (✗) with "Answer: …" and Listen
    under it, why it's wrong as under a wrong pick, then Try Again. Who did it can be left out where people do that (우리 in "우리 술 많이 마시고 이야기했어요"): the line is
    green, and the whole sentence shows under it as "Answer: …" with Listen. Not when the item is about that word (저는 or 제가).
  - **Say It items:** a round accent microphone (36 px; red while listening on iPhone and Android, pulsing on the web)
    and "Say It"; once heard, "You said: …" in green with ✓ and Listen, or in red with ✗ and "Answer: …" under it.
    Saying it again tries again. What was heard is compared by `normalizeAnswer` (shared): one Unicode form,
    "(romanization)" dropped, case, punctuation and every space ignored (speech recognition often spaces Korean
    wrongly). Where the device can't listen (a phone with no connection, say), or the microphone isn't allowed, it
    works like a reveal item. Older typed items (mode `type`) are Say It items.
  - **Reveal items:** "Tap to Show Answer", then the answer in the accent colour with Listen, and two round buttons
    at its right, ✓ (Got It, green) and ✗ (Missed, red), 34 px, faded to 35% until chosen; either can be changed.
  - **Free items:** a white text box ("Write or say your answer") with a microphone under it that fills the box, and
    Check in Translate (a glass button at the right, where it stays), which opens Translate with what was written and translates it; a muted
    "✓ Checked" then comes under the button, at the right edge too. Sample Answer shows the guide's answers. Free items aren't scored.
  - Every attempt is saved and synced (`practice_attempts`), so the day shows each item's latest answer and mark on
    every device. A section's score counts every item but free ones whose latest attempt was right.
- **Examples in the notes (all apps):** every example looks the same, in a list, a tip, a table or a plain line: the Korean, its
  romanization muted under it, then the translation, each on a line of its own, and the next example 6 px below.
  - Two sentences on a line are two examples, and so is what's listed with " · " between, which then isn't shown. Two forms of one
    word stay together: "오다 → 와서", with one romanization. What a line says before an example ("Example:") is on a line above it, and
    what it says about one ("ㅡ drops") is where a translation would be. In a table, or where words are listed, the translation counts
    without a dash too: "가다 (gada) to go".
  - No brackets and no dots are left in an example. A sentence that mentions words ("because 네 (your) and 내 (my) sound almost the
    same") isn't one, and stays as it's written: a line is all examples or all text (`noteExamples`, shared).
- **Newer guide days (`notes_format` 2, saved by connector 1.15 or later):**
  - **Listen:** an example has Listen (accent, 16 px) at the end of its Korean; in a table, when it has a translation.
  - **Long notes fold:** notes over 400 words (`noteWordCount`, shared, the connector's own count) fold into their
    `## ` sections. Each heading is a full-width row with a chevron at the right and a thin divider above it; a tap
    opens or closes what's under it. Sections start closed; whatever comes before the first heading stays open.
- **Dialogues in notes (all apps):** a `:::dialogue` block is drawn as chat bubbles. The first speaker is on the
  left, in a white bubble with a thin border; the next is on the right, tinted with the accent. A third speaker goes
  left again, and a line with no speaker stays on the side of the one before it. Bubbles have 16 px corners, with
  4 px at the speaker's bottom corner, and leave at least about 20% of the width free. The speaker's name is small,
  bold and muted above the bubble. Inside, each sentence is an example with Listen, as on newer days.
- **Callouts in notes (all apps):** `> [!tip]`, `> [!mistake]` and `> [!irregular]` are boxes with 12 px corners,
  tinted 10% with their colour and a 30% border of it: a tip in the accent colour (bulb icon), a common mistake in
  red (✕ in a circle) and an irregular form in orange (flame). The title is bold beside the icon: the one written
  after the marker, else "Tip", "Common Mistake" or "Irregular". Inside are notes like the rest.
- **Show Romanization (per guide, in Edit Guide):** on by default. When off, the "(romanization)" after Korean is
  hidden in that guide's notes, tables, dialogues, callouts and Practice prompts, hints and options, and the
  romanization lines under examples go too (`withoutRomanization`, shared). Only brackets that sound like the Korean
  before them go (`isRomanization`, shared): a meaning ("마시다 (to drink)") always stays.
- **Day types and minutes:** a homework, lesson or review day has a small tag beside TODAY: capitals, extra bold,
  a pill tinted 14% with its colour (homework orange, lesson accent, review green). A day with `minutes` shows
  " · 60 min" after its title, smaller, medium weight and muted. The web's Days list shows the minutes after the
  date and the tag under it; the apps' day chips stay as they are (VoiceOver and TalkBack read the tag).
- **Lesson days:** a card at the top of the day, tinted with the accent at 12% with 12 px corners: a people icon in
  the accent, then "Lesson with Jihoo" (the guide's tutor) in semibold, or "Lesson" when the guide names no tutor,
  then " · 60 min" muted.
- **What a day's Vocabulary can be practised for:** Meaning, and for a learner from Intermediate on (`practisesForms`) each form from the day
  the guide has got to it, for the words that have it (`taughtDrills`, shared). A form is answered in the language itself, which takes someone
  who can type it. Before that, "Meaning" is the only button. Korimal makes Past Form, Future Form and, in Korean, -서 (so) and -고 (and) itself: once the guide uses, names or
  teaches them, on that day and every one after it. Any other form comes with a day, written by Claude for its words (`word_forms`), and
  its button has the name it was given: "-지만 (but)", "Imperfect (yo)", "〜て (and)". So a day has only the buttons it needs. A
  card shows the word and says what it asks for ("Future form (polite)", "With -서 (so)", "Imperfect (yo)"). Its hint is how the form starts;
  one that came with the guide shows as far as it's like the word and a letter more, and -고 has none, as
  that's the word itself. Back to Guide comes back to the day the round was started from.
- **Answering a card that asks for a form, by voice or by typing:** answers are checked by how they sound, so a spelling the
  microphone writes differently counts (가써요 for 갔어요), and so do the full form (보아서 for 봐서) and one in English letters
  (gasseoyo). The microphone is told which answer to expect and to hear Korean only. The box says "In Korean or
  English letters" (a little smaller on a small phone, as the microphone takes some of its room).
- **Spoken answers through Whisper (cards that ask for a form):** the answer is also recorded and sent to Whisper
  (the `transcribe` function, on Groq), whose text is checked first, then the device's own guesses. Recording ends
  1.2 s after speech stops (10 s at most; 5 s with no speech, and then nothing is sent). Web and iPhone/iPad record
  alongside the browser's or Apple's recogniser; a browser without one (Firefox) still shows 🎤 on those cards. Android
  records in the app (asking for the microphone the first time): the mic turns red while recording ("Listening… tap
  to stop") and shows a small spinner while Whisper checks. If Whisper can't be used (signed out, offline, no key,
  the free limit), the device's own recogniser is used: on Android the speech prompt opens ("Say it once more"), and
  later answers go straight to it until the app is opened again. Translate's 🎤 never uses Whisper.
- **Voice Summary (Pro, a guide day):** **off for now**: hidden in all three apps, left out of what Pro adds, and
  not written by the connector until pricing is decided (the switch is `VOICE_SUMMARIES` in the web's
  `src/lib/features.ts`). The design below is kept for when it's turned back on. Under the day's goals, above its
  tasks, a rounded box in a light purple wash (accent at about 10%), "VOICE SUMMARY" with a headphones icon as its small label and the time on the right in muted
  tabular figures ("1:12 / 4:30"). Under it, one row: ⟲10, a round purple ▶ (❚❚ while playing, a white spinner while
  the audio is being made or fetched), ⟳10, then a thin seek bar taking the rest of the width. The skips and the seek
  bar wait (dimmed) until the audio has come. If it can't be had (not made yet, offline), a muted line under the row:
  "Audio isn't ready yet. Try again in a moment.", and the next ▶ asks again. One summary plays at a time; Listen
  buttons, flashcard speech and the microphone pause it. It keeps playing with the screen locked on iPhone and Android
  (lock screen and headphone controls: play/pause and ±10 s; a media notification on Android), and on the web it uses
  the browser's media controls. A Pro day without a summary shows nothing. Free accounts see a compact glass
  **Listen** button there instead (headphones icon, "Listen", and a small "Pro" pill in the Pro gradient), which opens
  Upgrade to Pro. The summary is written by the AI when a Pro guide is made, and made into audio by Google Cloud
  Text-to-Speech (the `voice-summary` function).
- **Removing a task:** every task (a guide day's and Today's) has a trash at its end: shown on hover with a mouse
  (web), faint on a touch screen (web, iPhone, iPad, Android). It asks "Remove This Task?" ("“…” is removed from
  this day on every device.", Remove in red), then deletes just that task for good; the day keeps its goals and other
  tasks.
- **My Notes rows:** a note ends with its guide, day and date, then Copy, Edit and Delete (red); a saved translation
  with Listen, Copy and Delete. On phones (iPhone, Android under 600dp, the web under 700 px) the buttons sit on their
  own centred line under the date, as round 40 buttons, a little smaller than the Friends row's: liquid glass on
  iPhone, Material filled tonal on Android (purple, Delete on the error container), glass on the web. Wider screens keep them
  as plain icons at the end of the date's line.
- **My notes' text:** the editor shows formatting as it's written, like a word processor, never the markers. Above the
  text box, a row of icon buttons (40 × 36, narrower on a small phone so they stay on one line, no border, the current
  line's style tinted purple): **Title** (a T on all three: web `letterT`, Apple the letter itself, Android `Title`), a small gap,
  **Bold** (`bold`, `FormatBold`) and **Underline** (`underline`, `FormatUnderlined`), tinted when the cursor is in
  bold or underlined text, a small gap, **Bulleted List** (`list.bullet`, `FormatListBulleted`), **Numbered List**
  (`list.number`, `FormatListNumbered`), a small gap, then **Decrease Indent** and **Increase Indent**
  (`decrease.indent` / `increase.indent`, `FormatIndentDecrease` / `FormatIndentIncrease`), dimmed unless the line is a
  list item that can move. Title, Bulleted List and Numbered List turn the line(s) back to normal text when pressed
  again. On the phones the text box grows with the note; on iPhone and iPad only as far as the keyboard, and the text
  then scrolls inside it.
  - Each button has a shortcut on a keyboard, and pointing at the button shows it and nothing else: Title Ctrl+Alt+1, Bold
    Ctrl+B, Underline Ctrl+U, Bulleted List Ctrl+Shift+8, Numbered List Ctrl+Shift+7, the indents Shift+Tab and Tab (⌥⌘1, ⌘B,
    ⌘U, ⇧⌘8 and ⇧⌘7 on a Mac or an iPad). Ctrl/⌘+Z undoes, a word at a time.
  - Bullets and numbers look like the text: its colour and its weight, here and wherever the note shows. (Claude's notes in a
    guide have theirs in the accent.)
  - Lists have three levels: • ◦ ▪ by level, and numbers 1., 2., 3. counted separately at each level and put right
    after every change. Tab and Shift-Tab change an item's level on a keyboard.
  - Enter in a list starts the next item at the same level; Enter on an empty item moves it back a level, or ends the
    list at the first. Backspace at the start of an item takes its bullet or number off (a deeper item moves back a
    level first).
  - Bold and underline go on on the next line after Enter, until they're turned off.
  - Typing `- `, `* `, `1. ` or `## ` at the start of a line makes it that style.
  - Bold and Underline (and Ctrl/⌘+B, Ctrl/⌘+U) work on the selected text, line by line; when it's all bold already
    they take it off. With nothing selected, inside bold text they take it off, at the end of it they step out (what's
    typed next is plain), and anywhere else what's typed next is bold or underlined.
  - Whatever is typed, deleted, typed over or pasted, the text around it keeps its look. New text looks like the first
    character it replaces, or like the place it's typed at.
  - A note is stored as plain text the three apps share: `## ` a title, `- ` a bullet, `1. ` a numbered item, two
    spaces before the marker for each level below the first, `**bold**` and `<u>underlined</u>` (not `__`, which is
    a blank in a question). A marker without its pair shows as it is, so the editors always write them in pairs
    (`noteFormat`), and a note is saved without empty pairs, or empty lines at either end.
  - Notes show formatted everywhere (a title in bold, bullets • ◦ ▪ and numbers indented by level, bold and
    underline), the guide's notes list included: each note there shows about four lines, formatted, the rest faded
    out, and the whole note opens it (its purple Korean isn't tappable in the list). A one-line preview drops the
    markers.
- **Romanization in a guide's notes:** a line teaching a Korean sentence ("한국어 (romanization) — English") shows the
  Korean, then its romanization (small and muted), then the English, each on a line of its own. A meaning in the
  brackets instead ("마시다 (to drink)") is the English, and the app makes the romanization. A lead-in before the
  sentence ("하고 works after any noun: 동생하고 식당에 갔어요. — …") goes on its own line above them, and a particle in
  brackets right after a word (게임(을)) counts as part of the Korean. A note line with Korean but no romanization in
  brackets gets one under it, small and muted, made by the app's romanizer. The connector asks for the romanization
  after every Korean sentence or phrase.
- **Create Guide without a connector:** a card at the top: "Connect AI First" (link icon) with a glass Set Up button on
  the same line (on the web's phones under the text, across the card), which closes the sheet and opens Profile on its
  Settings part, scrolled to Connector, then "Guides are written by Claude or ChatGPT and saved to Korimal through a
  connector."
- **The connector's link (Settings → Connector)** is in one box, with its key hidden: "…/mcp?key=kt_" and 12 asterisks. A copy
  icon at the box's right end is the only way to copy it (a ✓ for 2 seconds after), so the text can't be selected, and Android
  doesn't show it when it's copied. Under it, Turn Off Connector, outlined in red like Delete Account. Then one small text on what
  the link does and how to add it, the same for Claude and ChatGPT.
- **Study days and rest days:** Claude or ChatGPT picks a guide's study days within its timeframe from how the learner
  studies on each weekday (the connector's `study_by_weekday`). A day with no lesson is a rest day: the guide's status
  reads "Rest Day · Day 3 of 14", the Days list skips it, and opening the guide shows the nearest study day (the later
  one on a tie).
- **A guide's ⋯ menu (Guide Options):** Edit Guide, Delete Guide (red). Edit Guide is one sheet with the Title, the
  Start date and a Show Romanization switch, and Save (✓ on Android), with no explanation text. Start is any day
  within a year either side of today; the guide's length can't change, and its days move with the start. Web: a sheet
  with the title field, the date row and the switch in a card; Android: the title field, a Start row that opens the
  date picker, and a switch row; Apple: the title field, the compact date picker and a toggle, each in a glass card.

## 10. Splash (iPhone, iPad, Android)

- **When:** each launch, not when coming back to the app. The web has none.
- **Looks:** the wash, the blinking logo (120) popping in, then "Korimal" (42, heavy) and "코리말" (Title 2 / `titleLarge`,
  bold) typed out under it with an accent caret (gone once the name is typed), like the typing on the apps' sign-in page. Each letter appears in its final,
  centred place (the line never re-centres as it grows).
- **Timing (the same everywhere):** logo at once; English first, from 0.35s at 80ms a letter; a 0.4s beat; then
  Korean at 120ms a syllable; done at about 2.1s. Never both at once. It stays until the app has loaded (whether the
  account needs setting up is known), at most 4s more (then the app's loading screen takes over), and fades out over
  0.3s. With Reduce Motion / animations off, no typing: the
  English shows at 0.3s and the Korean at 0.8s.
- **Code:** Apple `SplashView` (shown by `KTalkApp`), Android `ui/splash/Splash.kt` (shown by `MainActivity`). Android's
  system launch screen is the base colour with no icon, so the logo isn't shown twice.

## 11. Notifications (iPhone, iPad, Android)

- **Push (from the server):** friend requests, challenges and duel results, sent by `send-push` when the database
  changes. The apps' own reminders (Word of the Day, practice) are still scheduled on the device. The web has none:
  it shows the red dot and count. All are in the language of the person who gets them; a report is in English.

| Event | Title | Body |
|---|---|---|
| A friend request to you | Friend Request | LightSpeed (@lightspeed) wants to be friends. |
| A duel from a friend | Flashcard Duel | LightSpeed challenged you to a Flashcard Duel. / LightSpeed challenged you and 2 others to a Flashcard Duel. |
| An Endurance Challenge from a friend | 7-Day Endurance Challenge (its length) | LightSpeed challenged you to a 7-Day Endurance Challenge. |
| Your friend finishes your duel (only to the one who finished first) | Duel Results | LightSpeed finished your duel: you 8, LightSpeed 6. You win! / LightSpeed wins. / It's a tie. |
| The last player finishes a group duel (to everyone else) | Duel Results | Duel results: Ana 9, you 7, Ben 5. |
| A player cancels a duel (to the others) | Flashcard Duel | LightSpeed cancelled your Flashcard Duel. |
| A friend is reported (only to the reviewer accounts) | Report / Account Suspended | @jin: Inappropriate picture (1 of 3). / @jin, 3 reports. Review it in Claude. |

- **Taps:** a friend request opens Friend Requests; a challenge or results open Profile. One arriving while the app is
  open shows as a banner and refreshes friends (the badge).
- **Permission:** asked once, when the main app first shows after sign-in. Android has two channels, Friend Requests
  and Challenges, so each can be turned off.

## 12. Widget (iPhone, iPad, Android)

The word of the day on the home screen. Tapping it opens the word, to guess it or to see it.

- **The word** is in the language they learn: the Korean, its romanization (what section 5 shows under a word; nothing in English for an
  English word, say) and, once the quiz is over, the meaning, each on its own line (two for a long one). The romanization is the largest. The Korean and the meaning share a size, a sixth smaller: 24 and 20 pt on
  the small iPhone widget. A long one makes them all smaller, so they stay in step. No part of speech, and no "·" at the
  end of a line: only the medium iPhone widget puts the finished word and its romanization on one line, when they fit
  ("산책하다 · sanchaekada").
- **The word's lines are at the left.** The caption (WORD OF THE DAY) is centred above them; lock-screen widgets keep it at
  the left too.
- **Listen** is each system's own round button in the accent colour (white icon), in the middle, under the word. It says the
  word without opening the app or, with no good voice for it on the phone, opens the app at the steps to get one. iPhone and
  iPad: `.borderedProminent` as a circle, on the small and medium widgets. Android: Glance's `CircleIconButton`, 44–48 dp; a wide widget that's one row high has no room under the word, so there
  it's at the left edge. Lock-screen widgets and Android's smallest sizes don't have it.
- **No microphone:** a widget can't listen without opening the app. The practice mic is on the quiz's result (section 7).
- **"Tap to guess the meaning"** is under the word on the medium iPhone widget until the quiz is over, where the meaning
  will be.
- **Android fits the lines to the room there is.** Where the Korean and the meaning would be under 12 sp, the word is as
  large as fits instead, with smaller lines under it. The caption, "Tap to guess" and an example only show where there's
  room left. No line is ever cut off by the button.
- **On a tinted or clear iPhone home screen** the circle is see-through, so the icon still shows.

## 13. korimal.com's public pages (web)

For someone who isn't signed in: Home, Sample Guide, Pricing, FAQ, Contact, Sign In, the Privacy Policy, Terms and Delete Account, and a page for campaigns.
`/` is the app itself for someone who is, and the home page never shows first.

- **What they're for:** saying what someone gets, first of all "Turn Your Tutor's Notes Into a Study Plan". Plain, short sentences.
  Prices and limits come from the app's own code. No made-up reviews, numbers of users or logos of others.
- **They're about learning Korean,** in every language but Korean: there they're about learning English, with its own sample guide (a tutor
  called Emma). The other languages are one section of the home page (each a greeting on a card: Hola, Ciao) and one question.
- **They look like the app,** with more air: the wash, glass cards, the same buttons. Titles in the middle, 2.1–3.2 rem (sections
  1.65–2.25 rem), with 96–136 px between sections. Lines are 1.7 high, with letters and words a little further apart than in the app, and
  28–36 px inside a card. A page is up to 1,160 px wide, the plans' table and the last card 940, questions 860.
- **No small print that explains what anyone can see:** no line under a button about what pressing it does, none that says where to find something in
  the app, and no "copy" beside something that can be copied. A title, a button and at most one sentence.
- **Header:** the logo and Korimal (home), Sample Guide, Pricing, FAQ, Contact, the language, and Sign In (glass, compact). The
  language is only a globe, on a round button like Sign In (44 px both). In the footer it's a white box with the language's name and ›. Either opens
  a white panel (22 px corners, like the menu's) with every language by its own name, the page's own in the accent colour with a check. The page's own name is in the accent colour. It scrolls away with the page. Under 940 px it's the logo, Sign In and ☰ (a
  round glass button), with the rest in its menu; the sign-in page has the language there instead of Sign In.
- **The sign-in page** is as high as the window and has no footer: the logo, its title and the two buttons in the middle, and what someone agrees to at
  the bottom.
- **Opened from the iPhone, iPad or Android app** (`?from=app` in the address), a page's header is only the logo and Korimal, which lead nowhere. It
  stays so on the pages after it.
- **Signed in,** Open Korimal takes the place of Sign In and Start Free.
- **One thing to do next:** Start Free (prominent), and beside it Open a Sample Guide (glass). On Pro's card, ⚡ Try Pro Free for 7
  Days, which opens Upgrade to Pro once they're in. Max's card has the same button in glass, as Pro's is the prominent one.
- **Three plans** are side by side on a computer, over the page's whole width. Pro stands out: "Most Popular" (white on the accent, with a
  star) on its top edge, the Pro gradient around it, and higher than the other two. Under them, small, muted and centred: All prices in USD. In
  the table on a phone each row is what it's about on a line of its own, with the three values under it, and the plans' names stay at the top
  while it scrolls.
- **Home,** from the top: a lesson's notes on lined paper, slightly turned, and the days they became; three steps, each with its number on its top edge; a verb going into the past;
  a flashcard on an iPad between Today and Stats on iPhones; four more things; the other languages; the plans; four questions; Start Free.
- **The campaign page** (`/start`), where links in posts, ads and emails lead, is the home page in short: its first picture beside a title of its own,
  three benefits, and the last card. Each benefit has a small picture on a tint of the Pro gradient (18 px corners): the week ticked up to the
  lesson (a rest day is only a dot), an exercise with its right answer, and a flashcard on its deck. The page leads to an account: Start Free
  (prominent), and beside it ⚡ Try Pro Free, white with the Pro gradient as a 2 px edge. So its header is only the logo, Korimal and the language,
  and its footer a line with the Privacy Policy, the Terms and Contact. Search engines leave it out. Amplitude counts that it's opened and each button pressed, and which link it was
  (`?utm_source=instagram&utm_campaign=new-year`).
- **Pictures of the app are the iPhone and iPad app,** in the page's language, taken in Xcode's simulators with a made-up account
  (`tests/pictures.mjs` says how). Never Android or the website on a phone. Take them again when what's in them looks different. Each has a text that says what's in it.
- **The sample guide** is a guide's own page with everything working: days, tasks, exercises, flashcards, meanings. Nothing is kept.
  Amplitude counts each exercise that's answered: which one, and whether it was right. Its lesson and tutor (Jisoo) are made up, and its words
  are built-in ones.
- **Questions** open in place with ›, which turns. One has an address of its own (`/faq#cancel`).
- **What moves** says something, and moves once, when it comes into sight. What people read is there before it moves (but for a price, a greeting and
  the learner's request, which come letter by letter or word by word), and nothing goes round and round.
  - The tutor's notes turn into the plan, once a visit, and again whenever the round accent arrow between them is pressed: a marker goes over a line,
    and a copy of it flies to the day it became, which fills in. About 2.5 s in all. The title and the buttons never move.
  - The numbers of the three steps pop up one after the other. Icons are drawn as with a pen.
  - A verb from those notes goes into the past: 가요 loses 요, ㅆ goes under 가, and 어요 joins, in the accent colour. Another Verb (glass, compact) goes
    on to the next. On the pages in Korean it's work → worked.
  - The two iPhones come out from behind the iPad, and Free and Max from behind Pro, like cards that are dealt. Then the prices come, the ticks are
    drawn, and Pro's gradient goes around it twice. On a phone each one rises a little.
  - The campaign page's benefits act themselves out: a line runs through the week and ticks each day, up to the lesson, which lights up; a finger
    presses the right answer, which turns green and goes into its blank; and the flashcard turns over. Side by side it's one after the other, about
    2.5 s in all; on a phone each starts when it's in sight. The gradient goes around Try Pro once, on a computer after the plan is there.
  - The arrows of the questions nudge once, to say that they open, and a light crosses the last button.
  - From one page to another the header stays, and the tutor's paper goes to its place on the sample guide's page. Not to or from the app.
  - The header's logo blinks once when it or its name is pointed at, as in the app's sidebar.
  - A button shrinks to 97% while it's pressed, an answer unfolds, and the menu grows out of ☰.
  - Two curves and four lengths for most of it (`--ease-out` for what comes or goes, `--ease-in-out` for what travels; `--quick` 150 ms,
    `--open` 220, `--travel` 380, `--settle` 700). With Reduce Motion everything is simply there, as it is without scripts.
- **A link in the middle of a text** is semibold and in the accent colour, so it's not only the colour that says so.
- **Languages:** each page has an address in each language (`/pricing`, `/it/pricing`). One without a language opens in the reader's,
  and both lists of languages go to the same page in another.
- **The Privacy Policy, Terms and Delete Account** have the other two at the top.
- **An address there's nothing at** says "There's Nothing Here", with the way home.
