---
id: "analytics-attribution/break-even-roas-by-product"
title: "Break-Even ROAS: Know the Return Each Product Needs Before You Spend"
track: "analytics-attribution"
module: 3
order: 1
level: "intermediate"
summary: "Work out the ROAS and CPA at which each product stops losing money, so one account-wide target no longer hides the products your ads are paying people to take."
objectives:
  - "Calculate a contribution margin rate before ad spend for each product, with discounts and returns included"
  - "Convert that rate into a break-even and a target ROAS and CPA per product"
  - "Sort campaigns into profit, thin and loss using a per-product target table"
builds_on:
  - "Established practice: return on ad spend (revenue divided by ad spend) as the main efficiency measure for paid campaigns"
  - "Established practice in management accounting: contribution margin, the revenue left after variable costs"
tags: ["roas", "break-even", "contribution-margin", "cpa", "paid-media"]
updated: "2026-12"
---

## The Core Idea

A ROAS figure means nothing until you know the margin of the thing that was sold. Every product has its own break-even ROAS, set by how much of each revenue dollar survives its variable costs. Calculate that number per product before you spend, and "is 3.0 good?" stops being a matter of opinion.

## The Baseline

Return on ad spend (ROAS) is revenue attributed to ads divided by what the ads cost. Spend $1,000, see $4,000 in sales, and ROAS is 4.0. It became the default yardstick for paid campaigns for good reasons: ad platforms calculate it automatically, it compares campaigns of different sizes, and it moves quickly enough to manage by.

Most accounts then set one target for everything, often a round number inherited from a previous manager or an agency deck. Campaigns above the line are called winners and get more budget; campaigns below it get cut.

## The Upgrade

ROAS is built on revenue, and you do not get to keep revenue. Two products with identical ROAS can sit on opposite sides of profit because one keeps 58 cents of each dollar and the other keeps 28. The fix is to derive the target from margin instead of adopting it.

### The formula

**Contribution margin rate before ad spend** = (revenue − all variable costs except advertising) ÷ revenue

**Break-even ROAS** = 1 ÷ contribution margin rate

At break-even ROAS, ad cost exactly consumes the contribution and the order makes nothing. A product that keeps 25% needs 4.0. One that keeps 50% needs 2.0.

### Three rules that keep the number honest

1. **Use the revenue the platform reports as your denominator.** Platforms usually record the checkout value after the discount code but before any refund. Build your margin rate on that same figure, otherwise the two numbers cannot be compared.
2. **Put returns in as an expected cost per order.** If 8% of a product's revenue is refunded, subtract 8% of revenue from every order, plus return shipping you pay. Do not credit resale value unless returned units really are resold at full price.
3. **Count every cost that scales with an order:** cost of goods, outbound shipping, payment fees, pick-and-pack, packaging. Leave out rent and salaries; those are paid from what remains.

### From break-even to target

Break-even is a floor, not a goal. Decide what share of revenue must be left after ads to cover overhead and profit, then:

**Target ROAS** = 1 ÷ (contribution margin rate − required rate after ads)

The CPA versions are simpler. **Break-even CPA** is contribution dollars per order. **Target CPA** is that figure minus the dollars you need to keep.

One boundary: this is a first-order calculation. Products that reliably bring repeat purchases can justify paying more, and that case is handled in Allowable CAC: Set a Spending Ceiling for Every Segment Before the Auction Does.

## How to Apply It

1. **List the products or offers you advertise.** Group near-identical items; keep anything with a clearly different margin or return rate separate.
2. **Pull 90 days of orders per product.** Record average checkout revenue after discounts, and refunds as a share of that revenue.
3. **Subtract per-order variable costs** to get contribution dollars and the margin rate.
4. **Calculate break-even ROAS and break-even CPA** for each row.
5. **Set the required rate after ads** with whoever owns the finances, and calculate target ROAS and target CPA.
6. **Restructure campaigns so each has one target.** If a campaign mixes a 28% product with a 58% product, split it or use product groups, because a single goal will overpay for one and starve the other.
7. **Recalculate whenever** supplier prices, shipping rates, discount depth or return rates change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Castwell Kitchen sells cookware online and runs every campaign to a 3.0 ROAS target. The account averages 3.2, so the owner assumes all is well. She builds the table per order:

