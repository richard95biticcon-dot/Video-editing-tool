---
id: "paid-search/conversion-tracking-primary-and-secondary"
title: "Track the Conversions That Matter and Tell the Algorithm Which Ones Count"
track: "paid-search"
module: 5
order: 3
level: "intermediate"
summary: "Build a conversion action map that splits what bidding should buy from what you merely watch, and check that the platform's count agrees with your real orders or leads."
objectives:
  - "Classify every tracked action as primary (bid on it) or secondary (observe it)"
  - "Decide whether a micro conversion has earned a value using evidence that it predicts revenue"
  - "Reconcile platform-reported conversions against real business records and find the cause of a gap"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0: macro conversions and micro conversions, and why both deserve measurement"
tags: ["conversion-tracking", "automated-bidding", "micro-conversions", "measurement", "privacy"]
updated: "2026-12"
---

## The Core Idea

Under automated bidding, a conversion setting is an order form. Whatever you mark as a goal, the system will go and buy more of, as cheaply as it can. If the cheapest item on it is a pricing page view, you get a great many pricing page views. Measure widely, but put only the outcomes you would pay for on the order form.

## The Baseline

In *Web Analytics 2.0*, Avinash Kaushik separates **macro conversions**, the main outcomes a site exists to produce such as a sale or a qualified enquiry, from **micro conversions**, the smaller actions that lead toward them: signing up for a newsletter, watching a demo video, downloading a guide. Most visitors do not complete the macro conversion on a given visit, he argues, so a site judged only on that number ignores most of what it accomplishes.

That advice was written for a human reading a report and weighing each number sensibly.

## The Upgrade

The reader of your conversion data is now a bidding system, and it does not weigh anything sensibly. It counts. Kaushik's distinction holds; you must now declare, for each action, whether it is an instruction or an observation.

### 1. The conversion action map

Ad platforms let you label a conversion action as one that bidding optimizes toward (in Google Ads, **primary**) or one that is recorded in reports only (**secondary**). Map every action:

| Question | If yes |
| --- | --- |
| Is this action revenue, or the last step before a human sells? | Primary |
| Does it happen often enough to bid on, and would you pay for one more of it on its own? | Primary |
| Is it a step on the way that tells you something about behaviour? | Secondary |
| Is it the same event as another action, recorded a second way? | Secondary, or remove it |

Most accounts need one or two primary actions per campaign goal.

### 2. The promotion rule for micro conversions

Sometimes the macro conversion is too rare to bid on and you need an earlier signal. A micro conversion earns primary status only if it passes this test:

```
Lift = macro conversion rate of people who did the micro action
       / macro conversion rate of people who did not

Value of micro action = macro conversion rate among those who did it x value of the macro conversion
```

**Promote it only if the lift is at least 3 and the action is hard to do by accident.** A scroll fails the second half whatever the numbers. If you promote it, give it the calculated value, not the full value of a sale, and recheck the lift every quarter, because the people doing an action can change once a system is paid to produce it.

### 3. The tracking checklist

- **Double counting.** One purchase recorded by both an imported analytics goal and a platform tag. Keep one as primary.
- **Repeat fires.** A thank-you page that counts again on refresh. Use a transaction or lead identifier.
- **Count setting.** Count every purchase, but one lead per click.
- **Consent.** Where visitors must agree to tracking, confirm that tags respect the choice and that the platform's consent signals are set up, so it can model what it cannot observe. Privacy rules differ by country; this is not legal advice.
- **Privacy-resilient setup.** Where you lawfully collect an email or phone at conversion, hashed first-party matching can recover conversions that browsers hide.

### 4. The proving metric: reconciliation rate

```
Reconciliation rate = platform-reported conversions / real orders or leads from paid search in the same period
```

Pull the denominator from your order system or lead inbox, not from the ad platform. A healthy rate sits somewhat below 100 percent, because some conversions are always untrackable. **Above 100 percent means you are double counting. Well below your usual level means tracking is broken or consent is suppressing it.** Record it monthly; a sudden change is your earliest warning.

