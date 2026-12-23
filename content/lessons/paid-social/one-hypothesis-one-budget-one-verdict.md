---
id: "paid-social/one-hypothesis-one-budget-one-verdict"
title: "Run Creative Tests Like Hopkins: One Hypothesis, One Budget, One Verdict"
track: "paid-social"
module: 5
order: 1
level: "intermediate"
summary: "Write a one-page test card before launch so every creative test ends in a keep or kill decision and a learning you can reuse in the next brief."
objectives:
  - "Write a test card that fixes the hypothesis, variable, metric, budget, thresholds and end date before launch"
  - "Choose a test setup that forces a fair comparison when the delivery system would otherwise split spend unevenly"
  - "Turn a finished test into a written verdict and a learning that applies beyond the two ads tested"
builds_on:
  - "Claude Hopkins — Scientific Advertising: settle advertising questions with small test campaigns judged on cost per customer"
  - "John Caples — Tested Advertising Methods: split-run testing of one element against another"
  - "Research practice: pre-registration, writing the hypothesis and analysis plan before collecting data"
tags: ["creative-testing", "test-design", "pre-registration", "split-testing", "paid-social"]
updated: "2026-12"
---

## The Core Idea

A creative test is only worth its budget if you knew, before it started, what result would make you do what. Without that, you look at the numbers afterwards, find a metric that flatters the ad you liked, and call it a win. Writing the decision down first turns ad spend into answers you can build on.

## The Baseline

Claude Hopkins argued in *Scientific Advertising* that arguments about advertising should be settled by small trial campaigns, not by debate around a table. Run the ad on a limited scale, trace the replies and sales back to it, and compare versions on what each customer cost. Only then commit the large budget.

John Caples, in *Tested Advertising Methods*, described the split-run: two versions of an ad that differ in one element, such as the headline, shown to comparable halves of the same publication's readers, with responses keyed so each could be counted separately. Because everything else was identical, the difference in response could be credited to the element that changed.

Both ideas rest on the same foundation: one difference, equal exposure, a result measured in customers.

## The Upgrade

Hopkins and Caples had an advantage you lack. A newspaper printed both versions in equal numbers. A social platform's delivery system does not. Put two ads in one ad set and the system quickly forms a prediction about which will perform, then sends most of the budget there, often before either ad has a single conversion. The other ad is never really tested. You also have a dashboard with dozens of metrics, which makes it easy to pick the winner after the fact.

Two additions fix this.

### 1. Pre-register the test on a card

Researchers reduce self-deception by writing the hypothesis and the analysis plan before collecting data. Do the same on one card:

```text
TEST CARD
Hypothesis:    Because [customer insight], [change] will beat [control] on [metric].
Variable:      The one thing that differs. Everything else is identical.
Control:       The current best ad (name it).
Deciding metric: One number only (usually cost per purchase or per qualified lead).
Budget:        Per ad, as a multiple of target CPA.
Keep if:       [threshold]
Kill if:       [threshold]
End date:      The test stops here even if the result is unclear.
If it wins, we will:   [next action]
If it loses, we will:  [next action]
Learning (filled in after): one sentence about the customer, not the ad.
```

A hypothesis has a "because". "Video B will do better" cannot teach you anything; "because buyers fear a smelly kitchen, showing the sealed lid will beat showing the finished compost" can.

### 2. Force a fair comparison

| Setup | How it works | Use when |
| --- | --- | --- |
| **Platform split test** | The platform's built-in experiment tool divides the audience into non-overlapping groups and gives each version its own budget | You have enough budget for each arm to reach your thresholds; cleanest read |
| **One ad per ad set, equal budgets** | Each ad sits alone in its own ad set with identical audience, placements, optimization event and ad-set-level budget | Smaller budgets, or when you want the test to run like normal delivery |

The second setup is less pure, because the same person can see both ads, but each ad is guaranteed its spend. That is the property that matters. In both setups, launch the arms at the same time and never compare a new ad with last month's numbers from the control.

## How to Apply It

