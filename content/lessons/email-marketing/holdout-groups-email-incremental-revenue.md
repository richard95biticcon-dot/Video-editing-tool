---
id: "email-marketing/holdout-groups-email-incremental-revenue"
title: "What Would Have Happened Anyway? Use Holdout Groups to Find Email's Real Contribution"
track: "email-marketing"
module: 8
order: 3
level: "advanced"
summary: "Hold back a small random group from one sequence or promotion, compare revenue per person, and learn how much of your attributed email revenue email really caused."
objectives:
  - "Set up a random holdout group for one automated sequence or promotion without breaking promises to subscribers"
  - "Calculate incremental revenue from revenue per person in the mailed and holdout groups"
  - "Decide what to do with a sequence whose measured lift is small"
builds_on:
  - "Established direct-marketing practice: the control or holdout group left unmailed for comparison"
tags: ["holdout-groups", "incrementality", "attribution", "email-revenue", "measurement"]
updated: "2026-12"
---

## The Core Idea

Your email platform typically credits a sale to an email whenever a buyer clicked it first. It cannot tell you whether that buyer would have purchased without the email. The only way to find out is to not send it to some people and compare. The difference between the two groups is what email added; everything else was going to happen anyway.

## The Baseline

Direct mailers have long kept a control group: a random slice of the mailing list that does not receive the piece. Because the slice is chosen at random, it resembles the mailed group in every way except one. When the campaign ends, any gap in purchases between the two groups can be credited to the mailing with far more confidence than a count of coupon redemptions allows.

The practice carried over to email, but few small senders use it. Attribution reports are built in, look precise, and tend to flatter the channel.

## The Upgrade

Click attribution overstates email most in exactly the places where senders are proudest of it: abandoned-cart reminders, upgrade nudges, renewal notices and win-back series. Those go to people already close to buying. A holdout gives you the number the report cannot.

### The setup

- **Pick one sequence or promotion.** Start with the one that claims the most revenue.
- **Assign at random.** Hold back about 10 percent of people as they qualify. Use your platform's random split, not a hand-picked group, and never "the least engaged", which rigs the result.
- **Hold back only optional email.** Never withhold receipts, account notices, anything you promised at signup, or legally required messages.
- **Fix the window before you start.** Measure all revenue from each person, from any channel, for a set number of days after they qualified.

### The calculation

```text
Revenue per person (mailed)   = total revenue from mailed group / people in mailed group
Revenue per person (holdout)  = total revenue from holdout group / people in holdout group
Lift per person               = mailed figure - holdout figure
Incremental revenue           = lift per person x people in mailed group
```

Count total revenue per person, not email-attributed revenue. The holdout received no email, so it has none by definition.

### How long to run it

Run until both conditions are met: the window covers at least one normal buying cycle for the product, and the holdout group has recorded around 30 purchases. With fewer than that, one or two buyers swing the result. Even at 30, read the answer as a size, such as "small", "about half of what is attributed" or "most of it", not as a figure exact to the dollar.

### If the list is too small to split

Use alternating periods. For an automated sequence, switch it on for people who qualify in odd weeks and off for those who qualify in even weeks, for at least four pairs of weeks. Compare revenue per person between on-weeks and off-weeks. Keep other promotions out of the test period, and treat the result as rougher than a random split, since weeks differ.

### When the lift is small

| Finding | What to do |
| --- | --- |
| Lift near zero, sequence costs nothing to run | Keep it if it helps customers, but stop crediting it with revenue in plans and reports |
| Lift near zero, sequence includes a discount | Remove the discount first; you may be paying people to do what they would have done |
| Lift small but positive | Shorten the sequence, then retest; later emails often add the least |
| Lift concentrated in one group | Send it only to that group and suppress the rest |

## How to Apply It

