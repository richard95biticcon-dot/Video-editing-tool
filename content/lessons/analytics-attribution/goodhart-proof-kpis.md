---
id: "analytics-attribution/goodhart-proof-kpis"
title: "Goodhart-Proof Your KPIs: Pair Every Target With the Metric That Catches Gaming"
track: "analytics-attribution"
module: 6
order: 5
level: "intermediate"
summary: "Predict how each marketing target will be gamed, attach a counter-metric with a floor that exposes it, and audit quarterly for targets that have drifted."
objectives:
  - "Predict the cheapest way a given marketing target can be hit without helping the business"
  - "Pair each target with a counter-metric and a floor that makes that shortcut visible"
  - "Run a quarterly audit that finds targets no longer tracking the outcome they stood for"
builds_on:
  - "Charles Goodhart — Goodhart's law: a measure that becomes a target stops being a good measure"
  - "Andy Grove — High Output Management: pairing indicators so an effect and its counter-effect are measured together"
tags: ["kpis", "goodharts-law", "counter-metrics", "targets", "incentives", "lead-quality"]
updated: "2026-12"
---

## The Core Idea

The moment you attach a target to a number, people and algorithms start finding the cheapest way to move that number, and the cheapest way is rarely the one you had in mind. You cannot stop this by choosing a cleverer metric. You can make it visible by measuring, right beside each target, the thing that gets worse when the target is hit the wrong way.

## The Baseline

Charles Goodhart, an economist, observed in the context of monetary policy that a statistical relationship tends to break down once it is used for control. The everyday version, that a measure which becomes a target stops being a good measure, is how the idea is now generally stated.

Andy Grove gives the practical response in *High Output Management*. Indicators steer attention, he argues, so people will overreact to whatever is watched. His remedy is to pair indicators so that an effect and its counter-effect are measured together. His examples come from operations: watch inventory levels together with the incidence of shortages, and watch the quantity of work completed together with its quality. Neither number can be pushed far without the other showing the cost.

## The Upgrade

Grove's examples are from manufacturing and management. Marketing targets have their own predictable shortcuts, and today they are gamed by more than people. An ad platform told to optimize for cheap leads will find the cheapest leads available, with no bad intent at all. Agencies paid on a metric respond the same way. So the upgrade has three parts.

### 1. A pairing table for common marketing targets

| Target | The predictable shortcut | Counter-metric |
| --- | --- | --- |
| Cost per lead | Looser targeting, shorter forms, giveaways that attract non-buyers | Lead-to-customer rate |
| ROAS | Shift spend to retargeting, brand search and existing customers | New-customer share of revenue |
| Email open rate | Curiosity-bait subject lines, mailing only the most engaged | Revenue per recipient, unsubscribe rate |
| Number of leads or MQLs (marketing-qualified leads) | Lower the qualification bar | Sales-accepted rate |
| Organic traffic | Publish for high-volume topics unrelated to the product | Sign-ups or enquiries per organic session |
| Conversion rate | Deeper discounts, sending only warm traffic | Contribution per order, new-customer count |
| Follower growth | Giveaways and follow-for-follow | Share of followers who visit or buy |
| Cost per click | Broad, low-intent placements | Conversion rate of those clicks |

### 2. The pre-mortem question and the floor

Before any target goes live, ask the team: **"If you had to hit this number by Friday and did not care whether it helped the business, what would you do?"** The answers are your gaming modes. Pick the counter-metric that would move if someone did exactly that.

Then give the counter-metric a **floor**, not a second target. Two targets split attention. A floor says the target only counts as hit while the counter-metric stays above a line, usually set a little below its recent level:

```text
Target:   Cost per lead at or under $40
Floor:    Lead-to-customer rate at or above 7% (recent: 8%)
Rule:     Target hit + floor held   = success
          Target hit + floor broken = not a success; review why
```

Report the two on the same row, never on separate pages.

### 3. The quarterly drift audit

Targets go stale even without gaming, because markets and channels change. Once a quarter, for each target:

