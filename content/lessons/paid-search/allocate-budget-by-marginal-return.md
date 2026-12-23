---
id: "paid-search/allocate-budget-by-marginal-return"
title: "Allocate Budget by Marginal Return, Not Average ROAS"
track: "paid-search"
module: 6
order: 5
level: "advanced"
summary: "Build a marginal cost-per-acquisition table for each campaign, move budget from the worst next dollar to the best, and stop scaling at break-even."
objectives:
  - "Calculate marginal cost per acquisition from past spend steps or platform simulator estimates"
  - "Reallocate budget between campaigns by comparing the return on the next dollar in each"
  - "Recognize when a search engine is saturated and the next dollar belongs somewhere else"
builds_on:
  - "Dan Kennedy — widely repeated maxim: the business that can spend the most to acquire a customer wins"
  - "Standard economics: the principle of diminishing marginal returns"
tags: ["budget-allocation", "marginal-return", "diminishing-returns", "scaling", "cost-per-acquisition"]
updated: "2026-12"
---

## The Core Idea

The question that decides a budget is never "is this campaign profitable?" It is "what will the next dollar here earn, compared with the next dollar somewhere else?" Average figures answer the first question and hide the second. A campaign can show a healthy average while its most recent budget increase is buying customers at a loss.

## The Baseline

Dan Kennedy is widely credited with the maxim that the business able to spend the most to acquire a customer wins. The reasoning holds up. If your offer, pricing and retention let you pay more per customer than rivals can, you can outbid them for the same attention and still profit. It is an argument for building better economics.

In ad accounts the maxim gets shortened into a scaling rule: if a campaign's average cost per acquisition (CPA) is under the allowable figure, raise the budget. Then raise it again. The average stays under the line for a long time, so the rule keeps saying yes.

## The Upgrade

The blind spot is diminishing returns, a basic principle of economics: as you add more of one input, each additional unit produces less than the one before. In search it happens for concrete reasons. The first dollars buy the cheapest, highest-intent clicks. More budget means bidding higher for the same searches, reaching into weaker ones, or showing at worse times. Once a campaign is past its first cheap clicks, the last dollar earns less than the average dollar.

So replace the average with the marginal figure:

```text
Marginal CPA = (spend at new level - spend at old level)
               / (conversions at new level - conversions at old level)
```

### Build the table

For each campaign, list three or four spend levels and the conversions each produced. Two sources:

- **Your own history:** months or multi-week periods when the budget or target sat at different levels. Use periods that are comparable in season, and long enough to cover your conversion delay.
- **Platform simulators:** the bid, budget and target simulators and planning tools estimate conversions at other spend levels. Treat them as estimates built from past auctions.

### The decision rules

1. **Compare marginal figures, never averages.** Move budget from the campaign with the worst marginal CPA to the one with the best.
2. **Move in steps** of about 15-20 percent of a campaign's budget, then re-measure. The table is a forecast; the step is the test.
3. **Stop at break-even.** When a campaign's marginal CPA reaches the most you can pay for a customer, it is full. Dollars beyond that point lose money even while the average looks fine.
4. **Balance.** The account is well allocated when marginal CPAs are roughly equal across campaigns and all sit at or under break-even.

If conversions are worth different amounts in different campaigns, compare each marginal CPA against that campaign's own break-even instead of against each other.

With a target-based bid strategy the lever is the target instead of the budget, but the logic is identical: loosening a target buys extra conversions at a marginal cost well above the new average.

### The expansion cue

When every campaign's marginal CPA is near break-even and impression share on your core searches is already high, the engine has no cheap demand left for you. More budget there only buys the same searchers at higher prices. That is the moment to put the next dollar into a second search engine, another campaign type or a new keyword theme, where the first dollars are cheap again.

## How to Apply It

