---
id: "money-models/money-model-failures-cannibalization-discount-spiral"
title: "When More Offers Make Less Money: Cannibalization, Over-Stacking and the Discount Spiral"
track: "money-models"
module: 7
order: 5
level: "advanced"
summary: "Run three diagnostics with thresholds set in advance to catch an added offer that lowers total profit per customer, and decide whether to remove, move or redesign it."
objectives:
  - "Use a holdout comparison to test whether a new offer adds gross profit or displaces existing sales"
  - "Detect over-stacking from checkout completion and refunds, and a discount spiral from the share of sales closing on a downsell"
  - "Apply a remove, move or redesign rule to an offer that fails a diagnostic"
builds_on:
  - "Established practice in pricing and merchandising: incremental analysis, judging a new offer by what it adds after subtracting the sales it displaces"
tags: ["money-models", "cannibalization", "holdout-test", "discount-spiral", "incremental-profit"]
updated: "2026-12"
---

## The Core Idea

A new offer can sell well and still leave you poorer. Its sales figure shows what it took in, not where that money came from. If the buyers would otherwise have bought something more profitable, finished checkout more often, or paid full price, the offer is subtracting. You find out only by measuring the total per customer with and without it.

## The Baseline

Retailers and pricing analysts have long judged a new line by its incremental contribution: what the business earns with the item on the shelf minus what it would have earned without it. The sales the new item pulls away from existing items are called cannibalization, and they are subtracted before the item gets any credit. There is no single originator; it is standard practice wherever a company sells more than one thing to the same customer.

The principle is simple and widely ignored, because the report that arrives each month shows the new offer's sales on a line of its own and the damage spread invisibly across every other line.

## The Upgrade

Incremental analysis tells you what to ask. Below are three specific ways an added offer does harm, a diagnostic for each, and a rule for what to do. Write each threshold **before** you look at results, so a disappointing number cannot be explained away afterwards.

### Diagnostic 1: Cannibalization (holdout comparison)

Hide the new offer from a random 10 to 20 percent of people who reach the point where it appears. Then compare:

```text
Gross profit per person reaching the offer point (30 days)
   with the new offer    vs    without it (holdout)
```

Divide by everyone who reached that point, not by buyers only. A cheaper option often raises the number of buyers while lowering profit, and a per-buyer figure hides half of that.

**Threshold to set:** the minimum lift you require, for example 5 percent, for the offer to stay where it is.

### Diagnostic 2: Over-stacking (completion and refunds)

Each time you add an offer before payment, record two numbers for the weeks before and after: checkout completion rate and refund rate on the main product.

**Threshold to set:** the largest fall in completion and rise in refunds you will accept, for example three percentage points and one point.

### Diagnostic 3: Discount spiral (downsell share)

Each month, calculate the share of all sales that closed on a downsell, discount or recovery offer instead of the standard one. A spiral has begun when that share climbs month after month. Either sellers are reaching for the downsell early, or buyers have learned that refusing produces a better deal.

**Threshold to set:** a ceiling, for example 25 percent, and a trend rule of three consecutive monthly rises.

### The rule: remove, move or redesign

| Finding | First response | If that fails |
| --- | --- | --- |
| Holdout shows no lift | **Move** it behind a refusal, so only people who said no to the main offer see it | **Redesign** it to differ more from the main offer, or remove |
| Completion falls past threshold | **Move** the offer to after payment | **Remove** it from the session |
| Refunds rise past threshold | **Redesign** what is promised or included | **Remove** |
| Downsell share past ceiling or rising | **Move** the downsell later: only after a clear no with a stated reason | **Redesign** it to change scope or terms, not the price of the same thing |

Moving comes first in most rows because position is cheap to change and often the entire problem.

## How to Apply It

1. **List every offer added in the past 12 months** and note which were never tested against a world without them.
2. **Write three thresholds** on one page: minimum lift, maximum completion drop, downsell-share ceiling.
3. **Set up a holdout** for the newest offer. Assign people at random, not by day of the week or traffic source.
4. **Pull monthly downsell share** for the last six months and plot it as a simple line.
5. **Compare before and after** for completion and refunds around each offer's launch date.
6. **Apply the rule** to anything past a threshold. Change one thing at a time and re-measure.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tablemark sells weekly meal kits. Over six months it added three things and revenue per order went up, while profit did not.

**The half box.** A cheaper two-meal plan was shown beside the standard four-meal plan. A holdout ran for a month. Of 1,000 visitors who saw only the standard plan, 80 subscribed at about $60 gross profit each over 30 days: $4,800, or $4.80 per visitor. Of 1,000 who saw both, 88 subscribed: 50 standard and 38 half box at about $28 each, a total of $4,064, or $4.06 per visitor. More customers, 15 percent less profit. The threshold was a 5 percent lift. Following the rule, the half box moves: it now appears only to visitors who leave the plan page without subscribing.

**The third add-on.** Checkout already offered a dessert pack and a drinks pairing. When a knife set was added, completion fell from 71 to 64 percent, past the three-point threshold. The knife set moves to an email after the first delivery.

**The recovery discount.** An abandoned-checkout email gave 40 percent off three boxes. The share of new subscribers using it went from 18 to 27 to 39 percent over three months, past the 25 percent ceiling and rising. Visitors had learned to abandon on purpose. The discount is replaced with a change of scope: the email now offers the half box at the normal price per meal. Nobody is paying less than a neighbour for the same thing.

All three offers survive. Each is in a different place.

## Common Mistakes

- **Crediting an offer with its own sales.** Those sales may have been taken from a better offer. Compare totals against a holdout.
- **Measuring per buyer.** A cheaper option changes how many people buy. Divide by everyone who reached the offer.
- **Setting thresholds after the results.** You will find a reason to keep the offer. Write the numbers down first.
- **Removing an offer that only needed moving.** Position causes most of these failures. Try the cheaper fix first.
- **Treating a rising downsell share as a sales success.** It is a warning that your standard price is becoming optional.

## Action Step

Choose the offer you added most recently. Write the three thresholds for it on one page, then pull six months of sales and calculate the share that closed on any downsell or discount each month. If the share has risen three months running, mark that offer for the move-or-redesign rule this week.

## Quiz

### Q1. You add a cheaper starter tier. Sign-ups rise 12 percent and the starter tier sells well. What must you check before calling it a success?
- [ ] Whether the starter tier's take rate is above average
- [ ] Whether revenue per order went up
- [x] Whether gross profit per visitor is higher than in a holdout group that never saw it
- [ ] Whether customers say they like having the choice

**Why:** More sign-ups at a lower margin can mean less total profit. Only a per-visitor comparison against a holdout shows whether the tier added money or moved it.

### Q2. After a second pre-payment offer is added, checkout completion drops five points, past your threshold. Take rate on the new offer is good. What does the rule say to do first?
- [x] Move the offer to after payment
- [ ] Keep it, since the take rate proves buyers want it
- [ ] Remove it from the business
- [ ] Lower its price to win back completions

**Why:** A fall in completion costs you entire orders, which a good take rate among the remaining buyers does not offset. Moving it after payment keeps the offer and protects the sale.

### Q3. The share of sales closing on your downsell has risen from 15 to 22 to 31 percent over three months. Which response fits the diagnosis?
- [ ] Make the downsell cheaper so it converts even more people
- [ ] Present the downsell first to save time on calls
- [ ] Ignore it, because total sales are steady
- [x] Offer the downsell only after a clear no with a reason, and make it a change of scope or terms

**Why:** A rising share means the downsell is being reached too easily or buyers are waiting for it. Restoring its position and making it a different thing, not a cheaper same thing, stops the spiral.
