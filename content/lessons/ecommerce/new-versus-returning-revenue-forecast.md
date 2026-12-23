---
id: "ecommerce/new-versus-returning-revenue-forecast"
title: "Split Revenue Into New and Returning Customers to Forecast and Set Spend"
track: "ecommerce"
module: 8
order: 1
level: "advanced"
summary: "Forecast next month's returning-customer revenue from your own cohorts, then turn the gap to target into a new-customer count and an acquisition budget."
objectives:
  - "Build a cohort revenue curve from order history and use it to project returning-customer revenue"
  - "Convert the gap between target and returning revenue into a required new-customer count and budget"
  - "Spot a shrinking new-customer base that a healthy blended return on ad spend is hiding"
builds_on:
  - "Peter Fader, Bruce Hardie and Michael Ross — The Customer-Base Audit: viewing a business as acquisition cohorts tracked over time"
tags: ["forecasting", "cohorts", "new-customer-revenue", "returning-revenue", "ad-budget"]
updated: "2026-12"
---

## The Core Idea

Next month's revenue is two different numbers added together. Returning-customer revenue is largely already decided by the customers you acquired in past months, so you can predict it. New-customer revenue is the part you have to go and buy. Forecast the first, subtract it from your target, and what is left tells you how many new customers you need and what that will cost.

## The Baseline

In *The Customer-Base Audit*, Peter Fader, Bruce Hardie and Michael Ross argue that you understand a business by looking at its customers, not its product lines. One of their central views is the **acquisition cohort**: everyone who placed a first order in the same period, followed over time. Lay cohorts side by side and you see how much of a cohort comes back, how quickly its spending fades, and whether recent cohorts behave better or worse than older ones.

The pattern most stores find is a steep drop after the first purchase period followed by a slower decline. The audit's job is diagnosis: it tells you what kind of customer base you have.

## The Upgrade

A diagnosis looks backwards. The same table can run forwards as a planning tool, in four moves.

**1. Turn cohorts into a revenue curve.** For each past cohort, divide the revenue it produced in each later month by the revenue it produced in its first month (month 0). Average those percentages across cohorts by age. You now have a curve such as: month 1 brings back 22% of month-0 revenue, month 2 brings 16%, and so on.

**2. Project returning revenue.** For the month you are forecasting, multiply each existing cohort's month-0 revenue by the curve value for the age it will be. Add them up.

**3. Read the gap as a purchase order.**

```text
New-customer revenue needed = Revenue target - Projected returning revenue
New customers needed        = New-customer revenue needed / First-month revenue per new customer
Acquisition budget          = New customers needed x Allowable cost per new customer
```

The allowable cost comes from your margin (see "First-Order Profit or Payback Window? Set the Acquisition Cost You Can Afford"). If the budget this produces is more than you can fund, the target is wrong. Do not fix it by quietly raising the allowable cost.

**4. Watch the number blended ROAS hides.** Blended return on ad spend (ROAS) is total revenue divided by total ad spend. Returning customers, many of whom would have bought without an ad, sit in the top half of that fraction. So a store can cut prospecting, watch blended ROAS rise, and feel efficient while its new-customer count falls. The damage arrives months later, when the small cohorts reach the ages that were supposed to supply returning revenue.

Use this decision rule each month:

| New-customer count vs. three months ago | Blended ROAS | Reading |
| --- | --- | --- |
| Up | Flat or down slightly | Healthy: you are buying future returning revenue |
| Flat | Up | Check: efficiency may be returning buyers, not better ads |
| Down | Up | Warning: the base is shrinking; forecast the hole it leaves |
| Down | Down | Offer or product problem, not a budget problem |

## How to Apply It

