---
id: "growth-strategy/bullets-then-cannonballs-staged-scaling"
title: "Bullets, Then Cannonballs: Scale a Winning Test Without Betting the Business"
track: "growth-strategy"
module: 8
order: 1
level: "advanced"
summary: "Replicate a winning test once, then raise spend in fixed steps with a marginal-return check and a stop rule you wrote before the first increase."
objectives:
  - "Replicate a winning experiment in a second period or audience before committing real budget to it"
  - "Calculate marginal return at each scaling step and explain why average return hides the ceiling"
  - "Write a stop rule and a counter-metric limit before the first budget increase"
builds_on:
  - "Jim Collins and Morten Hansen — Great by Choice: fire bullets, then cannonballs"
  - "Established statistics: regression to the mean, the tendency of an unusually good result to be less extreme when measured again"
tags: ["scaling", "experiments", "marginal-return", "stop-rules", "budgeting"]
updated: "2026-12"
---

## The Core Idea

A winning test is a claim, not a fact. Between the small bet and the big one sit two jobs most teams skip: prove the win happens twice, then raise the stakes in steps while watching what the *last* dollars earned. Do both and the worst outcome of scaling is a small, planned loss instead of a quarter's budget.

## The Baseline

In *Great by Choice*, Jim Collins and Morten Hansen describe how the companies they studied handled uncertainty. Picture a ship with a limited supply of gunpowder. Firing all of it in one cannonball at a target you have not ranged is how you lose the battle. Firing small bullets first, adjusting your aim until one hits, and only then loading the cannon is how you win it.

A bullet, in their description, is a bet that is low in cost, low in risk and low in distraction. A cannonball is a concentrated commitment of resources. Their warning runs in both directions. An uncalibrated cannonball, a big bet with no empirical evidence behind it, can sink you. But a team that fires bullets forever and never concentrates behind the ones that hit gets no reward for its discipline.

## The Upgrade

The baseline says "calibrate, then commit". It does not say how much calibration is enough or how to commit without overshooting. Add three things.

### 1. Fire one more bullet at the same target

A test usually gets called a winner because it was the best of several. Part of being the best is being lucky: a good week, a responsive pocket of audience, a small sample. Statisticians call the correction regression to the mean, and it means a standout result tends to shrink when you run it again.

So before any scale-up, **replicate once** with the same budget and one thing changed: a different period or a different audience. Then apply this rule:

| Replication result | Decision |
| --- | --- |
| Still clears your target | Scale, and plan around the replication number, not the original |
| Misses the target but beats your current baseline | Keep it at test size; do not scale |
| No better than baseline | Record it as a lucky result and move on |

### 2. Scale in fixed steps and read the marginal return

Average return is total result divided by total spend. **Marginal return** is what the latest increase bought:

```text
marginal cost per result = (spend at new step - spend at old step)
                           / (results at new step - results at old step)
```

Early customers are the easiest ones. As you push, each added dollar reaches people who are harder to persuade, so marginal cost climbs while the average still looks healthy. The average tells you the past was good. The marginal figure tells you whether the next increase is worth making.

Choose a fixed step (raising by half is a workable default) and hold each step long enough to cover one full buying cycle before reading it.

### 3. Write the stop rule before the first increase

Once money is moving, every disappointing week gets explained away. Decide in advance, using this sheet:

```text
SCALE-UP SHEET
Winner being scaled:
Replication result (plan around this):
Ceiling: marginal cost per result must stay under ______
Counter-metric and limit: ______ must not pass ______
Step size: +____%   Hold each step for: ____
Stop rule: if marginal cost is over the ceiling for two
  holds in a row, or the counter-metric passes its limit
  once, return to the last step that passed.
Budget cap for this scale-up: ______
```

The counter-metric guards against a win that is bought by damaging something else, such as refunds, margin or lead quality. *Pair Every Growth Metric with a Counter-Metric So You Cannot Fool Yourself* covers how to choose one.

## How to Apply It

