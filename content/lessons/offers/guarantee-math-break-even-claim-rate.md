---
id: "offers/guarantee-math-break-even-claim-rate"
title: "Do the Guarantee Math: Know Your Break-Even Claim Rate Before You Promise"
track: "offers"
module: 5
order: 4
level: "intermediate"
summary: "Calculate the claim rate at which a new guarantee stops paying for itself, pilot it on a small segment, and read each claim as feedback."
objectives:
  - "Calculate the full cost of a guarantee claim and the break-even claim rate for an offer"
  - "Plan a pilot on a small segment with a stop rule set in advance"
  - "Sort claims by promise and customer type to decide what to change"
builds_on:
  - "Jay Abraham — Getting Everything You Can Out of All You've Got: a stronger guarantee usually wins more sales than it costs"
  - "Alex Hormozi — $100M Offers: check the numbers on sales gained against refunds before committing to a guarantee"
tags: ["offers", "guarantees", "unit-economics", "break-even", "pilot-testing"]
updated: "2026-12"
---

## The Core Idea

A guarantee is a bet: more people buy, and some of them ask for their money back. Whether the bet pays depends on two numbers you can estimate before you make it. Work out the claim rate at which the extra sales are cancelled by the extra claims, and you know how much room for error you have.

## The Baseline

Jay Abraham has long taught that sellers overestimate how many buyers will use a guarantee and underestimate how many more will buy because of it. In his experience the stronger promise usually comes out ahead. Alex Hormozi makes the same case in *$100M Offers* and adds a caution: a bolder guarantee tends to lift both sales and refunds, so compare the two before you commit.

Both are describing a tendency, not a law. "Usually" is no comfort if your offer happens to be the exception, and neither spells out the arithmetic.

## The Upgrade

Here is the arithmetic, then a way to test it safely, then a way to learn from the claims.

### 1. The calculation

Use one period, such as a month, and count every sale at its normal margin.

```text
Gain           = extra sales x margin per sale
Cost per claim = amount refunded + claim handling costs
Loss           = extra claims x cost per claim

Break-even claims     = Gain / Cost per claim
Break-even claim rate = Break-even claims / total sales under the guarantee
```

**Margin per sale** is the price minus what it costs to deliver that one sale.

The step people get wrong is the cost of a claim. It is tempting to think a refund only costs you the profit. It costs the whole refund, because the delivery money is already spent and is not coming back. A claimed sale loses you the margin you had counted *and* the delivery cost, which together equal the full price. Then add handling: return shipping, payment fees you do not recover, staff time.

Two refinements keep the number honest:

- **Count extra claims, not all claims.** If you already refund some customers, only the increase belongs to the new guarantee.
- **Existing buyers can claim too.** The claim rate applies to every sale under the guarantee, not only to the extra ones.

### 2. The pilot

You do not know the sales lift or the claim rate until you run it. So run it small:

- **Pick a segment** you can isolate: one traffic source, one region, or alternating weeks.
- **Set the stop rule before you start:** if claims in the pilot pass the break-even rate, you pause the guarantee for new buyers and honour every claim already owed.
- **Wait out the full claim window** before judging. A 60-day guarantee cannot be read at day 20.
- **Size the worst case.** Multiply pilot sales by the cost per claim. If you could not absorb that total, shrink the pilot.

### 3. Claims as feedback

Log every claim with three fields: which promise the buyer felt was broken, what type of customer they are, and where they came from. Then apply this rule: **if one promise or one customer type produces a share of claims at least double its share of sales, change that promise or stop selling to that type before you weaken the guarantee.** A cluster is a targeting or delivery problem. Only claims spread evenly across buyers are evidence against the guarantee itself.

## How to Apply It

1. **Write down margin per sale** and current monthly sales for one offer.
2. **Calculate cost per claim:** the refund plus every handling cost.
3. **Estimate the sales lift** conservatively. Use a low and a middle case, not a hopeful one.
4. **Compute the break-even claim rate** for both cases.
5. **Compare with what you know:** your current refund or complaint rate is a floor for what to expect.
6. **Design the pilot:** segment, length including the full claim window, stop rule, worst-case exposure.
7. **Open a claim log** with the three fields and review it when the pilot closes.

