---
id: "paid-social/prove-ads-cause-sales"
title: "Prove Your Ads Cause Sales: Lift Studies, Geo Holdouts and Switch-Off Tests"
track: "paid-social"
module: 7
order: 3
level: "advanced"
summary: "Pick the incrementality test your budget can support, turn its result into a correction factor with an honest range, and apply it to reported CPA."
objectives:
  - "Choose between a platform lift study, a matched-region holdout and a planned switch-off test based on the conditions each needs"
  - "Calculate an incrementality factor and a low-to-high range from test results"
  - "Apply the factor to platform-reported CPA and decide when to re-test"
builds_on:
  - "Brett Gordon, Florian Zettelmeyer, Neha Bhargava and Dan Chapsky — A Comparison of Approaches to Advertising Measurement: observational methods often failed to match randomized experiments"
tags: ["incrementality", "lift-study", "geo-holdout", "experiments", "measurement"]
updated: "2026-12"
---

## The Core Idea

Attribution tells you which sales happened after an ad. It cannot tell you which sales happened because of one. The only way to find out is to withhold advertising from some people or places and compare. Even a rough experiment beats a precise-looking attribution report, as long as you are honest about how rough it is.

## The Baseline

Brett Gordon, Florian Zettelmeyer, Neha Bhargava and Dan Chapsky studied a set of large advertising campaigns at Facebook that had been run as randomized experiments, with some users deliberately not shown the ads. They then tried to recover the same answers from the same data using the observational methods analysts normally rely on, comparing exposed with unexposed people and adjusting statistically for their differences.

The observational estimates frequently missed the experimental result, sometimes by a wide margin. They generally overstated what the ads had achieved, though in some cases they understated it. The reason is selection: delivery systems show ads to people who are already more likely to buy, so the exposed and unexposed groups differ in ways the available data does not fully capture.

The lesson practitioners drew is that causal claims about advertising need an experiment. The research used very large campaigns, however, and offers little guidance to an advertiser spending a few thousand a month.

## The Upgrade

There are three workable designs. Take the highest one on this menu whose conditions you can meet.

| Design | How it works | Minimum conditions to be readable | Main weakness |
| --- | --- | --- | --- |
| Platform lift study | The platform randomly withholds ads from a control group and compares conversions | The feature is offered to your account; enough conversions that the platform returns a result rather than "inconclusive" | Measures one platform only, using that platform's own tracking |
| Matched-region holdout | You switch ads off in some regions and keep them on in similar ones | Sales data by region from your own records; several regions whose sales moved together in the past; a run at least as long as your purchase cycle | Regions are never perfectly alike |
| Planned switch-off | You pause the channel everywhere for a fixed period and compare sales with the expected level | A stable sales baseline; no promotion, launch or seasonal swing during or around the pause | No control group, so anything else that changes is mixed in |

### From result to correction factor

```
Incrementality factor = incremental conversions found by the test
                        / conversions the platform reported for the same scope and period

Adjusted CPA = reported CPA / factor
```

### Carry the uncertainty with you

A small test gives a range, not a point. Estimate it from how much your comparison wandered before the test began: compute the result once with the most favorable pre-test relationship and once with the least favorable. Then apply this rule:

- If adjusted CPA is under your break-even at **both** ends of the range, scale.
- If it is over at **both** ends, cut.
- If the range straddles break-even, hold spend and run a longer or larger test. Do not pick the end you prefer.

Re-test when the channel mix, spend level or offer changes materially, and otherwise on a fixed schedule such as twice a year. A factor describes the conditions under which it was measured.

## How to Apply It

1. **Pick the design** from the table by checking its minimum conditions honestly.
2. **Write the plan before starting:** scope, dates, the comparison you will make, your break-even CPA, and what you will do for each of the three outcomes above.
3. **Check the pre-period.** For a region test, confirm that test and control regions kept a steady sales ratio for at least eight weeks. Record the highest and lowest weekly ratio.
4. **Run it untouched.** No promotions, no budget changes in control regions, no early peeking that leads to stopping.
5. **Calculate incremental conversions**, the factor, and the low and high versions.
6. **Apply the factor** to reported CPA in your channel reporting, labelled with the test date and range.
7. **Set the re-test date** in the calendar now.

