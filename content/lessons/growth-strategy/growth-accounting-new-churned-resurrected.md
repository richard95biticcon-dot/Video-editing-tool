---
id: "growth-strategy/growth-accounting-new-churned-resurrected"
title: "Growth Accounting: Find Out If You Are Growing or Just Replacing Churn"
track: "growth-strategy"
module: 3
order: 5
level: "intermediate"
summary: "Split each month's net change into new, resurrected and churned customers, track the quick ratio, and use a treadmill rule to decide where next quarter's effort goes."
objectives:
  - "Classify every customer in a month as new, retained, resurrected or churned"
  - "Calculate net growth and the quick ratio and read their trend over several months"
  - "Apply the treadmill rule and start a resurrection backlog for lapsed customers"
builds_on:
  - "Jonathan Hsu — Diligence at Social Capital, Part 1: Accounting for User Growth"
tags: ["growth-accounting", "quick-ratio", "churn", "resurrection", "retention"]
updated: "2026-12"
---

## The Core Idea

"We added 40 customers this month" can describe two very different businesses. One gained 45 and lost 5. The other gained 240 and lost 200. Growth accounting pulls the net figure apart so you can see how hard you are running to stay where you are.

## The Baseline

Jonathan Hsu set out this method in the first part of his Social Capital series on evaluating companies. Any period's change in active users can be broken into three flows:

- **New:** active this period for the first time ever.
- **Resurrected:** active before, inactive last period, active again now.
- **Churned:** active last period, not active this period.

Net growth equals new plus resurrected minus churned. Everyone active in both periods is **retained**. He summarizes the balance with a **quick ratio**: gains (new plus resurrected) divided by losses (churned). Above one, the base is growing. The higher it is, the less of your acquisition effort goes to replacing people who left.

## The Upgrade

Hsu wrote for investors examining app usage data. Three changes make it a planning tool for any business with returning customers.

### 1. Put it on a clock and a unit that fit your business

"Active" needs a definition and a period. Use the natural buying rhythm:

| Business | Unit counted | Active in the period means |
| --- | --- | --- |
| Subscription or membership | Paying subscribers | Paid for that month |
| Store with repeat purchases | Customers | Ordered within your normal reorder window |
| Service with rebooking | Clients | Had or booked an appointment in the period |
| Newsletter | Subscribers | Subscribed and clicked or replied in the period |

Monthly suits most small businesses. If customers normally buy every ten weeks, a monthly clock will mark healthy customers as churned and resurrected over and over, so use quarters.

If customers pay very different amounts, also run it on revenue. That version adds two flows: expansion from existing customers paying more, and contraction from those paying less.

### 2. The treadmill rule

Read the trend across at least four periods, never one.

| New customers | Quick ratio | Diagnosis | Where effort goes |
| --- | --- | --- | --- |
| Rising | Steady or rising | Healthy growth | Keep feeding acquisition |
| Rising | Falling | **Treadmill** | Shift experiments to retention and resurrection |
| Flat or falling | Steady | Acquisition has stalled | Channel and acquisition work |
| Any | Below 1 | Shrinking | Retention first; cap acquisition spend |

The treadmill is the dangerous row because the headline looks fine. New customers climb, net growth stays positive, and each month a larger share of acquisition merely replaces losses. On a treadmill, move most of next quarter's experiments to retention and resurrection until the ratio stops falling.

### 3. Treat resurrection as a lever with its own backlog

Most teams record resurrected customers as a happy accident. They are often among your cheapest gains: lapsed customers already know you, and many of them can still be reached directly. Keep a separate idea list, sorted by why people left:

- **Circumstance** (seasonal, budget, project ended): a timed check-in when the season or need returns.
- **Fixed problem** (a missing feature, a stock gap, a service failure): tell them precisely what changed.
- **Drifted away** (no complaint, just stopped): a low-effort way back, such as their previous order or plan restored in one step.

Contact only people who agreed to hear from you, and honor opt-outs. Rules on marketing to former customers differ by country.

## How to Apply It

