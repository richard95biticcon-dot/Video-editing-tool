---
id: "retention-ltv/define-churn-for-your-business-model"
title: "Define Churn Properly: Customer Churn, Revenue Churn and the Lapsed Buyer"
track: "retention-ltv"
module: 1
order: 2
level: "beginner"
summary: "Write a one-sentence churn definition that fits your business model, including ones with no cancel button, and report customer and revenue churn as two separate numbers."
objectives:
  - "Write a precise churn definition for a subscription, retainer, repeat-purchase or project business"
  - "Set a lapsed-buyer threshold from your own repurchase gaps"
  - "Report customer churn and revenue churn separately while avoiding three common reporting traps"
builds_on:
  - "David Skok — SaaS Metrics 2.0: customer churn and revenue churn are different numbers and must be tracked separately"
tags: ["churn", "revenue-churn", "lapsed-customers", "metrics", "retention"]
updated: "2026-12"
---

## The Core Idea

Two people in the same company can quote different churn rates and both be right, because neither wrote down what counts as a lost customer. A churn number is only useful when it rests on a definition: who counts as active, what event ends that, and what you divide by. Write the definition once, and every later retention decision stands on something solid.

## The Baseline

In his *SaaS Metrics 2.0* writing, David Skok separates two measures that are often blurred together. **Customer churn** is the share of customers you lose in a period. **Revenue churn** is the share of recurring revenue you lose in the same period, through cancellations and downgrades.

They diverge whenever customers pay different amounts. Lose ten small accounts and customer churn looks alarming while revenue barely moves. Lose one large account and the reverse happens. Skok also shows that expansion (remaining customers spending more) can outweigh the revenue lost, which is a strong position, but one you can only see if the two numbers are tracked apart.

## The Upgrade

Skok wrote for subscription software, where a customer cancels and a system records it. Most businesses have no cancel button. A café that stops ordering from its roaster never tells anyone. So the baseline needs two additions: a way to declare a silent customer lost, and a definition for each model.

### The lapsed-buyer rule

For customers who have ordered more than once, list the number of days between consecutive orders. Find the gap by which about nine in ten repeat orders have arrived. That gap is your **lapse threshold**. A customer whose last order is older than the threshold is lapsed, and counted as churned in the period they crossed it. If they order again later, count them as reactivated; do not go back and erase the loss.

The threshold is a convention, not a fact about any one customer. Choose it from your data, write it down, and change it only deliberately. If you cannot calculate it yet, twice your median repurchase gap (the middle value when the gaps are sorted) is a workable starting point.

### Ready-made definitions

| Model | A customer has churned when... |
| --- | --- |
| Subscription | their paid access ends, not when they click cancel |
| Retainer | the final month you invoice has finished |
| Repeat-purchase product | days since the last order pass the lapse threshold |
| Project work | no new project is signed within your typical gap between projects, or a year if you have too little history |

### Two formulas, one base

```text
Customer churn = customers active at the start who were lost in the period
                 / customers active at the start
Revenue churn  = revenue from those starting customers lost to exits and downgrades
                 / revenue from customers active at the start
Report expansion revenue on its own line.
```

For non-contract businesses, use each customer's average spend per period over the prior six months as their revenue.

### Three reporting traps

1. **Mixing cohorts.** A cohort is a group of customers who started in the same period. Customers who joined during the period are not in the starting base. Leave their exits out of this period's rate and track new-customer churn on its own line.
2. **Counting pauses as losses.** A pause with an agreed return date is its own status. Count it as churn only if the date passes without a restart.
3. **Dividing by the wrong base.** Dividing by the end-of-period count, or by everyone who has ever bought, produces a number that moves with growth instead of with retention.

## How to Apply It

1. **Name your model** from the table. If you have two (say, subscriptions and one-off orders), write a definition for each.
2. **Export order or invoice dates** per customer for the last 12 months.
3. **Calculate repeat gaps** and set the lapse threshold, if you have no cancel event.
4. **Write the definition in one sentence**, including the period and the base.
5. **Fix the starting list.** Freeze who was active on day one of the period.
6. **Calculate both rates** from that list, and put pauses, new-customer exits and expansion on separate lines.
7. **Share the definition** with whoever else reports numbers, so one version exists.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Roasters supplies coffee beans to independent cafés. There are no contracts; cafés simply reorder. The owner believes churn is "basically zero" because nobody has ever called to leave.

She exports a year of orders. The median gap between orders is 14 days, and nine in ten repeat orders arrive within 30 days. Her definition becomes: *a wholesale account has churned in the quarter when it passes 30 days without an order; the base is accounts with an order in the 30 days before the quarter began.*

On 1 July, 120 accounts are active. Their average spend over the prior six months adds up to $96,000 a quarter. During the quarter:

- 9 accounts cross the threshold. Customer churn: 9 / 120 = 7.5%.
- Eight of them were small carts and kiosks. One was a three-site café group. Together they represented $13,400 of quarterly revenue.
- 4 remaining accounts cut their standing order, worth $1,900.
- Revenue churn: ($13,400 + $1,900) / $96,000 = about 16%.
- Two seasonal kiosks told her they close until spring. They sit on a paused line with a return date.
- Eleven new cafés signed in the quarter; two already stopped. Those go on the new-customer line.

"Basically zero" turned out to be 7.5% of accounts and 16% of revenue, and the gap between the two points straight at one multi-site account she had not visited in months.

## Common Mistakes

- **Waiting for customers to announce they are leaving.** In non-contract businesses they rarely do. Use the threshold.
- **Reporting one blended number.** Publish customer and revenue churn side by side; the difference is the insight.
- **Netting expansion against losses without showing both.** Growth from a few accounts can hide a leak. Show the loss, then the expansion.
- **Changing the definition when the number looks bad.** If you must change it, restate earlier periods the same way.
- **Setting the threshold too tight.** A threshold at the median gap flags healthy customers on about half of their normal reorders. Use the nine-in-ten gap.

## Action Step

Write your churn definition in one sentence using this frame: "A customer has churned in the [period] when [event]; the base is [who counts as active at the start]." Then apply it to last month or last quarter and write down two numbers: customer churn and revenue churn.

## Quiz

### Q1. A skincare brand sells one-off orders with no subscription. Most repeat buyers reorder within 70 days, and nine in ten repeat orders arrive within 110 days. When should a buyer be counted as lapsed?
- [ ] As soon as 70 days pass without an order
- [ ] Only when they unsubscribe from the email list
- [x] When 110 days pass without an order
- [ ] After a full year, to be safe

**Why:** The lapse threshold is the gap by which about nine in ten repeat orders have arrived. Using the typical gap would flag many healthy customers; a year would hide losses for too long.

### Q2. An agency started the quarter with 20 retainer clients and lost 1, its largest, worth 22% of retainer revenue. Which report is accurate?
- [x] Customer churn 5% and revenue churn 22%, side by side
- [ ] Churn 5%, because only one client left
- [ ] Churn 13.5%, the average of the two figures
- [ ] Churn 0%, because two new clients signed in the quarter replaced the revenue

**Why:** The two measures answer different questions and diverge when clients differ in size. Averaging them or netting off new clients hides what happened.

### Q3. A membership business had 400 members on 1 March. In March, 20 of them left, 60 new members joined, and 6 of the new members also left. What is March customer churn for the existing base?
- [ ] 26 / 460 = 5.7%
- [ ] 26 / 400 = 6.5%
- [ ] 20 / 434 = 4.6%
- [x] 20 / 400 = 5%

**Why:** The base is customers active at the start, and only their losses count. Exits among customers who joined during the month belong on a separate new-customer line.
