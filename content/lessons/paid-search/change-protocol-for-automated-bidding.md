---
id: "paid-search/change-protocol-for-automated-bidding"
title: "Protect the Learning Period: A Change Protocol for Automated Bidding"
track: "paid-search"
module: 6
order: 3
level: "intermediate"
summary: "Run account changes on a fixed protocol with batching, step limits, a change log and delay-aware evaluation windows, and know the few valid reasons to step in early."
objectives:
  - "Sort account edits into major and minor changes and schedule them so bidding can stabilize"
  - "Set an evaluation window that accounts for your conversion delay before judging a change"
  - "Identify a legitimate reason to intervene early and choose the correct tool for it"
builds_on:
  - "Established practice, following Google Ads documentation on bid strategy learning: results are less stable while a strategy recalibrates after a significant change"
tags: ["learning-period", "smart-bidding", "change-log", "conversion-delay", "account-management"]
updated: "2026-12"
---

## The Core Idea

Most damage to automated bidding is self-inflicted. Someone sees one bad day, changes a target, sees another odd day, changes the budget, and the system never gets a stable stretch to learn from. A written change protocol replaces reaction with a schedule, and it gives you a fair test of whether each change worked.

## The Baseline

Google Ads documentation explains that an automated bid strategy shows a learning status after certain significant changes, such as a newly created strategy or a large shift in what the strategy contains. During that period the system is recalibrating, and results are less stable than usual. Which edits trigger the status, and how long it shows, has been revised over time, and bidding keeps adjusting after the label is gone. Practitioners therefore treat any large move to a target, a budget or the conversion being optimized the same way, whether or not a status appears: how long results take to settle depends on how many conversions the campaign receives and how long people take to convert after clicking.

Standard advice follows from that: avoid frequent changes, and do not judge performance while the strategy is still learning. That is correct, but it leaves questions open. How big is "significant"? How long is long enough? And what if something really is broken?

## The Upgrade

### Rule 1: Classify every edit

| Major — changes what bidding aims at or learns from | Minor — safe to batch |
| --- | --- |
| Switching bid strategy | Adding negative keywords |
| Moving a target or budget | Pausing one weak ad or adding a new one |
| Changing which conversion counts | Updating ad assets |
| Adding or pausing many keywords or ad groups at once | Small keyword additions |

### Rule 2: One major change per campaign per cycle

Make a major change, then make no other major change to that campaign until its evaluation window closes. Two overlapping changes cannot be told apart afterward.

### Rule 3: Batch minor edits on a change day

Pick one day a week. Collect minor edits in a list and apply them together. The account gets six quiet days out of seven.

### Rule 4: Limit the size of each step

Move a target or a budget by no more than about 15-20 percent in one step. This is a working limit, not a platform rule; its purpose is to keep each move small enough that the system adjusts smoothly and the before and after stay comparable.

### Rule 5: Evaluate after the delay has cleared

**Conversion delay** is the gap between a click and the conversion it eventually produces. Find yours in the platform's days-to-conversion or time-lag report: the number of days by which roughly 90 percent of conversions have arrived.

```text
Evaluation window = at least 14 days after any learning status clears,
                    and long enough to hold about 30 conversions,
                    ending [conversion delay] days before today
```

Recent days always look worse than they are because their conversions have not arrived yet. Cutting them off removes the most common false alarm.

### Rule 6: Log every change

```text
Date | Campaign | Change (from -> to) | Major/minor | Reason | Review date | Result
```

### When to intervene early, and with what

| Situation | Correct tool |
| --- | --- |
| Tracking outage or double counting | Fix the tag, then apply a data exclusion for the affected dates so bidding ignores them |
| Short promotion that will shift conversion rate for a few days | Flag it in advance with a seasonality adjustment; do not move the target |
| Site down, product out of stock, phones unanswered | Pause the campaign until it is resolved |
| Disapproved ads or a broken landing page | Fix the ad or page; leave bidding alone |
| No conversions for three times your normal gap between conversions, tracking verified | Revert the most recent logged change |

