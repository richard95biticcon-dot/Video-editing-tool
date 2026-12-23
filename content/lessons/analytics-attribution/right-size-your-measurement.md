---
id: "analytics-attribution/right-size-your-measurement"
title: "Right-Size Your Measurement: Pay for Certainty Only Where It Changes a Decision"
track: "analytics-attribution"
module: 8
order: 5
level: "advanced"
summary: "Price any measurement project with a three-number worksheet, then follow a four-stage roadmap that adds methods only when your scale justifies them."
objectives:
  - "Estimate what a measurement is worth from the decision it could change"
  - "Compare that value with the full cost of measuring, including lost sales in a test"
  - "Place your business on a four-stage measurement roadmap and name the trigger for the next stage"
builds_on:
  - "Douglas Hubbard — How to Measure Anything: measurement is a reduction in uncertainty, valued by the decision it could change"
tags: ["value-of-information", "measurement-strategy", "decision-making", "incrementality", "roadmap"]
updated: "2026-12"
---

## The Core Idea

A measurement is worth money only if its result could make you do something different. Before buying a tool, hiring an analyst or running a test, ask which decision it serves and how likely it is to change that decision. Much measurement spend fails this question, and some cheap measurements that pass it never get done.

## The Baseline

In *How to Measure Anything*, Douglas Hubbard reframes measurement. It is not the removal of all doubt. It is any observation that reduces uncertainty about a quantity. You were unsure between a wide range of values; now the range is narrower. That counts.

From this he draws the idea that information has a calculable value. If you would make the same choice whatever the measurement showed, the measurement is worth nothing to that decision, however interesting it is. If being wrong would be costly and you are genuinely unsure, even a rough measurement can be worth a great deal.

He also observes that organizations tend to measure what is easy and familiar, while the uncertainties that matter most to their decisions often go unmeasured. And he argues that when you know very little, a small amount of data reduces uncertainty a lot, so the first cheap observation is usually the most valuable one.

## The Upgrade

Hubbard's full method involves calibrated probability estimates and simulation. For marketing decisions at small and mid scale, a three-number worksheet captures most of the benefit, and a staged roadmap tells you what to add next.

### The value-of-measurement worksheet

```text
1. Decision:            the specific choice this measurement serves
2. Stake:               the annual gain if the measurement leads you
                        to switch to the better option
3. Chance of change:    your honest probability that the result will
                        differ from what you would do anyway
4. Expected value:      stake x chance of change
5. Cost:                tools + people's time + sales given up in any
                        control group or paused region
6. Ratio:               expected value / cost
```

**House rule:** proceed when the ratio is 3 or more. The margin exists because lines 2 and 3 are estimates and people tend to overrate both. If you cannot fill in line 1, stop there.

To estimate line 3, ask what result would make you switch, then how likely you think that result is. If you are nearly certain either way, the chance is low and the measurement is poor value.

### The staged roadmap

| Stage | What you add | Move up when |
| --- | --- | --- |
| 1 | Backend numbers that reconcile with analytics, plus a buyer survey asking how they found you | Start here at any spend level |
| 2 | Holdout tests on email, SMS and retargeting | These channels claim a large share of sales and your list is big enough to pass a power check |
| 3 | Geo tests on a whole channel | One channel takes a major share of budget, you sell across enough separate regions, and the worksheet ratio clears 3 |
| 4 | Marketing mix modeling | Several channels including ones clicks cannot track, about two years of weekly history, and a possible reallocation worth several times the model's cost |

Each stage depends on the one before. A geo test read against unreconciled sales data produces a precise answer about the wrong number.

## How to Apply It

1. **List your open budget decisions** for the next two quarters, each as a choice between named options.
2. **Fill in the worksheet** for any measurement someone has proposed, including ones already being paid for.
3. **Count every cost.** A holdout gives up sales in the control group; include your estimate.
4. **Rank proposals by ratio** and fund from the top. Cancel anything under 1, and redesign anything between 1 and 3 to cost less before funding it.
5. **Locate your stage** on the roadmap and write down the trigger that would justify the next one.
6. **Recheck when spend changes materially.** Stakes scale with budget, so a method that failed the rule last year may pass now.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Solar installs residential solar panels across one metropolitan area and spends $40,000 a month on marketing. Two proposals are on the table.

**Proposal A: a zip-code holdout on direct mail.** Mail costs $12,000 a month, or $144,000 a year. Buyer surveys rarely mention it, so the owner suspects much of it reaches people who would have called anyway.

- Decision: keep mail at $12,000, or move most of it to referral incentives.
- Stake: if mail proves weak, shifting it is estimated to add about $60,000 a year in contribution.
- Chance of change: 35%.
- Expected value: $21,000.
- Cost: $2,000 of analysis time plus roughly $3,000 of contribution given up in zip codes that get no mail for three months. Total $5,000.
- Ratio: 4.2. Proceed.

**Proposal B: a mix modeling subscription at $45,000 a year.**

- Decision: how to split the budget across five channels.
- Stake: a model might justify moving a tenth of the $480,000 annual budget, and if those dollars worked 20% harder the gain would be around $10,000.
- Chance of change: 50%.
- Expected value: $5,000.
- Cost: $45,000.
- Ratio: about 0.1. Decline.

The business sits at stage 2 moving into stage 3. The owner records the trigger for revisiting a model: annual spend above $1.5 million with at least two channels that clicks cannot track.

## Common Mistakes

- **Buying the tool before naming the decision.** Fill in line 1 first; a dashboard with no decision attached has no value to calculate.
- **Treating certainty as the goal.** Aim for enough confidence to choose. Stop measuring when no plausible result would change the choice.
- **Ignoring the cost of control groups.** Sales given up in a holdout are a real expense. Add them to line 5.
- **Skipping stages.** Advanced methods inherit every error in your basic data. Reconcile first.
- **Never re-running the numbers.** A proposal rejected at one budget can clear the rule at double that budget. Revisit after growth.

## Action Step

Choose one measurement you are paying for or considering. Fill in all six worksheet lines with your best estimates and compute the ratio. Write one sentence stating whether it clears 3 and what you will do as a result: keep, cancel, or replace with something cheaper.

## Quiz

### Q1. A team wants a $30,000 study of a channel they have already decided to keep regardless of the outcome. How should the worksheet treat it?
- [ ] High value, because the channel is important
- [ ] Worth doing if the channel's budget exceeds the study's cost
- [x] Near zero value, because no result would change the decision
- [ ] Impossible to assess without running the study

**Why:** Value comes from the chance of changing a decision. If the choice is fixed, the chance of change is close to zero and so is the expected value.

### Q2. A holdout test costs $1,000 in analyst time and would give up about $9,000 of contribution in the control group. Expected value is $24,000. What is the right call under the house rule?
- [ ] Proceed, because the ratio is 24
- [ ] Proceed, because analyst time is the only real cost
- [ ] Cancel, because holdouts should never give up sales
- [x] Hold off or redesign with a smaller control group, because the full cost is $10,000 and the ratio is 2.4

**Why:** Sales given up are part of the cost. At a ratio of 2.4 the test misses the margin of 3, so a cheaper design is worth exploring first.

### Q3. A business spending $8,000 a month on two channels has analytics that disagree with its backend sales by a wide margin. A consultant suggests a mix model. What should come first?
- [x] Reconciling analytics with backend sales and adding a buyer survey
- [ ] The mix model, since it does not depend on tracking
- [ ] A geo test on the larger channel
- [ ] A holdout on the smaller channel

**Why:** The roadmap starts with numbers you can trust, and at this scale and channel count the later stages cannot clear the worksheet. Every advanced method depends on a sound sales series.
