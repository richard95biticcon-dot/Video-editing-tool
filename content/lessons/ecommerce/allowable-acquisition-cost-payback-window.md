---
id: "ecommerce/allowable-acquisition-cost-payback-window"
title: "First-Order Profit or Payback Window? Set the Acquisition Cost You Can Afford"
track: "ecommerce"
module: 8
order: 2
level: "advanced"
summary: "Set an acquisition-cost ceiling for each entry product from observed cohort margin and the number of days your cash can actually wait."
objectives:
  - "Calculate contribution margin per new customer at first order, 30, 60 and 90 days by entry product"
  - "Choose a payback window from your stock and cash cycle instead of a borrowed rule"
  - "Decide when a first-order loss is a funded plan and when it is an unproven bet"
builds_on:
  - "Alex Hormozi — $100M Leads and $100M Money Models: client-financed acquisition, where early gross profit from a customer funds the cost of acquiring them"
tags: ["acquisition-cost", "payback-period", "contribution-margin", "cohorts", "cash-flow"]
updated: "2026-12"
---

## The Core Idea

The most you can pay for a customer is not one number for the whole store. It depends on which product they bought first, how much margin that kind of customer has produced by a given day, and how many days your bank balance can wait to get the money back. Set the ceiling from those three facts and you stop both overpaying for weak entry products and starving strong ones.

## The Baseline

Alex Hormozi teaches **client-financed acquisition**: structure your offers so the gross profit a new customer produces in roughly their first 30 days more than covers what it cost to win them. When that holds, each customer pays for the next one and growth is no longer limited by your cash. Thirty days matters in his framing because it is about how long you can float spending on a card before the bill arrives.

The principle is sound, and it is the right default for anyone who sells a service or a digital product.

## The Upgrade

A store has a cost that a service business does not: the product had to be bought, often months earlier. That changes the rule in three ways.

**1. Use contribution margin, not gross profit.** Contribution margin is what remains from an order after product cost, shipping, packaging, payment fees, discounts and expected returns. It is the money actually available to repay the ad spend. (The calculation is covered in "The One-Order P&L: Know What You Actually Keep From Every Sale".)

**2. Measure by entry product.** Group new customers by the first product they bought, then add up contribution margin per customer at first order and by days 30, 60 and 90. A customer who starts with a core product and one who starts with a cheap accessory are different assets.

**3. Pick the window from your cash cycle.** Thirty days is not universal. Ask: how long can ad money stay out before I need it to pay for the next stock order? A store that reorders every six weeks and pays on delivery has a short window. A store with supplier credit and steady cash can carry a longer one.

Then set the ceiling:

```text
Ceiling per entry product = Cumulative contribution margin per customer at your window x 0.8
```

The 0.8 keeps a fifth of the margin as profit and as a cushion for error. Choose your own factor, but never use 1.0: that plans to break even on a forecast.

**The first-order loss rule.** If the ceiling is above first-order contribution margin, you are choosing to lose money on the first order. Accept that only when all three are true:

| Test | Passes when |
| --- | --- |
| Observed | The later margin comes from cohorts that have fully lived through the window, not from a projection |
| Repeatable | At least three separate monthly cohorts show it, and they were not acquired on an unusual promotion |
| Funded | Loss per customer x new customers per month x months in the window is a sum you can leave outstanding without delaying a stock order |

Fail any one, and the ceiling is first-order contribution margin. A loss taken on repeat purchases you have not yet seen is a bet, and it should be sized like one: a small test budget, not the whole account.

## How to Apply It

1. **List your entry products**: the first-order products that account for most new customers.
2. **For each, pull the cohorts** acquired at least 90 days ago and compute contribution margin per customer at first order and by days 30, 60 and 90.
3. **Write down your cash facts**: supplier lead time, when you pay suppliers, and the lowest bank balance you will tolerate.
4. **Choose the window**: the longest period ad money can be outstanding without colliding with a stock payment.
5. **Calculate the ceiling** for each entry product and compare it with the current cost per new customer for campaigns promoting that product.
6. **Run the three tests** wherever the ceiling implies a first-order loss.
7. **Act**: raise budgets where cost is under the ceiling, cut or reposition where it is over.

