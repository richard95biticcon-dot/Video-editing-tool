---
id: "growth-strategy/retention-curve-as-fit-signal"
title: "Read Your Retention Curve: The Clearest Evidence That You Have Something"
track: "growth-strategy"
module: 2
order: 4
level: "beginner"
summary: "Build a rough cohort retention curve by hand from your order or invoice history, read which of three shapes it has, and know what to do about each."
objectives:
  - "Choose a measurement interval that matches how often your customers naturally buy or use"
  - "Build a cohort retention table by hand from an order export or a stack of invoices"
  - "Classify a curve as flattening, still falling or unreadable, and take the matching action"
builds_on:
  - "Alex Schultz — the Growth lecture in the Y Combinator course How to Start a Startup: retention curves that flatten"
tags: ["retention", "cohort-analysis", "product-market-fit", "repeat-purchase", "growth-readiness"]
updated: "2026-12"
---

## The Core Idea

Take a group of customers who started in the same period, called a cohort, and follow what share of them is still active as time passes. If that line levels off above zero, some people have made you a habit and you have something worth growing. If it keeps sliding toward zero, every new customer is a temporary one, and no amount of acquisition will fix that.

## The Baseline

Alex Schultz, a long-time growth leader at Facebook, gave the growth lecture in Y Combinator's *How to Start a Startup* course. His central claim is that retention is the most important thing for growth. His test is simple: plot the percentage of a cohort that is still active against time since they joined. If the curve flattens out and runs parallel to the horizontal axis, the product has a base of people who stay. If it keeps declining until it reaches the axis, it does not, and growth tactics will not rescue it.

He also notes that what counts as good retention depends on the kind of business. A shop is not held to the standard of a social network. What matters is the shape.

## The Upgrade

Schultz draws on consumer apps that people open daily and that record every visit. A consultant, a store or a subscription box has neither daily use nor an analytics team. The fixes below cover the interval, the tooling and the reading.

### 1. Set the interval by natural frequency

Measure in the unit your customers actually live in. Find the typical gap between one purchase and the next for the same customer, then round up to a familiar period.

| Typical gap between purchases or uses | Interval |
| --- | --- |
| Up to a week | Week |
| Two to four weeks | Month |
| Five to seven weeks | Two months |
| Two to three months | Quarter |
| Longer, up to once a year (tax return, annual service) | Year |

Too short an interval makes loyal customers look gone because they simply were not due yet. If you are unsure, go one size longer.

### 2. Build it by hand

You need only three facts per order: customer, date, and whether it was their first.

```text
Cohort (first purchase in) | Size | Period 1 | Period 2 | Period 3 | Period 4
---------------------------|------|----------|----------|----------|---------
                           |      |   n  (%) |   n  (%) |   n  (%) |   n  (%)
```

A customer counts in a period if they bought, booked or paid at least once during it. Divide by the cohort's starting size. Period 0 is always 100 percent, so leave it out.

### 3. Read one of three shapes

| Shape | How to recognise it | Action |
| --- | --- | --- |
| **Flattens** | The drop between periods shrinks until the last two or three readings are within a few points of each other, above zero | You have a core. Study who stays, then grow carefully and work on raising the level it flattens at |
| **Keeps falling** | Each period loses a similar share and the line is heading for zero | Stop paying for acquisition. Talk to the few who stayed and the many who left, and fix the product or the first experience |
| **Cannot be read** | Fewer than about twenty customers in the cohort, or fewer than four periods of history | Do not conclude anything. Keep adding small batches of customers and rebuild the table next period |

The twenty-customer floor is a working rule: below it, one person moves the line by five points or more.

One more check. If different cohorts have different shapes, ask what changed: usually the way those customers were acquired.

## How to Apply It

