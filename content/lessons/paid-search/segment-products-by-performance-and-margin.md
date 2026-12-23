---
id: "paid-search/segment-products-by-performance-and-margin"
title: "Segment Products by Performance and Margin So Budget Follows Profit"
track: "paid-search"
module: 7
order: 2
level: "advanced"
summary: "Sort your catalog into four tiers and three margin bands, label them in the feed, and give each combination its own return target and action."
objectives:
  - "Classify every product into one of four tiers using a data threshold derived from your own conversion rate"
  - "Set a return target for each tier and margin band from break-even rather than one blanket figure"
  - "Carry tiers into campaigns with custom labels and recalculate them on a schedule without thrashing"
builds_on:
  - "Perry Marshall — 80/20 Sales and Marketing: the 80/20 principle is fractal and repeats inside the top share"
tags: ["shopping-ads", "product-segmentation", "custom-labels", "margin", "target-roas"]
updated: "2026-12"
---

## The Core Idea

One return target across a whole catalog treats a best seller, an untested product and a money-loser the same way. Sort products by what the data says about them and by what they earn per sale, and each group can be given the instruction that suits it.

## The Baseline

In *80/20 Sales and Marketing*, Perry Marshall argues that the 80/20 principle is fractal. A small share of inputs produces most of the results, and when you look inside that top share the same imbalance appears again. The practical message is to stop managing by averages: find the few things that drive the outcome and treat them differently from the rest.

A Shopping catalog behaves this way. A handful of products usually collects most of the sales, and within that handful a few stand far above the others. The principle tells you the imbalance exists. It does not tell you what to do with the long tail, and it is silent on a problem particular to retail: the products that sell the most revenue per ad dollar are not always the ones that earn the most profit.

## The Upgrade

Turn the principle into a grid you can run every month.

### Step one: a data threshold

You cannot call a product a failure until it has had a fair chance. Set the threshold from your own numbers:

```text
Data threshold (clicks) = 2 x (1 / store conversion rate)
Example: 2% conversion rate -> 1 / 0.02 = 50 -> threshold of 100 clicks
```

Below the threshold, a product with no sales is unproven, not bad.

### Step two: four tiers

| Tier | Definition over the lookback period | Action |
| --- | --- | --- |
| **Proven** | Past the threshold, return at or above its break-even | Own campaign or product group; never let budget cap it; watch stock |
| **Promising** | Has impressions, below the threshold | Looser target so it can gather data; improve titles and images |
| **Spenders** | Past the threshold, return below break-even | Tighter target; check price, page and reviews; exclude if still losing after two cycles |
| **Invisible** | Almost no impressions | Fix the feed first (disapprovals, titles, price); then a low-target group to force exposure |

### Step three: margin bands

Return on ad spend (ROAS) counts revenue, not profit. The lesson "Set CPA and ROAS Targets From Your Unit Economics, Not Platform Suggestions" gives the conversion: break-even ROAS is one divided by gross margin. A product at 25 percent margin breaks even at 4.0; one at 50 percent breaks even at 2.0. Add a second label for margin band, such as low, mid and high, and set each tier's target as a multiple of that band's break-even.

### Step four: labels and a schedule

Custom label attributes in the feed exist for exactly this. Put the tier in one label and the margin band in another, then split campaigns or product groups by them.

Recalculate on a fixed schedule, monthly for most stores. Add one rule to stop thrashing: **a product changes tier only after it qualifies for the new tier in two consecutive cycles.** Automated bidding needs stability, and one odd month should not reshuffle the account.

### The fractal check

Inside the Proven tier, list the top five products by profit. These are the top of the top. Confirm each is in stock, competitively priced and not losing impression share to budget. A stock-out here costs more than everything in the Invisible tier combined.

## How to Apply It

