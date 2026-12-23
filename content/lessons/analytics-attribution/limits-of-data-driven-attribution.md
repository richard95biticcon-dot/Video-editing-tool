---
id: "analytics-attribution/limits-of-data-driven-attribution"
title: "Multi-Touch and Data-Driven Attribution: Know What the Algorithm Still Cannot See"
track: "analytics-attribution"
module: 4
order: 5
level: "intermediate"
summary: "Score your business on a six-point readiness checklist before paying for multi-touch attribution, and calibrate its channel credits against a lift test before any budget moves on them."
objectives:
  - "Explain how data-driven attribution assigns credit and why its output remains correlational"
  - "Score a business on six readiness checks to decide whether multi-touch attribution is worth adopting"
  - "Calibrate a model's channel credits against a lift test before using them to move budget"
builds_on:
  - "Established practice: data-driven multi-touch attribution using methods such as Shapley values and Markov chains"
tags: ["multi-touch-attribution", "data-driven-attribution", "calibration", "incrementality", "measurement-tools"]
updated: "2026-12"
---

## The Core Idea

Data-driven attribution replaces a human-chosen credit rule with a statistical one. That is an improvement in arithmetic, not in vision. The algorithm works from the same tracked touches as last click, cannot tell a sale it caused from a sale it merely preceded, and tends to favor channels that generate clicks near the purchase. Whether it is worth using depends on your data, and its output needs checking against an experiment before money follows it.

## The Baseline

Multi-touch attribution (MTA) shares credit for each conversion across the tracked touches before it. The data-driven versions learn the shares from your own journeys instead of applying a fixed rule. Two methods are common:

- **Shapley values**, borrowed from cooperative game theory and named after Lloyd Shapley. Each channel is treated as a player in a team. Its credit is its average added contribution across the combinations of channels seen in your data: how much better do journeys convert when it is present than when it is absent?
- **Markov chains.** Journeys are modeled as steps from one channel to the next, ending in a purchase or a dead end. A channel's credit comes from its removal effect: how far the modeled conversion rate falls if that channel is taken out.

Both are more defensible than giving everything to the final click, and both can surface channels that assist without closing.

## The Upgrade

### Three things the algorithm still cannot see

1. **Cause.** No one was randomly assigned to see or not see an ad. People who were already going to buy visit more, search your name and get retargeted, so the channels that follow buyers around look like they produce buyers.
2. **Untracked touches.** A podcast mention, a friend's recommendation or a video watched without clicking never enters the path. The model divides 100 percent of the credit among what remains.
3. **Fragmented journeys.** A person who researches on a phone and buys on a laptop appears as two people. Consent choices and browser limits shorten paths further. The surviving touches are mostly late, clickable ones, which tilts credit toward the bottom of the funnel.

### The readiness checklist

Score one point per pass. Where a threshold is given, treat it as a working line for this checklist, not an industry standard.

| # | Check | Pass if |
| --- | --- | --- |
| 1 | Conversion volume | Roughly 300 or more conversions a month, and above the tool's own stated minimum |
| 2 | Multi-touch paths | At least half of conversions have two or more tracked touches |
| 3 | Tracking coverage | Tracked conversions are at least 80 percent of backend conversions |
| 4 | Identity across devices | Most buyers are recognizable (logged in or matched by email) before they purchase |
| 5 | Clickable spend | Under 30 percent of marketing spend goes to channels that produce no clicks |
| 6 | Calibration available | You can run a lift test on at least one major channel |

- **5-6:** adopt it for in-flight decisions, then calibrate.
- **3-4:** use it only to compare campaigns inside one clickable channel. Do not use it to divide budget between channels.
- **0-2:** do not pay for it. Reconciled backend numbers, a buyer survey and simple holdouts will tell you more.

### The calibration rule

Before moving budget on model credits, test the channel receiving the largest share.

```text
Calibration ratio = incremental conversions measured by the lift test
                    ÷ conversions the model credited to that channel
                    (same period, same audience)
```

- **0.7 to 1.3:** the model is in the right region for that channel. Use its credits, and retest when the mix changes.
- **Outside that band:** multiply that channel's credits by the ratio, mark every other channel's credits as unverified, and line up the next test.
- **Until one channel is calibrated:** make no cross-channel budget move on model output alone.

