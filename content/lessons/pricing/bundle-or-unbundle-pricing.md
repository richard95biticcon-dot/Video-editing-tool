---
id: "pricing/bundle-or-unbundle-pricing"
title: "Bundle or Unbundle? Price Packages and Add-Ons Without Giving Margin Away"
track: "pricing"
module: 4
order: 5
level: "intermediate"
summary: "Use your order history to decide whether to bundle, cap the bundle discount with a margin formula, and check whether the bundle grew revenue per buyer or just discounted it."
objectives:
  - "Decide between selling together, separately or both from how unevenly buyers value the parts"
  - "Set a bundle discount using a margin ceiling and a break-even upgrade ratio"
  - "Test whether a bundle raised margin per buyer or only discounted existing purchases"
builds_on:
  - "William Adams and Janet Yellen — Commodity Bundling and the Burden of Monopoly (1976): pure and mixed bundling"
  - "Hermann Simon — Confessions of the Pricing Man: price bundling in practice"
tags: ["pricing", "bundling", "add-ons", "margin", "revenue-per-buyer"]
updated: "2026-12"
---

## The Core Idea

A bundle earns money in one way only: it gets buyers to take items they would not have bought at the separate prices. Every buyer who would have bought all the items anyway simply receives a discount. Whether to bundle, and how much to take off, depends on how many buyers of each kind you have, and your order history can tell you.

## The Baseline

Economists William Adams and Janet Yellen compared three ways to sell a set of products: each item separately, only as a package (**pure bundling**), or both separately and as a discounted package (**mixed bundling**). They showed that mixed bundling can earn more than either of the others, because buyers value the parts differently. Someone who prizes item A and is lukewarm about B will not pay full price for B, but will take the package when the extra cost of B is small. The buyer who only wants A can still buy A at full price.

Bundling is everywhere in practice, from meal deals to software suites. Hermann Simon, in *Confessions of the Pricing Man*, treats it as a way to capture willingness to pay that separate prices leave untouched.

## The Upgrade

The theory says mixed bundling *can* win, and that it depends on how differently buyers value the parts. It does not hand a small business a test to run on its own orders, or a discount to give. Small businesses usually answer both by instinct: bundle everything, 20 percent off. Three tools replace the instinct.

### 1. The decision rule

Look at your last 100 or more orders and note which item each buyer came for.

| What the orders show | Decision |
| --- | --- |
| Different buyers come for different items, and no single item dominates | **Mixed bundle:** sell separately and as a package |
| One item is why nearly everyone buys, and the rest are extras | **Do not discount a bundle.** Sell the hero at full price and offer the others as add-ons at checkout |
| An item is regularly declined, returned unused or complained about | **Unbundle it.** It is dragging the package down; sell it as an option |
| The items only deliver the result when used together | **Pure bundle:** selling parts separately would create failed customers |

### 2. The bundle-discount calculator

Work in contribution margin: price minus the variable cost of the item.

```text
Discount            = sum of separate prices − bundle price
Bundle margin       = bundle price − sum of variable costs
Upgrade gain        = bundle margin − margin of what that buyer
                      would have bought otherwise
Ceiling             : discount < margin of the cheapest item an
                      upgrader adds
Break-even ratio    = discount ÷ upgrade gain
```

The **ceiling** guarantees that every upgrader still adds margin. The **break-even ratio** is the number of upgraders you need for each buyer who would have bought everything anyway. Under 1 is comfortable. Above 1, you need upgraders to outnumber those buyers, which is rarely realistic.

### 3. The anyway check

Before launch, record the share of orders that already contain every item in the planned bundle. That is your **anyway rate**. After launch:

- If the bundle's share of orders is close to the anyway rate, you discounted purchases that were already happening. Withdraw or shrink the discount.
- If it is well above, and **margin per buyer** has risen, the bundle is creating upgrades.

Use margin per buyer, not revenue per buyer alone. Revenue can rise while margin falls if the discount is too deep.

## How to Apply It

1. **Pull your last 100 orders** and count each combination of items bought.
2. **Apply the decision rule.** Stop here if the answer is add-ons or unbundling.
3. **List price, variable cost and margin** for each item.
4. **Find the ceiling.** Identify the lowest-margin item an upgrader would add; your discount must be smaller than that margin.
5. **Compute the break-even ratio** for your most common single-item buyer. Reduce the discount until it is below 1.
6. **Record the anyway rate and current margin per buyer.**
7. **Launch for a fixed number of orders,** then run the anyway check.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle and Burr is an online shop selling home coffee equipment. Its three core items:

| Item | Price | Variable cost | Margin |
| --- | --- | --- | --- |
| Hand grinder | $120 | $66 | $54 |
| Pour-over kettle | $90 | $50 | $40 |
| Brewing scale | $50 | $25 | $25 |
| All three separately | $260 | $141 | $119 |

The last 100 orders: 35 grinder only, 30 kettle only, 15 scale only, 10 grinder plus kettle, 10 all three. Buyers come for different items and none dominates, so the rule says mixed bundle. The anyway rate is 10 percent, and margin per buyer is $55.95.

The owner's first idea is 20 percent off, a $208 bundle. The discount is $52, more than double the $25 scale margin, so it breaks the ceiling. Bundle margin would be $67, a gain of only $13 over a grinder-only sale. Break-even ratio: 52 ÷ 13 = 4 upgraders for every buyer who would have bought all three anyway. Rejected.

At $239 the discount is $21, under the ceiling. Bundle margin is $98. A grinder-only buyer who upgrades adds $44, so the ratio is 21 ÷ 44, about 0.5.

Over the next 100 orders, 28 are bundles. Assume the 10 anyway buyers are among them, each costing $21. The other 18 are upgrades: 7 from grinder only (+$44 each), 5 from kettle only (+$58 each) and 6 from grinder plus kettle (+$4 each).

- Lost to anyway buyers: $210
- Gained from upgraders: $308 + $290 + $24 = $622
- Net: +$412, taking margin per buyer from $55.95 to $60.07 and revenue per buyer from $123.50 to $138.92

The bundle share, 28 percent, is well above the 10 percent anyway rate, and margin per buyer rose. The bundle stays. The owner also notes that upgrades from two-item buyers add almost nothing, so the bundle is promoted on single-item product pages, not in the cart of someone already holding two items.

## Common Mistakes

- **Choosing the discount first.** A round percentage ignores margin. Start from the ceiling and the break-even ratio.
- **Removing the separate prices.** Pure bundling turns away buyers who want one item. Keep individual prices unless the parts only work together.
- **Padding the bundle with something nobody wants.** An unwanted item makes the package look overpriced. Leave it out and sell it as an option.
- **Judging by bundle sales alone.** Many bundles sold can mean many discounts given. Compare with the anyway rate and margin per buyer.
- **Inflating the separate prices to make the saving look bigger.** The saving must be measured against prices people really pay.

## Action Step

Count the item combinations in your last 100 orders and write down two numbers: the share of buyers who already purchase everything you would bundle, and the margin on your lowest-margin item. The first is your anyway rate; the second is the most you can discount.

## Quiz

### Q1. In your order history, 85 percent of buyers purchase the same main product and a few add a small accessory. What does the decision rule recommend?
- [ ] A mixed bundle at 15 percent off
- [ ] Pure bundling, so that everyone gets the accessory
- [ ] Removing the accessory from sale
- [x] Keep the main product at full price and offer the accessory as an add-on at checkout

**Why:** When one item carries the value for nearly everyone, a bundle discount mostly cuts the price of something buyers were already paying for in full. An add-on captures extra revenue without that cost.

### Q2. Your planned bundle discount is $30. The item most upgraders would add has a margin of $22. What should you do?
- [ ] Go ahead, because the bundle will raise revenue per buyer
- [x] Reduce the discount below $22, because each upgrade would otherwise lose margin
- [ ] Raise the separate prices so the discount looks smaller
- [ ] Add a fourth item to the bundle

**Why:** The ceiling says the discount must be smaller than the margin of the cheapest item an upgrader adds. Above it, a buyer who upgrades leaves you with less margin than before.

### Q3. Before launch, 12 percent of orders contained all the bundled items. After launch, bundles are 13 percent of orders. How should you read that?
- [ ] The bundle is a success, since it sells steadily
- [ ] The bundle needs a deeper discount to attract more buyers
- [x] The bundle is mostly discounting purchases that were already happening
- [ ] The separate prices are too low

**Why:** A bundle share close to the anyway rate means almost no one upgraded. Those buyers would have bought everything at full price, so the discount was given away.
