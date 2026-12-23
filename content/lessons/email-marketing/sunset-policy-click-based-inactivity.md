---
id: "email-marketing/sunset-policy-click-based-inactivity"
title: "Sunset Without Guessing: Define Inactivity by Clicks and Purchases, Not Opens"
track: "email-marketing"
module: 6
order: 3
level: "advanced"
summary: "Write a three-tier sunset policy that defines inactivity by clicks, replies, purchases and visits, then check it with revenue per delivered email."
objectives:
  - "Explain why recorded opens no longer work as the test of an active subscriber"
  - "Write a tiered sunset policy that reduces frequency, attempts re-engagement and then removes"
  - "Judge the policy by comparing revenue per delivered email and total email revenue before and after"
builds_on:
  - "Established deliverability practice: the sunset policy, which stops mailing subscribers who have not engaged for a set period"
tags: ["list-hygiene", "sunset-policy", "deliverability", "inactive-subscribers", "email-metrics"]
updated: "2026-12"
---

## The Core Idea

A subscriber who never responds is not a free extra. Each unanswered email tells mailbox providers your mail is ignored, which lowers placement for the people who do want it. A sunset policy decides in advance when to mail someone less and when to stop. The hard part today is the definition of "responds", because the signal most policies were built on has become unreliable.

## The Baseline

The sunset policy is long-standing deliverability practice with no single originator. The classic form is one rule: if a subscriber has not opened or clicked in a set period, often somewhere between three and twelve months, stop mailing them. The reasoning is sound. Providers weigh engagement, abandoned addresses can be converted into spam traps, and most platforms charge by list size. A smaller list of people who respond beats a larger one that drags.

## The Upgrade

Two things have gone wrong with the classic form, and a third was always weak.

**Opens stopped meaning what they meant.** An open is recorded when a tracking image loads. Since Apple introduced Mail Privacy Protection in 2021, the Mail app can load images in the background for users who enable it, whether or not anyone reads the message. Security scanners do similar things. So a recorded open is weak evidence of a reader. An open-based sunset rule keeps people who left years ago.

**The asymmetry is still useful.** A recorded open proves little; a complete absence of opens, clicks and everything else over a long period is still good evidence of a dead address. Use opens only in that negative direction.

**One cutoff is too blunt.** Mailing at full frequency until day 180 and never again after it throws away the middle ground, where less mail is the right answer.

### Signals that still mean something

| Signal | Why it counts |
| --- | --- |
| Click on any link | Requires a deliberate action (filter out clicks registered within seconds of delivery, which are usually scanners) |
| Reply | The strongest positive sign a provider can see |
| Purchase or renewal | The behaviour the program exists for, even if no email was clicked |
| Logged-in or identified site visit | Shows continuing interest through another channel |

Call the most recent of these the **last real action**. For new subscribers with none yet, use the signup date.

### Three tiers

Set the first boundary with this rule: **T = the larger of 90 days or 1.5 times your typical gap between purchases.** A business whose customers buy yearly needs a longer window than one that sells weekly. This is a starting formula to adjust, not an industry standard.

| Tier | Days since last real action | Treatment |
| --- | --- | --- |
| Active | 0 to T | Full program |
| Cooling | T to 2T | Reduced frequency: your best one or two emails a month, no routine promotions |
| Dormant | Beyond 2T | A short re-engagement series, then removal if silent |

Any real action returns the person to Active at once. People with a current paid subscription or open order are never sunset from service messages; the policy governs marketing mail only.

### The policy, written down

```text
SUNSET POLICY - [business] - reviewed [date]
Last real action = latest click, reply, purchase or identified
visit (signup date if none).
T = [n] days.
Active (0-T): all emails.
Cooling (T-2T): [which emails, how often].
Dormant (>2T): re-engagement series of [n] emails over [n] days.
No real action by the end: suppress from marketing; keep record.
Exempt: [transactional mail; current customers].
Check: revenue per delivered email and total email revenue,
8 weeks before vs 8 weeks after.
```

### The check

