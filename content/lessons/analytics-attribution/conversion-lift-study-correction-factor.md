---
id: "analytics-attribution/conversion-lift-study-correction-factor"
title: "Read a Conversion Lift Study: Turn One Experiment Into an Everyday Correction Factor"
track: "analytics-attribution"
module: 7
order: 4
level: "advanced"
summary: "Read a platform lift study by its interval, convert it into an incrementality factor with a range, and know when that factor has gone stale."
objectives:
  - "Interpret a lift study by its interval and compare both ends with your allowable cost"
  - "Compute an incrementality factor and apply it as a range to routine platform reporting"
  - "Recognize the changes that make an old factor stale and trigger a new test"
builds_on:
  - "Garrett Johnson, Randall Lewis and Elmar Nubbemeyer — Ghost Ads: valid control groups for online ad experiments"
tags: ["conversion-lift", "incrementality-factor", "ad-platforms", "experiment-reading", "paid-social"]
updated: "2026-12"
---

## The Core Idea

A lift study gives you a few weeks of truth about an ad platform; you then go back to months of ordinary reporting. The value of the study is not the headline number. It is the ratio between what the experiment found and what the platform claimed during the same weeks, because that ratio lets you translate everyday platform numbers until you can test again.

## The Baseline

A lift study randomly splits a campaign's audience. One group is eligible to see your ads; the other is held back. The hard part is the comparison. Not everyone eligible is actually shown an ad, and the people who are shown one differ from those who are not, so comparing exposed users with the whole control group is unfair.

Garrett Johnson, Randall Lewis and Elmar Nubbemeyer addressed this in their Ghost Ads work. Their idea: in the control group, record the moments when your ad would have won the auction and been shown, without showing it. Those logged "ghost" impressions identify the control users who are the true counterparts of the exposed users. The comparison becomes like-for-like without paying for placebo ads. Conversion lift tools offered by large ad platforms are built on randomized holdouts of this general kind, though each platform's implementation differs and changes over time.

## The Upgrade

The method tells you how a trustworthy study is built. It does not tell you how to read the result or what to do the day after it ends.

### 1. Read the interval, not the point

A study reports an estimate of incremental conversions and an interval around it. Treat the interval as the finding. Compute cost per incremental conversion at the low end, the estimate and the high end, and compare all three with your allowable CAC.

| Where allowable CAC falls | Decision |
| --- | --- |
| Cost is below it even at the pessimistic end | Scale in steps |
| Cost is below it at the estimate, above it at the pessimistic end | Hold spend; do not scale until a larger test narrows the range |
| Cost is above it even at the optimistic end | Cut or restructure |
| Interval includes zero lift | The test could not tell; treat it as unanswered, not as proof of no effect |

### 2. Compute the incrementality factor

```text
Incrementality factor =
    incremental conversions from the study
    / platform-attributed conversions
      (same campaigns, same dates, same attribution setting)
```

Calculate it three times: low end, estimate, high end. A factor below 1 means the platform claims sales that would have occurred anyway. A factor above 1 is possible when tracking loss makes the platform under-count.

### 3. Apply it as a range

Between tests, multiply routine platform-reported conversions by the low and high factors and report the adjusted range. Never apply the single middle number as if it were exact.

### 4. Know when it is stale

The factor describes one mix of spend, audience and creative. Re-test when any trigger fires:

- [ ] Spend on the tested campaigns has moved by more than about a third in either direction
- [ ] Audience mix has shifted, especially the share going to past visitors or customers
- [ ] The attribution setting used in reporting has changed
- [ ] The creative approach or the offer is substantially different
- [ ] You are in a peak season or major promotion the test did not cover
- [ ] The factor is more than about a year old

These thresholds are working rules; set your own and write them beside the factor.

## How to Apply It

