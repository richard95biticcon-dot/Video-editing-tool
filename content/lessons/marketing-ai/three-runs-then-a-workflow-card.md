---
id: "marketing-ai/three-runs-then-a-workflow-card"
title: "From One-Off Prompt to System: Run It Three Times, Then Write the Workflow Card"
track: "marketing-ai"
module: 7
order: 1
level: "intermediate"
summary: "Turn an AI task you keep repeating into a one-page workflow card a colleague can run to the same standard, with a change log that makes every prompt edit deliberate."
objectives:
  - "Decide when a repeated AI task is ready to be documented using the three-manual-runs rule"
  - "Write a workflow card with trigger, inputs, context files, prompt, checks, destination, owner and version"
  - "Keep a change log so prompt edits can be explained, tested and reversed"
builds_on:
  - "Michael Gerber — The E-Myth Revisited: build the business as a documented system instead of depending on one person"
tags: ["ai-workflows", "documentation", "prompt-management", "systems", "team-process"]
updated: "2026-12"
---

## The Core Idea

A prompt that lives in one person's chat history is a habit. It becomes a system when someone else can run it and get the same standard of result, and that takes more than the prompt: it takes the inputs, the context, the checks and the place the output goes. Write those down on one page, but only after the task has worked by hand three times.

## The Baseline

In *The E-Myth Revisited*, Michael Gerber argues that most small businesses are built around a skilled person who does the work, and that this is the trap. When results depend on what one person remembers and how they feel that day, the business cannot grow past that person, hand work to anyone else or deliver consistently.

His answer is to work on the business as well as in it: treat it as a prototype that could be handed to someone else, and document how each piece of work is done so that ordinary people can produce a reliable result by following the system. The document is the asset. The individual's talent goes into designing the system, where it helps every run.

## The Upgrade

Gerber's manual was written for work done by people following steps. AI work has a different shape, and three things go wrong when you document it the old way.

**1. Saving the prompt is not saving the system.** A prompt on its own leaves out the parts that produced the good result: which export you pasted in, which context files were attached, what you checked before using the output, and where it went next. The workflow card records all eight parts:

```text
WORKFLOW CARD
Name:
Trigger:        the event or date that starts a run
Inputs:         what is supplied each run, and where to get it
Context files:  the standing files attached, with their dates
Prompt:         the full text, with [INPUT] placeholders
Checks:         3-5 pass or fail tests applied to the output
Destination:    where the approved output goes, and who is told
Owner:          one named person who answers for the result
Version:        v1.0, with the date
```

**2. Document what worked, not what you imagine will work.** A card written after one lucky run records an accident. The **three-manual-runs rule**: run the task by hand three times, on three different real inputs, and keep notes each time on what you added, corrected or checked. The card is written from those notes. Steps you did all three times go on the card. Something you did once is either an edge case to note or a fluke to leave out. If the three runs needed three different prompts, the task is not stable enough to standardize yet.

**3. Prompts change silently unless you make change visible.** A manual step changes rarely and obviously. A prompt gets tweaked in seconds, and a tweak that fixes one output can quietly worsen the next ten. So every card carries a change log:

| Version | Date | What changed | Why | Result on the saved test inputs |
| --- | --- | --- | --- | --- |
| v1.1 | date | One line | The defect it fixes | Better, same or worse |

Keep the three inputs from your manual runs as saved test inputs. Before a change is accepted, rerun them. The previous version of the prompt stays on file, so reversing a bad edit takes a minute.

The test of a finished card is the **handover test**: a colleague who has never done the task runs it from the card alone, and the output passes the checks without them asking you a question.

## How to Apply It

