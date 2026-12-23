---
id: "funnels/reverse-funnel-model"
title: "Build a One-Page Funnel Model With Ranges, Time Lags and Capacity Limits"
track: "funnels"
module: 7
order: 1
level: "intermediate"
summary: "Work back from a revenue goal to the traffic it needs, then stress the plan with ranges, time lags and capacity so you see the real ceiling before you commit."
objectives:
  - "Work backward from a revenue target to the visitors, leads and conversations it requires"
  - "Replace single-point guesses with low, expected and high rates and find the assumption the plan depends on most"
  - "Place revenue in the period it will actually arrive and cap every stage at what your team can physically handle"
builds_on:
  - "Established practice: reverse funnel math, working back from a revenue target through stage conversion rates to top-of-funnel volume"
tags: ["funnel-math", "forecasting", "capacity-planning", "funnel-model", "sales-cycle"]
updated: "2026-12"
---

## The Core Idea

A funnel model answers one question: is this goal possible with the funnel you have? The usual spreadsheet says yes far too easily, because it treats every rate as certain, every sale as instant and every team as infinitely stretchy. Add three corrections and the same page tells you the true ceiling of the funnel and the single assumption your plan is resting on.

## The Baseline

Reverse funnel math is standard planning practice with no single originator. You start at the end and divide your way back to the top:

1. Revenue goal ÷ average sale value = sales needed.
2. Sales ÷ close rate = sales conversations needed.
3. Conversations ÷ lead-to-conversation rate = leads needed.
4. Leads ÷ visitor-to-lead rate = visitors needed.

It is a good habit. It turns a wish into volumes you can buy, earn or build, and it exposes goals that need ten times your current traffic. Keep it.

## The Upgrade

The standard version fails in three predictable ways. Each has a fix that fits on the same page.

### Correction 1: three values for every rate

A single rate is a guess presented as a fact. Give every stage a **low**, **expected** and **high** value. Use your worst and best of the last six months if you have history; if you do not, make the range wide on purpose.

Then run a **swing test**: hold every rate at expected, move one rate from low to high, and note how much the outcome changes. The rate with the largest swing is your **load-bearing assumption**. That is the number to measure weekly and the first thing to verify before you spend.

### Correction 2: time lags

Write the typical number of days or weeks between each stage. Add them up. That total is your **cycle time**, and it creates a cutoff:

```
Entry cutoff = end of the period - cycle time
```

Visitors who arrive after the cutoff cannot become revenue in this period. They belong to the next one. A quarterly goal with a six-week cycle is really a seven-week traffic plan.

### Correction 3: capacity limits

For each stage that needs a human or a physical resource, write the maximum it can process per week: calls, site visits, demos, proposals, orders packed. Then:

```
Stage ceiling = weekly capacity x usable weeks x expected downstream rates
```

If the ceiling is below the goal, no amount of traffic will close the gap. You either raise the rates after the capped stage, add capacity, or change the goal.

### The one-page layout

| Stage | Low | Expected | High | Lag to next | Capacity per week |
| --- | --- | --- | --- | --- | --- |
| Visitor to lead | | | | | |
| Lead to conversation | | | | | |
| Conversation to sale | | | | | |

Under the table, write three lines: **required volume** (expected, with low and high in brackets), **ceiling this period**, and **load-bearing assumption**.

## How to Apply It

1. **Set the goal and the period.** Revenue, average sale value, and the date it must be signed or collected by. Decide which of those two you mean.
2. **Run the basic backward math** at expected rates to get sales, conversations, leads and visitors.
3. **Fill in low and high** for every rate and recompute required visitors for the all-low and all-high cases. That is your honest range.
4. **Run the swing test** on each rate in turn and mark the load-bearing assumption.
5. **Add lags and compute the entry cutoff.** Recalculate weekly volume using only the weeks before the cutoff.
6. **Add capacity and compute the ceiling** for each capped stage. The lowest ceiling is the most the funnel can produce this period.
7. **Write the verdict** in one sentence: possible, possible only if a named condition holds, or not possible without a named change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harrow & Pine renovates kitchens at an average of $30,000 a job. The owner wants $240,000 in signed contracts this 13-week quarter, which is 8 jobs.

