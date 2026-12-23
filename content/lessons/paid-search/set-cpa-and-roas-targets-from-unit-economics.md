---
id: "paid-search/set-cpa-and-roas-targets-from-unit-economics"
title: "Set CPA and ROAS Targets From Your Unit Economics, Not Platform Suggestions"
track: "paid-search"
module: 6
order: 2
level: "intermediate"
summary: "Work out your break-even ROAS and an allowable CPA from margin and payback period, then move targets in small steps and spot a target that is strangling volume."
objectives:
  - "Calculate break-even ROAS from gross margin and an allowable CPA from gross profit collected inside a payback window"
  - "Set different targets for new and returning customers"
  - "Recognize a target set too tight and loosen it with a step rule"
builds_on:
  - "Alex Hormozi — $100M Leads: lifetime gross profit against cost to acquire a customer, and client-financed acquisition"
tags: ["target-cpa", "target-roas", "unit-economics", "payback-period", "bidding"]
updated: "2026-12"
---

## The Core Idea

A bidding target is a business decision typed into an ad platform. The number the platform suggests comes from what your account did recently; it knows nothing about your margin, your cash position or what a customer is worth after the first order. Derive the target from your own economics and you control the trade between volume and profit. Accept the suggestion and your past performance quietly becomes your ceiling.

## The Baseline

In *$100M Leads*, Alex Hormozi judges customer acquisition with one comparison: the gross profit a customer produces over their lifetime against what it cost to acquire them. Gross profit, not revenue, because the cost of delivering the product has to come out first.

He pairs that ratio with a cash-flow idea he calls client-financed acquisition. If the gross profit you collect from a new customer in the first thirty days covers, and ideally exceeds, what you paid to win them, each customer pays for the next one and growth stops being limited by your bank balance.

Both ideas are sound. Neither tells you what to type into the target field of a campaign.

## The Upgrade

### Three formulas that turn economics into bidding inputs

```text
Break-even ROAS   = 1 / gross margin
Target ROAS       = 1 / (gross margin x share of gross profit you will spend on ads)
Allowable CPA     = gross profit per customer collected inside your payback window
Target CPA        = allowable CPA x (1 - safety buffer)
```

ROAS is revenue divided by ad cost. At a 40 percent gross margin, break-even ROAS is 1 / 0.40 = 2.5: below that, each sale loses money after product cost. If you will spend half the gross profit on acquisition, the target is 1 / (0.40 x 0.50) = 5.

The **payback window** is how long you can afford to wait to get your ad money back. Hormozi's thirty days is the strict version. A business with cash reserves and proven retention can fund sixty or ninety days; a business without them should stay close to the first purchase. Count only gross profit you have evidence for inside that window — not a hoped-for lifetime figure.

### Split new from returning

A returning customer who searches your name would often have bought anyway, and they cost little to win. Blend them with new customers and the average looks healthy while new-customer acquisition is starved or overpaid. Where you can separate them — by campaign, by customer list or by a platform's new-customer setting — give new customers the allowable CPA above and hold returning customers to a much stricter target.

### The step rule

Move a target by no more than about 15 percent at a time, then leave it for at least two weeks or one full purchase cycle, whichever is longer. Large jumps make the before and after impossible to compare.

### The warning sign of a target set too tight

Efficiency looks excellent and the business is shrinking. Check for all three together:

| Signal | What you see |
| --- | --- |
| Spend | Well under the budget, and falling |
| Impression share | Dropping, with share lost to rank rising |
| CPA or ROAS | Better than target |

When these appear, the system is declining auctions it cannot win at your price. The fix is to loosen the target one step, and the measure of success is **total gross profit after ad spend**, not the efficiency figure.

## How to Apply It

