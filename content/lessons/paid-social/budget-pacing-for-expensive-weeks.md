---
id: "paid-social/budget-pacing-for-expensive-weeks"
title: "Plan for Expensive Weeks: Auction Seasonality, Promotions and Budget Pacing"
track: "paid-social"
module: 4
order: 5
level: "intermediate"
summary: "Build a budget calendar with a CPA tolerance for each period, a ramp rule that finishes before your promotion starts, and a pre-written plan for the week after."
objectives:
  - "Set a CPA tolerance for each period of the year from your own prior-year data"
  - "Ramp budgets in steps ahead of a promotion so delivery is stable when demand peaks"
  - "Write the post-promotion budget decision in advance and apply it on a fixed date"
builds_on:
  - "Established paid media practice: auction prices rise when more advertisers compete, so budgets and targets are planned by period"
tags: ["seasonality", "budget-pacing", "promotions", "cpa-tolerance", "paid-social"]
updated: "2026-12"
---

## The Core Idea

Your ads do not have one cost. They have a cost for each part of the year, because the auction you buy in gets more or less crowded and your buyers get more or less ready. A flat budget with a flat target is wrong almost every week: too cautious when buyers are eager, too generous when they have gone quiet. Plan the year in periods, and make the three hardest decisions before the pressure arrives.

## The Baseline

Experienced media buyers treat this as settled. Ad impressions are sold by auction, so when more advertisers want the same audience, the price of reaching them rises. The effect is most visible around major retail holidays, when many businesses raise budgets at once. Cost per thousand impressions (CPM) climbs, sometimes sharply.

Higher prices do not automatically mean worse results. During a strong promotion, more of the people who click go on to buy, which can offset the more expensive impressions. The established practice is therefore to plan budgets and cost targets by period: expect to pay more in crowded weeks, judge those weeks by their own standard, and decide ahead of time how much to commit.

## The Upgrade

Knowing that some weeks cost more is an observation. A plan needs a tolerance, a ramp and an exit.

### 1. A tolerance for each period, from your own history

For each period, compare last year's cost per acquisition (CPA) with last year's ordinary weeks.

```text
Period index  = prior-year CPA in that period / prior-year CPA in ordinary weeks
CPA tolerance = this year's target CPA x period index
                (never above break-even CPA for that period's offer)
```

Use CPA, not CPM. CPM shows what impressions cost; CPA also reflects how willing people were to buy. Recalculate break-even for promotional periods, because a discount shrinks your margin and lowers the ceiling.

If you have no prior year, do not borrow someone else's numbers. Hold tolerance at your normal target, keep budgets modest, and record this year carefully so that next year's calendar has real inputs.

### 2. The ramp rule

Large, sudden budget increases can push ad sets back into learning, and the worst moment to be unstable is the day demand peaks. So work backwards from the promotion.

```text
1. Set the peak daily budget.
2. Choose a step size your account has absorbed before without relearning.
3. Count the steps from current budget to peak.
4. Allow 3 to 4 days per step.
5. The final step lands at least 4 days before the promotion starts.
6. From then until the promotion ends: no structural edits.
```

Check your platform's current guidance on what size of budget change restarts learning; the lesson Raise Budgets Without Breaking What Works: Vertical Scaling Rules covers step sizing. Load promotional ads into existing ad sets ahead of time using scheduling where your platform offers it.

### 3. The week-after decision, written beforehand

After a promotion, conversion rates usually fall. Many buyers have already bought and the offer is gone, but budgets are still at peak and the last few days looked wonderful. Momentum does the rest. Remove the judgment call:

```text
On [date promotion ends + 1 day], budgets return to [baseline amount].
If the 3-day CPA is above tolerance before that date, step down the same day.
Budgets rise again only when the 7-day CPA is back inside the ordinary-week tolerance.
```

Write it, date it, and share it with anyone who can change a budget.

## How to Apply It

