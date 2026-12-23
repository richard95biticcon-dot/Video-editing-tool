---
id: "marketing-automation/automation-register-and-naming"
title: "Document Every Automation in a Register Anyone Can Read"
track: "marketing-automation"
module: 8
order: 1
level: "intermediate"
summary: "Build a one-row-per-automation register and a naming convention, then prove they work by having someone who built nothing explain an automation from the register alone."
objectives:
  - "Create an automation register that records purpose, trigger, owner, linked assets and last review date"
  - "Name automations so the list sorts itself by lifecycle stage and channel"
  - "Run a handoff test that shows whether your documentation works without the builder in the room"
builds_on:
  - "Sam Carpenter — Work the System: written working procedures for every recurring process"
tags: ["documentation", "automation-register", "naming-conventions", "marketing-ops", "handoffs"]
updated: "2026-12"
---

## The Core Idea

An automation nobody can explain is a liability, even while it works. The moment its builder is on holiday, leaves, or simply forgets, the team can neither fix it nor safely switch it off. A register, one readable row per automation, turns private knowledge into shared property, and it is the cheapest insurance your system will ever get.

## The Baseline

In *Work the System*, Sam Carpenter argues that a business is a collection of separate systems, and that most recurring trouble comes from systems that run on habit and memory. His remedy is to write each recurring process down as a working procedure: a plain, step-by-step document that the people doing the work help write, that is kept where they can reach it, and that is revised whenever someone finds a better way. Once the procedure exists, the result stops depending on who happens to be on shift.

Carpenter wrote mainly about tasks people perform. Think of answering a call, closing the books or handling a complaint: the procedure describes what a person should do.

## The Upgrade

Automations break two assumptions behind a written procedure.

First, **nobody performs them**, so nobody rereads the instructions. A manual step gets checked against its procedure every time a person follows it. An automation runs out of sight for months.

Second, **they change faster than a document does**. Someone edits a delay or swaps an email on a Tuesday afternoon and the description is wrong by Wednesday.

So do not write a long procedure per automation. Keep a register that describes what each one is *for* and what it *touches*, and let the tool itself hold the step-by-step detail. Three parts make it work.

### 1. The register: nine columns, one row each

| Column | What goes in it |
| --- | --- |
| Name | The exact name used in the tool |
| Purpose | One sentence: who it serves and what should be true afterwards |
| Trigger | The observable event that starts it |
| Exit | What removes a person early |
| Owner | One named person, not a team |
| Linked assets | Forms, lists, emails, SMS templates, fields it reads or writes |
| Tool | Where it lives |
| Status | Live, paused or retired |
| Last reviewed | Date and initials |

The Linked assets column is the one people skip and the one that matters most. It answers the question that causes most accidental breakage: "If I change this form or delete this field, what stops working?"

### 2. A name that sorts itself

Use a fixed pattern so an alphabetical list becomes a map of the customer journey:

```
[stage number]-[stage] | [channel] | [audience or trigger] | [what it does]

1-Lead | Email | Guide download | Deliver PDF and intro
2-MQL  | SMS   | Quote request  | Confirm and book call
4-Cust | Email | First purchase | Onboarding, 3 steps
9-Ops  | Task  | Any stage      | Alert on missing owner
```

The leading number forces lifecycle order. The channel is second because the next question is always "what else is this person receiving by text?" Use the same pattern for the emails and templates inside each automation, so a stray asset can be traced to its parent.

### 3. The handoff test

Documentation is only proven by a reader. Give someone who did not build the automation the register row and nothing else, and ask four questions:

1. Who enters this, and what causes it?
2. What do they receive, and on which channel?
3. What makes them leave early?
4. If it stopped tomorrow, who would notice, and what would you check first?

If they cannot answer all four in about two minutes, the row fails. Fix the row, not the reader. Then make the register part of the work: no automation goes live or gets edited without its row being created or re-dated.

## How to Apply It

1. **Export or list every automation** in every tool, including paused ones and the ones inside your form builder, scheduler and chat widget.
2. **Create the register** as a shared sheet with the nine columns. Fill in Name, Tool and Status for everything first; that alone usually takes under an hour.
3. **Assign owners.** Anything nobody will claim gets the status "orphan" and goes to the top of the list for review.
4. **Write Purpose, Trigger and Exit** for live automations, starting with those that touch new leads or paying customers.
5. **Rename to the convention**, one stage at a time. Check that reports or integrations do not rely on the old names before changing them.
6. **Run the handoff test** on your three most important automations and rewrite any row that fails.
7. **Add the rule** to your launch routine: the register row is updated in the same sitting as the change.

## Worked Example

*Hypothetical business; details are illustrative.* Tidewater Physio runs three physiotherapy clinics. Its marketing coordinator built 23 automations over two years with names like "New flow v2" and "Reminder COPY". She is about to go on leave for four months, and the clinic manager, Dario, will cover.

They list all 23 in a sheet. Four turn out to be paused tests and two are duplicates sending the same reminder. Six have no clear purpose; these are marked orphan. The remaining live ones are renamed, for example "Reminder COPY" becomes "3-Booked | SMS | Initial assessment | Reminder 24h and 2h".

Then Dario takes the handoff test on the row for the post-treatment review request. He can say who enters and what they receive. He cannot say what removes someone early. Checking the tool, they find nothing does: a patient who files a complaint still gets asked for a review. They add an exit for any open complaint ticket and record it in the Exit column. The test found a real fault, not just a thin description.

## Common Mistakes

- **Documenting every step in prose.** It goes stale within weeks. Record purpose, trigger, exit and assets, and let the tool show the steps.
- **Listing a team as owner.** "Marketing" cannot be asked a question. Name one person and a backup if you need one.
- **Renaming everything in one afternoon.** Names can be referenced by reports and integrations. Rename in batches and check after each.
- **Deleting orphans on sight.** Pause first, note the date in the register, and retire only after a full cycle passes with no one missing it.
- **Treating the register as a project.** It is a habit. If rows are not updated at the moment of change, it stops being trusted and then stops being read.

## Action Step

Open a blank sheet, add the nine column headings, and enter your five highest-volume automations with every column filled. Then hand one row to a colleague, ask the four handoff questions, and rewrite whatever they could not answer.

## Quiz

### Q1. A colleague wants to delete a custom field called "Preferred clinic". Which register column tells you whether that is safe?
- [ ] Purpose
- [ ] Last reviewed
- [x] Linked assets
- [ ] Status

**Why:** Linked assets lists the fields each automation reads or writes, so it shows what depends on the field before anything is removed.

### Q2. During a handoff test, the reader cannot say what removes a contact from a sequence early. What is the right response?
- [x] Check the automation for its exit conditions, fix any gap, and rewrite the row
- [ ] Give the reader access to the tool so they can look up the exit logic themselves next time
- [ ] Add a longer step-by-step description of every email
- [ ] Accept it, since only the builder needs to know the exit logic

**Why:** A failed question points to either a missing description or a missing exit; both need fixing, and the row must stand on its own.

### Q3. Why does the naming convention begin with a stage number rather than the channel or the creation date?
- [ ] Tools require names to start with a number
- [ ] Dates are unreliable in most platforms
- [ ] Channels change too often to be worth recording
- [x] It makes an alphabetical list follow the customer journey, so gaps and overlaps at each stage are visible

**Why:** Sorting by lifecycle stage lets anyone scan what happens to a person in order, which is how overlaps and missing steps get noticed.