1. **Export orders** with customer ID, order date and revenue for at least the last 12 months, longer if your product is bought seasonally.
2. **Tag each order** as month 0 (the customer's first calendar month) or by months since first order.
3. **Build the cohort table**: one row per acquisition month, one column per age, revenue in each cell.
4. **Compute the curve**: each cell divided by its row's month-0 revenue, then averaged down each column. Weight recent cohorts more if they clearly behave differently.
5. **Project next month's returning revenue** and subtract it from the target.
6. **Convert the gap** into new customers and budget with the three formulas above.
7. **After the month closes, compare** forecast and actual returning revenue. An error above roughly ten percent means the curve needs a seasonal or promotion adjustment.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tuckaway sells plant-based baby wipes by the case. Its curve from two years of orders: month 1 = 22%, month 2 = 16%, month 3 = 13%, months 4 to 6 = 10% each, months 7 to 12 = 6% each.

Forecasting March:

| Cohort | Month-0 revenue | Age in March | Curve | Returning revenue |
| --- | --- | --- | --- | --- |
| February | $40,000 | 1 | 22% | $8,800 |
| January | $44,000 | 2 | 16% | $7,040 |
| December | $60,000 | 3 | 13% | $7,800 |
| September to November | $150,000 | 4 to 6 | 10% | $15,000 |
| March to August last year | $210,000 | 7 to 12 | 6% | $12,600 |
| **Total** | | | | **$51,240** |

The March target is $95,000, so new-customer revenue must be $43,760. A new customer spends $52 in their first month, which means about 840 new customers. At an allowable cost of $30 each, the acquisition budget is roughly $25,000.

The table also shows a problem. Month-0 revenue averaged $50,000 a month through the autumn and reached $60,000 in December, then fell to $44,000 in January and $40,000 in February, while February's blended ROAS looked strong because returning buyers carried the month. The curve adds up to 117% across months 1 to 12, so every $10,000 of new-customer revenue the store stops buying removes about $11,700 of returning revenue over the following year. The owner raises prospecting spend back toward the $25,000 the forecast calls for and reports new-customer count beside ROAS from now on.

## Common Mistakes

- **Forecasting from last month's total plus a growth percentage.** That mixes two parts with different causes. Forecast returning and new separately.
- **Trusting a curve built from promotion-heavy cohorts.** Customers acquired on a deep discount often return less. Build a separate curve for them or exclude them.
- **Counting the ad platform's reported purchases as new customers.** Platforms also claim credit for existing customers. Count new customers from your own order data.
- **Using young cohorts for late-age values.** A cohort that is three months old says nothing about month 9. Use only cohorts that have reached that age.
- **Treating the forecast as a promise.** It is an estimate from past behavior. Check it against actuals every month and adjust.

## Action Step

Export the last six months of orders. In a spreadsheet, mark each order as "first month" or "returning" for that customer, and total the two by month. Write the six new-customer counts in a row beside each month's blended ROAS, then label the latest month with one of the four readings from the decision table.

## Quiz

### Q1. Your blended ROAS rose from 3.8 to 4.6 over a quarter while monthly new-customer count fell by a quarter. What is the most defensible reading?
- [ ] The ads have become more efficient, so keep cutting prospecting
- [ ] The target was too high and should be lowered
- [x] Returning buyers are flattering the ratio while the base that feeds future returning revenue shrinks
- [ ] The cohort curve must be wrong

**Why:** Returning revenue sits in the numerator regardless of prospecting, so ROAS can rise as new-customer acquisition falls; the cost shows up later as smaller cohorts age.

### Q2. Your forecast shows $70,000 of returning revenue against a $100,000 target, and the resulting acquisition budget is twice what you can fund. What should you do?
- [x] Lower the target or find more funding
- [ ] Double the allowable cost per customer so the plan balances
- [ ] Assume returning customers will spend more this month than the curve says
- [ ] Drop the new-customer line from the forecast

**Why:** The allowable cost is set by margin, not by the target. If the required spend is unaffordable, the honest fix is the target or the funding.

### Q3. You want a curve value for month 9, and you have cohorts aged 2, 5, 10 and 14 months. Which cohorts can you use?
- [ ] All four, averaged, so the estimate rests on more data
- [ ] Only the two youngest, because they are most recent
- [ ] None, because month 9 must be estimated from month 1
- [x] Only the cohorts aged 10 and 14 months

**Why:** A cohort can only tell you about ages it has reached; younger cohorts have no month-9 data to contribute.
