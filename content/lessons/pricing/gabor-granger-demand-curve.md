---
id: "pricing/gabor-granger-demand-curve"
title: "Gabor-Granger: Build a Demand Curve From One Short Survey"
track: "pricing"
module: 2
order: 4
level: "intermediate"
summary: "Survey purchase likelihood across a ladder of prices, count only committed answers, lay unit margin over the curve and find the price that earns the most profit."
objectives:
  - "Design a price ladder survey and convert the answers into a demand curve"
  - "Correct for overstated intent and calculate profit, not only revenue, at each price"
  - "Choose between Gabor-Granger, Van Westendorp and a live test for a given pricing question"
builds_on:
  - "André Gabor and Clive Granger — the Gabor-Granger technique (1960s): purchase likelihood at a series of prices as an estimate of demand"
tags: ["pricing", "gabor-granger", "demand-curve", "price-research", "profit-maximization"]
updated: "2026-12"
---

## The Core Idea

A demand curve shows how many people buy at each price. Most small businesses have never seen their own, so they argue about price with opinions. One short survey can sketch the curve well enough to compare four or five candidate prices, as long as you discount what people say they will do and judge each price by the profit it produces.

## The Baseline

The economists André Gabor and Clive Granger developed their technique in Britain in the 1960s. A respondent is shown the product at a price and asked whether, or how likely, they would buy. Then the price changes and the question is repeated. From the answers you can work out, for each price on the ladder, the share of people who would still buy. Plot those shares against price and you have a demand curve. Multiply each share by its price and you can see where revenue peaks.

The method is direct, quick to field and easy to analyse in a spreadsheet, which is why it remains a standard tool in pricing research.

## The Upgrade

Taken at face value, a Gabor-Granger result misleads in two ways, and it is often used on questions that a different method would answer better.

### Correction 1: stated intent is not purchase

Saying "I would probably buy" in a survey costs nothing. People overstate, and the usual direction of the error is upward.

- **Count only the top answer.** Use a five-point scale from "definitely would not buy" to "definitely would buy" and count "definitely would" alone. "Probably" is a no.
- **Treat the levels as an upper bound.** Even top answers will not all become orders. Trust the shape of the curve, meaning how fast demand falls between steps, more than its height.
- **Never forecast sales from it.** Use it to compare prices with each other.

### Correction 2: revenue is the wrong peak

The price that maximizes revenue is nearly always lower than the price that maximizes profit, because every unit sold carries a variable cost. Add one column.

```text
For each price on the ladder:
  demand            = share of respondents whose highest "definitely would buy" price is at or above it
  unit margin       = price - variable cost per unit
  revenue per 100   = price x demand (as a number out of 100)
  profit per 100    = unit margin x demand (as a number out of 100)

Choose from the profit column. If the top two results are within about 10% of each other,
the survey cannot separate them: settle it with a live test or with capacity and positioning.
```

The 10 percent tolerance is a rule of thumb for small surveys, not a statistical test.

### Choosing the method

| Your situation | Use |
| --- | --- |
| New or unfamiliar offer; you do not know the plausible range | Van Westendorp first, to find the range |
| You know the rough range and have four to six candidate prices | Gabor-Granger |
| Two candidate prices left and enough real buyers to compare | A live test, described in Test Prices in the Real Market Without Burning Customer Trust |
| Fewer than about 30 real prospects reachable | Interviews, not a survey |

The methods form a sequence: range, then curve, then confirmation with real money.

## How to Apply It

1. **Set a ladder of five prices** in even steps, starting a little below the lowest price you would accept and ending above the highest you think plausible.
2. **Screen respondents** on past behaviour in the category, as you would for any price survey.
3. **Describe the offer** with the detail a product page would give: what it is, what is included, delivery and returns. No price yet.
4. **Show one price at a time.** Start each respondent at a randomly chosen rung. If they answer "definitely would buy", show the next rung up; otherwise show the next rung down. Stop when you have found the highest price at which they answer "definitely".
5. **Record that highest price** for each respondent. Someone who never answers "definitely" is recorded as not buying.
6. **Build the table** from the formula block and plot demand against price.
7. **Pick from the profit column,** apply the 10 percent tolerance, and note what would change your mind.

