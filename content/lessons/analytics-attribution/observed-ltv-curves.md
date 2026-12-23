---
id: "analytics-attribution/observed-ltv-curves"
title: "Observed LTV Curves: Replace the Lifetime Value Formula With Evidence"
track: "analytics-attribution"
module: 5
order: 3
level: "intermediate"
summary: "Plot what each cohort has actually earned you per customer, then report lifetime value as a dated figure with a range instead of one optimistic lifetime number."
objectives:
  - "Plot cumulative gross profit per acquired customer for each acquisition cohort"
  - "Apply a horizon rule that stops projections running past your oldest cohort's real age"
  - "Report LTV as a 6-, 12- or 24-month figure with a weakest-to-strongest cohort range"
builds_on:
  - "Bill Gurley — The Dangerous Seduction of the Lifetime Value (LTV) Formula (Above the Crowd): formula LTV rests on fragile assumptions and invites overspending on acquisition"
  - "Established practice: cohort analysis of customer revenue over time"
tags: ["lifetime-value", "cohort-analysis", "gross-profit", "unit-economics", "forecasting"]
updated: "2026-12"
---

## The Core Idea

The lifetime value formula gives you a forecast and presents it as a fact. An observed LTV curve does the reverse: it shows only the gross profit your customers have already produced, by cohort, month by month. Build acquisition budgets on the curve and you spend against money that has actually arrived, with a clear label on anything you are still guessing.

## The Baseline

The textbook formula is some version of average monthly revenue per customer, times gross margin, divided by monthly churn. It is quick, and it fits in one spreadsheet cell.

In his essay *The Dangerous Seduction of the Lifetime Value (LTV) Formula*, investor Bill Gurley argues that this convenience is the danger. The output depends on inputs that are assumptions, not measurements, and it is very sensitive to them: a small change in assumed churn swings the answer a long way. It treats customers as if they will behave in future as the average does today, and it tends to be used in one direction, as a justification for spending more on acquisition. His position is that the formula is a tool for thinking, not a foundation for strategy.

The criticism is fair, but it leaves a practical gap. You still need a customer value number to set acquisition limits. Without the formula, what do you use?

## The Upgrade

Use the evidence you already own, in three parts.

### 1. The observed curve

For each acquisition cohort (customers grouped by the month or quarter of their first order), calculate:

```
Cumulative gross profit per customer at month N
  = total gross profit from the cohort's orders through month N
    / number of customers ORIGINALLY in the cohort
```

Two details matter. Use **gross profit**, not revenue (the lesson "Lifetime Gross Profit: Stop Counting Revenue You Never Get to Keep" covers what to subtract). And divide by the **original** cohort size, including everyone who has since left. Dividing by surviving customers quietly removes churn from the number.

Plot one line per cohort with age on the horizontal axis. Every point on every line has happened.

### 2. The horizon rule

**Do not project further than your oldest cohort has actually lived.** If your business is 18 months old, you do not have a 36-month LTV; you have an 18-month figure and a guess.

Inside that limit, a younger cohort can be extended modestly by borrowing the shape of older ones: if older cohorts earned 50% more between months 6 and 12, apply that to a cohort that has only reached month 6, and label the result "projected". Beyond the oldest cohort's age, stop.

### 3. The reporting format

Replace "our LTV is X" with a dated figure and a range:

```
[N]-month LTV (gross profit per acquired customer): $[median]
Range across cohorts: $[weakest] to $[strongest]
Based on [number] cohorts that have reached month [N]. Oldest cohort: [age] months.
```

Choose the horizon by decision. Six months suits cash-tight businesses and fast payback rules. Twelve suits most planning. Use 24 only if you have cohorts that old.

**Which end of the range to use:** plan spending against the weakest recent cohort, not the median, when the weak cohort resembles the customers you are about to acquire (same channel, same promotion). Check the curve's shape too. If the gain from each additional six months keeps shrinking, the line is flattening and the remaining "lifetime" is worth less than the formula implies.

## How to Apply It