1. **Split the year into periods** that matter to your business: ordinary weeks, each promotion, the run-up to each, and the week after each.
2. **Pull prior-year CPA for each period** and calculate the period index.
3. **Recalculate break-even CPA** for any period with a discount or different product mix.
4. **Set this year's tolerance** for each period, capped at break-even.
5. **Set the peak budget and build the ramp** backwards from the promotion start date.
6. **Write the week-after rule** with a date and an amount.
7. **Put every date in your calendar,** including the freeze on structural edits.

## Worked Example

*Hypothetical business; numbers are illustrative.* Marlowe Puzzle Works sells wooden jigsaw puzzles online, mostly bought as gifts. Its target CPA in ordinary weeks is $22, against a break-even of $30. It plans a late-November promotion running from the 27th to the 30th, with 20 percent off.

**Tolerance.** Last year, ordinary-week CPA was $20. In the two weeks before the promotion it was $27, during the promotion $17, and the week after $31.

| Period | Index | Tolerance at $22 target | Break-even | Final tolerance |
| --- | --- | --- | --- | --- |
| Run-up | 1.35 | $29.70 | $30 | $29.70 |
| Promotion | 0.85 | $18.70 | $21 (discounted margin) | $18.70 |
| Week after | 1.55 | $34.10 | $30 | $30, with reduced budget |

The run-up row surprises the owner. Paying nearly $30 feels wrong, but last year those weeks cost the same and fed the promotion.

**Ramp.** The baseline is $300 a day and the peak is $600. The account has handled steps of about 20 percent without relearning. Four steps take the budget to roughly $620, so the owner uses four steps and trims the last to $600. At three days per step, with the final step due by the 23rd, the first step happens on the 14th. No structural edits from the 23rd to the 30th.

**Week after.** The note reads: on December 1, budgets return to $300. If the 3-day CPA exceeds $18.70 during the promotion, step down that day. Budgets rise again only when the 7-day CPA is back at $22 or under.

On December 1 the previous four days look excellent and the owner is tempted to hold $600. The note says $300. She follows it.

## Common Mistakes

- **Judging a crowded week by an ordinary-week target.** Use the period tolerance, or you will cut spend exactly when buyers are warming up.
- **Doubling the budget on the first day of the promotion.** Finish the ramp at least four days before.
- **Forgetting that a discount lowers break-even.** Recalculate it for the promotional offer.
- **Using another company's seasonal numbers.** Build the index from your own account, even if the first year is only observation.
- **Deciding the post-promotion budget during the promotion.** Write it before, with a date.

## Action Step

Pick your next promotion. Write its start and end dates, the peak daily budget, and your usual safe step size. Work backwards to find the date of the first budget step, then write the one-sentence week-after rule with a date and a dollar amount. Put all the dates in your calendar.

## Quiz

### Q1. Your promotion starts on the 20th. Your current budget is $200 a day, the peak is $400, and your account tolerates steps of about 20 percent every three days. When should the ramp begin?
- [ ] On the 20th, so the higher spend coincides with the offer
- [ ] On the 18th, in a single step to $400
- [ ] After the first day of the promotion, once you see demand
- [x] Around the 7th, so four steps finish by about the 16th

**Why:** Four steps of roughly 20 percent are needed, at three days each, and the last must land at least four days before the start so delivery is stable at the peak.

### Q2. Last year, CPA in the two weeks before your biggest promotion was 30 percent above ordinary weeks. This year those weeks are running 25 percent above your ordinary target and below break-even. What should you do?
- [x] Hold the plan, because the cost is inside the tolerance for that period
- [ ] Cut budgets until CPA returns to the ordinary target
- [ ] Pause everything until the promotion begins
- [ ] Replace all the ads, since they have clearly fatigued

**Why:** A period index of 1.3 means a 25 percent premium is expected and acceptable. Cutting now would undo the ramp just before demand peaks.

### Q3. The promotion ended yesterday with the best four days of the year. Your pre-written rule says budgets return to baseline today. What is the right action?
- [ ] Keep peak budgets for another week to ride the momentum
- [ ] Raise budgets further, since the ads are clearly working
- [x] Return to baseline as written; raise again only when 7-day CPA allows
- [ ] Turn off all campaigns for a week

**Why:** The strong days came from the offer and from buyers who have now bought. Conversion rates usually fall afterwards, which is exactly why the decision was made in advance.
