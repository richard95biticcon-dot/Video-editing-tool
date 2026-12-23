---
id: "analytics-attribution/so-what-test-metrics-that-change-decisions"
title: "The So-What Test: Keep Only the Metrics That Change a Decision"
track: "analytics-attribution"
module: 1
order: 1
level: "beginner"
summary: "Audit every number you report, attach a decision, an owner and a pre-set trigger to each, and cut the report down to the metrics somebody actually acts on."
objectives:
  - "Run the three so-whats on any metric and tell whether it leads to an action"
  - "Fill in a metric audit sheet with a decision, an owner and a threshold for each number"
  - "Sort a report into keep, diagnostics and cut so the main page holds only metrics in use"
builds_on:
  - "Eric Ries — The Lean Startup: vanity metrics versus actionable metrics"
  - "Avinash Kaushik — the So What test: ask so what three times and drop the metric if no action comes out"
tags: ["metrics", "reporting", "vanity-metrics", "kpis", "metric-audit"]
updated: "2026-12"
---

## The Core Idea

A metric earns its place in a report only if a change in it would make someone do something different. Every other number costs attention, and a long report trains readers to skim past the two figures that matter. The fix is not better charts. It is a shorter list, where each number is tied in writing to a decision.

## The Baseline

Two ideas sit underneath this lesson.

In *The Lean Startup*, Eric Ries separates **vanity metrics** from **actionable metrics**. A vanity metric tends to go up over time whatever you do, such as total sign-ups or cumulative page views, and it makes the team feel good without telling them what to change. An actionable metric shows a clear link between something you did and a result, so you can repeat or stop it.

Avinash Kaushik, the analytics writer behind the Occam's Razor blog, offers a blunt filter he calls the **So What test**. Take any metric and ask "so what?" If the answer is another observation rather than an action, ask again, up to three times. If three rounds produce no recommendation, the metric is not worth reporting.

Both are easy to agree with and never use, because they describe a judgment, not a procedure.

## The Upgrade

The baseline leaves three gaps. People pass the So What test by inventing a plausible action on the spot. Nobody is named to take the action. And the reaction gets decided after the number moves, when it is easy to explain away a bad week.

The **metric audit sheet** closes all three. Each number you currently report gets one row:

| Column | What goes in it | Fails if |
| --- | --- | --- |
| Metric | The exact figure and its source | Two tools report it differently and nobody chose one |
| Decision it informs | A choice with at least two options: raise or cut a budget, pause or keep a campaign, change or keep an offer | You write "awareness", "visibility" or "good to know" |
| Owner | One named person who makes that decision | The owner is a team or "marketing" |
| Trigger | A threshold set **before** the data arrives, and the action it starts | The threshold is "if it drops a lot" |
| Verdict | Keep, Diagnostics or Cut | — |

Then sort by a fixed rule:

- **Keep** — all four columns are filled in and the trigger is a number. This stays on the main report.
- **Diagnostics** — the metric triggers no decision by itself, but it explains why a Keep metric moved. It goes to a second tab that is opened only when a trigger fires.
- **Cut** — no decision, and no Keep metric it helps explain. Stop reporting it.

Two guardrails make the sheet honest. First, **the past-90-days check**: if a metric has not changed a real decision in the last 90 days and you cannot name one it would change in the next 90, it is not a Keep, whatever the row says. Second, **a cap**: if more than about seven metrics survive as Keep, your triggers are too loose. Tighten them until the main report fits on one screen.

Setting the threshold in advance is the part that changes behavior. A trigger written on a calm day is a commitment. A reaction invented on a bad day is a story.

## How to Apply It

1. **List every number** in your regular report or dashboard, one per row. Include the ones nobody mentions.
2. **Run three so-whats on each.** Write the answers down. Stop when an answer is an action, or after three.
3. **Fill in the decision column** only if the action is a choice between real options you have the authority to take.
4. **Name one owner** per metric.
5. **Write the trigger as a number plus an action**: "above X for two weeks in a row, do Y". Use two consecutive periods so one odd week does not set it off.
6. **Assign the verdict**, apply the 90-day check, and rebuild the report with Keep metrics only.
7. **Review the sheet quarterly.** Triggers that never fire and triggers that fire constantly both need resetting.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kestrel Heating & Air installs and services furnaces and heat pumps in one metro area. Its weekly marketing report has 23 numbers. The office manager, Dana, runs the audit.

