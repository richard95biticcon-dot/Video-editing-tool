---
id: "paid-search/prepare-for-ai-answers-and-keywordless-matching"
title: "Prepare Your Search Account for AI Answers and Keywordless Matching"
track: "paid-search"
module: 8
order: 5
level: "advanced"
summary: "Score your account on the five inputs that steer ads when keywords matter less, fix the gaps, then test one AI-driven matching feature with a split experiment and a clear pass mark."
objectives:
  - "Explain how conversational queries and AI answers compress the buyer's research loop"
  - "Score an account's readiness on the five levers that remain when matching is keywordless"
  - "Run and judge a split test of an AI-driven matching feature on incremental conversions at target cost"
builds_on:
  - "Alistair Rennie and Jonny Protheroe (Google) — Decoding Decisions: the messy middle of exploration and evaluation"
tags: ["paid-search", "ai-search", "keywordless-matching", "experiments", "search-themes"]
updated: "2026-12"
---

## The Core Idea

Search advertising was built on a simple contract: you name the words, the platform shows your ad when someone types them. That contract is loosening. Queries are getting longer and more conversational, results increasingly answer in full sentences, and newer campaign features match ads from the meaning of a query and the content of your site. Your control has not vanished; it has moved from the keyword list to the inputs the system reads.

## The Baseline

In *Decoding Decisions*, Alistair Rennie and Jonny Protheroe of Google describe what happens between the moment something triggers a need and the purchase. They call it the **messy middle**. Buyers loop between two modes: **exploration**, where they widen the set of options, and **evaluation**, where they narrow it. They may go round many times, across many searches and sites, before buying.

For search advertisers the practical reading was that one buyer produces many short queries over days or weeks, and a keyword list should cover both the exploring and the evaluating ones.

## The Upgrade

Two things have changed since that model was drawn.

**The loop compresses.** A person can now ask one long question, stating their situation, constraints and preferences, and get back a synthesized answer that explores and evaluates in a single step. Fewer separate searches happen, and each carries far more context than any keyword you would have written.

**Matching goes keywordless.** Platforms now offer features that choose when to show your ad from the query's meaning, your landing pages and your assets, and that may pick the destination page and write ad text for you. Product names and settings change often; these three behaviors are what to look for.

So the question becomes: what does the system read, and is it in good shape?

### The readiness checklist

Score each lever 0 (absent), 1 (partial) or 2 (solid).

| Lever | A score of 2 looks like |
| --- | --- |
| Landing page content | A specific page for each use case, customer type and common question, in plain language the system can match to a detailed query |
| Feed and asset quality | Complete product data or a full set of accurate headlines, descriptions, sitelinks and images; nothing you would be unhappy to see assembled into an ad |
| Conversion value data | Bidding is fed outcomes that reflect business value, such as qualified leads or order margin, not raw form fills |
| Exclusions | Brand exclusions, a maintained negative list, and page exclusions for careers, support, login and blog pages you do not want as destinations |
| Reporting by search theme | You review grouped search themes and destination pages on a schedule, since many individual terms are no longer shown |

**Readiness rule:** test only when the total is 7 or more **and** neither conversion value data nor exclusions scores 0. Below that, the feature will find reach, but you have nothing to steer it with.

### The test plan

```text
Scope:        one non-brand campaign with steady volume
Design:       split experiment, half of traffic to each arm
Change:       the AI-driven matching feature, and nothing else
Hypothesis:   the feature adds conversions at or near target cost
Primary metric: conversions in the test arm versus control, at cost per conversion
Duration:     at least four weeks and two full conversion delays
Pass mark:    at least 10% more conversions, at a cost per conversion within 10% of target
Then check:   the search theme and destination reports for where the extra conversions came from
```

Clicks and impressions are not the measure. Wider matching nearly always produces more of both. If the extra conversions turn out to be brand searches or existing customers, they are not incremental and the test fails whatever the totals say.

## How to Apply It

1. **Read your own results page.** Ask three long, natural questions a buyer would ask and note what the results show and which pages they draw on.
2. **Score the five levers.** Be strict; a 1 is common.
3. **Fix any zero first**, then the cheapest lever to lift. Exclusions take an hour; pages take longer.
4. **Write the test plan** using the template, with your own target and conversion delay.
5. **Run the split** without other changes to the campaign.
6. **Judge on the pass mark**, then read the theme and destination reports.
7. **Adopt, adjust or stop.** Add exclusions for irrelevant themes and keep the feature only if the incremental conversions hold.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loadbay hires out forklifts and pallet trucks to small distributors. Its target cost per qualified quote request is $330.

First score: landing pages 1 (one general fleet page), assets 2, value data 1 (quote requests counted, quality not imported), exclusions 0, reporting 1. Total 5, with a zero. Not ready.

Over three weeks the team adds brand exclusions and page exclusions for careers, support and login, expands the negative list, starts importing qualified quote requests, and publishes four pages for specific situations, such as short-term hire for a seasonal peak. New score: 9, with only reporting still at 1.

The test runs on the main non-brand campaign for six weeks. Control: 62 qualified quote requests at $310. Test arm: 74 at $325. That is 19% more conversions at a cost inside the limit, so it passes the first gate.

The theme report shows where the extra 12 came from. Nine arrived through long, question-style searches about covering a seasonal peak and landed on the new page. Two came from people searching for a competitor's customer login page and were poor fits; that theme is excluded. One was unclear. Loadbay adopts the feature for this campaign and briefs two more situation pages, since page content proved to be the lever doing the targeting.

## Common Mistakes

- **Switching the feature on across the account.** You lose the comparison. Test in one campaign with a split.
- **Celebrating click growth.** Reach is what these features produce by default. Judge conversions at target cost.
- **Testing with thin pages.** The system matches to what your site says. Vague pages produce vague matching.
- **Skipping exclusions.** Without them, budget drifts to brand searches and unsuitable destinations. Set them before the test.
- **Treating today's feature names as permanent.** Learn the behaviors (keywordless matching, automatic destinations, generated text) and look for them under whatever name they carry.

## Action Step

Score your account on the five levers and write the total. For the lowest-scoring lever, write the one change that would raise it by a point and put a date on it. If exclusions scored 0, add brand and page exclusions today.

## Quiz

### Q1. Your readiness total is 8, but exclusions scores 0. Should you start the test?
- [ ] Yes, because the total is above 7
- [x] No, set up exclusions first; a zero there fails the rule
- [ ] Yes, but only for brand campaigns
- [ ] No, wait until every one of the five levers scores a full 2

**Why:** The rule requires both a total of 7 or more and a non-zero score on exclusions and value data. Without exclusions, spend flows to brand searches and unwanted pages.

### Q2. After six weeks, the test arm has 60% more clicks, 4% more conversions and a cost per conversion 30% above target. What is the verdict?
- [ ] Pass, because click volume grew strongly
- [ ] Pass, because conversions went up
- [ ] Inconclusive, so extend the feature to more campaigns for data
- [x] Fail, because it missed both parts of the pass mark

**Why:** The pass mark is at least 10% more conversions at a cost within 10% of target. More clicks without affordable conversions is reach, not results.

### Q3. A test passes on the numbers, but the theme report shows most extra conversions came from searches containing your company name. What do you conclude?
- [ ] The feature works and should be rolled out everywhere
- [ ] The tracking is broken
- [x] The gain is probably not incremental; add brand exclusions and test again
- [ ] Brand searches should be given a larger budget

**Why:** People searching your name were likely to arrive anyway. The test must be judged on conversions the feature added, which means excluding brand and re-running.