1. **Before the study, record your reporting attribution setting** and do not change it during the test.
2. **Fix the duration and the decision table** in writing before launch.
3. **When results arrive, copy down the estimate and both ends of the interval**, along with the confidence level the platform used.
4. **Pull platform-attributed conversions** for the identical campaigns and dates.
5. **Compute three factors and three costs per incremental conversion.**
6. **Add two columns to your weekly report**: adjusted conversions (low to high) and adjusted cost per conversion (low to high).
7. **Write the staleness triggers next to the factor** with the date it was measured.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lumen and Lark sells prescription glasses online and spends most of its budget on paid social. Its allowable CAC is $110.

A four-week lift study on its prospecting and retargeting campaigns, with $42,000 of spend, returns:

- Incremental purchases: 420, with an interval from 260 to 580
- Platform-attributed purchases over the same dates: 700

| | Low end | Estimate | High end |
| --- | --- | --- | --- |
| Incremental purchases | 260 | 420 | 580 |
| Incrementality factor | 0.37 | 0.60 | 0.83 |
| Cost per incremental purchase | $162 | $100 | $72 |

The platform's own cost per purchase was $60. The estimate ($100) clears the $110 ceiling; the pessimistic end ($162) does not. By the decision table, Lumen and Lark holds spend and does not scale.

**Everyday use.** The following week the platform reports 180 purchases on $10,500. The report now reads: adjusted purchases 67 to 149 (factor 0.37 to 0.83, measured in the autumn study), adjusted cost per purchase $70 to $157.

**Staleness.** Two months later the team wants to move retargeting from a fifth of the budget to half. That trips the audience-mix trigger: retargeting reaches people already near buying, so the factor would likely fall. They schedule a new study before making the shift.

## Common Mistakes

- **Quoting only the headline lift.** A wide interval and a narrow one can share the same midpoint. Carry both ends into every calculation.
- **Mismatched denominators.** Dividing study results by attributed conversions from different dates or a different attribution setting produces a meaningless factor. Match all three.
- **Applying one campaign's factor to the whole account.** Prospecting and retargeting usually differ. Use the factor only for what was tested.
- **Reading no significant lift as no effect.** It often means the test was too small. Check what size of effect it could have detected.
- **Keeping the factor forever.** Date it and list its triggers, or it will outlive the conditions that produced it.

## Action Step

Find the most recent lift study for any platform you use; if you have none, draft the table for your first one. Fill in a three-column table (low, estimate, high) with incremental conversions, incrementality factor and cost per incremental conversion, and write your allowable CAC underneath. Mark which row of the decision table you land in.

## Quiz

### Q1. A lift study estimates 300 incremental conversions with an interval of 40 to 560. Cost per incremental conversion at the estimate is under your allowable CAC. What should you do?
- [ ] Scale spend, since the estimate passes
- [x] Hold spend and plan a larger or longer study, because the pessimistic end is far above your ceiling
- [ ] Cut the campaign, since the interval is wide
- [ ] Average the two ends and use that as the new estimate

**Why:** The interval is the finding. At 40 incremental conversions the cost is many times the estimate, so the study supports continuing but not scaling.

### Q2. Your factor of 0.5 to 0.7 was measured on a 7-day click setting. Reporting has since been switched to include 1-day view conversions. What follows?
- [ ] The factor still applies because the ads did not change
- [ ] The factor should be raised, since more conversions are now counted
- [ ] The factor only needs updating if spend also changed
- [x] The factor no longer matches the denominator; recompute it against the new setting or re-test

**Why:** The factor is a ratio to platform-attributed conversions under one specific setting. Counting more attributed conversions changes the denominator, so the old ratio would overstate incremental sales.

### Q3. The platform reports 400 conversions this week. Your factor range is 0.4 to 0.9. How should the weekly report state incremental conversions?
- [x] 160 to 360, with the date and scope of the study that produced the factor
- [ ] 260, the midpoint
- [ ] 400, with a footnote that some may not be incremental
- [ ] 360, since the high end reflects recent improvements

**Why:** Applying both ends keeps the uncertainty visible, and noting the study's date and scope tells readers when the factor may be stale.