1. **Set the ceiling from your economics.** Work out the most you can pay per result and still profit on the first purchase or within your payback window.
2. **Replicate the winner** at test budget in a new period or audience. Use the decision table.
3. **Fill in the scale-up sheet** and share it with whoever controls the budget.
4. **Take the first step.** Hold it, then calculate marginal cost and check the counter-metric.
5. **Step again only if both pass.** If the stop rule fires, return to the last passing step and leave it running there.
6. **Treat the ceiling as a finding.** The spend level where marginal cost crosses your limit is the current size of that opportunity. Growing past it needs a new bullet (a new audience, creative or offer), not more powder.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Knives sells kitchen knives online. A customer-filmed sharpening video run as a paid ad produced 30 orders from $1,500 in two weeks, a cost of $50 per order. The owner's ceiling is $70, based on the margin on a first order.

**Replication.** The same ad and budget run two weeks later to a different audience: 24 orders, $62.50 each. Smaller, but still under the ceiling. The plan now assumes $62.50.

**The sheet.** Step size +50 percent, one-week holds, ceiling $70 marginal cost, counter-metric refund rate no higher than 6 percent, cap $8,000.

| Week | Spend | Orders | Average cost | Marginal cost | Refund rate |
| --- | --- | --- | --- | --- | --- |
| Base | $750 | 12 | $62.50 | n/a | 4% |
| Step 1 | $1,125 | 18 | $62.50 | $62.50 | 4% |
| Step 2 | $1,700 | 25 | $68.00 | $82.14 | 5% |
| Step 2, second hold | $1,700 | 24 | $70.83 | $95.83 | 5% |

At step 2 the average is still $68, under the ceiling, and a dashboard would show green. But the extra $575 bought only seven orders, then six. Marginal cost was over $70 for two holds in a row, so the rule fires. Saltmarsh returns to $1,125 a week, where the ad keeps earning, and puts the freed budget into two new bullets: a second customer video and a new audience.

## Common Mistakes

- **Scaling on the first result.** Plan on the replication number. If you skip replication, you are loading the cannon on what may be luck.
- **Reading average return during the climb.** Calculate marginal cost at every step; the average is the last figure to show trouble.
- **Doubling or tripling in one move.** A big jump hides where the ceiling was. Use fixed steps you can reverse.
- **Reading a step too early.** Wait for one full buying cycle before judging, or a slow week will be mistaken for a ceiling.
- **Switching the whole thing off when the rule fires.** The rule says return to the last passing step, which is still profitable.

## Action Step

Pick your most recent winning test. Fill in the scale-up sheet for it now: ceiling, counter-metric and limit, step size, hold length, stop rule and cap. If you have not yet replicated the win, write the date the replication starts in the second line.

## Quiz

### Q1. A test won at a cost of $40 per lead. You ran it again with a new audience and got $55. Your ceiling is $60. What should you do?
- [ ] Scale using $40 as the planning number, since that was the real result
- [ ] Abandon it because the result got worse
- [x] Scale in steps, planning around $55
- [ ] Run it a third and fourth time until it returns to $40

**Why:** Shrinkage on repetition is expected. The replication still clears the ceiling, so the win is real, and the replicated figure is the honest basis for the plan.

### Q2. After a budget increase your average cost per order is $48 against a ceiling of $55, but the added spend produced orders at $71 each. What does that tell you?
- [x] The latest increase is losing money even though the total still looks fine
- [ ] The campaign is healthy because the average is under the ceiling
- [ ] The tracking must be broken
- [ ] You should raise the ceiling to $71

**Why:** Marginal cost shows what the last dollars bought. The profitable early spend is masking an unprofitable increment.

### Q3. Your stop rule fires at the third step. What is the right move?
- [ ] Turn the campaign off entirely and write the test up as a failure
- [ ] Stay at the third step for a month to see whether it recovers
- [ ] Take one more step to confirm the ceiling
- [x] Return to the last step that passed and test a new audience, creative or offer

**Why:** The last passing step is still profitable, so it keeps running. The ceiling marks the size of this opportunity, and getting past it takes a new bullet.
