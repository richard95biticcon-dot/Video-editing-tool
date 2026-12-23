---
id: "offline-direct-mail/rfm-scoring-for-a-small-customer-file"
title: "RFM on a Spreadsheet: Decide Which Customers Are Worth a Stamp"
track: "offline-direct-mail"
module: 2
order: 2
level: "intermediate"
summary: "Build a three-by-three-by-three RFM sheet in an hour, mail down the ranking until a cell drops below break-even, and cap contacts to your best buyers."
objectives:
  - "Score a customer file from 1 to 3 on recency, frequency and monetary value using a spreadsheet"
  - "Use the mail-depth rule to choose which cells go into a mailing and which stay out"
  - "Set a contact cap that protects your best customers from being over-mailed"
builds_on:
  - "Established catalog mail-order practice: recency, frequency, monetary segmentation"
  - "Bob Stone — Successful Direct Marketing Methods: scoring customers on recency, frequency and monetary value"
  - "Arthur Hughes — Strategic Database Marketing: dividing a file into RFM cells and mailing the profitable ones"
tags: ["direct-mail", "rfm", "customer-file", "segmentation", "retention"]
updated: "2026-12"
---

## The Core Idea

Your customers are not equally likely to answer the next mailing, and three facts you already hold predict who will: when they last bought, how many times they have bought, and how much they have spent. Score those three facts, rank the file, and you can stop mailing at the point where a stamp no longer pays for itself.

## The Baseline

RFM grew up in catalog mail order, where every extra catalog cost real money and every order could be traced to a customer record. The method is documented in Bob Stone's *Successful Direct Marketing Methods* and developed further in Arthur Hughes's *Strategic Database Marketing*.

- **Recency:** time since the last purchase. Practitioners generally treat it as the strongest predictor of the three.
- **Frequency:** number of purchases in a set period.
- **Monetary:** total spent in that period.

Hughes's version sorts the file into five equal groups on each measure, which produces 125 cells, each mailed or held back according to how it performed in a test. That suits a very large file. On a file of 2,000 it produces cells of a dozen people, too few to tell you anything.

The classic method also has a known flaw. The top cell always wins, so it gets every mailing, and your best customers end up receiving far more mail than anyone else.

## The Upgrade

### 1. A 27-cell sheet you can build in an hour

Score each measure 3, 2 or 1, with cut-offs based on your own buying cycle rather than equal groups.

| Score | Recency | Frequency | Monetary |
| --- | --- | --- | --- |
| 3 | Within one normal buying cycle | Top third of purchase counts | Top third of spend |
| 2 | One to two cycles ago | Middle third | Middle third |
| 1 | Longer than two cycles | One purchase only | Bottom third |

Write each customer's cell as three digits in R-F-M order: 3-3-2, 2-1-1, and so on. Sort by R first, then F, then M.

If a cell is too small to give a readable response rate (as a rough working guide, under 100 names), merge it with its neighbour on the M digit first, then the F digit. Never merge across R.

### 2. The mail-depth rule

After your first scored mailing, calculate the response rate for every cell and rank the cells from best to worst. Then:

```text
Start with the best cell. Keep adding the next cell down
until the last one added falls below your break-even response rate.
Mail everything above that line. Hold everything below it.
```

Judge each cell on its own number, not on the running average. A strong top cell can hide three losing cells underneath it. On a first mailing with no history, mail every cell with R of 3 or 2, read the results, and draw the line for next time.

### 3. A contact cap for the top cells

Set a maximum number of promotional mailings per customer per quarter, and write it down before you plan the calendar. For most small files, one or two per quarter for 3-3-x customers is a sensible starting cap. Service mail such as a renewal notice or a thank-you does not count.

Watch two warning signs in the top cells: the response rate falling from one mailing to the next, and opt-out requests rising. Either one means reduce the cap, or change what you send from another promotion to something that gives rather than asks.

## How to Apply It