1. **Export product-level data** for a lookback that covers your typical purchase cycle, often 60 days: impressions, clicks, cost, conversion value.
2. **Calculate your data threshold** from the store's conversion rate.
3. **Add gross margin** per product, or per category if that is all you have, and assign margin bands.
4. **Assign tiers** with the table above, using each product's own break-even ROAS.
5. **Write both labels into the feed** with custom label attributes, through a supplemental feed or feed rules.
6. **Restructure** so each tier has its own campaign or product group with its own target. Keep the number of campaigns small enough that each still gets conversions to learn from.
7. **Set a calendar reminder** to recalculate, and apply the two-cycle rule before moving anything.

## Worked Example

*Hypothetical business; numbers are illustrative.* Trowelworks sells garden supplies: 600 products, one Shopping campaign, a blanket target ROAS of 3.0. Over 60 days it spent $9,000. Conversion rate is 2 percent, so the threshold is 100 clicks. A first pass sorts every product against the blanket 3.0:

| Tier | Products | Spend | Revenue |
| --- | --- | --- | --- |
| Proven | 48 | $4,100 | $24,600 |
| Promising | 210 | $1,800 | $4,300 |
| Spenders | 70 | $2,900 | $2,300 |
| Invisible | 272 | $200 | $150 |

Nearly a third of the budget went to 70 products that returned less than they cost.

The margin labels revealed something that first pass hid. Bagged compost runs at 25 percent margin, so it breaks even at 4.0. Eleven compost products sat in Proven at a ROAS near 3.5: comfortably above the blanket 3.0 target, and below break-even on every sale. Against their own break-even they are Spenders. Gloves and hand tools run at 55 percent margin and break even near 1.8, so a trowel at 3.0 was far more profitable than the account suggested.

The new structure: Proven high-margin at a 2.5 target with an uncapped budget; Proven low-margin at 4.8; Promising at a deliberately loose target with a fixed test budget; Spenders tightened and reviewed for price; Invisible sent back for the title work in "Treat Your Product Feed as Your Keyword List". The top five profit earners were checked weekly for stock.

## Common Mistakes

- **Judging products before the threshold.** Cutting a product after 20 clicks removes products at random. Wait for the data.
- **Using revenue return as the finish line.** A high ROAS on a thin-margin product can lose money. Set targets from each band's break-even.
- **Building a campaign per product.** Too many campaigns starves each one of conversions. Four tiers and two or three margin bands is usually the limit.
- **Recalculating weekly.** Constant relabelling disturbs bidding and chases noise. Keep the schedule and the two-cycle rule.
- **Deleting the Invisible tier.** Zero impressions is usually a feed problem, not a verdict from buyers. Fix the data before deciding.

## Action Step

Export the last 60 days of product-level results. Calculate your data threshold, then sort by cost and mark every product past the threshold whose return is below its break-even. Add up the spend on those rows. That figure is what the Spenders tier costs you each cycle; write it at the top of the sheet.

## Quiz

### Q1. A product has 35 clicks and no sales. Your store converts at 2.5 percent. Which tier is it in?
- [ ] Spenders, because it has cost money on 35 clicks without a single sale
- [ ] Invisible, because it has not sold
- [x] Promising, because 35 clicks is below the 80-click threshold
- [ ] Proven, because it is attracting clicks

**Why:** The threshold is two times one divided by 0.025, which is 80 clicks. Below that, a product is unproven and should be allowed to gather data.

### Q2. Two products both show a ROAS of 3.2. One has a 20 percent margin, the other 60 percent. What follows?
- [ ] Both are equally profitable and should share a target
- [x] The first loses money on ad-driven sales and the second is well above break-even, so they need different targets
- [ ] The first should get more budget, because thin margins need volume
- [ ] ROAS cannot be compared across products at all

**Why:** Break-even is 5.0 at a 20 percent margin and about 1.7 at 60 percent, so the same ROAS means a loss for one and a healthy profit for the other.

### Q3. A Proven product has one weak month and now meets the Spenders definition. What should you do under the system?
- [ ] Move it to Spenders at once and tighten its target before it wastes more budget
- [ ] Exclude it from all campaigns
- [ ] Double its budget to recover the lost sales
- [x] Leave it in Proven and move it only if it qualifies again next cycle

**Why:** The two-cycle rule prevents one unusual month from reshuffling the structure and disrupting automated bidding.
