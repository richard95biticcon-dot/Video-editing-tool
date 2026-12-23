---
id: "analytics-attribution/geo-experiments-matched-markets"
title: "Geo Experiments: Test a Whole Channel by Switching Regions On and Off"
track: "analytics-attribution"
module: 7
order: 3
level: "advanced"
summary: "Choose matched regions with a simple score, confirm they track each other, and read a channel test with a difference-in-differences calculation."
objectives:
  - "Score candidate regions and build test and control groups whose past sales move together"
  - "Run a pre-test check and read the result with a difference-in-differences calculation"
  - "Use scheduled on-off periods as a fallback and state the weaknesses of that design"
builds_on:
  - "Jon Vaver and Jim Koehler — Measuring Ad Effectiveness Using Geo Experiments (Google, 2011): regions as treatment and control units"
tags: ["geo-experiment", "matched-markets", "incrementality", "difference-in-differences", "channel-testing"]
updated: "2026-12"
---

## The Core Idea

Some channels cannot be withheld from individual people: radio, streaming audio, outdoor, television, and any ad platform where you cannot control who is exposed. You can still withhold them from places. Run the channel in some regions, keep it dark in comparable ones, and the dark regions show you what would have happened without it.

## The Baseline

In their 2011 Google paper, Jon Vaver and Jim Koehler set out the geo experiment as a way to measure advertising's causal effect. A market is divided into non-overlapping geographic areas that ads can be targeted to. Areas are assigned at random to a treatment group, where ad spend is changed, or a control group, where it is left alone. Sales in both groups are recorded before and during the test, and the control group's behavior is used to estimate what the treatment areas would have sold without the change. The gap between that estimate and actual sales is the incremental effect.

The approach needs no user-level tracking, which is why it has aged well as cookies and device identifiers have become less reliable.

## The Upgrade

The original design assumes many regions and a statistician. Here is a version for a business with a handful of markets and a spreadsheet.

### 1. Score candidate markets

Pull 26 to 52 weeks of weekly sales for each region. For every candidate pairing, record two things.

| Criterion | How to measure | Score 2 | Score 1 | Score 0 |
| --- | --- | --- | --- | --- |
| Movement together | Correlation of weekly sales (the CORREL function) | 0.85 or higher | 0.70 to 0.84 | Below 0.70 |
| Similar size | Smaller region's sales as a share of the larger | 60% or more | 35% to 59% | Under 35% |
| Isolation | Do residents or media spill across the border? | Not adjacent | Adjacent, little overlap | Shared media market |

Use only pairings scoring 5 or 6. The thresholds are working cut-offs, not laws; tighten them if you have many regions to choose from. Then decide which side gets the ads by coin flip, so your own hunches about good markets cannot tilt the result.

### 2. Pre-test check

Before spending anything, divide the test group's weekly sales by the control group's for the last eight weeks. Record the average ratio and its range. A ratio that wanders by 5% week to week cannot reveal a 4% lift. If the ratio is unstable, re-pick the markets.

### 3. Difference-in-differences readout

```text
Baseline ratio      = test sales before / control sales before
Expected test sales = control sales during x baseline ratio
Incremental sales   = actual test sales during - expected test sales
Cost per incremental sale = test spend / incremental sales
```

The control group absorbs seasonality, weather and promotions that hit both groups, which a plain before-and-after comparison cannot do.

### 4. The fallback: scheduled on-off periods

If you sell in one region only, alternate the channel on and off on a calendar fixed in advance, for at least three or four cycles, and compare average sales in on-periods with off-periods. Be plain about what this design cannot do:

- There is no concurrent control, so anything else that differs between periods contaminates the result.
- Advertising effects linger, so off-periods still benefit from earlier on-periods and the lift is understated.
- A few cycles give a rough answer at best. Label it weaker evidence than a geo test.

## How to Apply It

