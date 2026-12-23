---
id: "paid-search/product-feed-is-your-keyword-list"
title: "Treat Your Product Feed as Your Keyword List"
track: "paid-search"
module: 7
order: 1
level: "intermediate"
summary: "Rebuild product titles from the words buyers type, score your feed for gaps, and prove the rewrite on a small test group before you touch the whole catalog."
objectives:
  - "Write product titles with a formula ordered by how buyers in your category search"
  - "Mine the Shopping search terms report for attributes your titles are missing"
  - "Test a title rewrite against a control group and judge it on impressions and clicks per product"
builds_on:
  - "Established practice, following the Google Merchant Center product data specification: Shopping ads are matched to searches from product data, not keywords"
tags: ["shopping-ads", "product-feed", "product-titles", "merchant-center", "feed-optimization"]
updated: "2026-12"
---

## The Core Idea

In a Shopping campaign you never choose keywords. The platform reads your product data and decides which searches each product deserves. That makes the feed, and above all the product title, the only targeting you write yourself. A title written for your warehouse team targets nobody.

## The Baseline

Google Merchant Center publishes a product data specification: a list of attributes such as title, description, brand, product type, product category, price, availability, image and a unique identifier like a GTIN (the barcode number). Shopping ads are matched to searches from that data. There is no keyword list to bid on, only negative keywords to block.

Established practice follows from this. Fill in every attribute that applies, keep price and stock accurate so products are not disapproved, and write titles that describe the product clearly. The specification also sets rules: no promotional text in titles, no misleading claims, and data that matches the landing page.

All of that is correct, and it stops one step short. "Describe the product clearly" does not say which words go in the title, or in what order.

## The Upgrade

Treat the title the way you would treat a keyword list: built from search data, prioritized, and tested.

### 1. A title formula ordered by search behavior

Titles are cut short on many placements, so the opening words are the ones a shopper is sure to see, and practitioners widely find they matter most for matching too. So the order matters as much as the content.

```text
[Brand, if buyers search for it] + [Product type as buyers name it]
+ [Attribute 1] + [Attribute 2] + [Attribute 3]

Attributes are ranked by how often they appear in your search terms:
size, compatibility, material, color, model, pack quantity, use case.
```

Two decision rules:

- **Brand first only if it is searched.** A known brand leads the title. An unknown house brand moves to the end, and the product type leads.
- **Use the buyer's noun.** If your catalog says "hydration vessel" and searches say "water bottle", the title says water bottle.

### 2. A search term mining routine

Open the search terms report for your Shopping campaign, or the search term insights of a Performance Max campaign, for the last 90 days. For one product category at a time, tally the modifiers that recur: sizes, materials, "for" phrases, compatibility terms. Any modifier that appears often in searches and is true of a product, yet is missing from its title, belongs in the title.

### 3. A feed health scorecard

Score the feed monthly. Each line is a percentage of active products.

| Check | Target |
| --- | --- |
| Approved and serving | As close to all as possible |
| Valid unique identifier where one exists | All eligible products |
| Product type with at least three levels | All |
| Category-relevant attributes filled (size, color, material, gender, age group) | All where they apply |
| Title follows the formula | All in your top-spending categories first |

Disapprovals come first. A perfect title on a disapproved product gets no impressions.

### 4. Test before rollout

A catalog-wide rewrite makes it impossible to tell what worked. Pick a set of similar products, rewrite half and leave half alone. Compare impressions per product and clicks per product for both halves over the same weeks. The untouched half absorbs seasonality and budget changes, so the difference between the halves is the effect of the titles.

## How to Apply It

1. **Fix disapprovals and missing identifiers** in Merchant Center before any rewriting.
2. **Choose one category** with meaningful spend and export its products with current titles.
3. **Pull 90 days of search terms** for that category and tally the recurring modifiers.
4. **Rank the attributes** by frequency and write the formula for this category. Different categories get different orders.
5. **Split 20 to 40 comparable products** into a test half and a control half, matched roughly on prior impressions.
6. **Rewrite the test half**, through the feed itself or a supplemental feed or feed rule, so the original data stays recoverable.
7. **Wait three to four weeks**, then compare the change in impressions and clicks per product between halves. Roll out only if the test half clearly pulled ahead, and check that conversion rate did not fall.

