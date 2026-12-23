---
id: "analytics-attribution/read-a-cohort-table-three-ways"
title: "Read a Cohort Table Three Ways: Separate Better Customers From Better Months"
track: "analytics-attribution"
module: 5
order: 1
level: "intermediate"
summary: "Build a cohort table from an order export and read it down, across and diagonally, so you know whether a change came from the customers, their age or the calendar."
objectives:
  - "Build a cohort table of repeat behaviour from a plain order export"
  - "Tell apart a change in customer quality, normal cohort maturing and a calendar event by the direction it runs in the table"
  - "Split a suspicious cohort by acquisition channel and first product to find which sources bring customers who stay"
builds_on:
  - "Established practice: cohort analysis, grouping customers by when they were acquired"
  - "Eric Ries — The Lean Startup: cohorts over cumulative totals, because totals hide whether newer customers behave better"
tags: ["cohort-analysis", "retention", "customer-quality", "repeat-purchase", "acquisition-channels"]
updated: "2026-12"
---

## The Core Idea

A cohort table holds three different stories at once, and each one runs in its own direction. Columns show whether newer customers are better or worse than older ones. Rows show how a group behaves as it ages. Diagonals show something that happened in a calendar month and hit everyone. Read in only one direction and you will blame your customers for a stockout, or thank your marketing for a seasonal bump.

## The Baseline

Cohort analysis groups customers by when they were acquired, usually the month of their first order, and then follows each group separately. Instead of one repeat-purchase rate for the whole business, you get one per cohort per month of age.

In *The Lean Startup*, Eric Ries argues for cohorts over cumulative totals. A running total of customers or revenue rises as long as you keep acquiring people, so it looks healthy even when each new group is behaving worse than the last. Cohorts remove that cover: every group is judged on its own behaviour, so you can see whether the changes you made produced better customers.

That is the right starting point. What the usual explanation leaves out is how to read the grid once you have it. Most people scan it for red cells and pick whichever explanation comes to mind first.

## The Upgrade

### Three directions, three questions

Set the table up with one row per cohort and one column per month of age (month 1 is the first full calendar month after the first order). Then read it three ways.

| Direction | What you hold constant | Question it answers | Typical cause of a change |
| --- | --- | --- | --- |
| **Down a column** | Age | Are newer cohorts stronger or weaker at the same age? | Customer quality: channel, offer, product, onboarding |
| **Along a row** | Cohort | How does one group mature? | The natural decay curve of your product |
| **Along a diagonal** | Calendar month | Did something hit every cohort at once? | Stockout, price change, holiday, a big email, a tracking break |

The diagonal is the one people miss. A cohort acquired in May reaches month 4 in September; the June cohort reaches month 3 in September; July reaches month 2. Those cells sit on a line running from bottom-left to top-right, and they share a calendar month.

### The decision rule

When a cell looks wrong, check in this order:

1. **Diagonal first.** Are the other cells for that calendar month also off, in the same direction? If yes, it is a calendar effect. Do not draw any conclusion about customer quality from those cells.
2. **Row second.** Does the cohort return to its usual curve the following month? If yes, the cohort is fine and the dip was temporary.
3. **Column last.** Only if the cell is off while its diagonal neighbours are normal do you have a quality change. Now ask what was different about how that cohort was acquired.

### Then split the cohort by where it came from

A quality change tells you something differed, not what. Rebuild the same table with rows defined by **acquisition channel** and again by **first product bought** instead of by month. An acquisition month is only a container; the channel and the first product are usually the real causes. This cut is where the table starts paying for itself, because it shows which sources bring customers who stay, not just which bring them cheaply.

One honesty rule: put the cohort size beside every row. A cohort of 40 customers will swing several points from chance alone, so treat small rows as hints.

## How to Apply It

1. **Export orders** with customer ID, order date, order value, channel of the first order and first product.
2. **Assign each customer a cohort**: the month of their earliest order.
3. **Compute age for every later order**: calendar months between the cohort month and the order month.
4. **Build the grid**: for each cohort and age, the share of the cohort's customers who ordered in that month. Add cohort size as the first column.
5. **Read diagonals, then rows, then columns**, using the decision rule above. Write one sentence per finding and label it "calendar", "maturity" or "quality".
6. **For any quality finding, re-cut that cohort** by channel and by first product, and compare each slice at the same age.
7. **Carry the result into spending decisions.** A channel whose customers repeat at a third of the usual rate deserves a lower acquisition cost ceiling.

