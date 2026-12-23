---
id: "paid-search/quality-score-as-a-diagnostic"
title: "Read Quality Score as a Diagnostic, Not a Grade to Chase"
track: "paid-search"
module: 1
order: 3
level: "beginner"
summary: "Use the three Quality Score components to find the weak link on the keywords that carry your budget, apply one matching fix, and know when a low score is safe to ignore."
objectives:
  - "Read the three Quality Score components for a keyword and name the weak link"
  - "Match each below-average component to a single fix using a triage table"
  - "Prioritize by spend and decide when a low score should be left alone"
builds_on:
  - "Google Ads documentation: Quality Score and its three components"
  - "Brad Geddes — Advanced Google AdWords: working out which factor is behind a low Quality Score and what to change"
tags: ["paid-search", "quality-score", "diagnostics", "ad-relevance", "landing-pages"]
updated: "2026-12"
---

## The Core Idea

Quality Score is a warning light, not a report card. The number from 1 to 10 beside a keyword summarizes how your ad and page compare with other advertisers on the same searches, and the three ratings underneath it tell you which part is weak. Use it to choose what to fix on keywords that matter, and ignore it where fixing would not earn anything.

## The Baseline

Google's documentation describes Quality Score as a keyword-level estimate built from three components, each rated above average, average or below average against other advertisers:

- **Expected click-through rate:** how likely your ad is to be clicked when it shows for that keyword.
- **Ad relevance:** how closely the ad matches what the search is about.
- **Landing page experience:** how relevant and usable the page is for someone who clicks.

The documentation is also clear about what the score is not. It is not fed into the auction. The auction makes its own quality judgement for each search as it happens. The score you see is a summary after the fact.

Google's documentation calls the score a diagnostic tool. Brad Geddes, whose *Advanced Google AdWords* gives Quality Score a chapter of its own, works with it in that spirit: a low number is a pointer to where the work is. A 4 does not mean you failed. It means one or more of three specific things is weaker than your competitors', and the component ratings say which.

## The Upgrade

Knowing the score is diagnostic still leaves three questions: what to do about each rating, which keywords to start with, and when to do nothing. Here is a tool for each.

### 1. The triage table: one component, one fix

| Below-average component | What it usually means | The fix |
| --- | --- | --- |
| Expected click-through rate | The ad is on topic but gives little reason to choose it | **Rewrite the ad:** put the searched phrase in a headline and add a specific benefit, proof or offer |
| Ad relevance | The keyword sits in a group whose ad is about something slightly different | **Regroup the keyword:** move it to an ad group where the ad names what it asks for |
| Landing page experience | The page does not continue the search, or is slow or awkward on a phone | **Change the landing page:** send the click to a closer page, or fix headline, speed and layout |

When two components are below average, fix them in the order of the table. The first two take minutes and often lift the third.

### 2. The spend-weighted view

A plain list of scores treats a keyword that spent $4 the same as one that spent $4,000. Weighting the score instead of averaging it is a long-standing practitioner habit, and one Geddes has written about. The version here weights by spend:

```text
Spend-weighted Quality Score = sum of (keyword score x keyword cost) / total cost
```

Then sort keywords by cost and work from the top. The few keywords that carry most of the budget are where a better score changes what you pay. Google's guidance is that the score is not a performance indicator to aggregate or optimize, so treat this figure as a rough pointer, nothing more.

### 3. The ignore rule

Leave a low score alone when either of these is true:

- **Low volume.** The keyword gets few impressions, shows no score, or spends a trivial amount. Small samples make the rating unreliable and the saving negligible.
- **Already profitable.** The keyword brings customers at or under your target cost. Competitor-name keywords are the classic case: your ad can never be highly relevant to a search for someone else's brand, yet the keyword may pay for itself.

A caution that follows from the baseline: improving the score is never the goal. Cost per customer is. If a rewrite lifts the score and conversions fall, the rewrite failed.

## How to Apply It