## Worked Example

*Hypothetical business; numbers are illustrative.* Spokewell Cycles sells bicycle components online. Its tire titles came straight from the supplier sheet:

```text
Before: Vireo Apex Pro TLR - BLK
After:  Vireo Apex Pro Road Bike Tire 700x28c Tubeless Ready Black
```

The owner tallied 90 days of search terms for the tire category. Size appeared in most searches, usually written as "700x28c". "Road bike tire" and "gravel tire" outnumbered every model name. "Tubeless" appeared often; "TLR" almost never. Vireo is a brand riders search for, so it stays in front.

The formula for tires became: brand, model, bike type plus "tire", size, tubeless status, color.

Forty tires were split into two groups of twenty. Over four weeks, compared with the four weeks before:

| Group | Impressions per product | Clicks per product |
| --- | --- | --- |
| Rewritten titles | 205 to 345 | 3.1 to 5.4 |
| Control | 195 to 210 | 2.9 to 3.0 |

Conversion rate in the test group held steady, so the new clicks were not junk. Spokewell rolled the formula out to tires and built a separate formula for drivetrain parts, where compatibility ("11-speed", the groupset name) outranked color entirely.

## Common Mistakes

- **Stuffing titles with every synonym.** Titles that read like keyword lists put shoppers off and can breach the specification. Include only attributes that are true of that exact product.
- **One formula for the whole store.** Buyers search for tires by size and for jerseys by gender and fit. Build the order per category from that category's search terms.
- **Rewriting everything at once.** With no control group, a seasonal lift looks like a title win. Hold some products back.
- **Judging on clicks alone.** A title that attracts the wrong searches raises clicks and lowers conversion rate. Check both, and add negatives for irrelevant terms the new title picks up.
- **Ignoring the rest of the data.** Product type, category and identifiers also inform matching. A good title on a thin record is half a fix.

## Action Step

Take your five highest-spending products. Next to each current title, write the three modifiers that appear most often in the search terms that triggered it. Circle every modifier the title lacks, then rewrite those five titles with the formula. You now have a test group; pick five similar products as the control.

## Quiz

### Q1. Your own-label kitchen knives have titles that start with your little-known brand name. Search terms are dominated by "8 inch chef knife" and "damascus chef knife". What should the title lead with?
- [ ] The brand name, because brand always comes first
- [x] The product type and the most-searched attributes, with the brand moved to the end
- [ ] A promotional phrase such as a discount, to lift click rate
- [ ] The internal product code, so reporting is easier

**Why:** Brand leads only when buyers search for it. The opening words should be the ones that match real searches, and promotional text is not allowed in titles.

### Q2. You rewrote all 300 titles on the first of November and impressions rose sharply over the next month. What can you conclude?
- [ ] The rewrite worked and the formula should be applied to every future product
- [ ] The rewrite failed, because clicks should have risen more than impressions
- [ ] Titles have no effect in the final quarter of the year
- [x] Very little, because there was no untouched group to separate the title effect from seasonal demand

**Why:** Without a control group over the same weeks, a seasonal rise and a title effect look identical.

### Q3. After a title test, the rewritten group shows many more clicks per product but a clearly lower conversion rate. What is the best next move?
- [x] Read the new search terms, block the irrelevant ones and remove any title word that is attracting the wrong searches
- [ ] Roll out immediately, since clicks are the test metric
- [ ] Revert every title and stop testing titles
- [ ] Raise the campaign budget to make up for the lower conversion rate

**Why:** More clicks with weaker conversion suggests the new wording is matching searches the product does not answer, so you find and fix those before rolling out.