1. **List the regions you can target separately** and can also separate in your sales data.
2. **Export weekly sales per region** for the past six to twelve months.
3. **Score pairings** with the table and assemble test and control groups from the best ones.
4. **Run the pre-test check** on the last eight weeks and note the ratio's range.
5. **Write down the test length, the spend and the result that would change your budget** before launch.
6. **Freeze everything else.** Run the same promotions, prices and other channels in both groups.
7. **Compute the readout**, then compare cost per incremental customer with your allowable CAC.

## Worked Example

*Hypothetical business; numbers are illustrative.* Larkspur Pest Control operates in ten metro areas and wants to know whether streaming audio ads produce booked inspections. Listeners cannot be tracked to bookings, so attribution reports show almost nothing.

**Matching.** Three pairings score 5 or 6. A coin flip per pairing puts one metro in the test group and the other in control.

**Pre-test.** Over the prior eight weeks the test metros booked 960 inspections and the control metros 800, a baseline ratio of 1.20. Week by week the ratio stayed between 1.14 and 1.26.

**Test.** Audio ads run in the test metros for six weeks at a total of $27,000. Nothing else changes.

| | Control | Test |
| --- | --- | --- |
| Bookings before (8 weeks) | 800 | 960 |
| Bookings during (6 weeks) | 630 | 846 |

Control bookings rose from 100 to 105 a week, a seasonal lift a before-and-after reading would have credited to the ads.

- Expected test bookings: 630 × 1.20 = 756
- Incremental bookings: 846 − 756 = 90, about a 12% lift, well outside the roughly 5% weekly wobble seen in the pre-test
- Cost per incremental booking: $27,000 / 90 = $300

About 60% of inspections become customers, so cost per incremental customer is $500. Larkspur's allowable CAC is $420. The honest conclusion: audio ads do cause bookings, but not cheaply enough at this spend level. Larkspur retests at a lower weekly budget, where the next dollar may work harder.

## Common Mistakes

- **Hand-picking the strongest markets for the ads.** Good markets flatter the channel. Match first, then let a coin decide.
- **Skipping the pre-test check.** Without it you do not know how much the groups differ when nothing is happening.
- **Reading the test group alone.** Sales rose 8% during the test means nothing until the control group's change is subtracted.
- **Launching a promotion in one group mid-test.** Any difference between groups besides the channel becomes part of your result. Freeze or mirror everything.
- **Presenting an on-off schedule as a controlled experiment.** Report it with its weaknesses attached.

## Action Step

Export weekly sales by region for the last 26 weeks into a spreadsheet. Use the correlation function on every pairing of your four largest regions and write the six correlations in a small grid. Circle any pairing at 0.85 or above: that is your first candidate matched pair.

## Quiz

### Q1. During a geo test, sales in test regions rise 10% over the pre-period while control regions rise 7%. The pre-test ratio was stable. What is the best reading?
- [ ] The channel lifted sales by 10%
- [ ] The channel had no effect because both groups rose
- [ ] The channel lifted sales by 17%
- [x] The channel lifted sales by roughly 3%, the part of the rise the control group did not share

**Why:** The control group shows what would have happened anyway. Only the test group's rise beyond that counts as the channel's effect.

### Q2. Two candidate regions have a weekly sales correlation of 0.91 and similar size, but they share local radio stations and many commuters cross between them. What should you do?
- [x] Avoid pairing them as test and control, because exposure will spill into the control region
- [ ] Use them, because correlation is the criterion that matters most
- [ ] Use them, but double the test length
- [ ] Put both in the test group to increase the lift

**Why:** If control residents hear the ads, the control no longer represents the no-ad world and the measured lift shrinks. Both could sit together in the same group, but that decision should come from matching, not from wanting a bigger effect.

### Q3. A single-city business alternates a channel on and off weekly for eight weeks and sees higher sales in on-weeks. Which caveat most needs stating?
- [ ] The result is as strong as a matched-market test
- [ ] On-off designs always overstate the channel's effect
- [x] There was no concurrent control and ad effects carry into off-weeks, so the estimate is rough and probably understated
- [ ] Eight weeks is too long for an on-off test

**Why:** Without a simultaneous comparison group, other differences between weeks leak in, and lingering ad effects blur the contrast between on and off periods.
