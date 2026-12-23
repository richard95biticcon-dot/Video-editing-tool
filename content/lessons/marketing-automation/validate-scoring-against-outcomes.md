---
id: "marketing-automation/validate-scoring-against-outcomes"
title: "Prove Your Scoring Works by Checking It Against Closed Deals"
track: "marketing-automation"
module: 5
order: 5
level: "advanced"
summary: "Back-test your lead scores against won and lost outcomes with a band table, remove the signals that fail to separate wins from losses, and read small samples without fooling yourself."
objectives:
  - "Build a score-band table from past leads and judge whether conversion rises with the band"
  - "Test individual signals and remove or reweight those that do not separate wins from losses"
  - "Decide how much confidence a result deserves when lead volume is small"
builds_on:
  - "Established practice: a lead scoring threshold that decides when a lead is passed to sales"
tags: ["lead-scoring", "back-testing", "score-validation", "sales-alignment", "crm-reporting"]
updated: "2026-12"
---

## The Core Idea

A scoring model is a prediction: higher-scored leads are supposed to buy more often. Most models are never checked against what happened. One spreadsheet comparing past scores with past outcomes tells you whether your threshold is sorting leads or just decorating them.

## The Baseline

The standard design is simple and has no single author. Leads collect points, and when the total crosses a **threshold** the lead is passed to sales, often with a label such as marketing qualified. Below the threshold, the lead stays with marketing.

The threshold and the point values are usually set in a workshop. Someone proposes that a pricing page view is worth ten points and a webinar is worth fifteen, the room agrees, and the model goes live. That is a reasonable way to start. The weakness is that the numbers are opinions, and nothing sends anyone back to test them.

## The Upgrade

Validation has four parts: a band test, a signal test, a rule for what to change, and an honest reading of sample size.

### Part 1: The band test

Take every lead created in a fixed past window that has had time to reach an outcome, at least one full sales cycle ago. Use the score each lead had **at the moment it was passed to sales or first contacted**, not its score today. Activity during the sales process inflates winners' scores. If your CRM does not store that snapshot, add a field that captures it from now on and run the test when you have enough history.

Sort leads into four or five bands and calculate conversion to won, or to opportunity if wins are too few.

```text
Band      Leads   Won   Conversion
0-24      ____    ___   ____%
25-49     ____    ___   ____%
50-74     ____    ___   ____%
75+       ____    ___   ____%
```

A working model shows a staircase: each band converts better than the one below it. Read other shapes like this:

| Shape | Meaning | Response |
| --- | --- | --- |
| Rises steadily | The score ranks leads | Keep it; set the threshold where the rate first makes a sales conversation worthwhile |
| Flat | The score does not predict | Rebuild from the signal test |
| Rises, then falls at the top | Something inflates top scores, often heavy content use by non-buyers | Find and reweight that signal |
| Rises only in the top band | The lower bands are indistinguishable | Merge them and simplify the model |

One caution on bias: if sales never contacted low-scored leads, their low conversion is partly caused by neglect. Where you can, include low-scored leads that still got a conversation, such as those who requested one directly.

### Part 2: The signal test

For each scoring signal, compare two rates: conversion among leads that had the signal and conversion among leads that did not. The ratio is the signal's **lift**.

- Lift clearly above 1: it separates wins from losses. Keep it, and weight it in proportion.
- Lift near 1: it tells you nothing. Remove it.
- Lift below 1: it marks non-buyers. Make it negative or remove it.

### Part 3: The change rule

Change one thing per cycle, starting with removals. Deleting a signal that does not separate is safer than fine-tuning weights. After each change, rerun the band test on the same historical data to confirm the staircase got steeper, then check it again on the next period's fresh leads. A model tuned until it fits the past perfectly often fails on new leads, so the fresh check is the one that counts.

### Part 4: Reading small numbers

With 12 leads in a band, one deal moves the conversion rate by more than eight percentage points. So:

