---
id: "analytics-attribution/payback-period-and-the-cash-trough"
title: "Payback Period: Measure How Fast Each Customer Repays Their Acquisition Cost"
track: "analytics-attribution"
module: 1
order: 5
level: "beginner"
summary: "Measure payback in days from real 30, 60 and 90-day gross profit, then work out how much cash your growth plan ties up and how many new customers a month you can fund."
objectives:
  - "Measure gross profit per new customer at 30, 60 and 90 days and convert it to payback in days"
  - "Calculate the cash tied up in unrecovered acquisition cost at a planned growth rate"
  - "Set a monthly new-customer limit or payback ceiling from your cash reserves"
builds_on:
  - "Alex Hormozi — $100M Leads: client-financed acquisition, where first-30-day gross profit covers the cost of acquiring the customer"
tags: ["payback-period", "cash-flow", "unit-economics", "cac", "growth-planning"]
updated: "2026-12"
---

## The Core Idea

Every new customer starts as a small loan from you to your own business: you pay to acquire them today and they repay you out of gross profit over the following weeks. Payback period is the length of that loan. Growth multiplies the number of loans outstanding, so the faster you grow, the more cash sits out of reach, even when every customer is profitable.

## The Baseline

In *$100M Leads*, Alex Hormozi describes **client-financed acquisition**. The test is whether the gross profit you collect from a new customer in their first 30 days is more than the cost of acquiring them. He suggests aiming for about twice the cost, so one customer pays for themselves and funds the next.

The logic comes from how advertising is usually paid for. If you settle your ad bill roughly monthly and each customer has already returned their cost by then, growth needs no outside money. Your customers are financing it.

Many sound businesses do not meet this standard, and they need to know how far short they fall and what that costs in cash.

## The Upgrade

The baseline is a pass or fail test at one point in time. This lesson adds the measurement around it: a payback figure in days, the cash it ties up, and a limit you can plan against. Changing the offer to collect money sooner is covered in the money-models track; here you measure.

### 1. The payback curve

Take everyone acquired in one month. Add up the gross profit they produced by day 30, day 60 and day 90, and divide by the number **acquired**, including those who cancelled or never bought again. That gives cumulative gross profit per new customer at each checkpoint.

Payback falls between the two checkpoints that straddle your CAC:

```text
Payback days = earlier checkpoint
             + 30 x (CAC - GP at earlier checkpoint)
                    / (GP at later checkpoint - GP at earlier checkpoint)
```

If CAC is still not covered at day 90, keep adding 30-day checkpoints until it is.

### 2. The cash trough

At any moment, your recent customers still owe part of their acquisition cost. Right after you pay for a month's acquisition, the cash tied up is:

```text
Tied-up cash = this month's new customers  x  CAC
             + last month's new customers  x (CAC - GP30)
             + new customers 2 months ago  x (CAC - GP60)
             + ... continue until a term reaches zero or below
```

When intake is steady, this simplifies to one number, **tied-up cash per monthly customer**: CAC + (CAC − GP30) + (CAC − GP60), and so on. Multiply it by monthly intake. When you are growing, put your planned intake for each month into the long form and take the largest result in your plan. That peak is the trough you must be able to fund.

### 3. The ceiling rule

```text
Committable cash      = cash on hand - 3 months of fixed costs
Max new customers/mo  = committable cash / tied-up cash per monthly customer
```

Three months of fixed costs is a buffer; choose a bigger one if your revenue is seasonal. If your growth target exceeds the maximum, you have two honest options: grow more slowly, or shorten payback until the target fits. Dividing committable cash by your target intake gives the tied-up figure per customer you need to reach, which is your **payback ceiling** expressed in dollars.

One caution: this assumes you pay for ads in the month you run them and that CAC holds as you scale. CAC usually rises with spend, so recheck after every step up.

## How to Apply It

