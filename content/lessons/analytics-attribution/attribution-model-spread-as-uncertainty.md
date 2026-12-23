---
id: "analytics-attribution/attribution-model-spread-as-uncertainty"
title: "Attribution Models Compared: Use the Disagreement as Your Margin of Error"
track: "analytics-attribution"
module: 4
order: 1
level: "intermediate"
summary: "Run one month of orders through three attribution models and turn the gap between them into an uncertainty range that tells you which channels need a test before a budget change."
objectives:
  - "Explain what each common rule-based attribution model assumes about how a sale happens"
  - "Build a model comparison table that records every channel's low, high and rank across three models"
  - "Decide which channels can take a budget change now and which need an experiment first"
builds_on:
  - "Established practice: rule-based attribution models in analytics tools (last click, first click, linear, time decay, position-based)"
tags: ["attribution", "attribution-models", "uncertainty", "budget-allocation", "last-click"]
updated: "2026-12"
---

## The Core Idea

No attribution model is correct. Each one is a rule for dividing credit, and different rules give the same channel very different numbers. That disagreement is useful: the gap between a channel's lowest and highest credit is a rough margin of error, and it tells you how much weight an attributed number can carry before you move money on it.

## The Baseline

Analytics tools assign credit for a conversion using rules applied to the tracked touches that came before it. The standard set:

| Model | Rule | What it quietly assumes |
| --- | --- | --- |
| Last click | All credit to the final tracked touch | Only the closing step matters |
| First click | All credit to the first tracked touch | Only the introduction matters |
| Linear | Equal credit to every touch | Every touch mattered equally |
| Time decay | More credit the closer a touch is to the sale | Recent touches matter more |
| Position-based | Most credit to first and last, the rest shared | Opening and closing matter most |

Teams usually pick one, defend it, and argue about whether another would be fairer. Which models your tool offers will change over time; some tools have retired several of these from their standard reports. The rules are simple enough to rebuild in a spreadsheet from an export of conversion paths.

## The Upgrade

Stop choosing. Run the same conversions through three models and keep all three answers.

### The comparison table

Use last click, first click and linear. They sit at the two extremes and the middle, so they bracket most other rule-based models. For every channel record five things: credit under each model, the **low**, the **high**, the **spread** (high minus low, divided by the midpoint of the two) and the channel's **rank** under each model.

### Two readings

**Reading 1: the range against your break-even.** Convert the low and the high into the efficiency figure you steer by, such as return on ad spend, and compare both ends with your break-even.

- Both ends above break-even: attribution supports keeping or growing the channel.
- Both ends below: attribution supports cutting it.
- The range straddles break-even: the model you happen to use is making the decision for you. Attribution cannot settle it.

**Reading 2: rank stability.** If a channel's rank changes between models, flag it. A flagged channel gets an experiment, not a budget change. A holdout or a regional on-off test answers what no reshuffling of credit can.

### The honest limit

The spread is a floor on your uncertainty, not the whole of it. All three models read the same tracked clicks, so they share the same blind spots: touches nobody clicked, and sales that would have happened without any ad. When the models agree, you have learned that the answer does not depend on the credit rule. You have not learned that the channel caused the sales.

## How to Apply It

1. **Fix the data set.** One conversion type, one closed period old enough that late conversions have arrived, one lookback window. Every model must read the identical set of orders.
2. **Pull credit by channel under last click, first click and linear.** If your tool lacks a model, export paths and apply the rule yourself: last touch, first touch, or one divided by the number of touches for each touch.
3. **Check the totals.** Each model's column must add up to the same number of conversions. If it does not, the models are reading different data and the comparison is void.
4. **Add low, high, spread and three ranks** for each channel.
5. **Convert low and high into your steering metric** for paid channels and mark each one: above, below or straddling break-even.
6. **Sort the flagged channels by spend.** The flagged channel with the most money behind it is your next experiment.
7. **Write the range into your report.** Replace a single figure with the low and high, so readers see the uncertainty every time.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernway Outfitters sells camping gear online. Last month it had 400 tracked orders at an average of $120, and its break-even return on ad spend is 1.6.

