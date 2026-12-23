---
id: "customer-research/outcome-statements-opportunity-scoring"
title: "Find Underserved Outcomes: Opportunity Scoring Without the Everything-Is-Important Trap"
track: "customer-research"
module: 8
order: 1
level: "advanced"
summary: "Write eight outcome statements, measure importance with forced trade-offs instead of rating scales, and rank which outcomes your messaging should lead with."
objectives:
  - "Write desired outcome statements from interview material in a standard, measurable format"
  - "Measure importance with a best-worst exercise and satisfaction with a rating of the current solution"
  - "Rank outcomes by opportunity and read the ranking as direction for message emphasis"
builds_on:
  - "Tony Ulwick — What Customers Want: outcome-driven innovation and the opportunity score"
  - "Jordan Louviere — best-worst scaling: measuring importance through forced choices"
tags: ["outcome-driven-innovation", "opportunity-scoring", "best-worst-scaling", "surveys", "jobs-to-be-done"]
updated: "2026-12"
---

## The Core Idea

An outcome is worth leading with when customers care about it a lot and their current solution delivers it badly. Finding that combination takes two measurements, and the usual way of taking the first one is broken: ask people to rate importance and they rate nearly everything high. Force them to choose instead, and the outcomes separate.

## The Baseline

Tony Ulwick's outcome-driven innovation, set out in *What Customers Want*, treats a customer's job as a process with measurable results. Each **desired outcome** is written in a fixed format: a direction of improvement, a metric, the thing being controlled, and a context. For example: minimize the time it takes to find last year's receipts when preparing a tax return.

Customers are then surveyed on each statement twice: how important is this, and how satisfied are you with how well you can achieve it today? The two answers feed an opportunity score:

```
opportunity = importance + max(importance - satisfaction, 0)
```

Both inputs are expressed on a ten-point scale. An outcome that is important and poorly satisfied scores high and is called underserved. One that is unimportant and well satisfied is overserved. The case Ulwick makes for it is that it measures the customer's goals, which stay stable, rather than reactions to features, which do not.

## The Upgrade

Ulwick's full method uses long outcome lists and large samples. A small team needs a version it can run in a week, and that version has to fix one weak point.

**The weak point: rating scales flatten importance.** Rating an outcome as important costs the respondent nothing, so they do it for almost every line. You end up with eight outcomes bunched near the top of the scale, and the opportunity ranking is then decided by small differences that are mostly noise.

**The fix: make importance cost something.** Best-worst scaling, developed by Jordan Louviere, shows respondents a small set of items and asks them to pick the most important and the least important. They cannot say everything matters. Repeat with different sets and each outcome earns a score:

```
best-worst score = (times picked most - times picked least) / times shown
```

The score runs from -1 to +1. Convert it to 0-10 with `(score + 1) x 5` so it can sit beside satisfaction.

**The small-team design:**

| Element | Setting |
| --- | --- |
| Outcomes | 8, each raised by several interviewees |
| Importance | 6 screens of 4 outcomes; each outcome appears 3 times; pick most and least important |
| Satisfaction | One 1-5 rating per outcome for the way they handle it today; use the share rating 4 or 5, times 10 |
| Respondents | People who do the job now, including non-customers |

**How to read the result.** You have combined a forced-choice score with a rating-based one, so the numbers are a ranking tool, not a measurement. Three reading rules:

1. Scores closer than about one point are a tie. Do not rank within a tie.
2. The top tier decides message emphasis: what the headline, the first proof point and the first ad angle are about.
3. Important outcomes with high satisfaction are table stakes. Mention them; do not lead with them.

## How to Apply It