## Worked Example

*Hypothetical business; all figures are illustrative.* Calder Wool sells a merino travel blanket through its own online shop. It has been priced at $79 since launch because that felt safe. Variable cost per order, covering the product, packaging, shipping and payment fees, is $41.

Calder Wool surveys 200 past buyers and newsletter subscribers who bought any travel accessory in the last year, using a ladder of $79, $99, $119, $139 and $159.

| Price | Definitely would buy | Unit margin | Revenue per 100 | Profit per 100 |
| --- | --- | --- | --- | --- |
| $79 | 32% | $38 | $2,528 | $1,216 |
| $99 | 24% | $58 | $2,376 | $1,392 |
| $119 | 18% | $78 | $2,142 | $1,404 |
| $139 | 10% | $98 | $1,390 | $980 |
| $159 | 4% | $118 | $636 | $472 |

Read by revenue, the current $79 wins and nothing changes. Read by profit, $79 comes third. Both $99 and $119 earn about 15 percent more profit per 100 prospects, and they are within one percent of each other, far inside the tolerance.

The shape adds detail. Demand falls by eight points from $79 to $99 and six points from $99 to $119, then by eight points to $139, where it nearly halves. Something close to a ceiling sits between $119 and $139.

Calder Wool's decision: $79 is too low, $139 is too high, and the survey cannot choose between $99 and $119. Because stated intent is an upper bound, the team does not forecast from the 18 percent figure. It runs the two prices in consecutive four-week periods for new visitors and compares profit per visitor, counting returns.

## Common Mistakes

- **Counting "probably would buy".** It inflates every rung and flattens the curve. Top answer only.
- **Always starting at the lowest price.** A fixed starting point anchors everyone. Randomize the first rung.
- **Choosing the revenue peak.** Subtract variable cost before you compare.
- **Declaring a winner on a one-point gap.** Small differences are noise. Use the tolerance and test.
- **Testing the price with no context.** If your real page shows a rival's product next to yours, the survey description should mention the alternative too.

## Action Step

Open a spreadsheet and build the five-row table for one product: your ladder of prices, your variable cost and the margin at each rung. Leave the demand column empty. Then, for each rung, divide your current unit margin by the margin at that rung. The result is the share of today's buyers you must keep at that price to match today's profit. You now know what a survey has to show before a price change is worth making.

## Quiz

### Q1. A survey for a $40 candle gift set shows top-answer demand of 30 percent at $40 and 22 percent at $55. Variable cost is $20. Which price earns more profit per 100 prospects?
- [ ] $40, because more people buy
- [ ] They earn the same
- [x] $55, because 22 x $35 is more than 30 x $20
- [ ] It cannot be worked out without knowing the fixed costs

**Why:** Profit per 100 is unit margin times demand: $770 at $55 against $600 at $40. Fixed costs do not change with the price chosen, so they do not affect the comparison.

### Q2. Your table shows profit per 100 of $1,810 at one price and $1,790 at the next rung up. What is the sound conclusion?
- [x] The survey cannot separate them; decide with a live test or on capacity and positioning
- [ ] The lower price has won and should be published
- [ ] The survey failed and should be discarded
- [ ] Average the two prices and publish the midpoint

**Why:** A gap of about one percent is well inside the noise of a small stated-intent survey. The survey has done its job by narrowing the field to two.

### Q3. A founder has an entirely new kind of product and no idea whether buyers think of it as a $30 or a $300 purchase. Which method should come first?
- [ ] Gabor-Granger with a ladder from $30 to $300
- [ ] A live test at $165
- [ ] No research; copy the nearest competitor
- [x] Van Westendorp, to find the plausible range before building a ladder

**Why:** Gabor-Granger needs sensible candidate prices to work. When the range itself is unknown, an open-ended range method comes first and the ladder follows.
