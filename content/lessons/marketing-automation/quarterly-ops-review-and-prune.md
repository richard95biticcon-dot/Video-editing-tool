---
id: "marketing-automation/quarterly-ops-review-and-prune"
title: "Run a Quarterly Ops Review: Five Numbers and a Prune List"
track: "marketing-automation"
module: 8
order: 5
level: "advanced"
summary: "Hold a 90-minute quarterly review that reads five operating numbers, commits to one studied improvement and switches off every automation, field and tool that has no owner or no use."
objectives:
  - "Pull five health metrics for your marketing operations and read them against the previous quarter"
  - "Choose one improvement and frame it as a Plan-Do-Study-Act cycle with a prediction"
  - "Apply a prune rule to retire automations, fields and tools that no longer earn their place"
builds_on:
  - "W. Edwards Deming — the Plan-Do-Study-Act cycle for improving a system through small studied changes"
tags: ["ops-review", "pdsa", "marketing-ops", "metrics", "pruning"]
updated: "2026-12"
---

## The Core Idea

Automation systems do not fail all at once. They silt up: one more workflow, one more field, one more tool, each reasonable on the day it was added. A quarterly review does two jobs that daily work never will. It checks whether the machine is still doing what it was built for, and it removes what has stopped being used. Improvement and subtraction, on a fixed date.

## The Baseline

W. Edwards Deming taught the Plan-Do-Study-Act cycle as the basic method for improving any system, crediting the earlier work of Walter Shewhart. You **plan** a change and predict what it will do. You **do** it, preferably on a small scale. You **study** the results against your prediction. Then you **act**: adopt the change, adjust it, or drop it, and begin again.

Deming preferred the word "study" to "check" because the point is to learn why the result came out as it did, not merely to confirm that a task was completed. The cycle's strength is its modesty. Many small changes, each one understood, beat an occasional overhaul that nobody can evaluate.

## The Upgrade

The cycle tells you how to improve. It is silent on two things a marketing operations owner needs: what to look at when choosing the improvement, and when to remove something. Add a scorecard for the first and a prune rule for the second.

### The five-number scorecard

Each number tests a different part of the system built across this track.

| # | Number | How to get it | It is telling you |
| --- | --- | --- | --- |
| 1 | **Median speed to lead** | Median time from inquiry to first human attempt, working hours and after hours separately | Whether inquiries reach a person quickly |
| 2 | **Next-step coverage** | Open records with an owner and a dated, non-overdue next step, divided by all open records | Whether the pipeline is being worked or just stored |
| 3 | **Data completeness** | Share of records created this quarter with every must-have field filled (source, stage and your two or three key fields) | Whether automation has trustworthy inputs |
| 4 | **Automation error count** | Failed runs, failed syncs and postmortems this quarter | Whether the system is stable |
| 5 | **Handoff compliance** | Share of handed-over leads actioned within the time marketing and sales agreed | Whether the teams keep their promises |

Read each against last quarter, not against an outside benchmark. Your own trend is the only comparison that uses the same definitions. Mark each number better, flat or worse.

### One improvement, framed as a cycle

Pick the single worst-trending number and write the improvement like this:

```
Plan:    The change we will make, on which segment
Predict: Number X will move from __ to __ by [date]
Do:      Owner, start date, small scale first
Study:   On [date], compare result with prediction.
         If different, why?
Act:     Adopt / adjust / abandon
```

The prediction is what turns activity into learning. If you guess that a change will lift next-step coverage from 62 to 80 percent and it reaches 64, your theory of the problem was wrong, and that is worth knowing.

One improvement only. A team that commits to four finishes none and cannot tell which caused what.

### The prune rule

Go through three lists: automations, custom fields, and tools or integrations. For each item, ask two questions.

1. **Does it have a named owner who still works here?**
2. **Has it been used since the last review?** For an automation, anyone entered. For a field, it was filled on new records or referenced by a segment, route, score or report. For a tool, someone logged in for a real task.

A "no" to either puts the item on the prune list. Then follow the same sequence every time:

- **Switch off, do not delete.** Pause the automation, hide the field, downgrade or disconnect the tool.
- **Log it** with the date and who did it.
- **Wait one quarter.** If nobody asks for it, delete or cancel at the next review, after exporting any data you are obliged or likely to need.

Two exceptions are worth writing into the rule. Automations that are rare by design, such as an annual renewal reminder, pass on ownership alone. And anything that stores consent or opt-out records is never pruned on usage; check your retention obligations, which vary by country.

## How to Apply It

1. **Book 90 minutes** in the first two weeks of each quarter with whoever owns marketing, sales and the CRM.
2. **Pull the five numbers beforehand** and put them beside last quarter's in one table.
3. **Spend 20 minutes on the scorecard**: mark each better, flat or worse, and agree the worst trend.
4. **Spend 20 minutes writing one PDSA plan** with a prediction, an owner and a study date.
5. **Spend 40 minutes on the prune lists**, applying the two questions without debate. Disputed items get an owner on the spot or go on the list.
6. **Use the last 10 minutes** to study last quarter's improvement against its prediction and record adopt, adjust or abandon.

## Worked Example

*Hypothetical business; numbers are illustrative.* Spokewise sells inventory software to independent bike shops. Its three-person revenue team holds a first review.

The scorecard: median speed to lead 9 minutes in hours and 14 hours after hours, next-step coverage 58 percent, data completeness 91 percent, 7 automation errors, handoff compliance 84 percent. With no prior quarter, they compare against their own targets and agree coverage is the weakest.

Their plan: create a task automatically whenever a deal changes stage, for the trial-stage segment only. Prediction: coverage in that segment, which also stands at 58 percent, rises to 85 percent within six weeks. Study date set.

The prune pass covers 31 automations, 74 custom fields and 9 tools. Six automations have had no entries all quarter; one is the annual pre-season stocking campaign and stays. Five are paused. Nineteen fields are empty on every record created this quarter and are hidden. A webinar tool nobody has opened since spring is downgraded to its free tier.

At the next review, trial-stage coverage is 71 percent, not 85. Studying why, they find tasks were being created but closed without a new one being set. They adjust: closing a task now requires a next date. Nobody asked for any pruned item, so the five automations and nineteen fields are deleted.

## Common Mistakes

- **Reviewing twenty metrics.** The meeting becomes a reporting session. Five numbers, one decision.
- **Changing the definitions between quarters.** The trend becomes meaningless. Write each definition down and keep it.
- **Skipping the prediction.** Without one, any outcome looks like success.
- **Deleting on the day.** Switch off and wait a quarter so mistakes are recoverable.
- **Keeping things "just in case".** If it matters, someone will own it. Assign the owner or prune it.

## Action Step

Create a one-tab scorecard with the five numbers as rows and columns for this quarter, last quarter and trend. Fill in whichever numbers you can pull in 15 minutes, and note beside each missing one what you would need to measure it.

## Quiz

### Q1. Your scorecard shows speed to lead improved, completeness flat, and handoff compliance down from 90 to 72 percent. What should the quarter's improvement target?
- [ ] Speed to lead, to build on the momentum of the one number that is already improving
- [ ] All three, to save time
- [x] Handoff compliance, with a written prediction
- [ ] Nothing until next quarter confirms the trend

**Why:** The review commits to one improvement on the worst-trending number, framed with a prediction so the result can be studied.

### Q2. An automation had no entries this quarter and its owner has left. Following the prune rule, what happens first?
- [x] Pause it, log the date, and delete at the next review if nobody asks for it
- [ ] Delete it immediately, since an automation with no owner and no entries cannot be missed
- [ ] Leave it running in case it is needed
- [ ] Rebuild it with a new name

**Why:** The rule is switch off, log and wait one quarter, which makes a wrong call recoverable.

### Q3. You predicted a change would raise next-step coverage from 60 to 85 percent; it reached 63. What does the Study step ask of you?
- [ ] Declare a small win and move to the next project
- [ ] Repeat the same change at larger scale
- [ ] Drop the metric because it is hard to move
- [x] Work out why the result differed from the prediction before deciding to adopt, adjust or abandon

**Why:** Studying the gap between prediction and result is where the learning is; it reveals whether your theory of the problem was right.