Anything not on this list waits for the review date. A single poor day is not on the list. Daily spend above the daily budget is not on it either, since platforms even out spend over the month.

## How to Apply It

1. **Look up your conversion delay** and write the number of days at the top of your log.
2. **Create the change log** with the seven columns above, one row per edit.
3. **Choose a weekly change day** and put it in your calendar.
4. **Calculate the evaluation window** for each campaign from its weekly conversion count.
5. **Before any major change, write the review date** and the metric you will judge it by.
6. **On the review date,** compare the window against the equivalent period before the change, both trimmed by the conversion delay. Keep, step again or revert.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wren Ledger is an accountancy practice for independent restaurants. Its search campaign optimizes toward booked consultations on a $140 target CPA and produces about 12 consultations a week. The marketing lead had changed the target four times in five weeks, each time after a slow few days.

She pulls the time-lag report: 90 percent of consultations are booked within 9 days of the click. That explains the pattern — every time she looked at "last 7 days," a large share of consultations had not yet arrived.

Her protocol: change day is Tuesday. Evaluation window is 21 days after any learning status clears (long enough for about 36 consultations), ending 9 days before the review.

On 3 March she logs one major change: target CPA from $140 to $160, a 14 percent step, review on 14 April. On day six, consultations look thin. Under the old habit she would have reverted. She checks the intervention table instead: tracking is fine, the site is up, and the gap is nowhere near three times normal. She waits.

A week later a tag update fires the consultation conversion twice for two days. That is on the list. She fixes the tag and applies a data exclusion for those dates, logged as a correction rather than a major change.

At review, the trimmed window shows 15 consultations a week at a $151 CPA. The step stays, and the next one is scheduled.

## Common Mistakes

- **Judging the last seven days.** They are incomplete by definition. Trim by your conversion delay first.
- **Stacking changes.** A new target, a new budget and new keywords in one week tell you nothing. One major change per cycle.
- **Changing the target for a sale.** A three-day promotion is a known, temporary shift. Flag it in advance so the system does not carry the spike forward.
- **Leaving bad data in after an outage.** The system learns from missing or doubled conversions unless you exclude those dates.

## Action Step

Open your days-to-conversion report and note the day by which about 90 percent of conversions arrive. Then create the seven-column change log and back-fill it from the account's change history for the last 30 days. Count the major changes per campaign. Any campaign with more than two gets a no-major-changes period until one full evaluation window has passed.

## Quiz

### Q1. Your conversion delay is 12 days. On the 30th you review a target change made on the 1st. Which data should you judge?
- [ ] The most recent 7 days, since they reflect the current state
- [ ] The whole month including today
- [x] The period after learning cleared, ending around the 18th
- [ ] Only the first three days after the change

**Why:** Clicks from the last 12 days have not finished converting, so including them understates results. The window must end one conversion delay before today.

### Q2. A four-day flash sale starts next week and will sharply raise conversion rate. What is the right preparation?
- [x] Flag the dates in advance with a seasonality adjustment and leave targets alone
- [ ] Double the target CPA for the week, then halve it afterward
- [ ] Switch to manual bidding for the four days
- [ ] Do nothing and exclude the data afterward

**Why:** A short, known event is exactly what the advance flag is for. Moving targets or strategies creates two major changes and a fresh unsettled stretch on each side.

### Q3. Three days after a budget increase, cost per conversion is 40 percent above target. Tracking and the site are working. What does the protocol say?
- [ ] Revert the budget immediately
- [ ] Lower the target CPA to compensate
- [ ] Add negative keywords and pause the weakest ad group today
- [x] Wait for the review date and change nothing

**Why:** Nothing on the intervention list has occurred. Instability right after a major change is expected, and three days of data is incomplete. Reacting would stack a second major change on the first.
