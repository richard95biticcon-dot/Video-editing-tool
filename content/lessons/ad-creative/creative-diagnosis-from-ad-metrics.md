---
id: "ad-creative/creative-diagnosis-from-ad-metrics"
title: "Read an Ad's Numbers Like a Creative Director: From Metrics to the Next Edit"
track: "ad-creative"
module: 7
order: 3
level: "advanced"
summary: "Read the pattern across stop, hold, click and conversion rates, check you have enough evidence, and write the exact edit the next version needs."
objectives:
  - "Match a pattern across four rates to the creative fault that most likely produces it"
  - "Apply a minimum-evidence rule before calling any ad a winner or a loser"
  - "Use platform metrics for direction and blended business results for the final verdict"
builds_on:
  - "John Caples — Tested Advertising Methods: measured response, not opinion, decides which ad is better"
tags: ["ad-creative", "ad-metrics", "creative-diagnosis", "privacy-limited-tracking", "creative-testing"]
updated: "2026-12"
---

## The Core Idea

A single metric tells you an ad is weak. The pattern across several metrics tells you why, and "why" is what an editor needs. Read four rates together, confirm there is enough data to trust them, and you can replace "make a better one" with a one-line edit instruction.

## The Baseline

John Caples spent his career writing and testing mail-order and other direct-response advertising and collected what he learned in *Tested Advertising Methods*. His central position is that argument about which ad is better is a waste of time when you can count. Run two versions under comparable conditions, key each so that replies can be traced to it, and let the returns decide.

He was equally clear about humility. Experienced people guess wrong about which ad will win, so their opinions should not overrule the count. And he tested one thing at a time, most famously headlines, so that a difference in response could be tied to a cause.

Caples had roughly one number per ad: replies or orders. That made the verdict simple and the diagnosis impossible. He knew which ad won, and had to reason about why.

## The Upgrade

You have the opposite problem. A dashboard offers a dozen numbers per ad, most of them noisy, and some of them modelled or incomplete. The skill now is choosing which few to read, reading them as a pattern, and knowing when not to read them at all.

### Four rates, in viewer order

- **Stop rate:** shortest reported views ÷ impressions.
- **Hold rate:** views to a mid-point ÷ shortest reported views.
- **Click rate:** link clicks ÷ impressions.
- **Conversion rate:** purchases or leads ÷ link clicks.

Mark each one high, typical or low against your own account median, as in *The Three Jobs of Every Ad*. Then read across.

### The diagnosis table

| Stop | Hold | Click | Convert | Likely fault | Next edit |
| --- | --- | --- | --- | --- | --- |
| Low | Typical | Typical | Typical | Opening does not earn the pause | New first frame and first line; leave the body alone |
| High | Low | Low | Typical | Opening promises something the body does not continue | Rewrite seconds three to eight so they pay off the hook |
| High | High | Low | Typical | Entertaining but no reason to act | Add the product earlier and a specific call to action |
| High | Typical | High | Low | Ad attracts the wrong people or sets a false expectation | Narrow the hook to the buyer; match ad and page promise |
| Low | High | Typical | High | Strong ad that few people start | Keep the body; test three new openings |
| Low | Low | Low | Low | Angle is not landing | Do not edit. Brief a new concept |

The table gives a likely fault, not a certain one. Treat the edit as your next hypothesis.

### The minimum-evidence rule

Small numbers produce confident-looking nonsense. Before diagnosing, an ad must pass both gates:

```text
GATE 1 (attention rates): at least 2,000 impressions
GATE 2 (conversion rate): spend of at least 2x your target cost per
        purchase, or 100 link clicks, whichever comes first
BELOW A GATE: write "not enough data" and change nothing.
```

These thresholds are working rules of thumb, not statistical guarantees. Set your own and apply them the same way every time; the consistency matters more than the exact figure. With low-volume or high-priced products, conversions arrive too slowly to judge each ad, so diagnose on stop, hold and click and judge the batch on revenue.

### Direction from the platform, verdict from the business

Privacy rules, consent choices and browser limits mean a platform sees only some of the purchases its ads cause, and fills the gaps with modelling. Different ads can be under-counted by different amounts.