1. **Pick an acquisition month at least 90 days old** and count the new customers acquired in it.
2. **Total their gross profit** at 30, 60 and 90 days, after all variable costs, and divide each by the customers acquired.
3. **Get fully loaded CAC** (ad spend plus fees, team time and acquisition discounts) for the same month.
4. **Calculate payback days** with the formula, and compare 30-day gross profit with CAC to see how far you are from client-financed.
5. **Calculate tied-up cash per monthly customer**, then the trough at your current and planned intake.
6. **Apply the ceiling rule** and write down the maximum monthly intake your cash supports.
7. **Repeat for each new cohort,** meaning each month's group of new customers. Lengthening payback is an early warning that arrives well before profit figures show a problem.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbor Hound delivers fresh dog food on subscription. The founder, Marcus, wants to grow from 400 to 800 new customers a month over six months, about 12% a month. Fully loaded CAC is $90.

His June cohort, everyone acquired that month, shows this gross profit per customer acquired:

| Checkpoint | Cumulative gross profit | Still owed against $90 CAC |
| --- | --- | --- |
| Day 30 | $38 | $52 |
| Day 60 | $66 | $24 |
| Day 90 | $91 | Repaid |

**Payback:** 60 + 30 × (90 − 66) / (91 − 66) = 60 + 28.8, about **89 days**. Against the client-financed standard, 30-day gross profit is 0.42 times CAC, far short of 1.

**Tied-up cash per monthly customer:** $90 + $52 + $24 = **$166**.

- Today, at 400 a month: 400 × $166 = **$66,400** tied up.
- At month six of the plan, with intakes of 800, about 714 and about 638 in the last three months: 800 × $90 + 714 × $52 + 638 × $24 = **about $124,400**.

**Ceiling:** Harbor Hound has $220,000 in the bank and fixed costs of $40,000 a month. Committable cash is $220,000 − $120,000 = $100,000. At steady intake that supports $100,000 / $166 = **about 600 new customers a month**.

The 800 target does not fit. To fund it from reserves, tied-up cash per monthly customer would need to fall to about $125 ($100,000 / 800). Marcus now has a precise brief: cap growth near 600, or find $41 per customer of earlier gross profit or lower CAC before pushing to 800.

## Common Mistakes

- **Measuring payback on revenue.** Revenue repays nothing until variable costs are covered. Use gross profit.
- **Dividing by surviving customers only.** Early cancellers still cost a full CAC. Divide by everyone acquired.
- **Estimating payback from a pricing page.** Price divided into CAC ignores churn, discounts and refunds. Use what the cohort actually produced.
- **Planning growth from the profit forecast alone.** Profit can rise while cash falls. Run the trough calculation next to the forecast.
- **Assuming CAC stays flat at double the spend.** Recalculate the curve and the trough after each increase.

## Action Step

Pull the list of customers you acquired three or four months ago. Write down how many there were, the gross profit they produced by day 30, 60 and 90, and that month's fully loaded CAC. Calculate payback days and tied-up cash per monthly customer, then multiply the second figure by the monthly intake you are aiming for. Compare the result with your committable cash.

## Quiz

### Q1. CAC is $120. Cumulative gross profit per new customer is $50 at day 30, $90 at day 60 and $130 at day 90. What is payback, approximately?
- [ ] 60 days
- [x] About 83 days
- [ ] 90 days
- [ ] About 72 days

**Why:** Payback falls between day 60 and day 90. The remaining $30 is three-quarters of the $40 earned in that window, so 60 + 22.5 gives roughly 83 days.

### Q2. A profitable subscription business doubles its monthly customer intake and finds its bank balance falling. Unit economics have not changed. What is the most likely explanation?
- [ ] The customers have become unprofitable
- [ ] Gross margin must have dropped
- [ ] The ad platform is over-reporting conversions, so fewer customers were won than the reports show
- [x] More customers are still repaying their acquisition cost, so more cash is tied up

**Why:** Each new customer is cash out now and gross profit back later. Doubling intake roughly doubles the outstanding balance even when every customer eventually repays.

### Q3. Your tied-up cash per monthly customer is $200 and your committable cash is $50,000. You want 400 new customers a month. What does the ceiling rule say?
- [x] You can fund about 250 a month; reaching 400 means cutting tied-up cash to about $125 per customer or finding more cash
- [ ] You can fund 400, because each customer is profitable over their lifetime
- [ ] You should stop acquiring customers until payback is under 30 days
- [ ] The rule does not apply to growing businesses

**Why:** $50,000 divided by $200 supports 250 customers a month. The target only fits if payback shortens enough to bring tied-up cash down to $50,000 / 400, or if reserves increase.