## Worked Example

*Hypothetical business; numbers are illustrative.* Switchback Run Co. sells running clothing. Two products bring in most new customers.

| Entry product | First order | Day 30 | Day 60 | Day 90 | Current cost per new customer |
| --- | --- | --- | --- | --- | --- |
| Rain jacket ($120) | $44 | $52 | $66 | $78 | $50 |
| Sock three-pack ($30) | $9 | $11 | $14 | $19 | $21 |

Switchback pays its factory half on order and half on shipment, and reorders roughly every ten weeks. The owner decides ad money can be out for 60 days at most.

- **Rain jacket:** ceiling = $66 x 0.8 = $52.80. The current $50 is under it, with a $6 first-order loss per customer at today's cost. Test one passes: eight cohorts have aged past 60 days. Test two passes: they are consistent. Test three: at the ceiling, the loss is $8.80 x 500 customers a month x 2 months = $8,800 outstanding, which the business can carry. Budget goes up.
- **Sock three-pack:** ceiling = $14 x 0.8 = $11.20, against a cost of $21. No window the store can afford rescues this. Socks stop being an advertised entry product and become a cart add-on for jacket buyers.

Waiting for 90 days would have raised the jacket ceiling to $62.40, but that money would still be out when the next factory deposit fell due. The owner leaves it at 60.

## Common Mistakes

- **One blended ceiling for the store.** It overpays for weak entry products and underfunds strong ones. Set it per entry product.
- **Using lifetime value from a spreadsheet model.** Projected lifetime value is a hope. Use margin that cohorts have already produced by a fixed day.
- **Choosing the window that makes the ads look affordable.** Start from the cash cycle, then see what the window allows.
- **Forgetting returns and discounts.** A first order bought with a welcome code and partly refunded contributes far less than list price suggests.
- **Setting the ceiling once.** Shipping rates, product costs and repeat behavior move. Recalculate each quarter.

## Action Step

Pick your best-selling entry product. From the customers who first bought it between 90 and 180 days ago, calculate contribution margin per customer at first order and by day 60. Multiply the day-60 figure by 0.8, write it next to your current cost per new customer for that product, and note whether you are over or under.

## Quiz

### Q1. Your day-90 margin per customer is strong, but it comes from a spreadsheet projection because your oldest cohort is 40 days old. How should you set the ceiling today?
- [ ] At 80% of the projected day-90 margin
- [x] At first-order contribution margin, with a small test budget above it while cohorts age
- [ ] At the full projected day-90 margin, since growth matters most early
- [ ] At whatever the ad platform's suggested bid is

**Why:** The "observed" test fails, so any spending above first-order margin is a bet on repeat behavior you have not seen and should be sized as a test.

### Q2. Two stores have identical cohort margins. Store A pays suppliers 60 days after delivery; Store B pays in full before goods ship. What follows?
- [ ] Both should use a 30-day window because that is the standard
- [ ] Store B can afford the longer payback window
- [ ] Neither should accept a first-order loss
- [x] Store A can carry a longer payback window, so its ceiling can be higher

**Why:** The window comes from how long cash can stay out. Supplier credit lengthens it; paying up front shortens it.

### Q3. An accessory brings in many new customers cheaply per click, but its cost per new customer is double its ceiling at every window you can fund. What is the best move?
- [x] Stop advertising it and sell it as an add-on instead
- [ ] Extend the window to 180 days, or however long it takes for the numbers to work
- [ ] Keep spending, because new-customer volume is high and some will return
- [ ] Raise the multiplier from 0.8 to 1.0

**Why:** If no affordable window covers the cost, the product is a poor acquisition vehicle; it can still earn margin as an add-on where it carries no acquisition cost.