1. **Find gross margin** and first-order gross profit from your own records.
2. **Choose a payback window** you can fund from cash, in days. Write down why.
3. **Add repeat gross profit inside the window,** weighted by the share of customers who actually reorder.
4. **Calculate** break-even ROAS, allowable CPA and a target with a buffer of 20-30 percent for returns, tracking gaps and error.
5. **Compare with the current target.** If yours is looser, step toward it 15 percent at a time. If yours is tighter, you may be buying unprofitable customers — step down the same way.
6. **After each step, record** spend, new customers and gross profit after ads. Stop when profit stops rising.

## Worked Example

*Hypothetical business; numbers are illustrative.* Burrow Box sells fresh dog food by subscription at $60 a box with a 50 percent gross margin. Its non-brand search campaign runs on a $24 target CPA that the platform recommended. The budget is $4,000 a month; the campaign spends $1,900, impression share has slid to 22 percent, and reported CPA is a flattering $21.

The founder runs the numbers. First-box gross profit is $30. The business can fund a 60-day payback. In its records, 70 percent of new subscribers take a second box and 60 percent a third inside 60 days.

```text
Allowable CPA = 30 + (0.70 x 30) + (0.60 x 30) = 30 + 21 + 18 = $69
Target CPA    = 69 x (1 - 0.25) = about $52
```

The $24 target was less than half of what the economics support. Using the step rule, the target moves to $27.50, then $31.50, then $36, with two weeks between steps. At $36 the campaign spends $3,400 a month and brings in 125 new subscribers instead of 90 at the start. The 35 extra subscribers cost $1,500, about $43 each and well inside the $69 allowable, so gross profit after ads at 60 days has grown with each step. The founder keeps stepping toward $52 and will stop at whichever step shows profit levelling off.

Lapsed subscribers searching the brand name are moved to their own campaign with a $10 target, so cheap reactivations no longer flatter the acquisition numbers.

## Common Mistakes

- **Using revenue where gross profit belongs.** A $60 order is not $60 to spend. Start every formula from margin.
- **Bidding on lifetime value you cannot fund.** A two-year payoff does not help if cash runs out in month three. Bid to the window you can carry.
- **Tightening the target to "improve performance."** A better ratio on a third of the volume is usually less profit. Judge by total profit after ads.
- **One target for every customer type.** Separate new from returning wherever the platform lets you.
- **Jumping straight to the calculated number.** Doubling a target overnight hides what caused what. Step toward it.

## Action Step

Open a blank sheet and fill in five cells: gross margin, first-order gross profit, payback window in days, repeat gross profit inside that window, safety buffer. Calculate break-even ROAS, allowable CPA and target CPA. Write your current target beside them and note the first 15 percent step you would take and the date you would review it.

## Quiz

### Q1. A store has a 25 percent gross margin and its campaign reports a ROAS of 3.2. What is the honest reading?
- [ ] Profitable, because any ROAS above 1 returns more than it costs
- [x] Losing money on each sale, because break-even ROAS at that margin is 4
- [ ] Exactly at break-even
- [ ] Impossible to judge without knowing the click-through rate and cost per click

**Why:** Break-even ROAS is 1 divided by gross margin, so 1 / 0.25 = 4. Revenue of 3.2 times ad cost does not cover product cost plus ads.

### Q2. Your target CPA campaign shows a CPA 30 percent better than target, spend at half the budget and impression share falling for six weeks. What should you do?
- [ ] Lower the target further, since the system is clearly finding cheap conversions
- [ ] Raise the budget so the campaign can spend more
- [ ] Pause the campaign and rebuild it
- [x] Loosen the target one step and watch total gross profit after ad spend

**Why:** The three signals together show a target too tight to win auctions. Budget is not the limit, so only a looser target restores volume.

### Q3. A service business has thin cash reserves, and customers pay monthly with strong two-year retention. Which CPA basis fits?
- [x] Gross profit collected inside a payback window it can fund
- [ ] Full two-year lifetime gross profit, since retention is strong
- [ ] The platform's recommended target
- [ ] The competitor's estimated cost per click

**Why:** Lifetime value justifies acquisition only if cash survives the wait. With thin reserves, the target has to rest on profit that arrives inside the fundable window.