1. Plot the target metric and the business outcome it stands for (customers, contribution) over the quarter.
2. Mark the result: **together** (both improved or both fell), **diverged** (target improved, outcome did not), or **floor broken**.
3. Diverged or floor broken: replace the target with something closer to the outcome, or change the counter-metric.
4. Ask the pre-mortem question again. New tools create new shortcuts.

Treat what you find as a design fault in the target. People who hit the number you set did what you asked.

## How to Apply It

1. **List every number** that has a target, a bonus or an agency fee attached, including the optimization goal set inside each ad platform.
2. **Run the pre-mortem question** on each, with the people who will be measured in the room.
3. **Choose one counter-metric per target** from the table or from the answers. Prefer one measured further down the funnel.
4. **Set the floor** from the last three months of data.
5. **Put both on the same line** of the report and in any agency or bonus agreement.
6. **Book the quarterly drift audit** and bring the two-line plot for each target.

## Worked Example

*Hypothetical business; numbers are illustrative.* Maple Row Tutoring offers after-school maths tutoring in four towns. It pays an agency a bonus when cost per enquiry is $30 or less.

Over one quarter the agency brings cost per enquiry from $34 down to $21, and collects the bonus. Enrolments do not move. The owner pulls the numbers:

| | Start of quarter | End of quarter |
| --- | --- | --- |
| Enquiries per month | 120 | 195 |
| Cost per enquiry | $34 | $21 |
| Enquiry-to-enrolment rate | 15% | 9% |
| Enrolments per month | 18 | 18 |
| Cost per enrolment | $227 | $228 |

Nobody cheated. The agency had swapped the "book an assessment" form for a "download free worksheets" form, which the ad platform could fill cheaply with parents who wanted worksheets, not tutoring. Staff were now phoning 75 extra people a month for no additional enrolments.

The owner runs the pre-mortem question with the agency and rewrites the agreement: target cost per enquiry at or under $30, with a floor of 13 percent enquiry-to-enrolment, both shown on one row of the monthly report. The agency restores the assessment form. Cost per enquiry returns to about $31, slightly missing the target, while enrolments rise to 21. At the next drift audit the owner replaces the target altogether with cost per enrolment, the number the business cared about all along.

## Common Mistakes

- **Adding five counter-metrics to one target.** Nobody can steer by six numbers. One pair per target.
- **Choosing a counter-metric that is gamed the same way.** Pairing cost per lead with lead volume protects nothing. Pick something downstream.
- **Treating the floor as a second goal to maximize.** Its job is to stay above the line, nothing more.
- **Blaming the person.** If the shortcut was allowed by the target, fix the target.
- **Forgetting the algorithm.** The conversion event you give an ad platform is a target too. Give it one as close to a real sale as your volume allows.

## Action Step

Write down your three most important targets. Beside each, answer the pre-mortem question in one line, name one counter-metric, and set a floor from your recent numbers. Add the counter-metric to the same row as its target in your next report.

## Quiz

### Q1. Your paid team hits a ROAS target for three straight months while the number of first-time buyers falls. What is the most likely explanation?
- [ ] ROAS is broken and should never be used
- [ ] The tracking pixel has stopped working
- [ ] First-time buyers are no longer interested in the product
- [x] Spend has shifted toward retargeting and existing customers, which lifts ROAS without adding new buyers

**Why:** Chasing ROAS rewards ads shown to people already likely to buy. New-customer share of revenue is the counter-metric that exposes the shift.

### Q2. You set a cost-per-lead target and need a counter-metric. Which is the best choice?
- [ ] Total number of leads
- [x] Lead-to-customer rate
- [ ] Cost per click
- [ ] Ad impressions

**Why:** Cheap leads are usually bought by lowering quality, which shows up as a falling lead-to-customer rate. Volume, clicks and impressions all improve under the same shortcut.

### Q3. The target was hit this quarter but the counter-metric fell below its floor. How should the result be treated?
- [x] As not a success, followed by a review of how the target was reached and whether it needs redesigning
- [ ] As a success, since the target is what was agreed
- [ ] As grounds to remove the counter-metric
- [ ] As proof that someone acted dishonestly

**Why:** The floor defines when a hit counts. A broken floor means the number moved without the business benefit, which is a fault in the target design to be fixed, not automatically misconduct.
