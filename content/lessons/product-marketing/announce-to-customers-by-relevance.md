---
id: "product-marketing/announce-to-customers-by-relevance"
title: "Announce to Existing Customers First: Relevance-Based In-Product and Lifecycle Messages"
track: "product-marketing"
module: 7
order: 4
level: "advanced"
summary: "Plan a feature announcement by who needs it and when they need it, cap how often you interrupt, and use a small holdout to see whether the message caused first use."
objectives:
  - "Write a targeting rule from role, plan and prior behavior for a feature announcement"
  - "Design a contextual trigger and an outcome-first release note under a frequency cap"
  - "Run a holdout comparison of first use within two weeks and read it cautiously"
builds_on:
  - "Established practice in customer marketing: release notes, in-product announcements and customer emails about what is new"
tags: ["customer-marketing", "in-product-messaging", "lifecycle-email", "release-notes", "holdout-test"]
updated: "2026-12"
---

## The Core Idea

Existing customers are the cheapest audience you will ever reach and the easiest to wear out. Every irrelevant "what's new" message teaches them to dismiss the next one. Send each announcement only to the people it helps, at the moment they hit the problem, and then check whether the message — not coincidence — produced the first use.

## The Baseline

The usual way to tell customers about a release has three parts, and most product teams use all of them:

- **Release notes or a changelog:** a running record of what shipped.
- **In-product announcements:** a banner, pop-up, badge or tooltip shown inside the product.
- **Customer email:** a message or a section of a regular newsletter describing the new feature.

The practice is sensible: customers cannot use what they do not know exists. The typical execution is the weak point — one message, written from the builder's point of view, shown to every user on launch day.

## The Upgrade

A blast is easy to send and hard to learn from. Four changes make an announcement both more useful to customers and measurable.

### 1. A targeting rule with three parts

Write one sentence that a database query could satisfy:

```text
Show to users who are [ROLE], on [PLAN(S) that include the feature],
and who have [PRIOR BEHAVIOR that signals the problem] in the last [N] days.
```

Role removes people who cannot act. Plan removes people who cannot use the feature (an upgrade pitch is a different message). Prior behavior is the strongest filter: it finds people living with the problem now.

### 2. A contextual trigger

Decide the **moment of need** — the screen and action where the user meets the problem the feature solves — and show the in-product message there, not at login. Someone opening the product on launch morning is trying to do something else. Someone doing the tedious workaround for the third time is ready to hear there is a better way.

Email is the fallback for relevant users who do not hit the trigger within a set period, such as two weeks.

### 3. A frequency cap

Set a ceiling across all announcements, not per feature. A workable starting rule: **no more than one interruptive in-product message per user per week, and one announcement email per fortnight.** When two announcements compete for the same user, the one with the stronger behavior match wins and the other waits. Passive signals such as a small "new" badge do not count toward the cap.

### 4. Outcome-first release notes

Rewrite each note so the first words are what the customer can now do.

| Builder-first | Outcome-first |
| --- | --- |
| Added recurring invoice scheduling module | Bill repeat clients automatically: set an invoice once and it sends itself each month |
| New permissions architecture | Give a contractor access to one project without showing them the rest |

Pattern: **what you can now do, for which situation, then how to find it.** Keep it true to what shipped.

### The holdout comparison

Before sending, randomly set aside a small share of the targeted users — around one in ten is a common choice — who receive nothing. After two weeks compare:

```text
Lift = first-use rate among users who saw the message
       minus first-use rate among the holdout
```

Read it with care. With a few dozen people in the holdout, a gap of a few points can be chance; treat the result as a direction, not a precise figure, and look for consistency across several launches. The holdout must be random — never "the users we forgot". And release the holdout afterwards so those customers hear about the feature too.

## How to Apply It

1. **Write the targeting rule** and count how many users match. If it matches nearly everyone, tighten the behavior clause.
2. **Name the moment of need** and the exact screen and action that will trigger the message.
3. **Draft the in-product message and the release note** outcome-first, each with one action.
4. **Check the cap.** List other messages those users will receive in the same fortnight and resolve clashes.
5. **Set the holdout** at random before anything is sent, and define first use as completing the feature's core action.
6. **Compare at day 14**, release the holdout, and log the result beside previous launches.

## Worked Example

*Hypothetical business; numbers are illustrative.* Skeinstock is an inventory app for small online craft sellers. It ships kit tracking: when a seller sells a bundle such as a knitting kit, stock of each component drops automatically.

The original plan was an email to all 9,000 accounts and a login pop-up. The product marketer replans it.

- **Targeting rule:** account owners on the Standard or Pro plan who made manual stock adjustments to three or more items within ten minutes of an order, at least twice in the last 30 days. That pattern is the hand-done version of kit tracking. It matches 1,100 accounts.
- **Trigger:** the message appears on the stock adjustment screen the next time the pattern occurs: "Adjusting several items after one order? Set it up as a kit once and stock updates itself." One button opens kit setup with that order's items already selected.
- **Cap:** a planned pop-up about a new shipping label format is delayed a week for these accounts.
- **Release note:** "Sell bundles without fixing stock by hand: define a kit once and every sale updates each component. Find it under Products, then Kits."
- **Holdout:** 110 of the 1,100 accounts, chosen at random, see nothing for two weeks.

At day 14, 31% of the accounts that saw the message have created a kit, against 9% of the holdout. The gap is wide enough to act on despite the small holdout: the trigger becomes permanent, the holdout is released, and the 7,900 unmatched accounts get only the release note.

## Common Mistakes

- **Announcing to users on plans without the feature.** Unless it is a deliberate upgrade message, it reads as a taunt. Filter by plan.
- **Triggering on login.** The user's attention is elsewhere. Trigger on the problem.
- **Counting opens or clicks as success.** Measure completed first use against the holdout.
- **Choosing the holdout by convenience.** A non-random group differs in ways that fake or hide lift. Randomize before sending.
- **Capping per feature.** Three teams each sending "only one" message still means three interruptions. Cap per user.

## Action Step

Take the next feature on your roadmap, or the last one you announced. Write its targeting rule using the three-part template, name the single screen and action that marks the moment of need, and rewrite its release note outcome-first in under 30 words. Put all three on one page and send it to whoever controls in-product messaging.

## Quiz

### Q1. A new approval workflow is useful only to team admins who currently approve requests over email. Where and when should the in-product announcement appear?
- [x] To admins, at the moment they mark a request as approved manually
- [ ] To all users, as a pop-up at next login
- [ ] To all admins, in a banner on the billing page, where plan features are listed
- [ ] To everyone, in the monthly newsletter only

**Why:** The message should reach the role that can act, at the moment they are doing the workaround the feature replaces. Login and billing are unrelated moments.

### Q2. After two weeks, 22% of messaged users tried a feature and 20% of a 20-person holdout did too. What is the sound conclusion?
- [ ] The announcement produced a clear two-point lift
- [ ] The feature is failing and should be removed
- [ ] The holdout users should be excluded from future launches, since they behave differently
- [x] The gap could be chance at this size, so no clear effect is shown yet

**Why:** A two-point gap on a holdout of 20 is far too small to separate from noise. The honest reading is no demonstrated effect; look at larger groups or several launches.

### Q3. Two announcements are scheduled for the same users in the same week, and your cap allows one interruptive message. How do you decide?
- [ ] Send both, since each team planned only one
- [ ] Send whichever feature took longer to build
- [x] Send the one whose behavior match is stronger for those users and delay the other
- [ ] Cancel both to be safe

**Why:** The cap is per user, so one must wait. Relevance decides: the message tied to a problem the user is showing now earns the slot.