1. **Pick one question.** Choose the single doubt whose answer would change your next three ads.
2. **Fill in the card** above, including both "we will" lines. If win and loss lead to the same action, the test is not worth running.
3. **Set the budget from your target CPA**, not from what feels safe. The lesson How Much Data Is Enough? Kill and Keep Rules That Survive Random Noise gives the thresholds; as a starting point, plan several times your target CPA per ad.
4. **Build one of the two fair setups.** Duplicate the ad set so only the creative differs.
5. **Do not touch it until a threshold or the end date is reached.** Look if you must, but make no edits.
6. **Write the verdict** on the card: keep, kill or inconclusive, with the deciding number.
7. **Write the learning** as a statement about buyers that the next brief can use.

## Worked Example

*Hypothetical business; numbers are illustrative.* Peelwick sells a countertop compost bin online. Target cost per first purchase is $30. The owner's best ad shows finished compost going onto a garden bed. Reviews keep mentioning something else: no smell and no fruit flies in the kitchen.

The card reads:

- **Hypothesis:** Because buyers expect a kitchen bin of scraps to smell and draw flies, a video opening on the lid being lifted after a week of scraps, with no reaction from the person lifting it, will beat the "garden bed" control on cost per purchase.
- **Variable:** The first five seconds and the opening line. Same offer, same ending, same page.
- **Deciding metric:** Cost per purchase.
- **Budget:** $240 per ad (eight times target), in two ad sets at $30 a day each.
- **Keep if:** eight or more purchases at $30 or less. **Kill if:** $90 spent with no purchase, or the full budget spent with CPA above $45.
- **End date:** day 8.
- **If it wins:** brief three more "no smell" ads. **If it loses:** test ease of emptying as the next angle.

On day 8 the new ad has 10 purchases at $24; the control has 7 at about $34. Verdict: keep. Learning: for this audience, what the bin spares the kitchen is a stronger reason than what it gives the garden.

## Common Mistakes

- **Changing the hook, the offer and the format at once.** You learn that "something" worked. Change one element, or call it a concept test and treat the whole concept as the variable.
- **Letting the platform choose the winner inside one ad set.** Uneven spend is a prediction, not a result. Guarantee each ad its budget.
- **Picking the metric afterwards.** Click-through rate looks good on ads that never sell. Name the deciding metric on the card.
- **Extending a losing test "to be sure".** The end date exists to stop this. Record it as inconclusive and move on.
- **Writing the learning about the ad.** "Video B won" expires when the ad does. Write what it revealed about buyers.

## Action Step

Take the next ad you planned to launch and fill in the test card for it in full, including the two "we will" lines and the end date. If you cannot write a hypothesis with a "because", go to your last ten reviews or sales conversations, find one, and rewrite the card.

## Quiz

### Q1. You put a new ad and your control in the same ad set. After three days the new ad has received 6% of the spend and no purchases. What is the right conclusion?
- [ ] The new ad lost: the system saw early that it was weaker, so pause it and keep the control
- [ ] The control is fatigued and should be replaced
- [x] The new ad has not been tested; rebuild the test so each ad is guaranteed its budget
- [ ] The audience is too small for testing

**Why:** The delivery system's early allocation is a prediction made on very little data. With almost no spend, the new ad has produced no verdict, so the fair setup is separate ad sets or a platform split test.

### Q2. Which hypothesis is written well enough to produce a reusable learning?
- [x] Because buyers fear a long setup, showing the two-minute install will beat the feature list on cost per lead
- [ ] The blue thumbnail will perform better than the green one
- [ ] The new video is more engaging so it should win
- [ ] Testing three new ads will lower CPA

**Why:** It names a customer reason, a single change and a deciding metric, so either outcome tells you something about buyers that later ads can use.

### Q3. Your test reaches its end date with both ads close to target CPA and neither meeting the keep or kill threshold. What should you do?
- [ ] Extend it one more week, since two ads this close usually separate with a little more spend
- [ ] Declare the ad with the higher click-through rate the winner
- [ ] Switch the deciding metric to cost per add-to-cart
- [x] Record it as inconclusive, keep the control, and move to the next question

**Why:** The card fixed the metric and the end date so the result could not be bent afterwards. An inconclusive verdict is honest and cheap; changing the rules mid-test manufactures a winner.