## Worked Example

*Hypothetical business; numbers are illustrative.* Foldline collects, washes and returns laundry in eight metro areas. Break-even CPA is $55 and the platform reports $30. A lift study is not available to the account, so the founder runs a matched-region holdout: ads off in two metros for four weeks.

**Pre-period.** Over the prior eight weeks, the six ads-on metros averaged 1,200 orders a week and the two holdout metros 400, a ratio of 3.0. Week to week it ranged from 2.8 to 3.2.

**Test.** The six metros record 4,800 orders. The two holdout metros record 1,400.

**Expected holdout orders if ads had run:** 4,800 / 3.0 = 1,600. Incremental orders lost: 1,600 - 1,400 = 200.

**Platform's claim.** In the four weeks before the pause, the platform reported 320 conversions for those two metros at similar spend.

**Factor:** 200 / 320 = about 0.63. Adjusted CPA: $30 / 0.63 = about $48.

**Range.** With the ratio at 3.2, expected orders are 1,500 and incremental orders 100, a factor of 0.31 and an adjusted CPA of $96. With the ratio at 2.8, expected orders are 1,714 and incremental orders 314, a factor of 0.98 and an adjusted CPA near $31.

The central estimate is under break-even, but the range straddles it. Following the pre-written rule, the founder holds spend instead of scaling, uses 0.6 as a provisional factor, and plans a second test with three holdout metros over six weeks to narrow the range.

## Common Mistakes

- **Running a switch-off during a sale or holiday.** The baseline is unusable. Choose the dullest stretch of the calendar.
- **Choosing holdout regions by convenience.** Pick regions whose past sales tracked the others closely, and check before starting.
- **Reporting only the central estimate.** State the range every time the factor is used.
- **Treating one factor as permanent or universal.** A factor for prospecting does not transfer to retargeting, and last year's does not describe this year's account.
- **Ending the test early because sales dipped.** A dip in the holdout is the measurement. Stopping there throws away what you paid for.

## Action Step

Write a half-page test plan. Using the menu, name the design you can support and tick off its minimum conditions. Then fill in: scope, start and end dates, the comparison, your break-even CPA, and one sentence each for what you will do if the range is under, over or straddling break-even.

## Quiz

### Q1. You sell in a single city, have no access to a platform lift study, and your sales are steady outside two annual promotions. Which design fits?
- [ ] A region holdout between two neighborhoods, with no sales history by neighborhood to match them on
- [ ] Comparing customers who saw ads with customers who did not
- [ ] No test is possible, so rely on platform attribution
- [x] A planned switch-off in a quiet period away from both promotions, compared with the expected baseline

**Why:** Without randomization or comparable regions, the switch-off is the remaining option, and it is only readable when the baseline is stable and nothing else changes.

### Q2. A holdout test finds 150 incremental orders where the platform reported 250, and reported CPA is $36. What is adjusted CPA?
- [ ] About $22
- [x] $60
- [ ] $36, because the test confirms the platform
- [ ] $90

**Why:** The factor is 150 / 250 = 0.6, and $36 / 0.6 = $60. Dividing by the factor raises the cost because only part of the reported conversions were caused by the ads.

### Q3. Your test gives an adjusted CPA range of $40 to $85 against a break-even of $60. What should you do?
- [x] Hold spend and run a longer or larger test, because the range straddles break-even
- [ ] Scale, because the best case is well under break-even
- [ ] Cut the channel, because the worst case is over break-even
- [ ] Use the midpoint and treat it as settled

**Why:** When the range includes both profitable and unprofitable outcomes, the test has not answered the question. The disciplined move is to avoid a large commitment and reduce the uncertainty.