1. **Export orders** with customer ID, order date, revenue and cost of goods (or apply your gross margin rate).
2. **Assign each customer to a cohort** by first-order quarter. Use months only if each has at least a few hundred customers.
3. **Sum gross profit by cohort and month of age**, then make it cumulative.
4. **Divide by original cohort size.**
5. **Read off the values at months 3, 6, 12 and 24** where they exist, and leave the rest blank.
6. **Fill in the reporting format** for the horizon your decisions use.
7. **Put the formula result beside it once**, so everyone can see the gap between the forecast and the evidence.

## Worked Example

*Hypothetical business; numbers are illustrative.* Slow Pour is a coffee subscription. Its planning deck says LTV is $336: $28 average monthly revenue, 60% gross margin ($16.80 a month), and an assumed 5% monthly churn, giving a 20-month average lifetime.

The founder builds the observed table. Cumulative gross profit per acquired customer:

| Cohort | Month 3 | Month 6 | Month 12 | Month 18 |
| --- | --- | --- | --- | --- |
| Q1 2025 | $38 | $62 | $94 | $112 |
| Q2 2025 | $35 | $57 | $86 | |
| Q3 2025 | $41 | $66 | $99 | |
| Q4 2025 (gift promotion) | $29 | $44 | | |
| Q1 2026 | $37 | $60 | | |

What the curves say:

- **12-month LTV: $94, range $86 to $99**, from three cohorts.
- **6-month LTV: $60 median, range $44 to $66**, from five cohorts. The low end is the holiday gift cohort, where many subscriptions ended when the gift ran out.
- **The curve is flattening.** The oldest cohort added $32 between months 6 and 12, and $18 between months 12 and 18. Reaching $336 would need many more years at a pace that is already slowing.
- **The horizon stops at 18 months**, where one cohort gives $112. Nothing beyond that is reported.

The churn assumption was the fault: most cancellations happen in the first three months, which a single average rate cannot represent. The deck now reads "12-month LTV $94 (range $86 to $99); 18-month $112 from one cohort." The acquisition cost ceiling, previously set against $336, is reset against the 12-month figure, and the next gift promotion is budgeted against $44 at six months.

## Common Mistakes

- **Dividing by active customers.** That reports value per survivor. Divide by everyone the cohort started with.
- **Plotting revenue.** A revenue curve overstates what you can reinvest. Use gross profit.
- **Extending the line because it "looks" like it continues.** Stop at the oldest cohort's age and say so.
- **Reporting one number.** A single LTV hides the gap between your best and worst cohorts. Always give the range and the cohort count.
- **Mixing promotional and regular cohorts into one average.** If you are about to run the promotion again, its own cohort is the relevant evidence.

## Action Step

Pick your two oldest cohorts with at least six months of history. From your order export, calculate cumulative gross profit per original customer at months 3 and 6 for each, and write the result in the reporting format above. Then write your current formula LTV beneath it and note the difference.

## Quiz

### Q1. A business that launched 14 months ago states a 36-month LTV of $480 in its plan. What is the soundest response?
- [ ] Accept it if the churn assumption looks conservative
- [ ] Halve it to be safe
- [x] Replace it with the observed 12-month figure and range, since no cohort has lived past 14 months
- [ ] Ask for the 60-month figure for a fuller picture

**Why:** The horizon rule limits claims to what the oldest cohort has actually lived through. Anything beyond month 14 is an assumption, and an arbitrary haircut is still a guess.

### Q2. A cohort began with 1,000 customers, 400 of whom are still active after a year. Its total gross profit to date is $90,000. What is its 12-month LTV?
- [ ] $225
- [x] $90
- [ ] $150
- [ ] It cannot be calculated without the churn rate

**Why:** Divide by the original 1,000 customers. Dividing by the 400 survivors gives $225, which removes churn from the figure and overstates what an average acquired customer is worth.

### Q3. Your 6-month LTV ranges from $40 (a discount-led cohort) to $70 (regular cohorts). You are planning another discount campaign. Which figure should set its acquisition cost limit?
- [ ] $70, because it reflects your typical customer
- [ ] $55, the midpoint
- [ ] The formula LTV, since it averages all customers
- [x] $40, because the new customers will most resemble the discount cohort

**Why:** The relevant evidence is the cohort acquired the same way. Planning a discount campaign against regular-customer value would set a spending limit the campaign's customers are unlikely to repay.