Revenue per delivered email = email-attributed revenue / emails delivered. After the policy it should rise, since you send fewer emails to people who buy nothing. The second number matters as much: **total email revenue should hold roughly steady.** If total revenue falls noticeably, your tiers are cutting people who were buying through a route your tracking missed. Widen T or add a missing signal.

## How to Apply It

1. **Confirm which signals your platform can record** against a subscriber: clicks certainly; purchases, replies and visits depend on your integrations.
2. **Calculate T** from your order history.
3. **Build three segments** by last real action and count them before changing anything.
4. **Record the baseline:** eight weeks of revenue per delivered email and total email revenue.
5. **Start with Cooling.** Reduce frequency for that tier first; it is reversible and shows the effect quickly.
6. **Run the Dormant series** in batches, as described in Wake Up a Quiet List Safely: The 9-Word Email, Sent in Batches.
7. **Suppress, do not delete.** Keep the record so a returning buyer is recognised and an opted-out person is not re-imported.
8. **Compare after eight weeks** and adjust T.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ostinato sells online piano courses, with 42,000 subscribers and three emails a week. The existing rule removes anyone with no opens in 180 days. It removes almost nobody, yet click rate has slid for a year.

Courses are bought about every 100 days by repeat students, so T = 150 days. Segmenting by last real action gives a different picture from the open data:

| Tier | Subscribers | Share of email revenue, prior 8 weeks |
| --- | --- | --- |
| Active (0-150 days) | 15,500 | 93 percent |
| Cooling (151-300) | 9,200 | 6 percent |
| Dormant (over 300) | 17,300 | 1 percent |

Over 17,000 people count as engaged under the old rule only because their mail app loads images.

The marketing lead moves Cooling to two emails a month: the monthly practice plan and new course announcements. Dormant receives a three-email series; about 700 respond and return to Active, and the rest are suppressed. Weekly volume falls from 126,000 emails to about 53,000. Over the next eight weeks, revenue per delivered email roughly doubles while total email revenue is within two percent of the earlier period. Both checks pass, so the policy stays, with a review every quarter.

## Common Mistakes

- **Defining activity by opens.** Use clicks, replies, purchases and visits; use opens only to confirm total silence.
- **Sunsetting buyers who never click.** Some customers read, then buy directly. Include purchases in the last real action.
- **Using a borrowed window.** Ninety days suits a weekly-purchase shop and fails a business with a yearly cycle. Derive T from your own gap.
- **Removing without a final attempt.** A short, honest series recovers some people and gives the rest a clear exit.
- **Checking only the rate.** Revenue per email rises whenever you cut volume. Total revenue tells you if you cut the wrong people.

## Action Step

Copy the policy template into a document. Look up your typical gap between repeat purchases, calculate T, and fill in every bracket. Then build the three segments in your platform and write each tier's subscriber count beside it. Change nothing yet; the counts are what you bring to the decision.

## Quiz

### Q1. A subscriber shows an open on every email for two years but no click, reply, purchase or visit. How should the policy treat them?
- [ ] Active, because consistent opens show a loyal reader
- [ ] Remove immediately without any re-engagement attempt
- [ ] Active, but excluded from promotions
- [x] Dormant, because automatic image loading can produce those opens without a reader

**Why:** A recorded open is weak positive evidence; with no real action in two years the person belongs in the tier that gets a final re-engagement attempt.

### Q2. After introducing tiers, revenue per delivered email rises sharply but total email revenue drops by a fifth. What is the best reading?
- [x] The policy is cutting people who still buy, so widen T or add a missing signal such as purchases
- [ ] The policy is working, because the rate is what matters
- [ ] Deliverability has collapsed and the policy should be made stricter
- [ ] The result is noise and can be ignored

**Why:** Cutting volume always lifts the per-email rate; a real fall in total revenue means valuable subscribers were misclassified as inactive.

### Q3. A furniture retailer's customers buy roughly once every 14 months. Which first boundary fits the formula?
- [ ] 90 days, the standard minimum
- [ ] 30 days, to keep the list as clean as possible
- [x] About 21 months, one and a half times the purchase gap
- [ ] No boundary, because furniture buyers should never be sunset

**Why:** T is the larger of 90 days or 1.5 times the purchase gap, so a long buying cycle calls for a long window before anyone is treated as cooling.