1. **Pull candidate outcomes from interviews.** Look for moments where people describe something taking too long, going wrong or varying unpredictably.
2. **Rewrite each in the format:** direction + metric + object + context. No solutions, no features, one idea per statement.
3. **Cut to eight.** Keep the ones raised by the most distinct customers. Merge near-duplicates.
4. **Build the survey:** six best-worst screens, then eight satisfaction ratings, then one question identifying what they use today.
5. **Send it to people who do the job,** not only your fans. Note how many answered and who they were.
6. **Compute the three columns** — importance, satisfaction, opportunity — and sort.
7. **Mark the tiers** using the tie rule, then compare the top tier with what your homepage currently leads with.

## Worked Example

*Hypothetical business; numbers are illustrative.* Trellis Post sells a monthly seed-and-plan box to first-time vegetable gardeners. The homepage leads with choice: dozens of new seed varieties every season. An earlier rating-scale survey had found every outcome, variety included, rated important by most respondents, so nobody questioned the headline.

The marketer writes eight outcomes from 11 interviews and surveys 120 people who grow vegetables at home, about half of them non-customers. Four of the results:

| Outcome | Best-worst | Importance | Satisfaction | Opportunity |
| --- | --- | --- | --- | --- |
| Minimize the time it takes to decide what to sow each month | +0.46 | 7.3 | 3.1 | 11.5 |
| Minimize the number of seedlings lost after planting out | +0.38 | 6.9 | 2.4 | 11.4 |
| Minimize the time spent weeding each week | +0.10 | 5.5 | 4.0 | 7.0 |
| Increase the variety of vegetables grown in a season | -0.30 | 3.5 | 6.2 | 3.5 |

Deciding and lost seedlings are tied at the top. Variety, the current headline, was picked least important far more often than most important once people had to choose, and they are already fairly satisfied with it.

Trellis Post does not conclude that deciding beats lost seedlings by 0.1. It concludes that both belong above the fold and variety belongs lower. The new page opens with each month's sowing already decided and a planting-out date matched to the buyer's region. The variety count moves to a supporting line.

## Common Mistakes

- **Writing outcomes that hide a solution.** A statement about a better app is a feature request. Write what the person wants to be true, in a way that would hold for any solution.
- **Surveying only customers.** Their satisfaction reflects your product. If you are after new buyers, you need people using the alternatives.
- **Treating decimals as findings.** A gap of a few tenths will not survive a second sample. Work in tiers.
- **Testing forty outcomes at once.** Respondents tire and click at random. Eight clean statements beat a long list.
- **Leading with the top outcome without proof.** Underserved means people have been let down before. Pair the claim with evidence that you deliver it.

## Action Step

Open your interview notes and write five outcome statements in the direction + metric + object + context format. For each, check two things: no solution is named, and you can point to at least two customers who raised it. Strike any that fail. What remains is the start of your list of eight.

## Quiz

### Q1. Your rating-scale survey shows all nine outcomes rated important by most respondents. What is the most useful next move?
- [ ] Lead with the outcome that scored highest by a small margin
- [x] Re-measure importance with a forced choice of most and least important
- [ ] Conclude that every outcome deserves equal space on the page
- [ ] Add more outcomes so the differences become clearer

**Why:** Free ratings let people call everything important. Forcing a trade-off is what spreads the outcomes apart; a thin margin on a flat scale is noise.

### Q2. An outcome scores high on importance and high on satisfaction. How should it appear in your messaging?
- [ ] As the headline, because it matters most
- [ ] Nowhere, because it is overserved
- [ ] As the main ad angle for cold audiences
- [x] As a reassurance that you cover it, below the outcomes that are important and poorly satisfied

**Why:** Buyers expect it and already get it, so it cannot differentiate you, but leaving it out would raise doubt. It is table stakes.

### Q3. Two outcomes score 11.5 and 11.4 on opportunity. What does that tell you?
- [x] They are tied, and both are candidates to lead
- [ ] The first should replace the second in the headline
- [ ] The survey was too small to use at all
- [ ] The second outcome can be dropped from the page

**Why:** The score blends two different kinds of measurement from a modest sample, so it supports tiers, not fine ranking. A tenth of a point is a tie.