| Stage | Low | Expected | High | Lag to next | Capacity |
| --- | --- | --- | --- | --- | --- |
| Visitor to quote request | 1.5% | 2% | 2.5% | 1 week | none |
| Request to site visit | 40% | 50% | 60% | 5 weeks | 3 site visits a week |
| Site visit to signed job | 20% | 25% | 30% | | |

**Backward math at expected rates:** 8 jobs ÷ 25% = 32 site visits. 32 ÷ 50% = 64 requests. 64 ÷ 2% = 3,200 visitors. The classic spreadsheet stops here and says the goal needs about 250 visitors a week.

**Range:** all-low needs about 6,700 visitors; all-high needs about 1,800. The plan is a range nearly four times wide, not a point.

**Time lag:** cycle time is 6 weeks, so the entry cutoff is the end of week 7. The 3,200 visitors must arrive in seven weeks, about 460 a week, nearly double the first answer.

**Capacity:** site visits that can still sign this quarter happen in weeks 2 to 8. One estimator at 3 a week gives 21 visits. 21 × 25% is about 5 jobs, or $150,000. That is the ceiling. Traffic cannot fix it.

**Swing test with the cap in place:** the two upstream rates no longer change the outcome once 21 visits are filled. The close rate does: 20% gives about 4 jobs and 30% gives about 6. The close rate on site visits is the load-bearing assumption.

**Verdict:** $240,000 is not possible this quarter. The plan becomes $150,000 this quarter, a second estimator trained by week 6, and a traffic target sized to fill 3 site visits a week rather than to chase 3,200 visitors.

## Common Mistakes

- **Planning traffic for the whole period.** Late visitors pay off next period. Use the entry cutoff to size weekly volume.
- **Using your best month as the expected rate.** That is your high value. Expected is what usually happens.
- **Treating the range as decoration.** If the all-low case would sink the business, the plan needs a condition or a smaller commitment.
- **Ignoring capacity because it feels like an operations issue.** A capped stage turns extra ad spend into a waiting list. Model it before you buy the clicks.
- **Updating the model only at year end.** Replace each expected rate with the actual monthly and rerun the verdict.

## Action Step

Draw the one-page table for your main funnel. Fill in low, expected and high for three stages, the lag between each, and the weekly capacity of any stage that needs a person. Compute the entry cutoff and one ceiling, then write your one-sentence verdict on this quarter's goal.

## Quiz

### Q1. Your quarter has 13 weeks and your cycle time from first visit to signed deal is 9 weeks. What does this mean for the traffic plan?
- [ ] Traffic should be spread evenly across all 13 weeks
- [ ] The goal should be cut by exactly nine thirteenths
- [x] Only visitors arriving in the first 4 weeks can produce revenue this quarter, so the required volume must land in that window
- [ ] Time lags only matter for annual plans

**Why:** The entry cutoff is the period minus the cycle time. Anything arriving later becomes next quarter's revenue, so weekly volume has to be sized to the weeks before the cutoff.

### Q2. A stage can handle 10 demos a week, the model has 8 usable weeks, and demos close at 20%. The goal needs 24 sales. What is the right conclusion?
- [x] The ceiling is 16 sales, so the goal needs more demo capacity or a higher close rate, not more leads
- [ ] Double the ad budget to reach 24 sales
- [ ] The model is wrong because capacity is not a marketing number
- [ ] Lower the visitor-to-lead rate to reduce pressure on the team

**Why:** 10 × 8 × 20% is 16. A capped stage sets the ceiling, and extra leads above it only wait in line.

### Q3. In a swing test, moving the lead-to-call rate from low to high changes the outcome by 15%, while moving the close rate changes it by 60%. What should you do first?
- [ ] Average the two swings and plan on the midpoint
- [ ] Focus on the lead-to-call rate because it is earlier in the funnel
- [ ] Narrow the close-rate range to make the plan look more certain
- [x] Treat the close rate as the load-bearing assumption and verify and track it before committing spend

**Why:** The rate with the largest swing is the one the plan depends on most, so it deserves the closest measurement and the earliest check.
