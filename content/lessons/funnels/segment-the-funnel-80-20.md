---
id: "funnels/segment-the-funnel-80-20"
title: "Split the Funnel by Source and Segment Before You Trust an Average"
track: "funnels"
module: 7
order: 3
level: "advanced"
summary: "Read every funnel rate by traffic source and customer segment first, so a shifting traffic mix never fools you and the strong path inside a mediocre average becomes visible."
objectives:
  - "Explain how a blended conversion rate can fall while every segment inside it improves"
  - "Apply a minimum-volume rule before judging any segment's rate"
  - "Decide with a three-part test whether a segment deserves its own funnel path"
builds_on:
  - "Perry Marshall — 80/20 Sales and Marketing: results are distributed unevenly, and the same uneven pattern repeats inside each group"
tags: ["segmentation", "funnel-math", "eighty-twenty", "traffic-sources", "funnel-diagnosis"]
updated: "2026-12"
---

## The Core Idea

A blended conversion rate describes a visitor who does not exist. It is a weighted mix of very different groups, and it moves when the mix changes even if nobody's behaviour does. Read each stage by source and by segment before you read the total, and two things happen: false alarms disappear, and you find the path that is already working.

## The Baseline

In *80/20 Sales and Marketing*, Perry Marshall takes the Pareto principle — a small share of causes produces a large share of results — and pushes it further. His point is that the imbalance is not a one-off. Look inside the productive minority and you find the same lopsided pattern again: a minority of that minority produces most of *its* results. The pattern repeats at every level you examine.

The practical message is to stop treating customers, leads or traffic as an even mass. A few sources, a few segments and a few customers carry most of the outcome, and effort should follow them.

## The Upgrade

The principle tells you unevenness exists. It does not give you a procedure for a funnel report, and it can tempt you into chasing tiny "winning" segments that are only noise. Here is the procedure, with the guardrails.

### Rule 1: split first, total last

For every stage, build the table by segment before you look at the total row. Use two cuts:

- **Source:** where the visitor came from (search, paid social, email, referral, partner).
- **Segment:** who they are, using a trait you can record early (company size, role, product interest, new versus returning).

### Rule 2: check the mix before you explain a change

A blended rate is each segment's rate weighted by its share of volume. When the total moves, answer this first:

```
Did the rates change, or did the shares change?
```

If a low-converting source grows faster than the others, the total falls even when every source improves. That is a mix shift, and the correct response is often to do nothing to the page.

### Rule 3: the minimum-volume rule

Small segments produce wild rates by chance. As a working rule of thumb — a practical floor, not a statistical guarantee — do not judge a segment's rate at a step until it has:

- at least **30 conversions** at that step, and
- at least **two separate periods** of data.

Below the floor, label the row "too small to read" and merge it into "other". Widen the period before you draw any conclusion.

### Rule 4: the separate-path test

Building a dedicated landing page, sequence or sales process for a segment has a cost. Do it only when all three are true:

| Test | Threshold |
| --- | --- |
| **Wide** | The segment's rate at the same step is at least twice, or at most half, the rate of the rest |
| **Consistent** | The gap holds in at least three consecutive periods |
| **Worth it** | The segment clears the minimum-volume floor and is large enough to repay the build |

Two out of three means keep watching. A wide gap that appears once is a story, not a segment.

## How to Apply It

1. **Pick one stage** that matters, such as visitor to trial or lead to booked call, and two comparable periods.
2. **Export counts, not rates**, for entries and conversions by source. Rates computed from counts can be re-added; rates alone cannot.
3. **Build the split table** with one row per source, then the total row at the bottom.
4. **Apply the minimum-volume rule** and merge rows that fail it.
5. **Compare periods row by row**, then compare shares. Write one sentence: "rates changed" or "mix changed".
6. **Repeat the split inside your best source** using a customer segment. This is the repeating pattern at work.
7. **Run the separate-path test** on any row that stands out, and record the result with a date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rosterly sells staff-scheduling software to dental practices through a free trial. In March the founder sees the visitor-to-trial rate drop from 4.7% to 3.7% and asks the designer to rebuild the signup page.

The split table tells a different story:

| Source | February visitors | Feb trials | Feb rate | March visitors | March trials | March rate |
| --- | --- | --- | --- | --- | --- | --- |
| Search | 2,000 | 120 | 6.0% | 2,000 | 130 | 6.5% |
| Paid social | 1,000 | 20 | 2.0% | 4,000 | 90 | 2.25% |
| **Total** | 3,000 | 140 | 4.7% | 6,000 | 220 | 3.7% |

Both sources converted *better* in March. The total fell because paid social, the weaker source, went from a third of traffic to two thirds after a budget increase. The signup page is not broken. The redesign is cancelled.

One caution: paid social had only 20 trials in February, under the 30-conversion floor, so its improvement from 2.0% to 2.25% is not yet readable. The mix-shift finding does not depend on it.

Next, the founder splits search trials by practice size, using a field on the signup form, across the last three months. Practices with three or more chairs start 110 of the 370 trials and convert trial to paid at about 40%. Solo practices convert at about 12%. The gap is more than three times, held in all three months, and the segment has well over 30 paid conversions.

All three tests pass. Rosterly builds one separate path: a search landing page for multi-chair practices that leads to a guided setup call instead of a self-serve trial. Solo practices keep the existing flow. Paid social stays on the watch list until it clears the volume floor.

## Common Mistakes

- **Reacting to the total row.** Check the shares first. A mix shift needs a budget conversation, not a page rewrite.
- **Crowning a segment on a handful of conversions.** Four sales from ten leads is not a 40% segment. Apply the floor and wait.
- **Slicing until something looks good.** Cut by enough traits and one will shine by chance. Decide your two cuts before you open the data.
- **Averaging segment rates to get a total.** Add the counts and divide. An average of rates ignores volume.
- **Building a path for every difference.** Each extra path needs upkeep. Demand wide, consistent and worth it.

## Action Step

Export last month's and the previous month's entries and conversions for one funnel stage, by source. Build the split table with counts and rates, mark any row under 30 conversions as too small to read, and write one sentence stating whether the change in your total came from rates or from mix.

## Quiz

### Q1. Your blended lead-to-call rate fell from 20% to 16% this month. What do you check before changing anything?
- [ ] Whether competitors changed their pricing
- [x] Whether each source's own rate fell, or whether a lower-converting source became a larger share of leads
- [ ] Whether the booking page loads quickly
- [ ] Whether the average of the source rates also fell

**Why:** A blended rate is weighted by volume, so a mix shift can lower it while every source holds steady or improves. Rates versus shares is the first question.

### Q2. A partner referral segment shows 6 sales from 14 leads this month, far above your other sources. What is the right call?
- [ ] Build a dedicated funnel for partner referrals immediately
- [ ] Move most of the ad budget into partner referrals
- [ ] Ignore the segment permanently because it is small
- [x] Label it too small to read, keep collecting data across more periods, and revisit when it clears the volume floor

**Why:** Six conversions in one period fails the minimum-volume rule. The rate may be real or chance, and only more data will tell.

### Q3. Enterprise leads have closed at roughly three times the rate of other leads for four straight quarters, with about 50 closed deals. A dedicated sales path would take two weeks to build. Should you build it?
- [x] Yes; the gap is wide, consistent and the segment is big enough to repay the work
- [ ] No; segments should always share one path to keep reporting simple
- [ ] No; wait until the gap reaches ten times
- [ ] Yes, but only if the blended close rate has also risen

**Why:** The segment passes all three parts of the separate-path test: at least double, held over three or more periods, and above the volume floor with a modest build cost.
