---
id: "marketing-ai/ai-task-audit-just-me-delegated-automated"
title: "The AI Task Audit: Sort Your Week Into Just Me, Delegated and Automated Work"
track: "marketing-ai"
module: 1
order: 1
level: "beginner"
summary: "Score every recurring marketing task on error cost and ease of checking, sort it into one of three bins, and pick a first AI experiment for each bin."
objectives:
  - "Inventory a week of recurring marketing tasks in a form that can be scored"
  - "Place each task in the Just Me, Delegated or Automated bin using two scores instead of instinct"
  - "Choose one experiment per bin and track hours shifted from producing to judging"
builds_on:
  - "Ethan Mollick — Co-Intelligence: always invite AI to the table, and the split of work into Just Me, Delegated and Automated tasks"
tags: ["ai-task-audit", "delegation", "workflow-design", "error-cost", "verification"]
updated: "2026-12"
---

## The Core Idea

Which of your tasks go to AI should be decided by two properties of the task, not by how you feel about the technology: how much damage a mistake would do, and how fast you could spot that mistake. Score those two things for everything you do in a week and the sorting mostly does itself. You end up with a short list of work to keep, work to hand over and check, and work to let run.

## The Baseline

In *Co-Intelligence*, Ethan Mollick gives a rule he treats as the starting point for working with AI: always invite it to the table. Try it on everything you legitimately can, because nobody hands you a map of what it is good at. You only learn the shape of its abilities inside your own job by testing it there.

He then sorts work into three kinds:

- **Just Me tasks** — work you keep, either because AI is not useful for it or because you believe a person should do it.
- **Delegated tasks** — work you hand to AI and then check carefully, because the output can be wrong.
- **Automated tasks** — work you leave to AI entirely and do not review.

The rule and the three bins are sound. What they leave open is how to decide which bin a specific task belongs in.

## The Upgrade

Without a deciding rule, people sort by mood. Enthusiasts automate the monthly board report; sceptics refuse to let AI resize a banner. The audit replaces mood with two scores.

**Score every recurring task from 1 to 3 on two questions.**

| Score | Error cost: if this went out wrong, what happens? | Check speed: how long to confirm it is right? |
| --- | --- | --- |
| 1 | Nobody outside the team notices; fixed in minutes | Under a minute, at a glance |
| 2 | Embarrassing or wasteful, but recoverable | A few minutes of careful reading or comparing |
| 3 | Lost money, a broken promise, legal or reputational harm | Slow, or needs expertise or data you do not have to hand |

**Then apply the bin rule, in this order.**

```text
1. Override: if the point of the task is that YOU did it
   (an apology, a relationship, a decision you must answer for) -> Just Me.
2. Error cost 3 AND check speed 3                      -> Just Me.
3. Error cost 1 AND check speed 1                      -> Automated, with a monthly spot check.
4. Everything else                                     -> Delegated: AI produces, you verify.
```

Three points make this stricter than the original bins.

**Automated still gets a spot check.** For marketing work that touches customers, "never look again" is too generous. A monthly sample of five outputs is cheap insurance, and a failed sample moves the task back to Delegated.

**Delegated only pays when checking is faster than doing.** If verifying the output takes as long as producing it, you have gained nothing. Either shrink the task until it is quick to check or leave it where it was.

**Re-audit every quarter.** Models and tools keep changing, so a bin assignment is a dated judgment. Put a recurring calendar entry in and rescore the tasks that sat near a boundary.

**The measure:** hours per week shifted from producing to judging. For each delegated or automated task, subtract your new time (prompting plus checking) from your old production time. If the total is not rising across quarters, the audit is a document and nothing more.

## How to Apply It

1. **List the week.** Go through your calendar, sent folder and task tool for the last seven days. Write every recurring marketing task as a verb plus an object, with rough minutes per week. Aim for 15 to 25 rows.
2. **Score error cost.** Imagine the output shipped with a mistake you did not catch. Give it a 1, 2 or 3 from the table.
3. **Score check speed.** Ask how long it would take you to confirm an AI-produced version is correct and good.
4. **Apply the bin rule** top to bottom. Write the bin next to each row.
5. **Pick one experiment per bin.** Automated: the task with the most minutes. Delegated: the task you dislike most. Just Me: one task where AI could prepare your inputs while you still do the work itself.
6. **Run each experiment for two weeks** and log old minutes against new minutes.
7. **Set the quarterly re-audit date** now.

