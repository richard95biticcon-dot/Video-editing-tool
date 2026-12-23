---
id: "marketing-automation/fix-the-process-before-you-automate"
title: "Fix the Process Before You Automate It"
track: "marketing-automation"
module: 1
order: 4
level: "beginner"
summary: "Pass any follow-up process through four gates (eliminate, simplify, standardize, automate) and a ten-lead readiness test before you configure a single tool."
objectives:
  - "Run a process by hand and record each step, its purpose and how long it takes"
  - "Apply the eliminate, simplify and standardize gates to remove steps that add nothing for the buyer"
  - "Use the ten-lead readiness test to decide whether a process is ready to automate"
builds_on:
  - "Michael Hammer — Reengineering Work: Don't Automate, Obliterate (Harvard Business Review, 1990): automating an outdated process only speeds up a poor process"
tags: ["process-design", "automation-readiness", "simplification", "workflow", "small-teams"]
updated: "2026-12"
---

## The Core Idea

Automation copies whatever you give it. Hand it a process with a pointless approval, a duplicated question and a step nobody can explain, and you get all three delivered instantly, every time, with no person in the way to notice. Clean the process first. Often the cleaned version turns out to need far less automation than you planned to build.

## The Baseline

In his 1990 Harvard Business Review article *Reengineering Work: Don't Automate, Obliterate*, Michael Hammer argued that companies were spending heavily on technology and getting little back because they were using it to speed up work designed for an earlier era. Layering computers on top of old procedures left the old assumptions in place. His prescription was radical: question whether each piece of work should exist at all, and redesign the process around the outcome instead of around the existing tasks.

Hammer was writing about large corporations with departments and long paper trails. The underlying warning travels well: making a bad process faster does not make it good.

## The Upgrade

A five-person team does not need a reengineering program, and "obliterate" is poor guidance when the process is a quote follow-up you invented last year. What a small team needs is a short filter and a clear test of readiness.

### Four gates, in order

Take every step of the process through these gates. A step moves to the next gate only if it survives the current one.

| Gate | Question | If the answer is no |
| --- | --- | --- |
| **1. Eliminate** | Would the buyer or the business lose anything if this step vanished? | Delete it |
| **2. Simplify** | Is this the least effort that achieves the step's purpose? | Shorten it, merge it or move it earlier |
| **3. Standardize** | Does everyone do it the same way, in the same order, with the same wording? | Agree one version and write it down |
| **4. Automate** | Does a rule decide this step, with no judgment needed? | Leave it manual, supported by a checklist |

The order is the point. Automating before standardizing produces a workflow that only matches how one person works. Standardizing before eliminating means carefully documenting steps that should not exist.

### The ten-lead readiness test

Before any tool is opened, the process must pass both conditions:

```text
1. It has been run by hand, start to finish, for 10 real leads
   using the cleaned-up steps.
2. It exists as a numbered step list in which each step has a
   trigger, an action and a definition of done.
```

Ten is small enough to finish within days or weeks for most businesses and large enough to surface the exceptions: the lead with no phone number, the one who replies before step two, the one who asks for something you do not sell. While running the ten, keep a tally of every time you had to depart from the list. If more than two or three of the ten needed a departure, the process is not standardized yet; revise the list and run more leads before automating.

If you receive only a handful of leads a month, the same test tells you something else: at that volume a checklist may be all the system you need.

## How to Apply It

1. **Pick one process with a clear start and end.** For example, "from quote request to quote sent" rather than "sales follow-up".
2. **Shadow it once.** Do it yourself or watch a colleague, and write every step as it truly happens, including waiting, copying between tools and asking someone for information.
3. **Time and label each step.** Note the minutes of work, the hours of waiting, and what the step is for.
4. **Run gates 1 to 3.** Delete, shorten and agree one version. Rewrite the list.
5. **Run the cleaned list by hand for ten real leads** and tally the departures.
6. **Check the readiness test.** If it passes, mark which surviving steps are rule-based; only those go to gate 4.
7. **Keep the numbered list.** It becomes the specification for the build and the document you return to when something breaks.

## Worked Example

*Hypothetical business; numbers are illustrative.* Oakline Kitchens designs and fits custom cabinetry, with three designers and an office manager. Quote requests take an average of six days to answer, and the owner wants to buy workflow software to fix it.

Before buying anything, the office manager shadows one request and records nine steps. Three stand out:

- **Step 3: the owner approves every request before a designer sees it.** Waiting time averages two days. In the past year he has declined almost none.
- **Step 5: the designer emails the customer asking for room dimensions and budget.** These were already on the web form, but the form notification does not include them.
- **Step 7: quotes are retyped from a spreadsheet into a document.** Each designer uses a different layout.

Through the gates:

- **Eliminate:** owner approval is removed for projects under an agreed size. The two-day wait disappears.
- **Simplify:** the form notification is changed to include every answer, so step 5 is dropped for most leads.
- **Standardize:** the designers agree one quote layout and one wording for the covering message.

The list shrinks from nine steps to five. The team runs it by hand for ten requests. Eight follow the list exactly; two needed a site visit before quoting, so a branch is written in: "If the room is not a standard rectangle, book a site visit first." Average time to quote for those ten is two days.

Only now do they look at gate 4. Two steps are rule-based: assigning the request to a designer in rotation and sending a reminder if a quote has not gone out within 48 hours. Those two get automated using a tool they already pay for. The software purchase is cancelled.

## Common Mistakes

- **Documenting the process from memory.** People describe the official version. Shadow a real case to capture what happens.
- **Keeping a step because it has always been there.** If no one can name what would be lost without it, remove it for ten leads and see.
- **Skipping the hand-run because it feels slow.** Exceptions found by hand cost minutes. The same exceptions found after automating cost customers.
- **Automating a judgment call.** If a step depends on reading the situation, it fails gate 4. Give the person a checklist instead.

## Action Step

Choose one follow-up process and write down every step from your most recent real case, including the waiting. Beside each step write E, S or K: eliminate, simplify or keep. You should have a shorter list in 15 minutes.

## Quiz

### Q1. A manager must sign off on every discount request before a quote goes out, and has approved every one for a year. Which gate deals with this step?
- [x] Eliminate, because removing it would lose nothing and save the waiting time
- [ ] Automate, by building an approval notification
- [ ] Standardize, by writing down the approval rules
- [ ] Simplify, by letting the manager approve from a phone

**Why:** A step that never changes the outcome fails the first gate; automating or streamlining it only preserves a step that should not exist.

### Q2. You ran your cleaned-up process by hand for ten leads, and six of them needed you to depart from the written steps. What should you do next?
- [ ] Automate it anyway and add branches as problems appear
- [ ] Conclude that the process cannot be systematized
- [x] Revise the step list to cover the common departures and run more leads by hand
- [ ] Add an approval step so that someone reviews each exception

**Why:** Frequent departures show the process is not yet standardized, so it fails the readiness test until the list reflects how the work really goes.

### Q3. Three people on your team each follow up on proposals in a different order with different wording. You are keen to build a workflow. What comes first?
- [ ] Build the workflow around the top performer's habits
- [ ] Buy a tool that supports three separate workflows
- [ ] Automate the reminders and leave the rest as it is
- [x] Agree one version of the steps and wording, write it down, then test it by hand

**Why:** Standardize comes before automate; without one agreed version there is no single process to build, and copying one person's habits is untested for everyone else.
