---
id: "analytics-attribution/triangulate-attribution-experiments-mmm"
title: "Triangulate Attribution, Experiments and MMM: Decide Which Method Wins Each Argument"
track: "analytics-attribution"
module: 8
order: 4
level: "advanced"
summary: "Assign each measurement method to the decisions it suits, settle disagreements with a written evidence hierarchy, and keep one reconciled table of numbers."
objectives:
  - "Match attribution, experiments and mix modeling to the decisions each can support"
  - "Resolve conflicting results using a stated evidence hierarchy"
  - "Run a quarterly calibration that produces one reconciled set of channel numbers"
builds_on:
  - "Established practice: triangulation, using attribution, experiments and marketing mix modeling together because each covers the others' weaknesses"
tags: ["triangulation", "incrementality", "attribution", "marketing-mix-modeling", "calibration"]
updated: "2026-12"
---

## The Core Idea

Attribution, experiments and mix models will give you three different numbers for the same channel. That is expected, because they measure different things. The trouble starts when each person in the meeting picks the number that suits their case. Decide beforehand which method owns which decision and which one wins a conflict, and the argument ends.

## The Baseline

Triangulation is now standard advice among measurement practitioners: no single method is trustworthy alone, so use several and let them check each other.

- **Attribution** (platform and analytics reports) is fast and detailed, down to the ad and keyword. It records who clicked before buying, which is not the same as who bought because of the ad.
- **Experiments** (holdouts, geo tests, lift studies) show what the marketing caused, by comparing people or regions that got it with those that did not. They are slow, cover one question at a time, and go stale.
- **Marketing mix modeling** sees every channel together, including offline ones, and estimates diminishing returns. It is coarse, depends on its assumptions, and cannot see inside a channel.

The advice is sound but stops at "use all three." It does not tell you what to do on the day the platform says a channel returned four times its cost, the model says two, and the experiment says one and a half.

## The Upgrade

Three additions turn triangulation into an operating procedure.

### 1. The decision matrix

Every recurring decision gets one owning method.

| Decision | Owning method | Why |
| --- | --- | --- |
| Which creative, audience, keyword or bid to favor this week | Attribution | Only it is fast and granular enough; the bias is roughly similar across ads in the same campaign, so relative comparisons hold |
| Whether a channel or tactic is worth running at all | Experiment | Only it separates caused sales from claimed ones |
| How to split budget across channels | Mix model, or calibrated attribution if you have no model | Needs all channels on one scale, with diminishing returns |
| Whether total spend should go up or down | Blended backend results | Total new customers and contribution cannot be over-claimed |

### 2. The evidence hierarchy

When two methods disagree on the same question, the higher one wins.

1. **A sound, recent experiment on that exact question.** Sound means it passed a power check and had a clean control group.
2. **Backend totals.** No set of channel claims may add up to more than the sales that actually happened.
3. **A mix model that passes its checks** and agrees with the experiments you have.
4. **Platform attribution,** for ranking within a channel only.

An experiment loses its top position when it **expires**. Set the conditions yourself; a workable default is that a result expires when the channel's spend has changed by more than half, the offer or creative approach has changed materially, or a year has passed.

### 3. The calibration routine

Experiments are too slow to steer by daily, so use them to correct the fast tools. For each channel, keep an **incrementality factor**: incremental conversions from the experiment divided by the conversions the platform claimed over the same period. Multiply everyday platform numbers by it. Then keep one table that the whole team works from.

```text
Numbers of record (updated quarterly)

Channel | Platform-reported | Factor | Factor source and date | Adjusted | Expires
```

A channel with no experiment gets a provisional factor, labeled as an assumption, and goes on the test list. If you run a mix model, feed experiment results in as constraints where the tool allows, or reject model versions that contradict them.

## How to Apply It