| Channel | Last click | First click | Linear | Low to high | Spread | Ranks |
| --- | --- | --- | --- | --- | --- | --- |
| Non-brand paid search | 110 | 115 | 112 | 110-115 | 4% | 1, 1, 1 |
| Paid social | 40 | 110 | 78 | 40-110 | 93% | 5, 2, 3 |
| Email | 100 | 25 | 66 | 25-100 | 120% | 2, 5, 4 |
| Organic search | 70 | 90 | 82 | 70-90 | 25% | 3, 3, 2 |
| Direct | 55 | 40 | 40 | 40-55 | 32% | 4, 4, 5 |
| Affiliates | 25 | 20 | 22 | 20-25 | 22% | 6, 6, 6 |

Each column totals 400, so the comparison is valid.

**Paid search** cost $7,000. Its credited revenue runs from $13,200 to $13,800, a return of 1.9 to 2.0. Both ends clear 1.6 and the rank never moves. A modest budget increase is reasonable on attribution alone, watched against total orders.

**Paid social** cost $6,000. Credited revenue runs from $4,800 to $13,200, a return of 0.8 to 2.2. The range straddles break-even and the rank swings from fifth to second. Under last click the team would cut it; under first click they would double it. Neither move is justified. It is flagged, and because it is the flagged channel with the largest spend, it goes first: a four-week test with social ads switched off in a set of matched regions.

**Email** swings just as widely, from 25 to 100. That pattern, strong on last click and weak on first click, is typical of a channel that mostly reaches people who already know you. It costs little, so the question is not budget but how much of that revenue the emails cause. A holdout group that receives no promotional email will answer it.

Organic and direct shift by one rank each, but neither has a budget line, so the flag changes nothing today.

## Common Mistakes

- **Shopping for the model that flatters your channel.** If you choose the rule after seeing the results, you are choosing the answer. Report the range instead.
- **Averaging the three models into one number.** The average hides exactly what the exercise exists to show. Keep the low and the high.
- **Reading agreement as proof.** A narrow spread means the credit rule does not matter for that channel. Incrementality still needs a test.
- **Comparing models across different windows or periods.** Lock the data set first, or the differences you see are data differences.
- **Flagging everything and testing nothing.** Rank the flagged channels by spend and run one experiment at a time.

## Action Step

Export last month's conversions by channel under last click and first click (add linear if your tool has it). In a spreadsheet, add four columns: low, high, spread and ranks. Highlight every paid channel whose rank changes or whose range crosses your break-even, and write the name of the one with the largest spend at the top of the sheet as your next test.

## Quiz

### Q1. A channel earns a return of 2.4 under first click and 1.1 under last click. Your break-even is 1.5. What should you do?
- [ ] Use the average of 1.75 and increase the budget
- [ ] Trust last click because it is the more conservative model
- [x] Hold the budget steady and plan an experiment on that channel
- [ ] Switch your reporting to first click permanently

**Why:** The range straddles break-even, so the choice of model is deciding the outcome. Only a test can say which side of break-even the channel is really on.

### Q2. All three models give a channel almost identical credit and the same rank. What have you learned?
- [x] The result does not depend on the credit rule, though the channel's true incremental effect is still unproven
- [ ] The channel is definitely causing those sales
- [ ] The tracking for that channel must be broken
- [ ] The channel should be excluded from future comparisons

**Why:** The models share the same tracked-click data, so agreement removes one source of doubt only. The spread is a floor on uncertainty, not a ceiling.

### Q3. Your last-click column totals 380 conversions and your first-click column totals 455. What is the right next move?
- [ ] Record 380 to 455 as the uncertainty range for total sales
- [ ] Scale the first-click numbers down by the same percentage
- [ ] Drop first click and compare last click with linear only
- [x] Stop and fix the data set, because the models are reading different conversions

**Why:** Rule-based models only redistribute credit, so their totals must match. A mismatch means different windows, periods or conversion types, and the comparison is invalid until that is fixed.
