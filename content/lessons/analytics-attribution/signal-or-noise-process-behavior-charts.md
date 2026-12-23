---
id: "analytics-attribution/signal-or-noise-process-behavior-charts"
title: "Signal or Noise? Use Process Behavior Charts Before Reacting to a Bad Week"
track: "analytics-attribution"
module: 6
order: 3
level: "intermediate"
summary: "Build an XmR chart for a weekly marketing metric in a spreadsheet and use two detection rules to decide which weeks deserve an investigation."
objectives:
  - "Calculate natural process limits for a weekly metric from its average moving range"
  - "Apply two detection rules to separate signals from routine variation"
  - "Adopt a reporting rule under which only signals earn a comment or an investigation"
builds_on:
  - "Donald Wheeler — Understanding Variation: process behavior (XmR) charts"
  - "Walter Shewhart — control charts for separating routine from exceptional variation"
tags: ["process-behavior-charts", "variation", "xmr-chart", "reporting", "weekly-metrics"]
updated: "2026-12"
---

## The Core Idea

Every weekly number moves, even when nothing about your marketing has changed. If you explain every dip and celebrate every bump, most of your explanations will be stories about randomness, and some of your "fixes" will break things that were working. A process behavior chart tells you how much a metric normally moves on its own, so you can save your attention for the weeks that fall outside that range.

## The Baseline

Walter Shewhart developed control charts in the 1920s for manufacturing. In *Understanding Variation*, Donald Wheeler brings the simplest version, the XmR chart (individual values and moving ranges), to ordinary business figures.

Wheeler's argument runs like this. Comparing a number with last week, last year or a target tells you nothing about whether the difference is meaningful, because you have no measure of routine variation. A process behavior chart supplies one. It plots the values over time with a central line at their average and two **natural process limits** computed from the data's own period-to-period movement. Values inside the limits are routine variation, the voice of a stable process. Values outside are signals that something has changed and is worth finding.

He also describes two opposite mistakes: treating noise as a signal (chasing explanations that do not exist) and treating a signal as noise (missing a real change). The limits are placed to keep both rare.

## The Upgrade

Wheeler's book teaches the thinking. Here is the recipe for three marketing metrics it suits well, weekly CAC, weekly conversion rate and weekly lead volume, plus a rule for what your report does with the result.

### The spreadsheet recipe

Put at least 12 recent weeks in column B, starting at B2, from a period when you made no major change. More weeks give steadier limits.

```text
C3  (moving range)     =ABS(B3-B2)        fill down to the last week
E1  (average, X-bar)   =AVERAGE(B2:B13)
E2  (average mR)       =AVERAGE(C3:C13)
E3  (upper limit)      =E1+2.66*E2
E4  (lower limit)      =MAX(0,E1-2.66*E2)
```

The constant 2.66 is the standard scaling factor for XmR charts. Do not swap in the spreadsheet's standard deviation function across all the data. A real shift inside your baseline would inflate it and widen the limits until nothing ever counts as a signal. The moving range is far less affected. The `MAX(0, ...)` is there because counts, costs and rates cannot go below zero.

### Two detection rules

1. **A point outside the limits.** One week above the upper or below the lower limit.
2. **A run of eight.** Eight consecutive weeks on the same side of the average, even if all are inside the limits. This catches a small sustained shift that no single week reveals.

### The reporting rule

- **No signal:** the report says "within normal variation" and nothing else. No explanation, no action item.
- **Signal:** one named person investigates and writes what changed, starting with tracking and data problems before marketing causes.
- **Confirmed lasting shift:** recalculate the limits from the weeks after the change. The old limits describe a process that no longer exists.
- **Limits too wide to live with:** if routine variation alone can produce a CAC you cannot afford, reacting to individual weeks will not help. The process itself has to change, through the offer, the targeting or the funnel.

## How to Apply It

