---
id: "ecommerce/free-shipping-threshold-that-protects-margin"
title: "Set a Free-Shipping Threshold That Raises Order Value Without Eating Margin"
track: "ecommerce"
module: 4
order: 2
level: "intermediate"
summary: "Pick a free-shipping threshold from your own order values, work out how many orders must stretch for it to pay, and support it with a cart prompt."
objectives:
  - "Place a free-shipping threshold using the spread of your own order values and the price of a natural add-on"
  - "Calculate the break-even number of lifted orders before you launch the threshold"
  - "Write a cart progress message and read the two metrics that show whether the threshold is working"
builds_on:
  - "Dan Ariely — Predictably Irrational: the pull of a zero price"
tags: ["free-shipping", "average-order-value", "cart", "contribution-margin", "pricing"]
updated: "2026-12"
---

## The Core Idea

"Free shipping over $X" is a trade: you give up shipping income on every order above the line in return for extra items on some of them. Where you put the line decides whether that trade makes or loses money, and the right place is in your own order data, not in a competitor's banner.

## The Baseline

In *Predictably Irrational*, Dan Ariely argues that a price of zero is not just a very low price. People react to "free" far more strongly than the money saved would justify, because a free item seems to carry no risk of a bad deal. He illustrates the point with online shoppers who add an item they had not planned to buy so that their order qualifies for free shipping, even though the extra item can cost more than the delivery charge would have.

For a store, this explains why a threshold moves behavior in a way that an equivalent small discount often does not.

## The Upgrade

Ariely describes the pull. He does not tell you where to set the line or what it costs. A method does.

### Step one: find where your orders cluster

Sort your last 200 or so orders into $5 bands and count each band. Most stores see a clear hump: the **most common order size**. Shoppers in and just above that hump are the ones a threshold can move.

### Step two: set the line one add-on above the hump

A **natural add-on** is an item your buyers already pick up alongside the main purchase: low price, no explanation needed. Set the threshold roughly one add-on above the top of the hump. The gap should be closable with one item. If it takes three, most shoppers will not bother.

### Step three: run the break-even check

Free shipping also goes to every order that was already above the line. Those orders give you nothing extra. So count both groups:

```text
S = shipping fee you charge today on a below-threshold order
M = extra contribution margin from a lifted order
    (average added merchandise x your margin rate on it)
H = orders per 100 already above the threshold
L = orders per 100 that must stretch to reach it

Break-even:  L = (H x S) / (M - S)
```

If M is not larger than S, no threshold at that level can pay through order size alone. Raise the line or use higher-margin add-ons.

Then ask whether the break-even L is believable. Compare it with the number of orders sitting in the bands just below the line. Needing one in five of them to stretch is plausible. Needing most of them is not.

### Step four: show the gap in the cart

A threshold nobody notices does nothing. Add a progress message and two or three add-ons priced to close the gap:

```text
You are $8 away from free shipping.
Add one of these and delivery is on us:
[add-on A - $9]   [add-on B - $11]   [add-on C - $12]
```

### The failure mode: a line set too high

A threshold far above the hump lifts almost nobody. Worse, it reminds every ordinary shopper that they are paying for delivery while others are not, which can cost you the sale. That is why the two metrics to watch together are **the share of orders that cross the line** and **store conversion rate**. A rising crossing share with a falling conversion rate is not a win.

## How to Apply It

1. **Export recent orders** and count them in $5 bands by merchandise value, before shipping and tax.
2. **Mark the hump** and list two or three add-ons your buyers already choose.
3. **Set a trial threshold** at the top of the hump plus roughly one add-on price.
4. **Calculate S, M and H**, then the break-even L. Check it against the orders sitting just below the line.
5. **Add the cart message** with add-ons priced at or slightly above the typical gap.
6. **State the threshold** on product pages and in the cart, so the delivered cost is never a surprise at checkout.
7. **After four weeks, compare** crossing share, lifted orders, conversion rate and contribution margin per order with the four weeks before.

## Worked Example

*Hypothetical business; numbers are illustrative.* Milkweed Soap Co. sells handmade bar soap. It charges $4.95 shipping on every order. Its copied-from-a-rival banner says free shipping over $90, and 3 orders in 100 reach it.

The owner bands 200 orders. The hump is $30 to $35: four bars of soap. The natural add-ons are a cedar soap dish at $9 and a sisal wash bag at $11. So the trial threshold is $45.

- **S** = $4.95
- **M:** lifted orders are expected to add about $13 of merchandise at a 70 percent margin = $9.10
- **H** = 14 orders per 100 already at $45 or more

Break-even L = (14 x 4.95) / (9.10 - 4.95) = 69.30 / 4.15, or about 17 orders per 100. With 38 orders per 100 sitting between $30 and $44, that means a little under half of them must stretch. Demanding, but possible with a good cart prompt.

Four weeks after the change, 21 orders per 100 have stretched, so 35 per 100 cross the line. Gain: 21 x $9.10 = $191.10. Shipping income given up: 35 x $4.95 = $173.25. Net: about $18 per 100 orders from order size alone. Conversion rate edges from 2.6 to 2.7 percent, which is where most of the real benefit sits.

The owner notes how thin the order-size gain is and decides to test $48 next quarter, with a $14 mini-bar sampler as the featured add-on.

## Common Mistakes

- **Copying a competitor's number.** Their order sizes and margins are not yours. Start from your own hump.
- **Forgetting orders already above the line.** They receive free shipping and add nothing. Include H in the math every time.
- **Suggesting add-ons that overshoot.** A $30 suggestion for an $8 gap gets ignored. Match the add-on price to the gap.
- **Hiding the threshold until checkout.** Show it on product pages and in the cart, so buyers can plan the order around it.
- **Reading order value alone.** Watch conversion rate and contribution margin per order beside it.

## Action Step

Export your last 200 orders, count them in $5 bands, and circle the busiest band. Write down the two add-ons your buyers most often include, a trial threshold one add-on above the hump, and your break-even L using the formula above.

## Quiz

### Q1. A store's most common order is $22 to $26, and its popular add-ons cost $6 to $8. Which threshold is the best starting point?
- [ ] $75, to push order value as high as possible
- [ ] $25, so most orders already qualify
- [ ] $50, a round number shoppers remember
- [x] Around $32 to $35, one add-on above the hump

**Why:** A gap that one familiar add-on can close is the one shoppers act on. A line inside the hump gives shipping away for nothing, and a distant one lifts very few orders.

### Q2. Your lifted orders add $6 of contribution margin each, and you charge $7 for shipping today. What does the break-even check tell you?
- [x] At this level the threshold cannot pay through order size alone
- [ ] You need about 14 lifted orders per 100
- [ ] The threshold pays as long as conversion stays flat and enough orders cross the line
- [ ] Shipping should be made free on all orders

**Why:** When M is smaller than S, every lifted order loses money on the exchange before you even count the orders already above the line.

### Q3. After launching a threshold, the share of orders crossing it rises from 5 to 12 percent, but conversion rate falls noticeably. What is the sensible reading?
- [ ] Success, because more orders cross the line
- [ ] The cart message needs more add-on suggestions
- [x] The line is probably too high and is putting off ordinary shoppers, so test a lower one
- [ ] Conversion rate is unrelated to shipping terms

**Why:** The two metrics must be read together. More large orders do not help if fewer people buy at all, and a threshold far from the typical order is a common cause.
