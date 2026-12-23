---
id: "b2b-marketing/pipeline-coverage-your-own-ratio"
title: "Pipeline Coverage: Replace the 3x Rule of Thumb With Your Own Number"
track: "b2b-marketing"
module: 7
order: 2
level: "intermediate"
summary: "Work out the coverage multiple your own win rates demand for each segment, discount stale pipeline, and see next quarter's shortfall while there is still time to act."
objectives:
  - "Derive a required coverage ratio from win rate at the stage where pipeline is counted, by segment and source"
  - "Discount aged opportunities so stale pipeline stops hiding a shortfall"
  - "Separate the coverage needed at the start of a period from pipeline that must be created and closed inside it"
builds_on:
  - "Established practice: the pipeline coverage ratio, commonly quoted as about three times the revenue target"
tags: ["pipeline-coverage", "win-rate", "forecasting", "pipeline-metrics", "sales-alignment"]
updated: "2026-12"
---

## The Core Idea

Three times coverage is the right number only for a team that wins exactly one third of the pipeline it counts. Your required multiple is a property of your own win rate, and it differs by segment. Calculate it, correct it for stale deals and for timing, and coverage becomes an early warning you can act on instead of a comfort blanket.

## The Baseline

**Pipeline coverage** is open pipeline value divided by the revenue target for a period. If the target is $1 million and open opportunities total $3 million, coverage is 3x. Revenue teams use it as a forward-looking health check: since not every deal closes, you need more pipeline than target, and a multiple of about three is the figure most often passed around.

The practice is sound. A quarter that starts short of pipeline is hard to rescue, and coverage is one of the few numbers that says so in advance. The weakness is the borrowed multiple. A team that wins half its qualified deals is over-investing at 3x. A team that wins one in five is heading for a miss and feeling safe.

## The Upgrade

### 1. Derive the multiple

```text
Required coverage = 1 / win rate
```

The win rate must be measured **from the stage where you count pipeline**, on **value**, using deals that have fully resolved, with no-decision outcomes counted as losses. If pipeline is counted from the proposal stage and 40 percent of proposal value is eventually won, you need 2.5x. Count from an earlier stage and the win rate is lower, so the multiple is higher. A coverage figure is meaningless without the stage it is counted from.

Work it out separately for each segment, and for sources with clearly different win rates, such as referrals versus cold outbound. One blended ratio lets a strong segment hide a weak one.

### 2. Discount aged pipeline

Deals that have been open far longer than a normal cycle tend to win less often, yet they sit in the total at full value. Set an age line, for example twice the median cycle for won deals in that segment, and measure the historical win rate of deals that crossed it.

```text
Effective pipeline = fresh pipeline + aged pipeline x (aged win rate / normal win rate)
```

If you cannot measure the aged win rate yet, report aged pipeline on a separate line and leave it out of coverage until you can.

### 3. Split starting coverage from in-period creation

Where the cycle is shorter than the period, some revenue comes from opportunities that do not exist on day one. Measure the **in-period share**: the portion of a typical quarter's revenue that came from opportunities created in that same quarter.

```text
Starting pipeline needed = target x (1 - in-period share) / win rate
Pipeline to create in period = target x in-period share / win rate
```

The second number has a deadline: it must be created early enough in the period to close inside it. Where the cycle is as long as the period, the in-period share is close to zero and starting coverage is the whole story.

### The verdict rule

Divide effective pipeline by starting pipeline needed. At 1.0 or above the segment is covered. Below 1.0, the gap is stated in dollars of pipeline, by segment, with weeks left to respond.

## How to Apply It

1. **Fix the counting stage.** Agree with sales which stage a deal must reach to count as pipeline.
2. **Measure win rate by value per segment** from that stage, over at least the last four quarters of resolved deals.
3. **Calculate required coverage** for each segment as one divided by that win rate.
4. **Set the age line and the aged win rate**, then calculate effective pipeline.
5. **Measure the in-period share** and split the target into starting and in-period parts.
6. **Publish a one-row-per-segment table** at the start of the period: target, required start, effective pipeline, gap, pipeline to create and by when.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loomgate Workwear supplies branded uniforms to hotel groups and to independent gyms. Next quarter's new-business target is $1.2 million. Open pipeline, counted from the quote stage, is $3.7 million: 3.1x. Nobody is worried.

