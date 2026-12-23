---
id: "referrals-wom/inherent-virality-invite-as-core-value"
title: "Build the Invite into the Product: Design Rules for Sharing That Is Part of Using It"
track: "referrals-wom"
module: 7
order: 3
level: "advanced"
summary: "Audit a sharing step against four design rules so it finishes the user's own task, serves the recipient before sign-up, and never reaches contacts without a deliberate action."
objectives:
  - "Explain why the footer-tagline playbook no longer works on its own"
  - "Audit a sharing step against four design rules and rewrite the step that fails"
  - "Track the share of new accounts that begin from a received item, with a complaint guard metric"
builds_on:
  - "Steve Jurvetson and Tim Draper — Viral Marketing (1997): Hotmail's sign-up line at the foot of each outgoing email"
tags: ["inherent-virality", "product-led-growth", "viral-loops", "invite-design", "consent"]
updated: "2026-12"
---

## The Core Idea

The strongest sharing step is one the user would take even if it did nothing for you, because it finishes something they came to do. Design that step so the person on the receiving end gets something useful before being asked for anything, and growth becomes a by-product of use.

## The Baseline

In 1997 the venture investors Steve Jurvetson and Tim Draper wrote an essay titled *Viral Marketing* about Hotmail, a company their firm had backed. Every message sent from a Hotmail account carried a short line at the bottom telling the reader they could get a free email account of their own, with a link.

The observation in the essay was that the product's ordinary use did the advertising. Users did not have to recommend anything. They wrote to people they knew, and each message arrived as an implied endorsement from a familiar sender, demonstrated the product working, and offered a way to get it.

## The Upgrade

Copy that mechanism literally today and you will be disappointed. Recipients have seen "sent with" footers for decades and skip them. Mail and messaging platforms tend to filter what resembles bulk promotion. And users have learned to resent products that treat them as a distribution channel, especially after years of apps that messaged whole address books.

What survives is the principle: use that reaches a second person. Four design rules, which are my own distillation of current practice, make it workable now.

### Rule 1: The share completes a task the user already wants done

The sharing step must be the task, such as getting paid, collecting a signature, agreeing a date or handing over a file. Test: remove your growth goal entirely. Would the user still press the button?

### Rule 2: The recipient gets value before signing up

The received item must be usable as it stands. The recipient can view it, answer it, pay it or download it with no account. The account offer comes after, and for a reason that benefits them. Test: can the recipient finish their part without creating a password?

### Rule 3: Branding on outputs is visible but removable

Your name on the output should be easy to see and easy for the user to switch off, on a paid plan or in settings. Forced branding tells professional users the output is yours, and they will take client-facing work elsewhere. Test: would a user be comfortable sending this to their most important contact?

### Rule 4: Nothing reaches a user's contacts without a clear, deliberate action

No pre-ticked boxes, no "invite all" as the default, no reminders sent in the user's name that they did not approve. The user picks each recipient and sees the message before it goes. Test: could the user describe exactly who received what?

Rule 4 is also where the legal line sits. Rules on address-book access and commercial messages differ by country, so check them for your markets. This lesson is not legal advice.

### The audit

Score each rule pass or fail for every sharing step in your product.

```text
Sharing step: ______________________
R1 User would do this with no growth goal?        pass / fail
R2 Recipient completes their part with no account? pass / fail
R3 Branding visible and user can remove it?        pass / fail
R4 Every recipient chosen and message previewed?   pass / fail
```

A fail on R1 means you have a referral prompt, not inherent virality. Treat it as one. A fail on R4 must be fixed before anything else ships.

### The metric

**Received-item origin rate** = new accounts whose first contact was an item another user sent them, divided by all new accounts in the period. Tag every outgoing item so the origin is recorded. Pair it with one guard metric: complaints, blocks or spam reports per 1,000 items sent. If origin rate rises and the guard rises with it, you have broken Rule 4 somewhere.

## How to Apply It

1. **List every moment your product's use touches a second person.** Include exports, links, notifications and printed outputs.
2. **Run the four-rule audit** on each one.
3. **Fix Rule 4 failures immediately,** then pick the step with the most volume that fails Rule 1 or Rule 2.
4. **Redesign that step around the user's task,** and build the no-account recipient view.
5. **Place the account offer after the recipient has finished,** tied to a benefit for them.
6. **Tag outgoing items and report the origin rate and guard metric** each month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Evenkeel is an app that lets housemates split bills. Its sharing step is an "Invite your housemates" screen during onboarding, with an option to import contacts and all names ticked.

Audit: R1 fail, since a new user has no reason to invite anyone before entering a bill. R2 fail, because the invitation leads to a sign-up form. R3 pass. R4 fail, because of the pre-ticked list. In the last month before the change, 90 of 1,000 new accounts came from an invitation, an origin rate of 9%, with 14 complaints per 1,000 invitations.

The redesign removes the onboarding screen and the contact import. The sharing step becomes **"Send settle-up"**: after entering the month's bills, the user picks each housemate and previews a message that says what that person owes. The recipient opens a page showing the itemized breakdown and can mark their share as paid without an account. Only then does the page offer: "Keep a running tally with your house next month? Save this with a free account."

Re-audit: all four rules pass. Two months later, 372 of 1,200 new accounts began from a settle-up page, an origin rate of 31%, and complaints fell to 2 per 1,000 items sent.

## Common Mistakes

- **Putting the invite in onboarding.** The user has no task to complete yet. Move the share to the moment the work needs a second person.
- **Gating the received item behind sign-up.** You give up the demonstration, which is the main thing the recipient gains from the item. Let the recipient finish first.
- **Sending reminders in the user's name automatically.** Offer a reminder the user can trigger and preview.
- **Making branding compulsory.** Users with clients will avoid sending your output. Let them remove it.
- **Counting items sent as success.** Report accounts that started from a received item, next to the complaint rate.

## Action Step

Choose the one moment in your product, service or deliverable where a customer passes something to another person. Fill in the four-line audit for it, and for each fail write one sentence describing the change that would turn it into a pass.

## Quiz

### Q1. A survey tool requires respondents to create an account before they can answer a survey a user sent them. Which rule does this break, and what is the fix?
- [ ] Rule 3; make the logo removable
- [ ] Rule 1; add a referral reward for the survey creator
- [ ] Rule 4; add a confirmation box for the sender
- [x] Rule 2; let respondents answer with no account and offer one afterwards

**Why:** The recipient must get value, here completing the survey, before being asked to sign up.

### Q2. After a redesign, your received-item origin rate rises from 12% to 25%, and spam reports per 1,000 items sent triple. What is the right reading?
- [ ] The loop is working and the reports are an acceptable cost
- [x] Something is reaching people the sender did not deliberately choose, so find and fix the Rule 4 failure
- [ ] Branding should be made more prominent
- [ ] The origin rate is the wrong metric and should be dropped

**Why:** The guard metric exists to catch growth bought with unwanted messages. A rising complaint rate points to sharing without clear, deliberate action.

### Q3. Which sharing step is most likely to pass Rule 1?
- [x] A freelancer sending a client a quote to approve through the quoting tool
- [ ] A pop-up asking a new user to tell five friends about the app
- [ ] A banner offering a month free for every friend who joins
- [ ] An automatic post to the user's social profile after each login, which the user can switch off in settings

**Why:** Sending the quote is the task the user came to do, so they would do it with no growth goal behind it.