1. **List your recurring decisions** and assign each an owner from the matrix.
2. **Write the hierarchy and expiry conditions** on one page and get agreement before the next dispute.
3. **Build the numbers-of-record table** with whatever experiment results you have. Mark the rest provisional.
4. **Run the sum check.** Adjusted conversions across channels, plus your estimate of sales that need no marketing, should land close to backend totals. If they exceed them, a factor is too high.
5. **Rank the provisional channels by spend.** The largest untested one is your next experiment.
6. **Repeat each quarter:** add new results, retire expired ones, rerun the sum check.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ladle & Leaf sells weekly meal kits and spends $200,000 a month. Last quarter, three reports clashed over paid social. The platform claimed 3,000 new subscribers a month. The mix model credited it with 1,900. A geo experiment run in spring measured 1,200 incremental subscribers against 2,400 platform-claimed in the test regions.

The growth lead applies the hierarchy. The experiment is seven months old, spend is up 20% since, and the offer is unchanged, so it has not expired. It wins: the factor is 1,200 divided by 2,400, or 0.5, giving 1,500 adjusted subscribers.

| Channel | Platform-reported | Factor | Source | Adjusted |
| --- | --- | --- | --- | --- |
| Paid social | 3,000 | 0.5 | Geo test, spring | 1,500 |
| Paid search (non-brand) | 1,400 | 0.8 | Provisional | 1,120 |
| Brand search | 900 | 0.2 | Holdout, summer | 180 |
| Influencer codes | 700 | 0.7 | Provisional | 490 |

Adjusted total: 3,290. The backend shows 4,100 new subscribers, and past pauses suggest roughly 900 arrive with no paid marketing. That leaves about 3,200 for paid channels, so the table reconciles within a few percent.

Two decisions follow. The model's 1,900 for social contradicts the experiment, so the analyst reruns it with the test result as a constraint before anyone uses its budget split. And non-brand search, the largest provisional line, gets the next experiment.

## Common Mistakes

- **Averaging the three numbers.** A mean of a biased figure and a sound one is still biased. Apply the hierarchy.
- **Using an experiment forever.** A test from before a major budget or offer change describes a different situation. Set expiry conditions and honor them.
- **Applying one channel's factor to another.** Over-claiming differs widely between brand search and prospecting. Keep a factor per channel.
- **Letting attribution decide whether a channel should exist.** It owns in-channel choices only. Send existence questions to an experiment.
- **Skipping the sum check.** It is the cheapest error detector you have. Run it every quarter.

## Action Step

Draw the numbers-of-record table for your three largest channels. Fill in last month's platform-reported conversions, enter a factor for any channel where you have test evidence, and write "provisional" beside the others with your best estimate. Add the adjusted column and compare the total with backend new customers.

## Quiz

### Q1. Your platform reports show ad B beating ad A within the same campaign, but a recent experiment showed the campaign as a whole delivers half the conversions the platform claims. What do you do?
- [ ] Ignore the platform ranking, since its numbers are inflated
- [x] Favor ad B, and apply the experiment's factor when judging what the campaign is worth
- [ ] Pause both ads until a new experiment compares them
- [ ] Average the platform figure and the experiment figure

**Why:** Attribution owns relative choices inside a channel, where bias is similar across options. The experiment owns the question of how much the campaign truly delivers.

### Q2. Your adjusted channel conversions add up to 5,600, but the backend recorded 4,800 new customers. What does this tell you?
- [ ] The backend is undercounting and should be corrected upward
- [ ] Nothing, since different methods never match
- [ ] Every factor should be cut by the same proportion
- [x] At least one factor is too high, most likely a provisional one

**Why:** Channels cannot have caused more sales than occurred. The overshoot points to an untested factor, which becomes the priority for the next experiment.

### Q3. An experiment from 18 months ago showed your podcast ads were strongly incremental. Since then the budget has tripled. How should it rank now?
- [x] As expired: treat the factor as provisional and schedule a new test
- [ ] At the top of the hierarchy, because experiments always win
- [ ] Below platform attribution, because it is older
- [ ] It should be deleted and the channel paused

**Why:** A result describes the conditions it was run under. With triple the spend, diminishing returns make the old factor unreliable, so it drops to an assumption until retested.