1. **Export one row per customer** with three columns: date of last purchase, number of purchases, and total spend over a fixed window such as the last three years.
2. **Set your recency cut-offs** from your buying cycle and write a formula that returns 3, 2 or 1.
3. **Set frequency and monetary cut-offs.** Sort by each column and mark the thirds; give single-purchase customers F of 1 regardless.
4. **Combine the three digits** into a cell code and count the names in each cell with a pivot table.
5. **Mail, keyed by cell.** Put the cell code inside the tracking code on each piece so every response lands in the right cell.
6. **Rank cells by response and apply the mail-depth rule** for the next mailing.
7. **Record your contact cap** next to the top cells and check each planned mailing against it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Marrowbone Pet Supply is an independent shop with 1,800 loyalty-card customers. Most buy food roughly every six weeks, so recency scores are 3 for the last 45 days (one cycle), 2 for 46 to 90 days, and 1 beyond that. A mailing costs $0.80 a piece and an average redeemed visit leaves $32 in margin, which sets break-even at 2.5 percent.

The first scored mailing goes to all R-3 and R-2 customers. After merging thin cells, the ranking looks like this:

| Cell group | Names | Responses | Rate | Decision |
| --- | --- | --- | --- | --- |
| 3-3-x | 210 | 29 | 13.8% | Mail, capped |
| 3-2-x | 260 | 23 | 8.8% | Mail |
| 2-3-x | 140 | 9 | 6.4% | Mail |
| 3-1-x | 190 | 9 | 4.7% | Mail |
| 2-2-x | 230 | 7 | 3.0% | Mail |
| 2-1-x | 270 | 4 | 1.5% | Hold |

The line falls after 2-2-x. Averaged together, all six groups return 6.2 percent, which would have suggested mailing everyone; the per-cell view shows 270 pieces losing money.

The held cell is not abandoned. Those one-time buyers from two or three months ago get a different, cheaper treatment later: a single win-back postcard, tested on its own.

For the 210 top customers the owner sets a cap of one promotional mailing per quarter, and sends them one further piece that quarter which asks for nothing: a short note, signed by the owner, announcing a customer evening.

## Common Mistakes

- **Copying the five-group method onto a small file.** Cells too thin to read lead to decisions based on noise. Use three levels and merge.
- **Judging depth by the average.** Rank the cells and test each against break-even separately.
- **Letting monetary value outrank recency.** A big spender from three years ago is usually a weaker prospect than a modest one from last month. Sort on R first.
- **Mailing the top cell every time because it always wins.** Winning per mailing is not the same as staying healthy across a year. Set the cap.
- **Scoring once and reusing the sheet for a year.** Customers move between cells every week. Re-export and re-score before each mailing.

## Action Step

Export your customer file with last purchase date, purchase count and total spend. Add one column that scores recency 3, 2 or 1 using cut-offs from your own buying cycle, then count how many customers fall at each level. Write the three counts on a sticky note: that is the first third of your RFM sheet, and often the most revealing.

## Quiz

### Q1. Your ranked cells return 11%, 7%, 4%, 2.1% and 0.9%. Break-even is 2.5% and the simple average of the five is 5%. Which cells go in the next mailing?
- [ ] All five, because the average is well above break-even
- [x] The top three, because the fourth and fifth each fall below break-even
- [ ] The top four, because 2.1% is close enough
- [ ] Only the top cell, because it has the highest return

**Why:** The mail-depth rule tests each cell on its own rate. The average hides two cells that lose money on every piece sent.

### Q2. Your 3-3-3 customers have responded at 14%, 12%, 9% and 6% across four mailings in ten weeks, and two asked to be taken off the list. What is the best reading?
- [ ] The cell is still above break-even, so keep the current pace
- [ ] These customers have lapsed and should be rescored as R-1
- [ ] The offer needs a larger discount to restore the rate
- [x] They are being contacted too often, so cut the frequency and vary what you send

**Why:** A falling rate and rising opt-outs in the top cell are the two signs of over-mailing. A contact cap protects the relationship that makes the cell valuable.

### Q3. Your file has 900 customers and several of your 27 cells contain fewer than 15 people. What should you do?
- [x] Merge thin cells on the monetary digit first, keeping recency levels separate
- [ ] Switch to five levels per measure so each customer is described in finer detail
- [ ] Drop the thin cells from all future mailings
- [ ] Merge all recency levels so every cell is large enough

**Why:** Small cells cannot give a readable response rate. Merging on M, then F, restores size while keeping recency, the strongest predictor, intact.