- **Use platform metrics for direction:** which ad stops more people, which holds, which gets clicked. These are observed on the platform and are reliable for comparing ads with each other.
- **Use blended results for the verdict:** total new-customer revenue divided by total ad spend across the period, checked against the weeks before. If platform-reported purchases rise while the blended figure does not move, believe the blended figure.

How to structure the test itself belongs to the paid-social track.

## How to Apply It

1. **Export four rates** for every ad that ran in the last fourteen days.
2. **Apply the gates.** Strike out any cell that fails its gate.
3. **Label the remaining cells** high, typical or low against your account median. Use a margin: within about a fifth of the median counts as typical.
4. **Find the matching row** in the table. If two rows fit, choose the one earlier in the viewer's journey, because an early fault distorts every later rate.
5. **Write the edit as one sentence** an editor could act on, naming the seconds or element to change and what must stay.
6. **Record the expected movement**, for example "hold rate should rise; stop rate should not fall".
7. **At the end of the period, check blended results** before scaling anything the platform calls a winner.

## Worked Example

*Hypothetical business; numbers are illustrative.* Hearthline sells a $160 cordless handheld vacuum, with a target cost per first order of $45. Account medians: stop 28%, hold 35%, click 1.1%, conversion 4%.

| Ad | Impressions | Spend | Stop | Hold | Click | Convert |
| --- | --- | --- | --- | --- | --- | --- |
| Crumb Test | 41,000 | $520 | 39% | 19% | 0.6% | 4.2% |
| Last Vacuum | 38,000 | $480 | 36% | 37% | 1.9% | 1.4% |
| Factory Tour | 900 | $14 | 12% | 50% | 2.2% | none |

**Crumb Test** passes both gates. High, low, low, typical. The opening shows cereal spilled across a car seat, then the ad cuts to an engineer talking about the motor. Edit: "Keep seconds zero to three. Replace seconds three to ten with the same spill being cleared in one pass, then go to the motor."

**Last Vacuum** passes. High, typical, high, low. The hook implies it replaces a full-size vacuum; the page sells a handheld for cars and stairs. Edit: "Change the hook to a claim the page supports, and remove the implied replacement for a full-size vacuum, which we cannot substantiate."

**Factory Tour** fails gate 1. Verdict: not enough data. The team resists the urge to call a 2.2% click rate a breakthrough.

## Common Mistakes

- **Diagnosing from one rate.** A low click rate has at least three different causes. Read the row, not the cell.
- **Editing everything at once.** If the new version changes hook, body and offer, you cannot tell which change helped.
- **Trusting tiny samples.** Apply the gates before you look at the rates, not after you have a favourite.
- **Crowning winners on platform-reported purchases alone.** Confirm against blended revenue and spend.

## Action Step

Pick your three highest-spend ads from the last two weeks. Write their four rates beside your account medians, apply the gates, label each cell, and write a one-sentence edit instruction for each ad that passes.

## Quiz

### Q1. An ad shows a high stop rate, high hold rate, low click rate and typical conversion rate. What is the most fitting next edit?
- [ ] Replace the opening three seconds
- [ ] Rebuild the landing page
- [x] Bring the product in earlier and add a specific call to action
- [ ] Abandon the angle and brief a new concept from the research file

**Why:** People stop and watch but are given no reason to act. The opening and the page are doing their jobs; the push to click is missing.

### Q2. A new ad has 600 impressions, a click rate three times your median and one purchase. What should you do?
- [ ] Move most of the budget to it while the click rate is high
- [x] Record "not enough data" and wait for the gates
- [ ] Pause it because one purchase is too few
- [ ] Copy its hook onto every other ad

**Why:** At this volume a handful of clicks swings the rate wildly. The rule is to make no judgment, in either direction, below the gate.

### Q3. Platform-reported purchases rose 30% after you launched a new batch, but total new-customer revenue against total ad spend is flat. Which reading is soundest?
- [ ] The batch is a clear success; the platform has the best data
- [ ] Blended figures are too crude to be useful
- [ ] Tracking is broken, so stop advertising
- [x] Treat the batch as unproven and trust the blended result for the verdict

**Why:** Platform attribution is partial and modelled, and it can credit itself for sales that would have happened anyway. The business-level number decides.