## How to Apply It

1. Export every conversion action with its category, count setting, current status and 30-day volume.
2. Run each through the four-question map and label it primary or secondary.
3. For any micro action you want to bid on, calculate the lift and the value. Promote only those that pass.
4. Walk the checklist with a real test conversion: submit once, refresh the confirmation page, and confirm it counted once.
5. Calculate last month's reconciliation rate and write it down.
6. Change the labels in one sitting, note the date, and reset any cost-per-conversion target to match the new, smaller count.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rostra sells appointment software to hair salons at $80 a month. Its account reported 420 conversions last month, yet new paying customers are flat.

The audit finds five actions, all primary:

| Action | 30-day count | Finding | New label |
| --- | --- | --- | --- |
| Pricing page view | 240 | Step on the way; costs nothing to do | Secondary |
| Free trial started (platform tag) | 70 | The real pre-sale outcome | **Primary** |
| Free trial started (analytics import) | 70 | Same event, counted twice | Removed |
| Demo video played | 28 | Lift unknown | Test below |
| Demo call booked | 12 | Last step before a human sells | **Primary** |

For the video, Rostra checks its records. Trial starters who had watched the demo became paying customers at about the same rate as those who had not. Lift is roughly 1, so it stays secondary.

Reconciliation: the platform showed 140 trial starts; the product database shows 66 from paid search. That is 212 percent, the signature of double counting. After the cleanup the platform reports 82 primary conversions against 78 real trials and calls, about 105 percent, and a second look finds a confirmation page that re-fires on refresh. Fixed, the rate settles near 92 percent.

The cost per conversion on the dashboard roughly quintuples overnight. Nothing got worse; the number became true. Rostra resets its target to match.

## Common Mistakes

- **Marking everything primary "to give the algorithm more data".** More data about the wrong action is a clearer instruction to buy the wrong thing.
- **Giving a micro action the value of a sale.** Value it at its probability of leading to the sale, and only after it passes the lift test.
- **Keeping the old target after cleaning up.** Fewer counted conversions means a higher true cost each. Reset the target the same day.

## Action Step

List every conversion action in your account in a four-column table: name, 30-day count, what business event it represents, and P or S. Circle any two rows that represent the same event. Then divide last month's primary total by the real orders or leads you can count in your own system, and write the percentage at the bottom.

## Quiz

### Q1. Your campaign optimizes for "newsletter signup" and "purchase", both primary with no values. Signups triple; purchases stay flat. What is the most likely cause?
- [ ] The newsletter content is weak
- [ ] The purchase tag has stopped working
- [ ] Automated bidding needs several more weeks to learn before purchases catch up
- [x] Bidding is buying the cheaper of two goals it has been told are equal

**Why:** With both actions primary and unvalued, the system counts them the same and pursues whichever is cheapest to produce. Move the signup to secondary.

### Q2. People who use your quote calculator buy at 9 percent; people who do not buy at 2 percent. A sale is worth $500 in gross profit and sales are too rare to bid on. How should you treat calculator use?
- [ ] Keep it secondary, because micro conversions must never be primary
- [x] Promote it to primary with a value of about $45
- [ ] Promote it to primary with a value of $500
- [ ] Remove it, since it duplicates the sale

**Why:** Lift is 4.5 and the action is deliberate, so it passes. Its value is 9 percent of $500, not the full sale, and the lift is rechecked each quarter.

### Q3. Last month the platform reported 310 leads. Your inbox holds 180 from paid search. What do you check first?
- [x] Duplicate actions and tags that fire more than once per lead
- [ ] Whether consent settings are hiding conversions
- [ ] Whether competitors raised their bids
- [ ] Whether the landing page headline matches the ad

**Why:** A reconciliation rate above 100 percent means over-counting. Consent problems and broken tags push the rate down, not up.
