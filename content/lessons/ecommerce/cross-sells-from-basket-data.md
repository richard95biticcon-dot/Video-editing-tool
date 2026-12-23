---
id: "ecommerce/cross-sells-from-basket-data"
title: "Cross-Sells That Fit: Use Basket Data to Recommend the Right Add-On"
track: "ecommerce"
module: 4
order: 3
level: "intermediate"
summary: "Build an attach-rate table by hand from recent orders, test each add-on against three questions, and place it on the page where buyers are most likely to accept it."
objectives:
  - "Build an attach-rate table from recent orders and separate true pairings from products that are simply popular"
  - "Screen candidate add-ons with a three-part test and assign each to the product page, the cart or the post-checkout offer"
  - "Track attach rate per pairing and retire any pairing that lowers conversion on the main product"
builds_on:
  - "Established practice: market basket analysis and frequently-bought-together recommendations"
tags: ["cross-sell", "average-order-value", "basket-analysis", "attach-rate", "merchandising"]
updated: "2026-12"
---

## The Core Idea

Most cross-sells fail because they were chosen by a default widget or by what the owner wants to shift. Your past orders already show which products buyers put together on their own. Recommend those pairings, in the right place, and you are reminding people of something they were likely to want.

## The Baseline

Market basket analysis is a long-standing retail method: study which items appear in the same transaction and use the patterns to decide what to display together. Online, it became familiar to shoppers through Amazon's "frequently bought together" suggestions. The principle is simple: the best predictor of what a buyer will add is what similar buyers added before.

The standard versions run on very large numbers of orders and automated recommendation software. A small store that switches on a recommendation app often gets noise: best sellers recommended beside everything, or pairings drawn from a handful of coincidental orders.

## The Upgrade

You can get the useful part by hand, with a spreadsheet and an hour.

### The attach-rate table

Pick one main product. Pull every recent order that contains it; aim for at least 100. For each other product, count how many of those orders included it.

```text
Attach rate = orders containing main product AND add-on
              ------------------------------------------
              orders containing main product

Base rate   = share of ALL store orders containing the add-on

Lift        = attach rate / base rate
```

**Lift** is the correction most small stores miss. A best seller shows up in many baskets with everything, so a high attach rate alone proves nothing. A lift near 1 means the add-on is merely popular. A lift well above 1 means it belongs with this main product. Treat any pairing seen in fewer than ten orders as a guess, not a finding.

### The three-part test

A pairing with good lift still has to pass all three:

1. **It costs a fraction of the main item.** As a working rule, a quarter of the main price or less. A larger add-on reopens the whole purchase decision.
2. **It needs no explanation.** The buyer understands it from the name and a thumbnail.
3. **It completes the use.** The main product works better, sooner or for longer with it.

### The placement rule

| Placement | Put here | Why |
| --- | --- | --- |
| **Product page** | The one add-on needed to use the main product properly | The buyer is still deciding what "the full purchase" is |
| **Cart** | Low-price, no-thought additions | The decision is made; small extras are easy |
| **After checkout** | Optional or higher-priced items, offered as an add to the same order | Payment is done, so the offer cannot cost you the main sale |

One add-on per placement. Three competing boxes turn a purchase into a research project.

### The guard metric

Track **attach rate per pairing** before and after you place it. Then watch the main product's **add-to-cart rate**. If it falls after a product-page cross-sell goes live, the suggestion is creating doubt or clutter. Move it to the cart or remove it.

## How to Apply It

1. **Choose your main product**, usually the hero product from your ads and homepage.
2. **Export orders containing it** and tally every other product that appears. Calculate attach rate, base rate and lift for the top ten.
3. **Strike out pairings** with lift near 1 or fewer than ten shared orders.
4. **Run the three-part test** on what remains. Keep those that pass all three.
5. **Assign placements** using the table: one for the product page, one for the cart, one after checkout.
6. **Write a plain label** that states the reason: what the add-on does for the main product. Say only what is true, and do not pre-tick the add-on or slip it into the cart.
7. **Record the starting numbers:** attach rate per pairing and add-to-cart rate on the main product.
8. **Review after 30 days.** Keep pairings whose attach rate rose with add-to-cart rate steady. Retire the rest.

