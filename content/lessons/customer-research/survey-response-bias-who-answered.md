---
id: "customer-research/survey-response-bias-who-answered"
title: "Who Actually Answered? Check Response Bias Before You Trust a Survey"
track: "customer-research"
module: 4
order: 4
level: "intermediate"
summary: "Compare survey respondents with your customer records on three variables, then caveat or reweight the results and label every chart with who answered."
objectives:
  - "Compare respondents with the customer base on tenure, spend and acquisition source"
  - "Decide when to caveat a result, when to reweight it and when a segment is too small to compare"
  - "Write a who-and-how-many line for every survey chart you share"
builds_on:
  - "Erika Hall — Just Enough Research and the essay On Surveys: surveys are easy to do badly and their tidy numbers invite unearned confidence"
  - "Established survey practice: weighting responses to match known population shares"
tags: ["surveys", "response-bias", "representativeness", "weighting", "reporting"]
updated: "2026-12"
---

## The Core Idea

A survey result describes the people who answered. Whether it also describes your customers depends on how closely those two groups match, and they rarely match by accident. Before a percentage reaches a slide, check who produced it, and say so on the slide.

## The Baseline

Erika Hall, in *Just Enough Research* and her essay On Surveys, makes a pointed argument: surveys are the easiest research method to do badly. A weak interview feels weak while you are in it. A weak survey still produces charts, decimals and a sample size, and those look like rigor. Teams then make decisions with more confidence than the data supports.

Her warning covers many failure points, including poor questions and asking people things they cannot know. A further one, which survey methodologists call non-response bias, is simpler: the people who chose to respond may not be a fair cross-section of the people you care about. The most pleased and the most annoyed customers are often the likeliest to reply, and the quiet middle the least.

## The Upgrade

Hall's warning tells you to distrust the chart, not how to test it. This check adds four steps you can run in a spreadsheet, using data you already hold.

### 1. Compare on three variables

For every respondent you can match to a customer record, pull three fields: **tenure** (how long they have been a customer), **plan or spend**, and **acquisition source**. Put each into three or four bands. Then build this table for each variable:

| Band | Share of customer base | Share of respondents | Gap |
| --- | --- | --- | --- |

Flag any band where the gap is 10 percentage points or more. That is a working threshold; tighten it for high-stakes decisions.

### 2. Caveat or reweight

- **No flags:** report as is, with the label from step 4.
- **Flags, and answers do not differ much between bands:** report as is and note the skew.
- **Flags, and answers differ between bands:** reweight. Each respondent in a band gets this weight:

```text
weight = band share of customer base / band share of respondents
```

Multiply each band's result by its base share and add them up. If any weight exceeds 3, the band is too thin to rescue, so report the bands separately and do not publish an overall figure.

Reweighting only corrects for the variable you weighted on. It cannot tell you whether new customers who answered resemble new customers who stayed silent. Say this plainly when it matters.

### 3. Set a minimum group size

Do not compare segments with fewer than 30 respondents each. Below that, a handful of people changing their answer swings the percentage by many points. Thirty is a floor for looking at a difference at all; it does not guarantee the difference is real.

### 4. Attach a who-and-how-many line

Every chart carries one line beneath it:

```text
Based on [n] responses from [who was invited], collected [dates],
[response rate]. Respondents over-represent [group] and under-represent
[group]. [Weighted to match the customer base on X / Unweighted.]
```

## How to Apply It

1. **Export respondents with an identifier** (email or customer ID) so they can be matched. For anonymous surveys, ask tenure and plan directly as closed questions.
2. **Export the full customer base** with the same three fields and bands.
3. **Build the three comparison tables** and flag gaps of 10 points or more.
4. **Check whether the key answers vary by flagged band.** If they do, compute weights and the weighted result.
5. **Remove any segment comparison** where a group has fewer than 30 respondents.
6. **Write the who-and-how-many line** and paste it under every chart before sharing.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewash sells laundry-detergent refills by subscription to 3,000 active subscribers. A survey gets 420 responses, a 14 percent response rate. The headline: 48 percent say they would switch to a new three-month bulk pouch. The founder is ready to order packaging.

The tenure comparison:

| Tenure | Share of base | Share of respondents | Respondents | Want bulk pouch |
| --- | --- | --- | --- | --- |
| Under 3 months | 35% | 12% | 50 | 20% |
| 3 to 12 months | 40% | 38% | 160 | 40% |
| Over 12 months | 25% | 50% | 210 | 60% |

Two bands are flagged. Long-term subscribers are twice as present among respondents as in the base, and they are the ones who want the bulk pouch. The weights are 2.9, 1.05 and 0.5, all under the limit of 3.

Weighted result: (0.35 × 20) + (0.40 × 40) + (0.25 × 60) = 7 + 16 + 15 = **38 percent**, ten points lower than the headline.

Spend and acquisition source show no gap above 10 points. The chart goes out with this line: "Based on 420 responses from all 3,000 active subscribers, 2 to 9 March, 14 percent response rate. Respondents over-represent subscribers of more than 12 months and under-represent those under 3 months. Weighted to match the base on tenure."

Tidewash offers the bulk pouch to subscribers past their first year first, a smaller and better-supported bet.

## Common Mistakes

- **Reporting the response count as proof of quality.** A large skewed sample is still skewed. Check composition, not just size.
- **Weighting without looking at the weights.** A weight of 6 means a few people are speaking for a crowd. Report bands separately.
- **Comparing a segment of 11 with a segment of 200.** Drop the comparison or collect more responses.
- **Describing respondents as "our customers".** Write "respondents" unless the comparison tables support the wider claim.
- **Hiding the caveat in an appendix.** Charts get screenshotted and travel alone. The line goes under the chart.

## Action Step

Open your most recent survey export and your customer list. Build one comparison table, on tenure alone, with three bands. Note the largest gap, and write the who-and-how-many line for that survey's headline chart.

## Quiz

### Q1. Respondents match your customer base on tenure and source, but annual-plan customers are 55 percent of respondents and 30 percent of the base. Answers barely differ between plan types. What should you do?
- [ ] Discard the survey
- [x] Report the results unweighted and note the skew toward annual-plan customers
- [ ] Reweight every question regardless
- [ ] Remove annual-plan respondents at random until their share matches the customer base

**Why:** Skew only distorts a result when the over-represented group answers differently. Here a clear caveat is enough.

### Q2. A band is 30 percent of your base but 5 percent of respondents, giving a weight of 6. What is the sound move?
- [ ] Apply the weight as calculated, since the formula produced it
- [ ] Cap the weight at 3 and say nothing
- [ ] Ignore that band entirely in all reporting
- [x] Report bands separately and skip the overall figure

**Why:** A very large weight lets a few respondents stand in for many customers. Separate reporting is more honest than an unstable blended number.

### Q3. After reweighting by tenure, a colleague says the result is now representative of all customers. What is the accurate correction?
- [x] It matches the base on tenure only; those who replied may still differ from those who did not
- [ ] Reweighting makes results less accurate than raw numbers
- [ ] It is representative as long as the response rate was above ten percent
- [ ] Representativeness cannot be improved by any method

**Why:** Weighting fixes the mix on the variable used. It cannot remove differences between responders and non-responders within the same band.
