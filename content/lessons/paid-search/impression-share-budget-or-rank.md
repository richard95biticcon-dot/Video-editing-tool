---
id: "paid-search/impression-share-budget-or-rank"
title: "Read Impression Share to Know Whether You Need More Budget or Better Ads"
track: "paid-search"
module: 3
order: 5
level: "intermediate"
summary: "Combine impression share lost to budget and to rank with your cost per acquisition to pick one of four moves, and size daily budgets so no campaign starves."
objectives:
  - "Read search impression share and its two loss columns correctly"
  - "Use a four-quadrant rule to choose between adding budget, lowering bids, fixing quality and expanding reach"
  - "Apply a minimum daily budget rule tied to target cost per acquisition before splitting spend across campaigns"
builds_on:
  - "Google Ads documentation: search impression share, and impression share lost to budget and to Ad Rank"
tags: ["impression-share", "budgets", "ad-rank", "diagnostics", "google-ads"]
updated: "2026-12"
---

## The Core Idea

When a campaign is not delivering enough, the reflex is to raise the budget. Impression share tells you whether budget is even the constraint. Read alongside your cost per acquisition, its two loss figures point to one of four different moves, and only one of them is spending more.

## The Baseline

Google's own documentation defines the three numbers. **Search impression share** is the impressions your ads received divided by the impressions they were eligible to receive. The missing portion is split into two causes:

- **Lost to budget:** your ads were eligible but did not show because the campaign's budget was constrained.
- **Lost to rank:** your ads did not show, or showed less often, because Ad Rank was too low in those auctions. Ad Rank reflects your bid together with ad quality and expected impact of assets, as covered in Win the Auction Without the Highest Bid: Ad Rank in Plain Language.

Roughly, the three add up to the whole eligible market for your current keywords and targeting. The figures are estimates and are shown at campaign, ad group and keyword level, though budget loss is a campaign-level figure.

## The Upgrade

Definitions of the columns are not instructions, and the loss columns alone cannot give you any, because the right move depends on whether the traffic you are already buying is profitable. Add cost per acquisition (CPA) against target and you get a decision rule.

### The four-quadrant rule

Treat a loss of about 10% or more as meaningful. That line is a working convention, not a platform threshold.

| Situation | Reading | Move |
| --- | --- | --- |
| Lost to budget, CPA **under** target | Profitable demand is going unserved | **Add budget** in steps, re-checking CPA after each |
| Lost to budget, CPA **over** target | You are running out of money on clicks that cost too much | **Do not add budget.** Lower bids or tighten the bid target, and cut the weakest keywords, locations or hours |
| Lost to rank | You are being outranked, not outspent | **Fix quality** (ad relevance, landing page, assets) first; raise bids only where CPA has room |
| Little lost to either | You already own this pool | **Expand reach:** new keyword themes, wider match types, new locations |

Two points make the second quadrant less obvious than it looks. A budget-limited campaign with high bids buys fewer, pricier clicks and then stops for the day. Lowering bids often buys more clicks for the same money. And adding budget to an unprofitable campaign only scales the loss.

When both losses are large, handle budget first by the rule above, because rank loss is hard to interpret in a campaign that is switching off partway through the day.

### The minimum daily budget rule

Many budget losses are self-inflicted: a modest total spread over too many campaigns. Use this check.

```text
Minimum daily budget per campaign = 2 x target CPA
Maximum number of campaigns = total daily budget / (2 x target CPA), rounded down
```

The logic: a campaign that cannot afford even a couple of conversions a day at target gives the bidding system almost nothing to learn from and will show as budget-limited no matter how good it is. The multiplier of two is a rule of thumb; a high-priced product with a large target CPA may have to accept less and judge over longer periods. If you have more campaigns than the formula allows, consolidate before reading impression share at all.

## How to Apply It