## Worked Example

*Hypothetical business; numbers are illustrative.* Burrow & Bark sells joint-support chews for dogs online. Each pouch lasts about a month. The owner sees weak repeat numbers and suspects the product has a retention problem.

Share of each cohort ordering again, by month of age (data through October):

| Cohort | Size | M1 | M2 | M3 | M4 | M5 |
| --- | --- | --- | --- | --- | --- | --- |
| May | 380 | 30% | 25% | 22% | 13% | 19% |
| June | 400 | 31% | 26% | 15% | 20% | |
| July | 410 | 29% | 17% | 21% | | |
| August | 430 | 19% | 25% | | | |
| September | 820 | 18% | | | | |

**Diagonal.** May M4, June M3, July M2 and August M1 are all low, and all four are the calendar month of September. The warehouse ran out of the best-selling size for two weeks that month. That is a calendar effect.

**Row.** Each of those cohorts climbs back the following month: May goes from 13% to 19%, August from 19% to 25%. The cohorts themselves are fine.

**Column.** September's cohort shows 18% at month 1, and its month 1 fell in October, a normal month. Earlier cohorts managed 29% to 31% at the same age. This one is a real quality change.

The cohort was also twice the usual size. Splitting it by channel explains both facts:

| September cohort slice | Customers | Ordered in M1 |
| --- | --- | --- |
| Paid social "free toy with first pouch" promotion | 500 | 10% |
| All other channels | 320 | 31% |

The usual channels performed as they always do. The promotion brought 500 buyers, most of whom wanted the toy. The owner's conclusion changes from "we have a retention problem" to "one stockout and one promotion that bought low-repeat customers", and the promotion gets judged on its month-3 repeat rate before it runs again.

## Common Mistakes

- **Reading every red cell as a customer problem.** Check the diagonal before anything else; a shared calendar month explains more dips than customer quality does.
- **Comparing cohorts at different ages.** A six-month-old cohort always looks more valuable than a two-month-old one. Compare down a column only.
- **Judging the newest cohort on an incomplete month.** If October is half over, the last diagonal is half-filled. Leave it out or mark it provisional.
- **Stopping at acquisition month.** The month rarely caused anything. Re-cut by channel and first product to find what did.
- **Hiding cohort size.** A dramatic percentage from a tiny cohort is noise. Show the count and discount small rows.

## Action Step

Export the last six months of orders and build the grid for the share of each cohort that reordered in months 1 to 5. Circle the three weakest cells, then write beside each one whether it sits on a shared diagonal, recovers along its row, or stands alone in its column. Keep the sheet; it is your starting table for every later cohort question.

## Quiz

### Q1. In your table, the March cohort at month 3, the April cohort at month 2 and the May cohort at month 1 are all unusually low. What is the most likely explanation?
- [ ] Customers acquired in spring are lower quality
- [ ] Your product has a natural drop-off at month 3
- [x] Something happened in June that affected every cohort
- [ ] The March cohort is too small to read

**Why:** Those three cells share one calendar month, June, so they lie on a diagonal. A dip that hits every cohort at once at different ages points to a calendar event, not to customer quality or maturity.

### Q2. A founder says the January cohort is clearly better than the August cohort because it has spent three times as much per customer. Both figures were pulled today. What is wrong with the comparison?
- [x] The cohorts are being compared at different ages, so maturity is mistaken for quality
- [ ] Spend per customer should never be used in cohort tables
- [ ] January cohorts are always distorted by holiday buyers
- [ ] The comparison is fine as long as both cohorts are large

**Why:** January has had many more months to accumulate orders. A fair quality comparison holds age constant by reading down a column, for example spend per customer at month 3 for both.

### Q3. Your newest cohort repeats at half the usual rate at month 1. Its diagonal neighbours are normal. What should you do next?
- [ ] Wait three more months before looking at it again
- [ ] Launch a win-back email to the whole customer base
- [ ] Conclude the product has stopped working for new buyers
- [x] Split that cohort by acquisition channel and first product and compare the slices at month 1

**Why:** A column-only change signals a difference in who was acquired or how. Re-cutting by channel and first product is the step that identifies the cause before you spend on a fix.
