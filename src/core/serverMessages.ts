import { msg } from "./text";

// What the server can answer with (it answers in English): the database's own messages, and the billing and
// delete-account functions'. Nothing imports this list. languages.test.ts reads it, so every language has them, and
// serverText() (core/text.ts) looks them up. A number that can change is {n} here, and a second one {n2}.
//
// Add a message here when a function in the iPhone/iPad repository (supabase/) gets a new one.

export const SERVER_MESSAGES = [
  // Accounts and names
  msg("not signed in"),
  msg("Sign in first."),
  msg("A username can't be changed once it's set."),
  msg("Choose a different name."),
  msg("Choose a different username."),
  msg("That profile picture isn't one of Korimal's pictures."),
  msg("Your own photo is a Pro feature. Choose one of the pictures, or upgrade to Pro."),
  msg("Your account is suspended while we review reports about it."),
  // Plans
  msg("Free accounts can have {n} study guides at a time. Delete one, or upgrade to Pro."),
  msg("Free accounts can make guides of up to 1 week. Upgrade to Pro for longer guides."),
  msg("Free accounts can keep {n} words. Upgrade to Pro for unlimited words."),
  msg("You can change the language you learn once a month. Upgrade to Max to change it any time."),
  // The connector
  msg("A connector link is already active. Turn it off first to create a new one."),
  // Feedback
  msg("Sign in to send feedback."),
  msg("Write your feedback first."),
  msg("Feedback can be up to 2,000 characters."),
  msg("You've sent a lot of feedback today. Try again tomorrow."),
  // Friends
  msg("Add friends by their username."),
  msg("No one has that username."),
  msg("That's you."),
  msg("That request is no longer there."),
  msg("That person isn't on Korimal."),
  msg("You can't block yourself."),
  msg("You blocked them. Unblock them in Settings first."),
  msg("You can only report friends."),
  msg("You can't report yourself."),
  msg("Choose a reason."),
  // Duels and challenges
  msg("Choose a friend to challenge."),
  msg("You can only challenge friends."),
  msg("Some of them can't be in a challenge together."),
  msg("A challenge has at most {n} players."),
  msg("You already have a challenge with them."),
  msg("That challenge is no longer there."),
  msg("Unknown challenge."),
  msg("Finish your current duel first."),
  msg("A duel needs {n} to {n2} built-in words."),
  msg("A duel has {n} answers."),
  msg("A duel score is {n} to {n2}."),
  msg("Everyone has played, so the duel is finished."),
  msg("That duel is no longer there."),
  msg("Check your device's date."),
  // Korimal Pro and Max (billing)
  msg("Sign in to upgrade."),
  msg("Sign in to manage your subscription."),
  msg("Payments aren't set up yet."),
  msg("Pro isn't available right now."),
  msg("You already have Pro. Manage it in Profile."),
  msg("Your account already has Pro."),
  msg("Your account already has Pro through the App Store."),
  msg("Your account already has Pro through Google Play."),
  msg("Max isn't available yet."),
  msg("You already have Max. Manage it in Profile."),
  msg("Your account already has Max."),
  msg("Your account has Pro through the App Store. Upgrade to Max in Korimal on your iPhone or iPad."),
  msg("Your account has Pro through Google Play. Upgrade to Max in Korimal on your Android phone."),
  msg("Your last payment didn't go through. Update your card in Manage Subscription."),
  msg("Your last payment didn't go through. Update your payment method in Google Play."),
  msg("Your Pro is set to end. Resume it in Settings, then upgrade to Max."),
  msg("There's no subscription to manage."),
  msg("There's no subscription to cancel."),
  msg("There's no subscription to resume."),
  msg("Cancel it in your Apple Account's subscription settings."),
  msg("Cancel it in Google Play's subscription settings."),
  msg("Something went wrong. Please try again."),
  // Deleting the account
  msg("Sign in to delete your account."),
  msg("Your account couldn't be deleted. Please try again."),
  msg("Your subscription couldn't be cancelled, so your account wasn't deleted. Please try again."),
];