## Worked Example

*Hypothetical business; numbers are illustrative.* Dana is the only marketer at Fernhill Veterinary Group, four clinics in one region. Her audit has 19 rows. Six of them:

| Task | Min/week | Error cost | Check speed | Bin |
| --- | --- | --- | --- | --- |
| Reformat the newsletter for the clinic lobby screens | 40 | 1 | 1 | Automated |
| Tag incoming photo submissions by species and clinic | 30 | 1 | 1 | Automated |
| Draft replies to public reviews | 90 | 2 | 2 | Delegated |
| Write the weekly pet-care email | 120 | 2 | 2 | Delegated |
| Post-surgery care instructions for the website | 45 | 3 | 3 | Just Me |
| Reply to a complaint about a pet that died in care | 20 | 3 | 1 | Just Me (override) |

The care instructions score 3 and 3: a wrong dosage or timing could hurt an animal, and Dana cannot verify clinical detail herself. A vet writes them. The complaint reply would be quick to check, but its whole value is that a person at the clinic wrote it, so the override applies.

Her three experiments: automate the lobby-screen reformat; delegate first drafts of review replies, which she edits and sends; and for the care instructions, use AI only to turn the vet's dictated notes into a clean layout, which the vet then approves.

After two weeks her log shows the screen reformat down from 40 minutes to 5, and review replies down from 90 to 35. That is 90 minutes a week shifted from producing to judging. The email experiment saved nothing because she rewrote every draft, so she splits it: AI outlines from her notes, she writes.

## Common Mistakes

- **Sorting by how boring the task is.** Dull and low-risk are different things. Score the task; do not trust the yawn.
- **Scoring check speed for an expert you are not.** Score it for the person who will really do the checking.
- **Auditing job titles instead of tasks.** "Social media" cannot be binned. "Write alt text for product images" can.
- **Treating the bins as permanent.** A task that failed in spring may work by autumn, and the reverse. Rescore on schedule.
- **Counting output instead of time shifted.** More drafts is not the goal. Fewer hours producing and better hours judging is.

## Action Step

Open a blank sheet with five columns: task, minutes per week, error cost, check speed, bin. Fill in ten tasks from the last seven days, score them, apply the bin rule, and circle one experiment in each bin. Put a re-audit date three months out in your calendar before you close the file.

## Quiz

### Q1. A task scores error cost 1 and check speed 3: a mistake would be harmless, but confirming the output is right takes you longer than doing it yourself. What does the audit say?
- [ ] Automate it, because the error cost is the lowest possible
- [ ] Keep it as Just Me, because slow checks always mean Just Me
- [x] It lands in Delegated, but only pays if you can shrink the task so the check becomes faster than the work
- [ ] Skip scoring it, since low-risk tasks do not belong in the audit

**Why:** Only a 1 and 1 qualifies for Automated and only a 3 and 3 forces Just Me, so this is Delegated, and delegation is worth it only when verifying beats producing.

### Q2. You could check an AI-drafted thank-you note to your biggest client in thirty seconds, and a typo would do little harm. Why might it still be a Just Me task?
- [x] The value of the note is that you personally wrote it, so the override applies before any score
- [ ] AI tools cannot write short personal messages
- [ ] Any task involving a client automatically scores 3 on error cost
- [ ] Notes under a hundred words are not worth delegating

**Why:** The first step of the bin rule asks whether the point of the task is that a specific person did it; relationships and accountability are kept regardless of the scores.

### Q3. Three months after your audit, which result shows it is working?
- [ ] You now produce twice as many social posts each week
- [ ] Every task on the list has moved into the Automated bin
- [ ] You have tried more AI tools than anyone else on the team
- [x] Your log shows more hours per week moved from producing to judging than last quarter

**Why:** The audit's measure is time shifted from production to judgment; volume, tool count and blanket automation say nothing about whether the sorting was right.
