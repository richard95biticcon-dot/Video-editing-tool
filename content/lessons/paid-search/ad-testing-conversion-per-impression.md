---
id: "paid-search/ad-testing-conversion-per-impression"
title: "Test Ads With a Metric That Balances Clicks and Conversions"
track: "paid-search"
module: 4
order: 4
level: "intermediate"
summary: "Run angle-level ad tests on a clean traffic split, pick the winner on conversions per impression after a minimum-data rule is met, and log what you learned."
objectives:
  - "Calculate conversions per impression and explain why it beats click rate or conversion rate alone"
  - "Design a test of one angle per ad that suits responsive search ads and low-volume accounts"
  - "Apply a minimum-data rule before declaring a winner and record the result in a testing log"
builds_on:
  - "Brad Geddes — Advanced Google AdWords and later writing on ad testing: conversion per impression and profit per impression"
tags: ["ad-testing", "conversion-per-impression", "experiments", "responsive-search-ads", "testing-log"]
updated: "2026-12"
---

## The Core Idea

An ad has two jobs: get the right people to click, and set them up to convert once they land. Click rate measures the first job and conversion rate the second, and an ad can win one by failing the other. Multiply them and you get a single number, conversions per impression, that tells you how many customers each showing of the ad produces.

## The Baseline

Brad Geddes, in *Advanced Google AdWords* and his later writing on ad testing, argues for testing ads methodically and choosing winners on a combined measure:

```text
Conversions per impression = conversions / impressions
                           = click rate x conversion rate
```

Where conversions differ in worth, he extends the same logic to **profit per impression**: profit from the ad's conversions, minus its cost, divided by impressions.

An ad that promises the moon earns a high click rate and a poor conversion rate. A cautious ad converts well among the few who click. Neither figure alone tells you which ad produced more business from the same number of searches.

The classic method went with a classic setup: two fixed text ads in an ad group, rotated evenly, differing by a line.

## The Upgrade

That setup is gone. A responsive search ad is assembled from a pool of headlines, and when an ad group holds more than one ad the platform tends to favour the one it predicts will do better, so traffic is not split evenly. The metric survives. The method needs five changes.

### 1. Test one angle per ad, not one word

An **angle** is the main reason to choose you: speed, price, risk removed, a specialism. Write one responsive ad whose benefit, proof and offer headlines all argue angle A, and another that argues angle B. Keep the headlines that repeat the search, the calls to action and the descriptions as similar as you can. A word swap inside a pool of headlines is too small to detect.

### 2. Get a clean split

Use the platform's experiment or ad variation tools to divide traffic between the versions, so each one faces the same searches at the same hours.

### 3. Pool when volume is low

If one ad group cannot produce enough conversions, run the same pair of angles in several ad groups, label each ad by angle, and total impressions and conversions by label. Pooling is only fair when both angles run in every ad group included, on the same split. Otherwise you are comparing ad groups, not angles.

### 4. Apply a minimum-data rule before calling it

Call a winner only when all of these hold:

- The test has run at least two full weeks, in whole weeks, so weekday patterns are covered.
- You have waited out your usual delay between click and conversion before counting.
- Each version has at least 50 conversions. This is a working floor, not a guarantee of statistical proof.
- The experiment tool reports the difference as statistically significant, or your own significance check does.

If the conditions are not met after eight weeks, record the test as **inconclusive**, keep the existing ad, and test a bolder contrast next.

### 5. Keep a testing log

| Field | Entry |
| --- | --- |
| Hypothesis | Angle B will beat angle A for these searches because ... |
| Versions | The angle of each, and what was held constant |
| Dates and scope | Start, end, campaigns or ad groups |
| Result | Impressions, click rate, conversion rate, conversions per impression for each |
| Verdict | Winner, loser or inconclusive |
| Carry-over | Where else this finding should be tried |

An angle that wins in search is a strong candidate for the landing page headline, an email subject line or a social ad.

## How to Apply It

1. **Pick the ad group or set of ad groups** with the most conversions.
2. **Write the hypothesis** in one sentence, naming both angles and why you expect one to win.
3. **Build the two ads** so that only the angle differs. Send both to the same landing page.
4. **Set up the split** with the experiment tool, and fix the primary metric as conversions per impression before you start.
5. **Leave it alone.** No edits to either ad, the bids or the page during the test.
6. **Check the minimum-data rule,** then calculate conversions per impression for each version.
7. **Fill in the log** and schedule the carry-over test.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brindle Tax prepares tax returns for self-employed people. Its ads have always led with speed; the marketer suspects clients worry more about mistakes on the return.

**Hypothesis:** an ad built on "every return checked by a qualified accountant" will produce more bookings per impression than one built on "your return filed in 48 hours".

Both angles run in four ad groups through a 50/50 experiment, labelled Speed and Accuracy. After four weeks, plus one more week for late bookings to be counted:

| | Speed | Accuracy |
| --- | --- | --- |
| Impressions | 40,000 | 40,000 |
| Click rate | 5.0% | 4.0% |
| Clicks | 2,000 | 1,600 |
| Conversion rate | 3.5% | 7.0% |
| Bookings | 70 | 112 |
| Conversions per impression | 0.175% | 0.280% |

On click rate, Speed wins by a quarter. Judged on conversions per impression, Accuracy produces 60 percent more bookings from the same number of searches. Both versions pass the 50-conversion floor, the test covers whole weeks, and the experiment report marks the difference as significant.

The log entry's carry-over row reads: test the accountant check as the landing page headline, and as the opening line of the booking confirmation email. Because Brindle's packages differ in price, the next test will be judged on profit per impression.

## Common Mistakes

- **Declaring a winner on click rate.** It rewards over-promising. Use conversions per impression.
- **Stopping the moment one version pulls ahead.** Early leads often reverse. Wait for the full minimum-data rule.
- **Changing several things between versions.** If the angle and the landing page both differ, you cannot say which caused the result.
- **Treating an inconclusive test as a failure.** It tells you the two angles are close for this audience. Log it and test a larger difference.

## Action Step

Export impressions, clicks and conversions for the ads in your busiest ad group over the last 90 days. Add a column for conversions per impression and rank the ads by it. Note whether the ranking differs from the ranking by click rate, then write a one-sentence hypothesis for your next angle test in the log format above.

## Quiz

### Q1. Ad A has a 6% click rate and a 2% conversion rate. Ad B has a 4% click rate and a 4% conversion rate. Both had equal impressions and ample data. Which wins?
- [ ] Ad A, because more people clicked
- [x] Ad B, because it produces more conversions per impression
- [ ] Neither, because the two metrics cancel out
- [ ] Ad A, because a higher click rate lowers cost per click

**Why:** Conversions per impression is 0.12% for A and 0.16% for B. B turns the same number of searches into more customers.

### Q2. After ten days, one version leads with 14 conversions against 9. What should you do?
- [ ] Pause the losing ad immediately, before it wastes more impressions
- [ ] Double the budget on the leading ad
- [ ] Rewrite both ads and restart
- [x] Keep the test running until the minimum-data rule is met

**Why:** Ten days and a handful of conversions meets none of the conditions. Differences this small at this volume are often noise.

### Q3. Your account converts about 20 times a month in its best ad group. How can you still run a meaningful ad test?
- [x] Run the same two angles in several ad groups and pool by angle label
- [ ] Test single-word changes, so that each test finishes much sooner than an angle test
- [ ] Judge on click rate, since clicks arrive faster
- [ ] Skip the split and compare this month with last month

**Why:** Pooling the same contrast across ad groups builds volume while keeping the comparison fair. Smaller changes, click rate and before-and-after comparisons each make the result less trustworthy.