1. **Pick a task you have already repeated.** Choose something you do with AI at least twice a month where the output has been good.
2. **Run it by hand three times on different real inputs.** After each run, note every instruction you added, every correction you made and everything you looked at before trusting the output.
3. **Fill in the card from the notes.** Paste the full prompt as it stood on the third run and replace the changing parts with placeholders.
4. **Turn your corrections into checks.** Each thing you fixed or verified becomes a pass or fail test, written so that two people would give the same answer.
5. **Name one owner and set v1.0.** Shared ownership means nobody updates the card.
6. **Run the handover test.** Every question your colleague asks is a gap in the card. Fix the card, not the colleague.
7. **Log every later change** with its reason and the result on the saved test inputs.

## Worked Example

*Hypothetical business; details are illustrative.* Ropeworks is a group of three indoor climbing gyms. Each Monday the marketing lead, Dana, turns the previous week's member feedback forms into a short email telling members what was raised and what the gyms did about it. She has been doing it with an AI model from memory, and when she was away the email went out with a promise the gym manager had never agreed to.

Dana runs the task by hand for three weeks and keeps notes. All three weeks she pasted the form export, attached the voice file and removed members' names first. All three weeks she checked that each action in the email appeared in the managers' action list. Once, she rewrote a line about a billing complaint; she records that as an edge case.

Her card:

- **Trigger:** Monday, after the feedback export is available.
- **Inputs:** the week's feedback export with names removed; the managers' action list.
- **Context files:** voice file; gym facts sheet (opening hours, locations).
- **Prompt:** the third-run prompt with placeholders for both inputs.
- **Checks:** every action stated appears in the managers' list; no member is identifiable; billing or injury comments are left out and passed to the manager; under 250 words.
- **Destination:** email tool as a draft; gym managers are told it is ready.
- **Owner:** Dana. **Version:** v1.0.

A coordinator runs it the next Monday and asks one question: where does the action list live? Dana adds the location to the card. Two weeks later she edits the prompt to group feedback by gym, reruns the three saved weeks, sees no check fail and logs v1.1.

## Common Mistakes

- **Documenting after the first good output.** One run cannot tell you which steps mattered. Do all three before writing anything formal.
- **Leaving the checks in your head.** If the card says only that the output should be reviewed, each person reviews differently. Write tests with a yes or no answer.
- **Editing the prompt in place.** Without the old version and a reason, you cannot tell whether a change helped. Log it and keep the previous text.
- **Naming a team as owner.** Put one person's name on the card and let them delegate runs.
- **Writing a card for a task you do twice a year.** The card costs time to keep current. Save it for work that repeats often enough to repay that.

## Action Step

Choose one AI task you have done at least three times. Copy the eight-line card template into a document and fill in every line from memory in 15 minutes. Mark each line you could not complete with confidence. Those gaps are the notes to take on your next manual run.

## Quiz

### Q1. You wrote a prompt yesterday that produced an excellent competitor summary on the first try. What should you do before writing a workflow card for it?
- [ ] Write the card now while the details are fresh
- [ ] Share the prompt with the team so they can start using it
- [x] Run it by hand on two more different real inputs and note what you add, fix and check each time
- [ ] Ask the model to write the card from the conversation

**Why:** One run cannot separate the steps that mattered from luck. Three runs on different inputs show which steps are stable enough to standardize.

### Q2. A colleague runs your card and the output is fine, but they had to message you twice to find the right export and the latest voice file. What does this tell you?
- [x] The card failed the handover test and the inputs and context file lines need fixing
- [ ] The colleague needs more training on the tools
- [ ] The prompt needs to be rewritten
- [ ] Nothing, because the output passed the checks

**Why:** The standard is that someone can run the task from the card alone. Each question asked is information missing from the card.

### Q3. You shorten a prompt to stop it over-explaining. The next output looks better. What is the right way to accept the change?
- [ ] Replace the old prompt, since the output improved
- [ ] Keep both prompts and let each person choose
- [ ] Wait a month and see whether anyone complains
- [x] Rerun the saved test inputs, log the change with its reason and result, and keep the old version on file

**Why:** A change that improves one output can worsen others. Rerunning saved inputs shows the wider effect, and the log plus the old version makes the edit reversible.
