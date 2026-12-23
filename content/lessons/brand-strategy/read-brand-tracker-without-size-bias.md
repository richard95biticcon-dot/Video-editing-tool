---
id: "brand-strategy/read-brand-tracker-without-size-bias"
title: "Read a Brand Tracker Without Being Fooled by Brand Size"
track: "brand-strategy"
module: 7
order: 1
level: "advanced"
summary: "Strip the brand-size effect out of your tracker so you act only on the scores that differ from what a brand of your size should expect."
objectives:
  - "Calculate the score a brand of your size would be expected to get on any tracker measure"
  - "Separate user and non-user responses so a change in customer mix is not mistaken for a change in perception"
  - "Cut tracker questions that never change a decision and report the remaining deviations on one page"
builds_on:
  - "Jenni Romaniuk — Better Brand Health: brand health scores follow predictable patterns tied to brand size and usage"
  - "Andrew Ehrenberg — research on brand image data: users of a brand say more about it than non-users do"
tags: ["brand-tracking", "brand-health", "measurement", "survey-analysis", "reporting"]
updated: "2026-12"
---

## The Core Idea

Most numbers in a brand tracker are market share wearing a different label. A big brand scores higher than a small one on nearly every question, because more of the people answering are its customers and customers say more about brands they use. The only numbers worth a meeting are the ones that differ from what your size already predicts.

## The Baseline

In *Better Brand Health*, Jenni Romaniuk shows that tracker results are far more patterned than they look. Two patterns do most of the work.

**Size.** Awareness, consideration, attribute associations and stated preference all rise with the number of buyers a brand has. Rank the brands on almost any measure and you get roughly the market share ranking back.

**Usage.** People who buy a brand are much more likely to attach any description to it than people who do not. A brand with more users in the sample therefore collects more responses on everything, good and neutral alike.

Her conclusion is that reading raw scores tells you who is big, which you knew before the survey ran. The information sits in the departures from the pattern.

## The Upgrade

The baseline explains why raw scores mislead. This is the working correction: three calculations, a cut list and a reporting page.

### 1. Calculate the expected score

**For single measures** such as consideration, put every tracked brand on a scatter chart: penetration (share of respondents who bought the brand in your chosen period) on one axis, the score on the other. Add a straight trend line. The line's value at your penetration is your expected score. Deviation is actual minus expected.

**For attribute or situation grids**, use the row-and-column method, the standard expected-value calculation that Romaniuk and other Ehrenberg-Bass researchers apply to brand image data:

```text
Expected % = (brand's average across all attributes x attribute's average across all brands)
             / average of the whole grid
```

The brand average carries the size effect. The attribute average carries how commonly that thing is said about anyone. What is left is specific to you.

### 2. Split by users and non-users

Report every score twice: among people who bought the brand in the period and among those who did not. If the total rose but both groups are flat, you gained customers and perception did not move. Compare your non-users with the non-users of a rival of similar size; that is where future buyers are.

### 3. Apply a noise rule

Treat a deviation as real only when it is larger than the survey's margin of error for that sample **and** it appears in two consecutive waves. One wave is a rumor.

### The cut list

These questions rarely change a decision, because the answers restate size or do not move:

| Question type | Why it rarely helps |
| --- | --- |
| Long batteries of generic attributes (quality, trusted, good value) | Scores follow size on all of them |
| Brand love or closeness scales among all respondents | Mostly a count of current users |
| Likelihood to recommend asked of non-customers | They have no experience to report |
| Personality adjectives | Stable for years and tied to no action |
| Overall opinion on a ten-point scale | Moves with usage, not with campaigns |

Keep a question only if you can finish this sentence before the wave runs: if this deviates by X, we will do Y.

## How to Apply It

1. **Export the latest wave** with penetration for every brand and each score split by user and non-user.
2. **Build the scatter and trend line** for each single measure and record your deviation.
3. **Run the row-and-column calculation** on the attribute grid and list every cell more than the margin of error away from expected.
4. **Check the previous wave.** Keep only the deviations that appear in both.
5. **Fill the one-page report** below, and mark every question that produced nothing for removal next wave.

```text
BRAND TRACKER - WAVE __ - ONE PAGE
Sample and margin of error:
Our penetration this wave / last wave:
Measure | Actual | Expected for our size | Deviation | Same last wave? | Decision
(maximum five rows; only deviations beyond the margin of error)
Non-user view: one score where we trail a similar-sized rival
Questions to cut next wave:
```

## Worked Example

*Hypothetical business; numbers are illustrative.* Marrow Creek is a regional sparkling-drink brand in a tracker of five brands, 400 category buyers per wave. Its consideration score is 19 percent against the leader's 66, and the board reads this as a crisis.

The marketer plots the five brands. Marrow Creek's penetration is 8 percent, the leader's is 40, and the trend line gives an expected consideration of 18 for a brand of Marrow Creek's size. The deviation is plus one, well inside a margin of error of roughly five points. Nothing is wrong with consideration that more buyers would not fix.

The attribute grid is more useful. Marrow Creek averages 12 percent across all attributes, the grid averages 20, and "made with real fruit" averages 30 across brands. Expected: 12 times 30 divided by 20, which is 18. Actual: 27. That nine-point surplus also appeared last wave, so it is a real strength and goes on pack fronts and in ads.

The user split finds the weakness. Among non-users, 4 percent link Marrow Creek to "something nicer to drink with dinner", against 9 percent for a rival of similar size. That gap becomes next quarter's creative priority. Eleven generic attributes showed no deviation in two waves and are cut, shortening the survey.

## Common Mistakes

- **Benchmarking against the leader.** Compare yourself with the trend line and with similar-sized brands instead.
- **Celebrating a rise in total score.** Check whether penetration rose first; if so, split by user group before claiming a perception change.
- **Chasing single-wave movements.** Wait for the second wave unless the shift is far outside the margin of error.
- **Treating a low deviation count as failure.** Few deviations is normal. It means growth depends on reach and availability, not on fixing an image problem.
- **Keeping questions for continuity.** A long trend line on a question that never informs a decision is cost, not insight.

## Action Step

Take your most recent tracker or brand survey. For one measure, list each brand's penetration and score, chart them with a trend line, and write down your expected score and deviation. Then circle one question you could not attach a decision to and propose removing it.

## Quiz

### Q1. Your brand's "trusted" score rose from 22 to 26 percent. Penetration in the sample rose from 10 to 13 percent, and the score is flat among both users and non-users. What happened?
- [ ] The trust campaign worked and should be scaled
- [x] More respondents are customers, so the total rose without any change in perception
- [ ] Non-users have started to trust the brand more
- [ ] The survey sample must be faulty

**Why:** Users give higher responses on almost everything, so a larger share of users lifts the total even when neither group has changed its view.

### Q2. A small brand scores 15 percent on "good for families" when the row-and-column calculation expects 14. The category leader scores 41. What is the right reading?
- [ ] The small brand has a serious family-image problem
- [ ] The leader owns families and the small brand should avoid them
- [ ] The attribute should become the small brand's main message
- [x] The small brand is scoring what its size predicts, so there is no signal here

**Why:** A one-point deviation is noise. The gap to the leader reflects brand size, not a specific weakness.

### Q3. Which tracker question most deserves to stay in the survey?
- [x] One where the team has agreed in advance what a deviation would lead them to change
- [ ] One that has been asked every year since the tracker began
- [ ] One on which the brand scores higher than its nearest competitor
- [ ] One with the largest raw difference between the biggest and smallest brand

**Why:** A question earns its place by informing a decision. History, flattering results and big raw gaps mostly reflect habit and brand size.
