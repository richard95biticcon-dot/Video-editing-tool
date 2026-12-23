---
id: "marketing-automation/automation-anatomy-trigger-to-exit"
title: "Specify Any Automation on One Page: Trigger, Conditions, Action, Exit"
track: "marketing-automation"
module: 6
order: 1
level: "intermediate"
summary: "Write a one-page spec for any automation that names its trigger, conditions, action, goal, exit, re-entry rule, suppression list and owner before you open the builder."
objectives:
  - "Translate motivation, ability and prompt into the trigger, action and goal of an automation"
  - "Write entry, re-entry, goal and exit rules that stop messages the moment a person acts"
  - "Complete a one-page automation spec with a suppression list and a named owner"
builds_on:
  - "BJ Fogg — the Fogg Behavior Model: behavior happens when motivation, ability and a prompt converge"
tags: ["automation-spec", "triggers", "exit-rules", "behavior-model", "workflow-design"]
updated: "2026-12"
---

## The Core Idea

An automation is a bet that a specific person, at a specific moment, is ready to take one specific step. Most broken automations are not broken technically. They were never fully specified: nobody decided who should not enter, when people leave, or whether they can come back. Write those decisions on one page first and the build becomes the easy part.

## The Baseline

BJ Fogg, a behavior scientist at Stanford, proposes that a behavior happens when three things are present at the same moment: **motivation** (the person wants to do it), **ability** (it is easy enough to do) and a **prompt** (something tells them to do it now). If any one is missing, the behavior does not happen.

Two consequences matter for marketers. First, a prompt sent to someone with no motivation is an annoyance, and a prompt sent to a motivated person facing a hard task produces frustration. Second, motivation is the hardest of the three to change from outside, so Fogg's practical advice leans toward making the behavior easier and timing the prompt well rather than trying to talk people into wanting something.

## The Upgrade

Fogg's model describes people. An automation tool asks you different questions: what starts this, what does it send, when does it end. The upgrade is a direct translation between the two, plus three fields that every tool lets you leave blank.

| Model element | Automation element | The question to answer |
| --- | --- | --- |
| Motivation | **Trigger** and **conditions** | What did the person do that is evidence they want this now? |
| Ability | **Action design** | What is the single next step, and how few taps does it take? |
| Prompt | **The message and its timing** | What arrives, on which channel, how soon after the trigger? |
| Behavior done | **Goal** | Which recorded event proves they acted, and removes them at once? |

Three rules follow from the translation.

**A trigger must be evidence, not a guess.** "Viewed the pricing page twice in a week" is evidence of motivation. "Has been on the list for 30 days" is a calendar date. Date-based triggers are fine for reminders, but do not write sales copy as if the person had just shown interest.

**Every automation needs a goal that pulls people out.** The goal is the behavior you were prompting. The moment it is recorded, the person exits, even if four steps remain. An automation with no goal keeps prompting people who have already acted.

**Fill the three fields the tool lets you skip:**

- **Re-entry rule.** Can the same person go through again? Choose one: never, after a set number of days, or every time the trigger fires. The tool's default is rarely what you would choose on purpose.
- **Suppression list.** Who must never enter or must be removed mid-flow: existing customers, people in an open sales conversation, anyone with an unresolved complaint, anyone who opted out of that channel.
- **Named owner.** One person, not a team, who gets the errors and answers the question "what does this do?"

### The one-page spec

```text
AUTOMATION SPEC
Name:
Purpose (one sentence):
Owner (one person):

ENTRY
Trigger (observable event):
Conditions (must also be true):
Suppression (never enter / remove if):
Re-entry: never | after __ days | every time

ACTION
Step 1 (channel, delay, the one next step asked for):
Step 2:
Step 3:

EXIT
Goal (event that removes them immediately):
Other exits (replied, opted out, time limit of __ days):
What happens after exit (field updated, task created, nothing):

MEASURE
Goal rate = people who reached the goal / people who entered
Review date:
```

If you cannot fill a line, you have found a decision that would otherwise be made by a default setting.

## How to Apply It