## Worked Example

*Hypothetical business; numbers are illustrative.* Stridewell sells custom-moulded running insoles online for $180. Each pair costs $70 to make and ship, so margin per sale is $110. It sells 100 pairs a month with no guarantee and wants to offer "run in them for 60 days; if they are not right, full refund." Returned insoles cannot be resold. Handling a claim costs about $10.

**Cost per claim:** $180 + $10 = $190.

| | Low case | Middle case |
| --- | --- | --- |
| Extra sales per month | 10 | 20 |
| Gain | 10 x $110 = $1,100 | 20 x $110 = $2,200 |
| Break-even claims | 1,100 / 190 = 5.8 | 2,200 / 190 = 11.6 |
| Total sales | 110 | 120 |
| Break-even claim rate | 5.3% | 9.6% |

So in the low case the guarantee pays only if fewer than about one buyer in nineteen claims. That is a thin margin for error, which is exactly why Stridewell pilots.

**Pilot:** the guarantee is shown only to visitors from the email list for six weeks, then the team waits a further 60 days. Expected pilot sales: 45. Worst case if every buyer claimed: 45 x $190 = $8,550, which the business could survive. Stop rule: pause if claims pass 5%.

**Result:** 45 sales against a usual 36 for that segment, and 2 claims, or 4.4%, under the stop line. Gain: 9 x $110 = $990. Loss: 2 x $190 = $380. The log adds something the totals hide: both claimants bought for hiking boots, a use the product page mentions but the moulding process does not suit. Hikers were 5 of 45 sales, about 11%, and 100% of claims. Stridewell removes the hiking claim from the page and rolls the guarantee out to all runners.

## Common Mistakes

- **Counting only lost profit as the cost of a claim.** Use the full refund plus handling; delivery spend is gone.
- **Judging the pilot before the claim window closes.** Early numbers flatter every guarantee. Wait the full period.
- **Using the hopeful sales lift.** Decide on the low case; treat anything better as a bonus.
- **Tightening the guarantee after the first few claims.** Read the log first. A cluster points to a promise or a customer type, not to the guarantee.
- **Forgetting cash timing.** Refunds can land in a month with slow sales. Keep the worst-case pilot exposure in reserve.

## Action Step

For one offer, fill in four numbers: margin per sale, cost per claim, current monthly sales and a low-case sales lift. Calculate the break-even claim rate with the formula above and write it at the top of a one-paragraph pilot plan naming the segment, the length and the stop rule.

## Quiz

### Q1. You sell a $500 workshop that costs $200 per attendee to deliver. A guarantee is expected to add 6 sales a month. Ignoring handling costs, roughly how many extra claims can you absorb before the guarantee loses money?
- [ ] About 9, because each claim costs only the $200 delivery
- [ ] About 6, because each claim costs the $300 margin
- [x] Between 3 and 4, because the gain is $1,800 and each claim costs the full $500
- [ ] None, because any refund is a loss

**Why:** Gain is 6 x $300 = $1,800. A claim returns the whole $500 while the delivery cost stays spent, so 1,800 / 500 = 3.6 claims.

### Q2. Three weeks into a pilot of a 90-day guarantee, sales are up sharply and nobody has claimed. What should you conclude?
- [ ] The guarantee is profitable, so roll it out everywhere
- [x] Nothing yet about claims; keep the pilot contained until the claim window has closed
- [ ] Claims will be zero, so strengthen the guarantee
- [ ] The pilot segment was too small to be useful

**Why:** Most of the claim window is still ahead. The sales lift is encouraging, but the claim rate cannot be read until buyers have had the full period.

### Q3. Your pilot ends slightly above the break-even claim rate. The log shows that buyers from one affiliate partner made 15% of sales and 60% of claims. What is the best next step?
- [ ] Cancel the guarantee for everyone
- [ ] Add a restocking fee to discourage claims
- [ ] Shorten the claim window from 60 to 14 days
- [x] Fix or stop that source, then recalculate the claim rate without it

**Why:** One source produces four times its share of claims, which signals a mismatch between what that partner promises and what you deliver. Removing the cluster addresses the cause and keeps the guarantee for buyers it works for.