1. **Add three columns** to your campaign view: search impression share, lost to budget, lost to rank. Set the date range to the last 30 days.
2. **Write each campaign's CPA beside its target.**
3. **Run the budget check.** Divide total daily budget by twice your target CPA. Merge campaigns if you exceed the result.
4. **Place each remaining campaign in a quadrant.**
5. **Make one move per campaign** and log it with the date.
6. **For rank loss, drill down** to ad groups and keywords to find where it concentrates, then use Read Quality Score as a Diagnostic, Not a Grade to Chase to find the cause.
7. **Re-read after two to four weeks.** A campaign changes quadrant as you fix it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brightwell Commercial Cleaning sells office cleaning contracts in one metro area. It spends $150 a day across five campaigns with a target cost per quote request of $60.

Budget check first: $150 ÷ (2 × $60) = 1.25, which rounds down to one. The rule supports a single properly funded campaign, and the account has five. The two smallest, at $10 a day each, have produced 3 quote requests between them in a month. They merge into related campaigns and their budgets go with them. Three remain.

| Campaign | Daily budget | Lost to budget | Lost to rank | CPA | Quadrant |
| --- | --- | --- | --- | --- | --- |
| Office cleaning | $70 | 38% | 9% | $47 | Budget, under target |
| Medical cleaning | $50 | 31% | 12% | $96 | Budget, over target |
| Post-construction | $30 | 3% | 52% | $71 | Rank |

Moves:

- **Office cleaning** is profitable and starved. Its budget rises to $90, funded from medical cleaning.
- **Medical cleaning** does not get more money. Its bid target is tightened, and two keywords with no quote requests in 90 days are paused. Its budget drops to $30.
- **Post-construction** has money it cannot spend. The ad group's ads mention general office cleaning and land on the home page. A dedicated ad and page come first, bids second.

The account still runs three campaigns where the rule supports one, so the owner notes the next consolidation: if post-construction has not improved in a month, it folds into office cleaning.

## Common Mistakes

- **Raising budget whenever "limited by budget" appears.** Check CPA against target first; over target, lower bids instead.
- **Chasing 100% impression share.** The last slice of auctions is usually the most expensive. Aim for profitable share.
- **Answering rank loss with bids alone.** That pays more for the same weak ad. Fix relevance and the landing page first.
- **Reading impression share on brand and non-brand together.** High brand share hides low non-brand share. Read them separately.
- **Judging from a few days.** The numbers are estimates and swing daily. Use at least a month.

## Action Step

Add the three impression share columns to your campaign view for the last 30 days. Next to each campaign, write its CPA, its target and its quadrant. Then calculate total daily budget divided by twice your target CPA and compare the result with the number of campaigns you run.

## Quiz

### Q1. A campaign loses 40% of impressions to budget and its cost per acquisition is 50% above target. What is the right move?
- [ ] Raise the budget in steps until the ads run all day without stopping
- [ ] Rewrite the ads to lift Ad Rank
- [x] Lower bids and cut the weakest segments, adding no budget
- [ ] Add new keyword themes to expand reach

**Why:** The campaign is running out of money on clicks that cost too much. Cheaper clicks stretch the same budget, while more budget would scale an unprofitable result.

### Q2. A campaign loses 4% to budget and 55% to rank, with cost per acquisition right at target. A colleague suggests doubling the budget. Why is that unlikely to help?
- [ ] Budgets can only be raised in small steps, so doubling is not allowed
- [x] Budget is not the constraint, so extra money would go unspent
- [ ] Rank loss always means the keywords are wrong
- [ ] Doubling budget lowers Quality Score

**Why:** Almost all the missed impressions come from low Ad Rank. The fix is ad and page quality, then bids where there is room.

### Q3. You have $80 a day in total, a target cost per acquisition of $40, and six campaigns. What does the minimum daily budget rule tell you?
- [ ] Six campaigns are fine as long as each has a budget
- [ ] Raise the target cost per acquisition to $80
- [ ] Pause all campaigns until the budget grows
- [x] The budget supports one properly funded campaign, so consolidate

**Why:** $80 ÷ (2 × $40) = 1. Spreading that across six campaigns leaves each one starved of data and permanently limited by budget.