The lesson Read a Conversion Lift Study: Turn One Experiment Into an Everyday Correction Factor covers how to read the test itself.

## How to Apply It

1. Pull last month's conversions and the path-length report from your analytics tool.
2. Divide tracked conversions by backend conversions to get coverage.
3. Add up spend on non-click channels as a share of the total.
4. Score the six checks and read the verdict.
5. If you adopt or already use a data-driven model, identify the channel with the largest credit share.
6. Run a holdout or lift test on that channel and calculate the calibration ratio.
7. Record the ratio and its date beside the model's numbers.

## Worked Example

*Hypothetical business; numbers are illustrative.* Corvid Guitars builds electric guitars to order and sells them online at about $2,400 each. A vendor proposes a multi-touch attribution platform at $1,500 a month. The marketing lead scores the checklist first.

| Check | Finding | Pass? |
| --- | --- | --- |
| Conversion volume | 90 orders a month | No |
| Multi-touch paths | 38% of orders have two or more tracked touches | No |
| Tracking coverage | 64 tracked of 90 actual, or 71% | No |
| Identity | Most buyers research on a phone and order on a laptop, with no login until checkout | No |
| Clickable spend | 45% of budget goes to podcast and video sponsorships | No |
| Calibration | An email and retargeting holdout is feasible | Yes |

Score: 1 of 6. The verdict is not to buy.

The free data-driven model inside the shop's analytics tool confirms why. It credits retargeting with 31 orders last month. A four-week holdout, in which a random tenth of site visitors saw no retargeting ads, scales up to an estimate of 9 incremental orders. The calibration ratio is 9 ÷ 31 = 0.29.

The model was giving retargeting more than three times the credit it earned, while the sponsorships that start most journeys barely registered. Corvid caps retargeting spend, adds a how-did-you-hear question to the order confirmation page, and puts the $1,500 a month toward a regional test of the podcast sponsorships.

## Common Mistakes

- **Treating "data-driven" as "proven".** The model describes patterns among tracked buyers. Say "credited", not "caused", until a test backs it.
- **Calibrating once and forgetting it.** Creative, audiences and channel mix change. Date every ratio and retest.
- **Applying one channel's ratio to all channels.** Over-crediting is uneven. Each major channel needs its own check.
- **Reading low credit as low value.** A channel with few clicks may be working where the model is blind. Check it with a survey or a regional test.

## Action Step

Score your business on the six checks using last month's figures. Write the score, the verdict, and the single check that would be cheapest to fix. If you already use a data-driven model, add the name of the channel with the largest credit share: that is your first calibration test.

## Quiz

### Q1. A business has 1,200 conversions a month, good coverage and logged-in buyers, but only a third of conversions have more than one tracked touch and 60 percent of spend goes to television and podcasts. How should it use multi-touch attribution?
- [ ] As the main tool for splitting budget across all channels
- [x] To compare campaigns within its clickable channels only
- [ ] Not at all, because volume is too low
- [ ] As proof that television and podcasts do not work

**Why:** The model cannot see non-click channels, so its cross-channel split will be skewed. It can still rank campaigns inside the channels it does track.

### Q2. Your model credits paid social with 200 conversions. A lift test over the same period finds 180 incremental conversions. What do you do?
- [ ] Discard the model, because the numbers differ
- [ ] Cut paid social by 10 percent
- [ ] Assume every other channel in the model is credited with the same accuracy
- [x] Use the model's paid social credits and keep other channels unverified

**Why:** A ratio of 0.9 is inside the 0.7 to 1.3 band, so the model is close for that channel. It says nothing about the accuracy of the others.

### Q3. Why does data-driven attribution tend to over-credit retargeting?
- [ ] Retargeting platforms manipulate the model's inputs
- [ ] Shapley values always favor the last touch by design
- [x] People already likely to buy are the ones who get retargeted, so the channel appears in converting paths without necessarily causing them
- [ ] Retargeting ads are cheaper than other formats

**Why:** The model learns from observed paths with no random assignment. A channel that follows likely buyers will correlate with purchases whether or not it changes them.