1. **Pick one weekly metric** that gets discussed often and argued about.
2. **Choose a baseline** of 12 or more weeks without a known major change.
3. **Run the recipe** and plot the values with three horizontal lines: average, upper limit, lower limit.
4. **Check the baseline itself** against both rules. If a baseline week is a signal, find out why and consider leaving it out of the calculation.
5. **Freeze the limits.** Do not recalculate every week or they will drift to absorb real changes.
6. **Each week, add the new point** and apply the two rules before anyone comments.
7. **Write the reporting rule** at the top of your weekly report so the team knows silence means "routine".

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Solar installs commercial rooftop systems and tracks qualified leads per week. The last 12 weeks: 42, 38, 45, 40, 36, 44, 41, 39, 47, 37, 43, 40.

- Average: 492 / 12 = **41.0**
- Moving ranges: 4, 7, 5, 4, 8, 3, 2, 8, 10, 6, 3. Sum 60, average **5.45**
- Upper limit: 41.0 + 2.66 x 5.45 = **55.5**
- Lower limit: 41.0 - 2.66 x 5.45 = **26.5**

Week 13 brings 30 leads. The sales director calls it a 25 percent collapse and wants the agency replaced. On the chart, 30 sits inside the limits. The report says "within normal variation", and no one rewrites the campaigns. Week 14 comes in at 43.

Weeks 15 to 22 read 46, 44, 48, 45, 47, 43, 49, 46. None is above 55.5, but all eight are above 41. That is a rule 2 signal. The marketing lead investigates and finds a trade association began listing Northgate in its supplier directory in week 15. That is a real, lasting change, so she recalculates the limits from week 15 onward and adds a second directory to next quarter's plan.

A single week of 58 would have been a rule 1 signal and investigated the same day.

## Common Mistakes

- **Explaining every wiggle.** If a point is inside the limits and not part of a run, write nothing. An invented cause is worse than no cause.
- **Recalculating limits every week.** Limits that chase the data never flag anything. Change them only after a confirmed shift.
- **Charting rates built on tiny counts.** A conversion rate from 30 visits a week swings wildly for arithmetic reasons. Chart the count, or use longer periods.
- **Mixing strongly seasonal data.** If December is always triple, chart like with like, or chart the change against the same week a year earlier.
- **Reading the limits as targets.** They describe what the process does, not what you want. A target outside the limits needs a different process, not more pressure.

## Action Step

Export the last 12 to 20 weeks of one metric, CAC, conversion rate or leads. Paste them into a sheet, enter the five formulas, and draw the chart. Write one sentence under it: "Any week between ___ and ___ is routine; we investigate only outside that or after eight in a row on one side."

## Quiz

### Q1. Weekly CAC has an average of $80 with limits of $52 and $108. This week it is $101 and the founder asks what went wrong. What is the right response?
- [ ] Pause the highest-cost campaign today
- [ ] Recalculate the limits to include this week
- [ ] Report that CAC has broken its target and needs a new agency
- [x] Report it as within normal variation and check whether it is part of a run of eight above the average

**Why:** $101 is inside the natural process limits, so by itself it is routine. The only other check is rule 2, a sustained run on one side of the average.

### Q2. Conversion rate has been inside the limits every week, but the last eight weeks have all been slightly below the average. What does this mean?
- [ ] Nothing, because no point is outside the limits
- [x] It is a signal of a small sustained shift and deserves an investigation
- [ ] The limits were calculated incorrectly
- [ ] The metric should be removed from the report

**Why:** Eight in a row on one side of the central line is the second detection rule. It catches modest lasting changes that a single-point rule misses.

### Q3. Your limits for weekly leads are 12 and 70, and the business needs at least 35 a week to keep the sales team busy. What follows?
- [x] The current process cannot reliably deliver 35, so the process itself must change instead of reacting week by week
- [ ] Any week below 35 should be investigated as a signal
- [ ] Narrow the limits by using a smaller constant
- [ ] Stop charting until the numbers improve

**Why:** The limits describe what the existing process produces. Weeks below 35 are routine for it, so only a change to the process, not a reaction to individual weeks, can meet the requirement.