1. **Pick one automation**, live or planned, and write its purpose in one sentence that names the behavior you want.
2. **Write the trigger as an event a system can observe.** If you wrote a feeling ("is interested"), replace it with the action that shows the feeling.
3. **Add conditions and suppression.** Ask who would be confused, annoyed or insulted to receive this, and exclude them by a field value.
4. **Design each step around ability.** One ask per message, a link that lands on the exact page, details already filled in where possible.
5. **Define the goal event and confirm the tool can detect it.** If the goal happens in another system, such as a booking tool or payment processor, check that the event reaches your automation platform.
6. **Choose the re-entry rule, set a time-limit exit and name the owner.**
7. **Calculate goal rate after two to four weeks** and review the spec on the date you wrote down.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wheel & Ember is a pottery studio that sells six-week beginner courses at $240. People often start the booking form, pick a course date and leave before paying. The owner, Dara, has a "booking reminder" flow that someone built two years ago. It sends three emails over nine days to anyone who opened the booking page.

Filling in the spec exposes the problems. The trigger is a page view, which is weak evidence. There is no goal, so people who paid an hour later still get all three emails. Re-entry is set to every time, so a regular who checks the schedule monthly gets the series monthly.

The rewritten spec:

- **Trigger:** booking form started and a course date selected.
- **Conditions:** payment not completed after 45 minutes.
- **Suppression:** currently enrolled students; anyone with an open refund request.
- **Re-entry:** after 30 days.
- **Step 1 (email, 45 minutes):** a link back to the form with the chosen date and name already filled in, plus the number of places left taken from the live booking system.
- **Step 2 (email, 2 days):** answers to the two questions beginners ask most: what to wear and whether they need any experience.
- **Goal:** payment received for any course. Exit immediately.
- **Other exits:** reply to any email (creates a task for Dara); seven days elapsed.
- **Owner:** Dara.

In the first month 60 people enter and 21 reach the goal, a goal rate of 35 percent. Nobody who has paid gets a reminder.

## Common Mistakes

- **Starting in the builder.** The canvas invites you to add steps before you have decided the exit. Write the page first.
- **Treating "end of sequence" as the exit.** That is where people fall out when nothing worked. The goal is the exit you want.
- **Using an open or a page view as proof of motivation.** These are weak and, with privacy features that pre-load email, often unreliable. Prefer actions the person clearly took.
- **Naming a team as owner.** A shared inbox owns nothing. Put one name on the page.
- **Showing availability you made up.** If a message says places are limited, the number must come from real inventory.

## Action Step

Open the automation that sends the most messages in your account. Copy the spec template into a document and fill in every line from what the automation does today, not what you meant it to do. Circle each blank line or surprising default; those are your fix list.

## Quiz

### Q1. A flow reminds trial users to connect their bank account. Users who connect it on day one still receive reminders on days three and five. What is missing from the spec?
- [ ] A longer delay between steps
- [x] A goal event that removes people as soon as the account is connected
- [ ] A second channel for the reminders
- [ ] A stricter re-entry rule

**Why:** The behavior being prompted has already happened. A goal tied to that event exits the person immediately; delays, channels and re-entry do not address it.

### Q2. Which trigger is the strongest evidence of motivation for a "request a quote" follow-up?
- [ ] The contact was added to the newsletter list 14 days ago
- [ ] The contact opened the last two emails
- [ ] The contact matches your ideal customer profile
- [x] The contact began the quote form and entered project details but did not submit

**Why:** Starting the quote form is a deliberate action toward the exact behavior. A date, an open or a fit attribute shows nothing about wanting a quote now.

### Q3. Your goal rate is low even though the trigger is clearly a strong signal. Following the model, what do you examine next?
- [x] Whether the step you ask for is easy enough: the landing page, the number of fields, the number of taps
- [ ] Whether to add three more reminder messages
- [ ] Whether to remove the suppression list so more people enter
- [ ] Whether to switch the owner

**Why:** If motivation is present and the prompt arrives, the remaining element is ability. Make the next step easier before sending more prompts.