| | Hotel groups | Independent gyms |
| --- | --- | --- |
| Target | $800,000 | $400,000 |
| Win rate from quote stage | 40% | 20% |
| Required coverage | 2.5x | 5x |
| Open pipeline | $2,400,000 | $1,300,000 |
| Of which aged | $600,000 | $300,000 |
| Aged win rate | 10% | 5% |

**Hotel groups.** Aged deals count at a quarter of their value (10 divided by 40). Effective pipeline is $1,800,000 plus $150,000, or $1,950,000. The cycle is about 90 days, so the in-period share is near zero and the starting need is $800,000 divided by 0.4, or $2,000,000. Ratio: 0.98. Roughly covered, with nothing to spare.

**Independent gyms.** Aged deals again count at a quarter (5 divided by 20). Effective pipeline is $1,000,000 plus $75,000, or $1,075,000. The cycle is about 45 days and 30 percent of a typical quarter's revenue comes from in-quarter opportunities. Starting need: $400,000 times 0.7, divided by 0.2, equals $1,400,000. Ratio: 0.77, a gap of $325,000. On top of that, $600,000 of new pipeline must be created in roughly the first six weeks to close in time.

The 3.1x headline hid a segment at three quarters of what it needs. Marketing moves its gym fabric-sample program forward by a month, and sales reviews the $900,000 of aged deals to close or remove them.

## Common Mistakes

- **Quoting coverage without the stage.** Always state where pipeline is counted from; the multiple changes with it.
- **Using win rate by deal count.** If large deals win less often than small ones, a count-based rate overstates coverage. Use value.
- **Leaving no-decision deals out of the win rate.** A deal that quietly dies was not won. Count it as a loss.
- **Raising coverage by loosening the stage definition.** Extra pipeline of lower quality lowers the win rate and raises the multiple you need. Nothing is gained.
- **Checking only on day one.** Re-run the table mid-period for segments with in-period creation, against the creation deadline.

## Action Step

Pull every opportunity that reached your counting stage and resolved in the last four quarters for one segment. Calculate value won divided by total value resolved, take one divided by that figure, and write the result next to the multiple your team currently uses. Note the difference in dollars of pipeline for next quarter's target.

## Quiz

### Q1. Your enterprise segment wins 25 percent of pipeline value counted from the discovery stage. Next quarter's target is $500,000 and the cycle is longer than the quarter. How much effective pipeline do you need on day one?
- [ ] $1,250,000
- [ ] $1,500,000
- [ ] $1,750,000
- [x] $2,000,000

**Why:** Required coverage is one divided by 0.25, or 4x, and with almost no in-period creation the full target must be covered at the start.

### Q2. A segment shows 4x coverage against a required 3.3x, but half of its pipeline has been open for more than twice the normal cycle. What is the right move?
- [ ] Report the segment as safely covered
- [x] Recalculate with aged deals weighted by their own historical win rate before judging
- [ ] Remove all aged deals from the system immediately
- [ ] Raise the revenue target for the segment, since reported coverage is comfortably above requirement

**Why:** Aged deals usually win less often than fresh ones, so counting them at full value can overstate coverage; weighting them by their own measured rate shows the true position.

### Q3. Marketing proposes counting pipeline from an earlier stage so that coverage rises from 2.8x to 4.5x. Why does this not reduce the risk to the quarter?
- [x] Win rate from the earlier stage is lower, so the required multiple rises too
- [ ] Earlier-stage deals are always larger than later-stage deals
- [ ] Coverage ratios may only be calculated from the proposal stage
- [ ] It does reduce the risk, because more pipeline is now visible to both teams earlier in the quarter

**Why:** Required coverage is tied to win rate at the counting stage. Moving the stage earlier changes both numbers and leaves the expected revenue the same.