1. **Add four columns** to your keyword report: Quality Score and the three component ratings.
2. **Sort by cost** over the last 30 to 90 days and keep the keywords that make up about 80 percent of spend.
3. **Calculate the spend-weighted score** for that set and note it with the date.
4. **Apply the ignore rule.** Strike out any keyword that is low volume or already at or under target cost per customer.
5. **Tag each remaining keyword** with its weakest component and the matching fix from the triage table.
6. **Make the fixes, top spender first,** one fix per keyword.
7. **Recheck in four weeks:** component ratings, cost per click and, above all, cost per customer.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rotaleaf sells staff scheduling software to independent cafes. Its founder sees an account full of 4s and 5s and plans a weekend of rewriting every ad. She runs the triage instead. Her target is $120 per trial signup.

| Keyword | 30-day cost | Score | Weak component | Cost per trial | Decision |
| --- | --- | --- | --- | --- | --- |
| cafe staff rota software | $1,900 | 5 | Expected click-through rate | $165 | Rewrite the ad |
| employee scheduling app | $1,400 | 4 | Ad relevance | $210 | Regroup |
| restaurant shift planner | $900 | 6 | Landing page experience | $150 | Change the page |
| [competitor name] alternative | $600 | 3 | Ad relevance | $95 | Ignore: profitable |
| barista timetable template | $40 | 2 | All three | none yet | Ignore: low volume |

The spend-weighted score is about 4.6, and three keywords account for nearly all the fixable spend.

- **Rota software:** the ad said "Smart Scheduling for Teams". She adds a headline that uses the phrase cafe staff rota and one that promises a finished rota in ten minutes.
- **Scheduling app:** it shared an ad group with payroll keywords. It moves to its own group with an ad about scheduling.
- **Shift planner:** clicks landed on a cafe-themed page. She points them to a version whose headline and screenshots say restaurant.

She leaves the competitor keyword at 3, because it is the cheapest source of trials in the account. Four weeks later she compares cost per trial on the three fixed keywords before she looks at the scores.

## Common Mistakes

- **Fixing every low score.** Start with spend, then apply the ignore rule. Most low scores are not worth an hour.
- **Rewriting the ad for every problem.** A below-average ad relevance rating usually calls for moving the keyword, and a page problem needs a page fix.
- **Pausing profitable keywords because the score is ugly.** Profit outranks the rating every time.
- **Stuffing keywords into ads and pages to please the score.** Awkward copy lowers click and conversion rates. Write for the searcher.
- **Reporting an unweighted average score.** It moves when you add or pause tiny keywords. Report the spend-weighted figure, beside cost per customer.

## Action Step

Export your keywords with cost, Quality Score and the three components. Sort by cost, take the top ten, and add a column with one of four entries for each: rewrite ad, regroup, change page, or ignore with the reason. You now have a fix list ordered by money.

## Quiz

### Q1. A keyword spends a large share of your budget. Its expected click-through rate is above average, ad relevance is average, and landing page experience is below average. What do you do?
- [ ] Rewrite the ad with more keywords in the headlines
- [ ] Pause the keyword until the score improves
- [ ] Move the keyword to a new ad group
- [x] Send the click to a page that better continues the search, or improve the current one

**Why:** The component ratings point at the page. The triage table matches a landing page problem to a landing page fix, not to ad or structure changes.

### Q2. A keyword bidding on a competitor's name has a Quality Score of 3 and brings customers well under your target cost. What is the right call?
- [ ] Pause it, because a score of 3 drags the account down
- [x] Leave it running, because it is already profitable at its current cost
- [ ] Rewrite the ad to mention the competitor as often as possible
- [ ] Triple the bid to compensate for the score

**Why:** The ignore rule applies. The score is a diagnostic and the goal is cost per customer, which this keyword already meets.

### Q3. Why is a spend-weighted Quality Score more useful than a simple average across all keywords?
- [ ] It is the number the auction uses to rank ads
- [ ] It is always higher, which looks better in reports
- [x] It reflects the keywords that carry the budget instead of counting tiny keywords equally
- [ ] It removes the need to look at the three components

**Why:** Weighting by cost shows the quality of the traffic you actually pay for and points you at the keywords where a fix changes spending.