1. **Define active** and the period, using the table.
2. **Export two lists** for each of the last six periods: who was active, and who had ever been active before.
3. **Classify everyone** in each period as new, retained, resurrected or churned. A lookup in a spreadsheet is enough.
4. **Calculate net growth and the quick ratio** per period and lay them out in a row.
5. **Find your row in the treadmill table** from the trend.
6. **Set the split** for next quarter's experiments accordingly.
7. **Start the resurrection backlog:** count lapsed customers from the last twelve months, tag a sample of 30 by reason, and write one idea per reason.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Climbing is a bouldering gym with memberships at $45 a month. The owner reports steady growth, since paying members rose every month this year.

| Month | New | Resurrected | Churned | Net | Quick ratio |
| --- | --- | --- | --- | --- | --- |
| January | 90 | 10 | 60 | +40 | 1.67 |
| February | 104 | 8 | 76 | +36 | 1.47 |
| March | 118 | 7 | 95 | +30 | 1.32 |
| April | 130 | 6 | 118 | +18 | 1.15 |

New members rose by 44 percent from January to April, driven by a larger ad budget. Churn nearly doubled. The quick ratio fell each month. This is the treadmill row: in April, 118 of the 136 gains did nothing except replace departures.

Her plan had been to raise ad spend again. Instead she assigns four of the next six experiments to retention and resurrection. Looking into April's churned members, she finds most had visited fewer than three times, pointing to an activation problem among ad-sourced sign-ups.

For resurrection, she tags 30 lapsed members. Fourteen left when they moved away or a university term ended, nine wanted early-morning opening (introduced since), seven gave no reason. Two ideas enter the backlog: an email to the early-morning group announcing the new hours, and a freeze option at cancellation that holds the membership and sends one reminder after 60 days.

## Common Mistakes

- **Reporting only net growth.** It hides the size of both flows. Always show new, resurrected and churned next to it.
- **Using a period shorter than the buying cycle.** You will manufacture false churn and false resurrection. Match the period to how customers buy.
- **Reading one month.** A single ratio is noise. Judge the direction across four or more periods.
- **Celebrating a high ratio on a tiny base.** Ten gains against two losses is a ratio of five and means little. Check the absolute counts.
- **Ignoring why people left before asking them back.** A generic "we miss you" discount teaches customers to lapse for a deal. Address the actual reason.

## Action Step

Take last month and the month before. Count new, resurrected and churned customers using one definition of active, then compute net growth and the quick ratio for each. Write which row of the treadmill table you appear to be in and what you need to confirm it.

## Quiz

### Q1. A meal-kit company shows new customers up for four months running while its quick ratio slides from 1.8 to 1.2. What does the treadmill rule say to do next quarter?
- [x] Shift most experiments to retention and resurrection until the ratio stops falling
- [ ] Increase acquisition spend, since new customers are responding
- [ ] Nothing, because the ratio is still above one
- [ ] Switch from monthly to weekly measurement

**Why:** Rising new customers with a falling quick ratio is the treadmill pattern: a growing share of acquisition only replaces losses. More spend speeds the treadmill up.

### Q2. A window cleaner whose customers typically book every ten to twelve weeks runs growth accounting monthly and sees very high churn and very high resurrection. What is the most likely explanation?
- [ ] Customers are leaving and being won back with discounts
- [ ] The business has a serious retention problem
- [x] The period is shorter than the natural booking cycle
- [ ] The quick ratio formula does not apply to services

**Why:** A healthy customer on a twelve-week cycle is inactive in most months, so a monthly clock labels them churned and then resurrected. A quarterly period fits how they buy.

### Q3. A membership site has 400 lapsed members from the past year. Which first step best treats resurrection as a deliberate lever?
- [ ] Email all 400 the same discount code
- [ ] Wait to see how many return on their own
- [ ] Remove them from the database to keep the list clean
- [x] Tag a sample by reason for leaving and write one targeted idea per reason

**Why:** Different reasons need different responses, and a blanket discount trains members to lapse. Sorting by reason turns resurrection into a backlog you can test.
