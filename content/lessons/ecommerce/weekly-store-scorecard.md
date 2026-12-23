---
id: "ecommerce/weekly-store-scorecard"
title: "The Weekly Store Scorecard: Nine Numbers That Tell You What to Fix Next"
track: "ecommerce"
module: 1
order: 5
level: "beginner"
summary: "Build a one-page scorecard of nine store numbers, flag only the ones outside their normal range, and follow a check-this-next rule to one decision a week."
objectives:
  - "Set up a nine-number weekly scorecard with each number compared with its own recent range"
  - "Use if-this-moves-check-that rules to trace a flagged number to its likely cause"
  - "End every weekly review with one written decision and the number that will confirm it"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0: focus on a few critical metrics tied to business outcomes and act on them"
tags: ["ecommerce", "scorecard", "analytics", "weekly-review", "decision-rules"]
updated: "2026-12"
---

## The Core Idea

Your store platform, ad accounts and email tool each offer dozens of charts, and none of them tells you what to do
on Monday. A weekly scorecard replaces them with nine numbers on one page and a rule for reading them. The output of
the review is not a report. It is one decision.

## The Baseline

In *Web Analytics 2.0*, Avinash Kaushik argues against reporting everything a tool can count. His position is that
a business should identify a small number of critical metrics, each tied directly to a business outcome, and spend
its energy on analysis and action instead of on collecting data. A metric earns its place only if a change in it
would lead you to do something differently.

That principle is the right filter. What it leaves to you is the hard part: which few numbers, compared with what,
and how to get from "this number moved" to "so we will do this".

## The Upgrade

### The nine numbers

| # | Number | What it tells you |
| --- | --- | --- |
| 1 | Sessions | How much attention reached the store |
| 2 | Conversion rate | Share of sessions that ended in an order |
| 3 | Average order value | Size of the typical order |
| 4 | New-customer orders | Whether the inflow of first-time buyers is holding |
| 5 | Returning-customer orders | Whether past buyers are coming back |
| 6 | Contribution margin | What the week earned after variable costs and ad spend |
| 7 | Subscriber growth | Net new email and SMS subscribers after unsubscribes |
| 8 | Refund and return rate | Whether what you shipped matched what you promised |
| 9 | In-stock rate on hero products | Share of hero variants (sizes, colors) available to buy |

### Compare each number with itself

Other stores' averages tell you little about your own. Next to each number, write the lowest and highest value
from the previous eight weeks. Then apply one rule:

```text
FLAG a number only when it falls outside its own eight-week range.
Inside the range = normal noise. Do nothing.
```

This stops the most common waste of a weekly review: explaining a change that is ordinary week-to-week wobble. For
planned events such as a sale, note the event beside the number so the range stays honest.

### If this moves, check that

A flagged number is a symptom. Each one has a short list of usual causes, checked in order.

| If this is flagged | Check next | Likely action |
| --- | --- | --- |
| Sessions | Which traffic source changed | Fix or replace that source; ignore the rest |
| Conversion rate | In-stock rate on heroes, then traffic mix, then site errors | Restock, redirect traffic, or repair the page |
| Average order value | Discount share and product mix | Review the active offer or bundle |
| New-customer orders | Sessions and conversion on first-visit traffic | Treat as an acquisition problem |
| Returning-customer orders | Email and SMS sends that week, and stock on repeat items | Check flows are running and reorder items are available |
| Contribution margin | Ad spend, discount share, shipping cost | Find which cost line grew faster than orders |
| Subscriber growth | Sign-up form traffic and unsubscribes after sends | Fix the form or slow the send frequency |
| Refund and return rate | Return reasons by product | Fix the product page, packaging or product |
| In-stock rate on heroes | Supplier lead time and open purchase orders | Pause promotion of the missing variants |

### The order of reading

When several numbers are flagged, start at the bottom. Read 9, then 8, then 6, then the rest. Stock and refunds are
upstream of almost everything: an out-of-stock hero drags down conversion, new orders and margin at once, and
chasing those three separately produces three wrong fixes.

### End with one sentence

```text
This week we will ______ because ______ moved outside its range.
We will know it worked when ______ returns to ______ by ______.
```

## How to Apply It