- If a band holds fewer than about 30 leads, merge bands until each is larger, even if you end with two: above and below the threshold.
- If the whole comparison rests on fewer than about 20 wins, call the result **directional**. Use it to remove obviously useless signals, not to adjust weights by a few points.
- Switch the outcome to "became an opportunity" to get more events, and say that you did.
- Never report a rate without the counts behind it. Write "6 of 40", not just "15%".

These cut-offs are rules of thumb, not statistical guarantees.

## How to Apply It

1. **Export** leads from a closed window with score at handoff, each signal as a yes-or-no column, and outcome.
2. **Build the band table** and name its shape.
3. **Run the signal test** and sort signals by lift.
4. **Apply the sample-size rules** and label the result as firm or directional.
5. **Make one change**, removals first, and rerun the band table.
6. **Reset the threshold** at the lowest band whose conversion justifies sales time, and agree it with sales.
7. **Repeat each quarter** on new leads and keep a dated log of every change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Corrigan Pack supplies custom printed packaging to food producers. Its threshold is 50 points. The marketing analyst exports 400 leads from the first half of last year, with scores at handoff.

| Band | Leads | Won | Conversion |
| --- | --- | --- | --- |
| 0-24 | 150 | 3 | 2% |
| 25-49 | 120 | 6 | 5% |
| 50-74 | 90 | 9 | 10% |
| 75+ | 40 | 2 | 5% |

It rises, then falls at the top. The signal test explains why. "Requested a sample kit": 11 wins from 70 leads, about 16 percent, against 9 from 330 without it, under 3 percent. Strong lift. "Downloaded the packaging design guide", worth 25 points: 5 wins from 110, against 15 from 290. Both are near 5 percent, so no lift at all. Most of the 75-plus band got there through the guide and repeat downloads; many were design students and freelancers.

The analyst removes the guide's points and reruns the table. The top band shrinks to 22 leads, so she merges it with the one below: 112 leads, 11 won, about 10 percent, against 9 of 288 below the threshold, about 3 percent. With only 20 wins in total, right at the cut-off, she labels the finding directional, keeps the threshold at 50, and schedules a recheck on the next two quarters of leads before touching any weights.

## Common Mistakes

- **Testing with today's scores.** Use the score at handoff, or winners will always look higher.
- **Tuning weights on a handful of wins.** Remove dead signals first; fine-tune only with volume.
- **Reporting percentages without counts.** Always show the numbers underneath.
- **Changing several things at once.** You will not know which change helped.
- **Validating once.** Offers, channels and buyers shift. Recheck quarterly.

## Action Step

Export last year's leads with score and outcome. Split them into two groups only: at or above your threshold, and below it. Write both conversion rates as fractions. If the above-threshold rate is not clearly higher, you have found the first thing to fix.

## Quiz

### Q1. Your band table shows 4%, 5%, 4% and 5% conversion from lowest to highest band, each with over 100 leads. What should you conclude?
- [ ] The threshold should be raised to the top band
- [ ] The model works, because the top band converts at 5% against 4% in the bottom band, a quarter better
- [ ] More points should be added to every signal
- [x] The score is not predicting outcomes and needs rebuilding from signals that show lift

**Why:** A flat table with healthy sample sizes means the score does not rank leads. Moving the threshold cannot fix a score that does not separate.

### Q2. A signal worth 20 points shows 8 of 100 leads won with it and 24 of 300 won without it. What do you do?
- [x] Remove it, because the conversion rate is the same with or without the signal
- [ ] Raise its points, because eight deals came from it
- [ ] Make it a hard disqualifier
- [ ] Keep it unchanged, because sales likes it

**Why:** Both groups convert at 8 percent, so the lift is 1. The signal adds points without adding information.

### Q3. Your top band contains 9 leads, of which 3 were won. How should you treat this 33% conversion rate?
- [ ] As proof the top band converts three times better than the rest
- [ ] As a reason to route only the top band to sales
- [x] As too small to trust alone; merge it with the next band and report the counts
- [ ] As an error, because rates that high are impossible

**Why:** With nine leads, a single deal swings the rate by eleven points. Merging bands and showing the counts gives a result you can defend.