| | Cast-iron casserole | Spice set | Knife-care kit |
| --- | --- | --- | --- |
| Checkout revenue after discount | $100.00 | $30.00 | $60.00 |
| Expected refunds | $8.00 | $0.60 | $1.80 |
| Cost of goods | $46.00 | $9.00 | $15.00 |
| Shipping | $13.00 | $6.00 | $5.00 |
| Payment fees | $3.00 | $1.20 | $2.10 |
| Pick, pack, packaging | $2.00 | $1.50 | $1.50 |
| **Contribution before ads** | **$28.00** | **$11.70** | **$34.60** |
| Margin rate | 28% | 39% | 57.7% |
| **Break-even ROAS** | **3.57** | **2.56** | **1.73** |
| Break-even CPA | $28.00 | $11.70 | $34.60 |

Now the single 3.0 target can be read properly. At a ROAS of 3.0:

- **Casserole:** ad cost is $33.33 per order against $28.00 of contribution. Each sale loses $5.33.
- **Spice set:** ad cost $10.00 against $11.70. Each sale keeps $1.70.
- **Knife-care kit:** ad cost $20.00 against $34.60. Each sale keeps $14.60.

The casserole campaign, the biggest revenue line and the one praised in every weekly review, is the one losing money. She decides the business needs 10% of revenue left after ads:

| | Casserole | Spice set | Knife-care kit |
| --- | --- | --- | --- |
| Target ROAS | 5.56 | 3.45 | 2.10 |
| Target CPA | $18.00 | $8.70 | $28.60 |

The knife-care kit had been throttled by a 3.0 goal it never needed, so its target drops to 2.1 and spend can expand. The casserole goes to 5.56; if the campaign cannot reach that, the real work is on the casserole's shipping cost and return rate, not on the ads.

## Common Mistakes

- **Using gross margin from the accounts.** It usually excludes shipping, fees and refunds. Build the rate from per-order variable costs instead.
- **Comparing a margin based on net revenue with a ROAS based on gross revenue.** Check whether the platform figure includes tax, shipping charged to the customer or pre-discount prices, and match it.
- **Treating break-even as the target.** A campaign sitting at break-even pays for nothing else in the business. Set the required rate after ads first.
- **Running one target across mixed-margin campaigns.** Split by margin band so each campaign has a goal it should actually hit.
- **Trusting platform ROAS as the full count.** Platforms can claim sales that would have happened anyway. Break-even tells you the minimum; it does not prove the reported figure is real.

## Action Step

Take your highest-spend product. From the last 90 days, write down its average checkout revenue, refund share and per-order variable costs, then calculate its contribution dollars, margin rate, break-even ROAS and break-even CPA. Put those four numbers next to the campaign's current ROAS and write one line: profit, thin or loss.

## Quiz

### Q1. A product keeps 40% of checkout revenue after all variable costs except ads. The business needs 15% of revenue left after ads. What target ROAS should its campaign carry?
- [ ] 2.5
- [ ] 6.67
- [x] 4.0
- [ ] 1.82

**Why:** Target ROAS is 1 divided by the margin rate minus the required rate: 1 ÷ (0.40 − 0.15) = 4.0. The 2.5 figure is only break-even.

### Q2. Two campaigns both report a ROAS of 3.0. One sells a product with a 50% margin rate, the other a product with a 30% margin rate. What is the right reading?
- [x] The first is profitable before overhead; the second loses money on every order
- [ ] Both are performing equally and deserve the same budget
- [ ] Both are losing money because 3.0 is below a healthy benchmark
- [ ] The second is stronger because lower-margin products usually sell in higher volume

**Why:** Break-even is 2.0 for the first product and 3.33 for the second, so the same ROAS is a profit on one and a loss on the other.

### Q3. Your margin rate was calculated on revenue after refunds, but the ad platform reports checkout value before refunds. What happens if you use the two together unchanged?
- [ ] Nothing, because the difference cancels out across products
- [ ] Break-even ROAS will be overstated, so you will cut campaigns that are profitable
- [ ] The platform will under-report conversions
- [x] Break-even ROAS will be understated for products with high returns, so losing campaigns can look acceptable

**Why:** A rate built on the smaller post-refund revenue base looks higher than it is relative to platform revenue, which lowers the apparent break-even. Build the rate on the same revenue figure the platform reports and treat refunds as a cost.