1. **Create a sheet** with the nine numbers down the side and one column per week.
2. **Backfill eight weeks.** Use the same day-to-day window each week, such as Monday to Sunday.
3. **Add two columns:** eight-week low and eight-week high for each number.
4. **Each week, enter the nine values** and mark any outside its range.
5. **Read flags from the bottom up** and follow the check-next table for the first one.
6. **Write the decision sentence** and name who does it.
7. **Open next week's review by reading last week's sentence** before looking at any new number.

## Worked Example

*Hypothetical business; numbers are illustrative.* Burrow & Bark sells dog harnesses and leads. Its hero is the
trail harness in five sizes and three colors, fifteen variants. Monday's scorecard:

| Number | This week | Eight-week range | Flag |
| --- | --- | --- | --- |
| Sessions | 9,800 | 8,900 - 10,600 | |
| Conversion rate | 1.6% | 1.9% - 2.3% | Yes |
| Average order value | $62 | $58 - $66 | |
| New-customer orders | 96 | 118 - 150 | Yes |
| Returning-customer orders | 61 | 52 - 70 | |
| Contribution margin | $1,940 | $2,600 - $3,400 | Yes |
| Subscriber growth | +210 | +170 - +260 | |
| Refund and return rate | 4.1% | 3.2% - 5.0% | |
| In-stock rate on heroes | 73% | 93% - 100% | Yes |

Four flags. The owner's first instinct is that the ads have stopped working, since new orders and margin are both
down. Reading from the bottom gives a different answer. In-stock rate is 73%: four of fifteen harness variants are
unavailable, including size medium in two colors, the best-selling size. Sessions are normal, so ads are still
delivering visitors. They are landing on a product many of them cannot buy in their size.

That one cause explains the other three flags. Returning orders are steady because repeat buyers mostly purchase
leads and collars.

The decision sentence: "This week we will point harness ads only at in-stock colors, add a notify-me sign-up to
the sold-out sizes and expedite the open purchase order, because in-stock rate on heroes fell outside its range.
We will know it worked when conversion rate returns to at least 1.9% by the review in two weeks."

No ad creative was changed and no budget was cut, which is where the review would have gone without the reading order.

## Common Mistakes

- **Adding a tenth number, then a fifteenth.** Each extra line dilutes attention. If a new metric comes in, one
  goes out.
- **Comparing with last week only.** Two points make a line, not a pattern. Use the eight-week range.
- **Acting on every flag.** Trace them to a shared cause first. One decision per week.
- **Reading top to bottom.** Traffic is the most visible number and the least likely root cause. Start with stock
  and refunds.
- **Skipping the written sentence.** A review that ends in discussion changes nothing. Write it and read it back
  the following week.

## Action Step

Build the sheet now: nine rows, and columns for this week, eight-week low and eight-week high. Fill in last week's
nine values and as much of the range as you can pull in 15 minutes. Mark any flags, and write one decision sentence,
even if the decision is "collect the missing weeks of data by Friday".

## Quiz

### Q1. Conversion rate is 2.1% this week against 2.3% last week. Its eight-week range is 1.9% to 2.4%. What should you do?
- [ ] Investigate the checkout for errors
- [ ] Launch a discount to recover the lost conversions
- [ ] Cut ad spend until the rate recovers
- [x] Nothing; the number is inside its normal range

**Why:** A change within the eight-week range is ordinary variation. Reacting to it spends effort on noise and can break something that was working.

### Q2. New-customer orders, contribution margin and in-stock rate on heroes are all flagged in the same week. Where do you start?
- [ ] With new-customer orders, because acquisition drives growth
- [x] With the in-stock rate, because stock problems sit upstream of the other two
- [ ] With contribution margin, because it is measured in money
- [ ] With all three in parallel, assigning each to a different person

**Why:** The reading order starts at the bottom of the scorecard. A missing hero variant commonly causes the drop in orders and margin, so fixing it resolves all three.

### Q3. Refund and return rate jumps outside its range. According to the check-next rule, what is the first thing to look at?
- [x] Return reasons broken down by product
- [ ] Total sessions for the week
- [ ] The number of emails sent
- [ ] Average order value

**Why:** A rise in returns is usually concentrated in one product or one reason, and the reasons tell you whether to fix the page, the packaging or the product itself.