**Instagram followers** went up by 400 last month. So what? More people see the posts. So what? Some may request a quote someday. So what would we do differently? Nothing. No decision, and it explains no other metric. **Cut.**

**Cost per booked estimate** from paid search is $140, with bookings counted in the CRM (the customer relationship management system where leads and jobs are logged). So what? The ceiling the owner agreed on is $120. So what? Most of the overspend sits in two ad groups (sets of ads sharing the same keywords) for boiler repair, a service Kestrel rarely wins. Action: pause them. **Keep**, with the row filled in:

```text
Metric:   Cost per booked estimate, paid search (ad spend / CRM bookings)
Decision: Keep, cut or reallocate search budget by service line
Owner:    Dana
Trigger:  Above $120 for two consecutive weeks -> pause the worst two ad groups
          Below $90 for two consecutive weeks -> raise daily budget 15%
```

**Click-through rate**, the share of people who click after seeing an ad, leads to no decision by itself, but when cost per booked estimate rises, it helps show whether the ads or the landing page caused it. **Diagnostics.**

After the audit, Kestrel's main report holds six numbers: booked estimates, cost per booked estimate, estimate-to-install rate, average install value, maintenance-plan renewals due, and review rating. Nine metrics move to the diagnostics tab and eight are cut.

## Common Mistakes

- **Writing a decision that is really a wish.** "Improve engagement" is not a choice between options. Name what you would start, stop or move.
- **Keeping a metric because a senior person likes it.** Ask that person which decision it informs. If there is one, write it down. If not, offer it on the diagnostics tab.
- **Setting triggers so wide they never fire.** A threshold that has not been crossed in a year is decoration. Set it where you would truly act.
- **Deleting the tracking along with the report line.** Cut the number from the report, not from the tool. Diagnostics need history.
- **Auditing once.** Offers, channels and goals change. A sheet that is a year old describes last year's business.

## Action Step

Open your most recent report and copy its first ten metrics into a sheet with the five columns above. Fill in every row you can in 15 minutes without looking anything up. Count the rows where the decision or trigger cell is still empty. Those are your first candidates for the diagnostics tab or the bin.

## Quiz

### Q1. Your newsletter open rate rose from 41% to 44%. After three so-whats, the only answer is "people seem to like the subject lines". No budget, send schedule or content choice depends on it. What does the audit say?
- [ ] Keep it, because a rising number shows the channel is healthy
- [ ] Keep it, and set a trigger later if it ever falls
- [x] Diagnostics if it explains a Keep metric; otherwise cut
- [ ] Replace it with total subscribers, which is a larger number

**Why:** No decision came out of three so-whats, so it cannot stay on the main report. It survives only as a diagnostic that explains a metric someone acts on.

### Q2. A teammate writes this trigger: "If cost per lead gets too high, we will look into it." What is the main problem?
- [x] There is no number and no action, so the reaction will be decided after the fact
- [ ] Cost per lead is a vanity metric and should never be tracked
- [ ] The trigger should belong to the whole team instead of one person
- [ ] Triggers should only be written for revenue metrics

**Why:** A trigger must be a threshold set in advance plus the specific action it starts. "Too high" and "look into it" leave both open to reinterpretation on a bad week.

### Q3. After your audit, 14 metrics qualify as Keep. What should you do?
- [ ] Add a second page so all 14 are visible
- [ ] Cut the seven with the smallest values
- [ ] Accept it, because every row has a decision written in
- [x] Tighten the triggers and apply the 90-day check

**Why:** Fourteen Keep metrics usually means decisions were written generously. Testing each against a real decision in the last or next 90 days shrinks the list to what is actually used.
