---
id: "product-marketing/feature-adoption-funnel-fix-the-leak"
title: "The Feature Adoption Funnel: Measure Aware, Tried and Repeated - Then Fix the Leak"
track: "product-marketing"
module: 7
order: 2
level: "intermediate"
summary: "Measure one feature's adoption in three stages against the users who actually need it, find the stage that leaks most, and apply the fix built for that stage."
objectives:
  - "Define a relevant-audience denominator and the three stage events for a single feature"
  - "Compare stage rates against your own earlier launches to find the leaking stage"
  - "Match the intervention to the leak and schedule owned reviews at 30, 60 and 90 days"
builds_on:
  - "Established practice in product analytics: the feature adoption funnel of exposed, tried and repeated use"
tags: ["feature-adoption", "product-analytics", "adoption-funnel", "launch-measurement", "retention"]
updated: "2026-12"
---

## The Core Idea

"Twelve percent of customers use the new feature" tells you nothing you can act on. Twelve percent of whom, and where did the other eighty-eight percent go? Split adoption into stages, count only the people the feature was built for, and the single number becomes a map with one obvious place to work.

## The Baseline

Product analytics teams commonly track a feature through a short funnel. Names vary between teams and tools, but the stages are usually these:

- **Aware (exposed):** the user has seen the feature or a message about it.
- **Tried:** the user has completed the feature's core action at least once.
- **Repeated:** the user has come back and done it again, which suggests the feature earned a place in their routine.

Each stage is expressed as a share of the one before. A sharp drop between two stages shows where users are being lost. This is sound practice with no single originator, and it is far better than a lone "usage" figure.

## The Upgrade

The standard funnel has three weaknesses. It divides by the wrong number, it invites comparison with the wrong benchmark, and it stops at the diagnosis.

### 1. Use a relevant-audience denominator

Most features are not for every user. If you divide by all active accounts, a feature built for a fifth of them looks like a failure at 15% adoption when it has actually reached most of its real audience.

Define the **relevant audience** with a rule you can query: users who have the problem the feature solves *right now*. Use role, plan, and a behavior that signals the problem — for example, "exported a report to a spreadsheet twice in the last 30 days" for a new in-app reporting feature. Write the rule down before launch so it cannot be adjusted afterwards to flatter the result.

### 2. Compare against your own launches

Published adoption benchmarks mix products, audiences and definitions that are nothing like yours. Your own history is the honest yardstick. Keep a launch log with the same three rates for every feature, measured the same way at the same day counts. After three or four launches you have a house baseline, and "worse than our last three at the tried stage" is a finding you can trust.

### 3. Match the fix to the leak

| Leak | What it means | Fixes that fit |
| --- | --- | --- |
| Relevant audience to aware | They never saw it, or saw it at a moment when it did not matter | Move the announcement to where the problem occurs; change timing; target by behavior instead of sending to all |
| Aware to tried | They saw it and did not start, or started and did not finish | Guided first use; a template or sample data; fewer setup steps; a clear first task |
| Tried to repeated | It worked once and did not become a habit | Use-case education showing when to reach for it; a reminder tied to the recurring moment; fix the output if once was enough to disappoint |

Fix one leak at a time, starting with the earliest stage that is clearly below your house baseline. Fixing repeat use while few people ever try the feature improves a number nobody reaches.

### 4. Reviews with owners

| Review | Focus | Typical owner |
| --- | --- | --- |
| Day 30 | Aware rate | Product marketing |
| Day 60 | Tried rate | Product or onboarding |
| Day 90 | Repeated rate, and a keep, fix or rethink decision | Product, with success |

Each owner brings one number, one cause and one next action.

## How to Apply It

1. **Write the relevant-audience rule** for one feature and count how many users meet it.
2. **Define the three events precisely.** Aware: saw the entry point or opened the announcement. Tried: completed the core action once. Repeated: completed it again in a later period that matches the natural rhythm of the job (weekly task, weekly window).
3. **Pull the three rates** at day 30 and record them in a launch log.
4. **Compare with earlier launches.** If you have none logged, backfill the last two features the same way.
5. **Name the leak and choose one fix** from the matching row.
6. **Put the 60- and 90-day reviews in the calendar** with a named owner for each stage.

## Worked Example

*Hypothetical business; numbers are illustrative.* Siteledger makes project software for residential builders. It launched photo daily logs: site supervisors snap photos and the app assembles a dated progress record for the client.

Measured against all 2,000 active users, 9% have tried it, and leadership calls it a flop. The product marketer redraws the funnel. The relevant audience is users with the site-supervisor role on a project in the build phase: 600 people.

| Stage | Count | Rate | House baseline (last three launches) |
| --- | --- | --- | --- |
| Relevant audience | 600 | — | — |
| Aware | 480 | 80% of relevant | about 70% |
| Tried | 180 | 38% of aware | about 55% |
| Repeated (logged in a second week) | 126 | 70% of tried | about 50% |

Awareness is fine and repeat use is strong: supervisors who log once keep going. The leak is aware to tried. Session recordings and four phone calls reveal the cause — the first log asks the supervisor to assign photos to a room list that most projects have never set up.

The fix belongs to the tried stage: a first log that needs no room list, with a single prompt to take three photos and send. Another announcement would have been wasted, since four in five supervisors already knew. At the 60-day review the onboarding owner reports the tried rate against the same definition.

## Common Mistakes

- **Dividing by everyone.** Instead, write the relevant-audience rule first and report both figures if leadership wants the wider one.
- **Counting a click as a try.** Opening the screen is not use. Define tried as completing the core action.
- **Borrowing an industry benchmark.** Compare with your own logged launches, measured identically.
- **Answering every leak with more announcements.** Announcements fix only the first stage. Match the fix to the stage.
- **Reviewing once at launch week.** Repeat use cannot be seen that early. Hold all three reviews.

## Action Step

For your most recent feature, write three lines: the relevant-audience rule, the event that counts as tried, and the event that counts as repeated, including the time window. Then start a launch log as a five-column table — feature, relevant audience, aware, tried, repeated — and enter this feature as row one, even if some cells still say "to measure".

## Quiz

### Q1. A feature for finance admins shows 6% adoption across all users. Finance admins are about 8% of the user base. What is the most useful next step?
- [ ] Declare the feature a failure and plan its removal
- [ ] Send a second announcement to all users
- [ ] Compare the 6% with a published industry average
- [x] Recalculate the funnel using finance admins with the relevant problem as the denominator

**Why:** The feature was never meant for everyone. Measured against its real audience, adoption may be high, and the staged funnel will show whether any leak exists at all.

### Q2. Of the relevant audience, 85% are aware, 60% of those have tried the feature, and only 15% of triers used it a second time. Which intervention fits?
- [x] Education on the recurring situations where the feature helps, plus a check on whether the first result disappointed
- [ ] A larger in-product banner for all users
- [ ] A shorter setup flow for first use
- [ ] Widening the relevant-audience rule

**Why:** Awareness and trial are healthy; the drop is at repeat. That calls for use-case education and an honest look at output quality, not more exposure or easier setup.

### Q3. Your team has no earlier launches logged. How should you judge whether a 40% tried rate is good?
- [ ] Assume it is good because it is above a third
- [x] Backfill the same three rates for the last two features and compare like with like
- [ ] Use the rate a competitor mentioned in a webinar
- [ ] Wait a year until enough launches accumulate

**Why:** Your own history, measured with identical definitions, is the only comparison that controls for your product and audience. Backfilling two launches gives a baseline quickly.