## Worked Example

*Hypothetical business; numbers are illustrative.* Spokewell sells cycling accessories. Its main product is a commuter light set at $48. The recommendation app currently shows a water bottle, a helmet and a jersey beside it.

The owner tallies the last 150 orders containing the light set:

| Add-on | Price | Attach rate | Base rate | Lift | Three-part test |
| --- | --- | --- | --- | --- | --- |
| Handlebar mount strap | $7 | 27% | 6% | 4.5 | Pass |
| Spare rechargeable battery | $11 | 16% | 3% | 5.3 | Pass |
| Water bottle | $12 | 20% | 19% | 1.1 | Fails: does not complete the use |
| Helmet | $85 | 6% | 5% | 1.2 | Fails: costs more than the main item |
| Reflective ankle bands | $9 | 11% | 4% | 2.8 | Pass |

The water bottle looked strong on attach rate alone, but it is just a popular product. The helmet fails on price.

Placements: the mount strap goes on the product page with the label "Fits wider handlebars, 31 to 35 mm". The spare battery goes in the cart: "Swap in a charged battery on long rides". The ankle bands become the post-checkout offer.

After 30 days, the mount strap's attach rate is 39 percent, the battery's is 22 percent, and the light set's add-to-cart rate is 8.0 percent against 8.1 before. An earlier trial that showed all three add-ons on the product page had dropped add-to-cart rate to 6.9 percent, so that layout was retired.

## Common Mistakes

- **Trusting attach rate without lift.** Divide by the base rate so best sellers do not masquerade as pairings.
- **Cross-selling what you are overstocked on.** Recommend what completes the use; clear excess stock another way.
- **Stacking several suggestions on the product page.** Keep one there and move the rest to the cart or after checkout.
- **Never checking the main product.** A pairing that sells add-ons but lowers add-to-cart rate is a net loss. Measure both.
- **Adding items by default.** Pre-selected add-ons are a dark pattern. The buyer chooses, every time.

## Action Step

Export the last 100 orders containing your best-selling product. Tally the five products that appear with it most often, and calculate attach rate, base rate and lift for each. Mark each one pass or fail on the three-part test and write its placement next to it.

## Quiz

### Q1. Tote bags appear in 30 percent of orders containing your main product and in 29 percent of all store orders. What does that tell you?
- [ ] The tote bag is your best cross-sell for this product
- [x] The tote bag is simply popular; there is no particular link to this product
- [ ] The tote bag should go on the product page
- [ ] The data is too small to read

**Why:** Lift is about 1, so buyers of the main product are no more likely to add the tote than anyone else. A real pairing shows an attach rate well above the base rate.

### Q2. An espresso machine at $400 has a strong pairing with a $160 grinder. Where should the grinder be offered?
- [ ] In a pre-ticked box on the product page
- [ ] In the cart, beside the low-price extras
- [ ] Nowhere, because high lift does not matter
- [x] After checkout, where a large optional item cannot put the main sale at risk

**Why:** The grinder fails the fraction-of-price test for the product page or cart, since it reopens the buying decision. Offering it once payment is complete keeps the main sale safe.

### Q3. A product-page cross-sell reaches a 25 percent attach rate, but the main product's add-to-cart rate drops from 9 to 7 percent. What should you do?
- [x] Move the cross-sell to the cart or remove it, then check that add-to-cart rate recovers
- [ ] Keep it, because 25 percent is a high attach rate
- [ ] Add two more cross-sells to offset the drop
- [ ] Lower the price of the main product

**Why:** The add-on is winning small sales while costing main-product sales. The guard metric exists for exactly this case, and the main product comes first.