1. **Export your orders or gather your invoices** for at least the last year, with customer name or email and date.
2. **Find the natural gap.** For customers with two or more orders, note the days between consecutive orders and take the middle value. Choose the interval from the table.
3. **Assign each customer to a cohort** by the period of their first order.
4. **Count, for each cohort, how many ordered in each later period**, and fill in the template with counts and percentages.
5. **Sketch each cohort as a line** on paper: periods along the bottom, percentage up the side.
6. **Name the shape** for every cohort that clears the floor, and write the matching action.
7. **Compare cohorts.** Note any that behave differently and what was different about how they arrived.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wagtail Grooming is a dog-grooming salon with two groomers. The owner has no analytics tool, only the appointment export from her booking system.

Among returning clients, the middle gap between appointments is seven weeks, so she picks two-month periods. She builds three cohorts.

| Cohort | Size | Period 1 | Period 2 | Period 3 | Period 4 |
| --- | --- | --- | --- | --- | --- |
| January-February | 80 | 34 (43%) | 26 (33%) | 22 (28%) | 21 (26%) |
| March-April | 95 | 39 (41%) | 30 (32%) | 26 (27%) | — |
| May-June (40 percent off voucher) | 140 | 29 (21%) | 17 (12%) | — | — |

The first cohort loses ten points, then five, then two. It is flattening at about a quarter of customers, and the second cohort is tracing the same path. That is a core of clients who have made the salon their regular groomer.

The third cohort is different. It was her biggest ever, brought in by a discount voucher promoted through a deals site, and it is keeping half as many clients or fewer at each reading, with only two readings so far. She labels it "too early, but worse".

Her actions: look up what the 21 remaining January-February clients have in common (most own dogs whose coats need regular clipping, not an occasional wash), keep acquiring at a modest pace through the channels behind the first two cohorts, and hold off on repeating the voucher until the May-June line has two more readings.

## Common Mistakes

- **Using calendar months by default.** A product bought every ten weeks looks dead on a monthly chart. Set the interval from the real gap.
- **Blending all customers into one retention number.** A single average hides both the flattening and the cohort that spoils it. Keep cohorts separate.
- **Reading a cohort that is too small or too young.** Mark it unreadable and wait.
- **Celebrating a flat line near zero.** Two percent staying is not a core. The curve must level off at a share that can support the business.
- **Fixing a falling curve with more traffic.** New customers will leave the same way. Fix what they experience first.

## Action Step

Take your first twenty or more customers from a period at least four intervals ago. On one sheet, list them down the side and your intervals across the top, and tick every interval in which each one bought or paid. Total the ticks per column, convert to percentages, sketch the line and write its shape beside it.

## Quiz

### Q1. A hair salon charts monthly retention and sees only 30 percent of new clients return in month one, yet the chairs are full of regulars. Clients typically rebook every eight to ten weeks. What is the most likely explanation?
- [x] The interval is shorter than the gap between visits
- [ ] The salon has no product-market fit
- [ ] The regulars must come from an earlier cohort that behaves differently
- [ ] Retention cannot be measured for service businesses

**Why:** Clients who are not yet due are being counted as lost. The interval should match the natural gap between visits. With an eight-to-ten-week cycle, a quarterly interval would show the returning clients a monthly chart misses.

### Q2. A cohort of 120 customers shows 50, 35, 24, 17 and 12 percent active over five periods. What should the owner do?
- [ ] Increase ad spend, since half the customers came back at first
- [ ] Wait for more periods before deciding anything
- [x] Pause paid acquisition and investigate why customers leave and why the few stay
- [ ] Switch to a longer interval to make the curve look flatter

**Why:** The cohort is large enough and has enough history, and it loses about three-tenths of what remains every period with no sign of levelling. That is the still-falling shape, and acquisition will not repair it.

### Q3. Your two oldest cohorts flatten at about 30 percent. A newer, larger cohort from a giveaway promotion is at 9 percent after two periods. What is the best reading?
- [ ] The business has lost its fit
- [ ] The newest cohort proves the earlier ones were a fluke
- [ ] Average the three cohorts, weighted by size, to get the true retention rate
- [x] The giveaway is bringing in people who do not stay

**Why:** When cohorts differ in shape, the usual cause is how they were acquired. Fit still holds for customers acquired the earlier way, so keep the cohorts separate and judge the source, not the whole business, by the weak one.