1. **Rank your sequences by attributed revenue** and choose the top one that is not transactional.
2. **Add a random split at the entry point**: 90 percent enter the sequence, 10 percent are tagged "holdout" and skip it.
3. **Write down the window and the stopping rule** before any data arrives.
4. **Leave everything else the same.** Both groups still get regular broadcasts.
5. **At the end, pull total revenue and headcount for each group** from your store or billing system, not from the email platform.
6. **Run the calculation, compare it with attributed revenue, and choose a row from the table above.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Tapeloft is a royalty-free music library for independent video makers, with a free plan and a $29-a-month paid plan. A five-email upgrade sequence goes to free members who hit their monthly download limit. The email platform is set to credit the sequence with every upgrade made within 30 days of receiving it.

The founder holds out a random 10 percent of qualifying members and measures first-month revenue for 30 days after each person hits the limit. She runs it until the holdout has passed 30 upgrades.

| | Mailed | Holdout |
| --- | --- | --- |
| People | 7,200 | 800 |
| Upgrades | 324 (4.5%) | 32 (4.0%) |
| Revenue | $9,396 | $928 |
| Revenue per person | $1.305 | $1.16 |

Lift per person is $0.145. Multiplied by 7,200 mailed members, incremental first-month revenue is about $1,044, or roughly 36 extra upgrades. The platform had credited the sequence with $9,396. Around nine in ten of those upgrades came from people who were going to upgrade once they hit the limit.

The sequence is cheap, so it stays, but it is cut from five emails to two, and its third email, which added a free second month for anyone upgrading, is removed, since most takers would have upgraded anyway. The founder also sees in the data that members who had never saved a track to a playlist upgraded at a much lower rate in both groups, so the next test sends a getting-started sequence to that group, with its own holdout.

## Common Mistakes

- **Choosing the holdout by hand.** Any selection rule biases the comparison. Randomize at entry.
- **Comparing email-attributed revenue.** The holdout has none. Compare total revenue per person from your billing or store data.
- **Ending the test when the result looks good.** Set the window and stopping rule first and keep to them.
- **Holding back promised or required email.** Test only messages that are optional for the subscriber.
- **Concluding email is useless from one small lift.** The finding applies to that sequence and audience. Retarget or redesign, then measure again.

## Action Step

List your automated sequences with the revenue your platform attributes to each over the last 90 days. Circle the largest non-transactional one. Write three lines for it: the holdout share, the measurement window in days, and the stopping rule. Then find the random-split setting in your platform so the holdout can start this week.

## Quiz

### Q1. An abandoned-cart sequence is credited with $12,000 a month. A proper holdout shows mailed customers spend $4.10 per person and held-out customers $3.90. What is the most accurate conclusion?
- [ ] The sequence earns $12,000 a month, and the holdout confirms it because mailed customers spent more than held-out ones
- [ ] The test is broken, because the holdout group still bought
- [ ] Email does not work for this business
- [x] The sequence adds about $0.20 per person, so most of the credited revenue would have arrived anyway

**Why:** The holdout shows what happens without the emails. Only the gap between the groups is caused by the sequence; held-out buyers purchasing is the whole point of the comparison.

### Q2. A colleague suggests using subscribers who have not clicked in six months as the holdout, since they will not be missed. Why is that a bad design?
- [x] The groups would differ before the test starts, so any gap could come from who they are, not from the email
- [ ] Inactive subscribers generate too few opens for the email platform to attribute their purchases to the right group
- [ ] The holdout would be too large
- [ ] It would lower the open rate of the mailed group

**Why:** A holdout only works when the two groups are alike except for the email. Random assignment achieves that; picking the least engaged guarantees the mailed group looks better.

### Q3. Your list is too small for a random 10 percent holdout to collect enough purchases. What is the best alternative?
- [ ] Rely on click attribution, since nothing else is possible
- [ ] Use a 50 percent holdout chosen from recent buyers
- [x] Switch the sequence on and off in alternating weeks for several pairs of weeks and compare revenue per person
- [ ] Measure opens in the mailed group

**Why:** Alternating periods give a with-and-without comparison when a split is impractical. It is rougher than randomization, so it needs several pairs of weeks and no overlapping promotions.