1. **Write your break-even CPA** per campaign from gross profit per customer.
2. **Collect three or four spend levels** per campaign from history or simulators, with conversions at each.
3. **Calculate marginal CPA** for every step between levels.
4. **Mark each campaign's current position** and read off the marginal CPA of its last step and its next one.
5. **Shift one step of budget** from the highest marginal CPA to the lowest. Log it.
6. **Re-measure after a full evaluation window** and rebuild the table with the new row.
7. **Repeat until marginal figures converge** at or under break-even, then check the expansion cue.

## Worked Example

*Hypothetical business; numbers are illustrative.* Greenbelt Pest Control runs two search campaigns. A booked lead is worth about the same in each, and the owner's break-even is $120 a lead.

| Campaign | Monthly spend | Leads | Average CPA | Marginal CPA of the last $1,000 |
| --- | --- | --- | --- | --- |
| Rodent control | $2,000 | 40 | $50 | — |
| Rodent control | $3,000 | 52 | $58 | $83 |
| Rodent control | $4,000 | 58 | $69 | $167 |
| Termite inspection | $1,500 | 15 | $100 | — |
| Termite inspection | $2,500 | 26 | $96 | $91 (simulator estimate) |

Today rodent control spends $4,000 and termite inspection $1,500. By averages, rodents look like the star at $69 against $100, and the owner had planned to add more there.

The marginal column says the opposite. The last $1,000 in the rodent campaign bought 6 leads at $167 each, well past the $120 break-even. The next $1,000 in termites is estimated to buy 11 leads at $91.

The owner moves $1,000 across. The forecast: lose 6 leads, gain 11, same total spend. After six weeks the actual figures are close — termite leads rise by 10.

Should another $1,000 move? Taking rodents from $3,000 to $2,000 would give up 12 leads at $83 each, and the simulator puts the next termite step at about $143 a lead. That trade loses leads, and $143 is above break-even. Both campaigns are now near their limit, so the owner stops and tests the same two themes on a second search engine with a small budget.

## Common Mistakes

- **Scaling the campaign with the best average.** It is often the one closest to saturation. Check its marginal step first.
- **Reading marginal figures from mismatched periods.** A spend increase during peak season flatters the step. Compare like with like, or use simulators as a cross-check.
- **Trusting a simulator as a promise.** It is an estimate. Move one step and measure.
- **Cutting a campaign because its average is poor.** A weak average can sit beside a strong next dollar, as in the example above.
- **Pushing past break-even for volume without deciding to.** Buying growth at a loss can be a deliberate choice. Make it knowingly, with the marginal number in front of you.

## Action Step

Choose your two largest campaigns. For each, find two past periods at different spend levels, or open the budget simulator, and write down spend and conversions at each level. Calculate one marginal CPA per campaign and put it beside the average CPA and your break-even. Circle the campaign whose next dollar is cheapest.

## Quiz

### Q1. Campaign A averages a $40 CPA and Campaign B averages $70. Break-even is $100. A's last budget increase had a marginal CPA of $130; B's is estimated at $75. Where does the next dollar go?
- [ ] Campaign A, because its average is far better
- [ ] Split evenly, since both averages are under break-even
- [x] Campaign B, and A's budget should come back a step
- [ ] Neither, because one of the figures exceeds break-even

**Why:** Allocation depends on the next dollar. A's marginal CPA is already past break-even, while B's next step is still profitable.

### Q2. A campaign went from $5,000 and 100 conversions to $7,000 and 120 conversions. What is the marginal CPA of the increase?
- [ ] $58
- [ ] $50
- [ ] $70
- [x] $100

**Why:** The extra $2,000 bought 20 extra conversions, so each additional one cost $100, even though the new average is about $58.

### Q3. Every campaign's marginal CPA sits near break-even and impression share on core searches is high. What does this indicate?
- [x] The engine is saturated for you, so the next dollar belongs in another engine, campaign type or keyword theme
- [ ] Budgets should rise across the board because all campaigns are profitable
- [ ] The account should move back to manual bidding
- [ ] Break-even was calculated incorrectly

**Why:** Equal marginal returns at break-even with little unreached demand means no cheap conversions remain there. New inventory restarts the curve where returns are still high.
