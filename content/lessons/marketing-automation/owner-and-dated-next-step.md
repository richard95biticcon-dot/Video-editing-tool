---
id: "marketing-automation/owner-and-dated-next-step"
title: "Give Every Open Record an Owner and a Dated Next Step"
track: "marketing-automation"
module: 2
order: 5
level: "beginner"
summary: "Enforce one owner and one future-dated next action on every open lead and deal, and build the daily view that shows every exception."
objectives:
  - "Write next steps as specific, dated actions with a single named owner"
  - "Map each pipeline stage change to an automatically created task"
  - "Build a daily exceptions view and track next-step coverage as one number"
builds_on:
  - "David Allen — Getting Things Done: every open commitment needs a defined next action held in a trusted system"
tags: ["crm", "next-action", "task-automation", "pipeline-hygiene", "follow-up"]
updated: "2026-12"
---

## The Core Idea

Leads are rarely lost in a dramatic way. They are lost when a record sits open with nobody responsible and nothing scheduled, and no one notices. Two rules prevent this: every open lead or deal has exactly one owner, and exactly one next step with a date in the future.

## The Baseline

In *Getting Things Done*, David Allen argues that an unfinished commitment keeps pulling at your attention until you do two things: decide the very **next action** it needs, and put that action in a **trusted system** you know you will look at. The next action has to be a concrete, visible thing you could start doing. "Sort out the Miller account" is a worry. "Call Miller about the delivery date" is an action.

Trust matters as much as the action. If you only half-believe your list is complete, your mind keeps its own backup copy, and you are back to relying on memory.

## The Upgrade

The method in *Getting Things Done* is built around one person managing their own commitments. A shared pipeline breaks it in three ways: a record can belong to nobody, a next action can sit in someone's private notebook where colleagues cannot see it, and nobody does a "weekly review" of the whole team's open loops. Here is the shared-pipeline version.

### Rule: one owner, one future date

A record is **covered** when it has a single named owner (a person, never a team or a shared inbox) and a next-step task whose due date is today or later. Anything else is an exception.

Write the next step so a colleague could do it if the owner were away:

```
[Verb] + [who] + [about what] + [date]
Weak:   "Follow up"
Strong: "Call Priya Nair to confirm guest numbers for the June dinner — Thu 14th"
```

"Wait for their reply" is not a next step. "Check for reply and call if none — Tue 9th" is.

### Automation: a stage change creates the next task

People forget to schedule the next step at exactly the moment they finish the last one. So the CRM does it. Each stage gets a default task, created automatically and assigned to the deal owner when a record enters that stage:

| When a record enters... | Create this task | Due |
| --- | --- | --- |
| New enquiry | Call to understand the request | Same working day |
| Requirements confirmed | Send proposal | 2 working days |
| Proposal reviewed | Call to settle open questions | 3 working days |
| Terms agreed | Send contract and deposit request | 1 working day |

Add one more automation: when a task on an open record is completed and no other open task exists, prompt the owner to set the next one before they leave the record.

### Visibility: the daily exceptions view

Build one saved view of open leads and deals that match **any** of these:

1. Owner is empty, or the owner is a deactivated user.
2. No open task exists.
3. The earliest open task is overdue.

On a healthy day the view is nearly empty. Someone is named to look at it each morning and clear it by assigning, rescheduling or closing.

### Measurement: next-step coverage

```
Next-step coverage = open records with an owner and a future-dated task / all open records
```

Work toward the high nineties as your own target. The trend matters more than the exact figure: a falling number tells you the rules are eroding weeks before lost deals would.

## How to Apply It

1. **Count your starting point.** Filter open leads and deals for those missing an owner or a future-dated task, and calculate coverage.
2. **Clear the backlog in one sitting.** For each exception: assign it, date it, or close it. Records that are honestly "not now" get a revisit date, as covered in *Build a Recycle Path So 'Not Now' Leads Never Hit a Dead End*.
3. **Make owner a required field** on leads and deals, and set a default owner for anything created by a form.
4. **Build the stage-to-task table** for your own pipeline and create one automation per row.
5. **Add the completed-task prompt** so finishing one step leads straight to scheduling the next.
6. **Save the exceptions view** and name the person who checks it every morning.
7. **Put coverage on your weekly dashboard** and discuss it only when it drops.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saffron & Slate caters corporate events and private dinners. Two event planners and the owner share a pipeline of 72 open enquiries and deals.

Nine records have no owner, most created by the website form before anyone set a default. Twenty-three have no task at all. Fourteen have tasks more than a week overdue, mainly "follow up" with no detail. Some records fall into more than one group; 38 of 72 are exceptions, so coverage is 34 of 72, or 47 percent.

The team spends ninety minutes clearing the list. Eleven enquiries for dates that have already passed are closed. Six "maybe next year" contacts get revisit dates. The rest receive an owner and a written next step.

Then the machinery goes in. Form enquiries default to the planner on rota that week. Entering *Tasting booked* creates "Confirm dietary requirements with client" due two days before the tasting. Entering *Quote reviewed* creates a call task due in three working days. The owner checks the exceptions view each morning.

Four weeks later the view shows three records and coverage is 66 of 69, about 96 percent. The more telling change is in the task text: "follow up" has been replaced by entries like "Email Tomas the revised canapé menu and ask for final headcount — Mon 3rd", which either planner can pick up when the other is at an event.

## Common Mistakes

- **Assigning records to a team or shared inbox.** Shared ownership means nobody acts. Name one person, and use a rota if work must be spread.
- **Rescheduling overdue tasks without doing anything.** If a task has been pushed twice, the real next step is a decision: change the approach or close the record.
- **Writing next steps only the author understands.** Include who, about what and when, so a colleague can cover.
- **Auto-creating five tasks per stage.** One default task per stage change gets done. A pile gets ignored.
- **Building the exceptions view and never assigning a checker.** A view nobody opens is not a system. Put a name and a time on it.

## Action Step

Create the three-condition exceptions view in your CRM, or filter your spreadsheet the same way: no owner, no open task, or an overdue task. Write down the count and your coverage percentage, then fix the five oldest records on the list by assigning, dating or closing each one.

## Quiz

### Q1. A deal's only task reads "Waiting on client" with no due date. How should it be treated?
- [ ] As covered, because the next move is the client's
- [ ] As covered, as long as it has an owner
- [x] As an exception until it has a dated action such as checking for a reply and calling if there is none
- [ ] As closed lost, because the client has gone quiet

**Why:** Waiting is not an action and has no date, so nothing will bring the record back to anyone's attention. A dated check turns the wait into a commitment the system can track.

### Q2. A rep completes the "Send proposal" task. The deal has not changed stage and now has no open tasks. What should the system do?
- [ ] Nothing until the stage changes
- [x] Prompt the owner to set the next dated step before leaving the record
- [ ] Reassign the deal to a manager
- [ ] Move the deal to the next stage automatically

**Why:** The gap between finishing one step and scheduling the next is where records go quiet. Prompting at completion closes it without pretending the buyer has advanced.

### Q3. Coverage has slipped from 97 to 84 percent over three weeks, though no deals have visibly been lost. What is the right reading?
- [ ] It is noise, because revenue has not changed
- [ ] The target was unrealistic and should be lowered
- [ ] More default tasks per stage are needed
- [x] It is an early warning, so open the exceptions view to see which rule is failing

**Why:** Coverage falls before losses show up in revenue. The exceptions view reveals whether the cause is unowned form leads, missing tasks or overdue ones, and each has a different fix.
