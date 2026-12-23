---
id: "marketing-automation/ai-steps-with-human-in-the-loop"
title: "Add AI Steps to Automations Without Losing Control of the Output"
track: "marketing-automation"
module: 8
order: 4
level: "advanced"
summary: "Wire an AI step into a workflow with defined inputs, a fixed set of allowed outputs, a fallback path and a review rule, so a wrong answer is caught before a customer sees it."
objectives:
  - "Decide which jobs an AI step may do inside an automation and which stay with a person"
  - "Constrain AI output to fixed options written to a CRM field, with a fallback for anything else"
  - "Set a weekly sampling routine and a review gate for customer-facing output"
builds_on:
  - "Ethan Mollick — Co-Intelligence: be the human in the loop"
tags: ["ai-automation", "human-in-the-loop", "workflow-design", "guardrails", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

Every other step in your automation does the same thing every time. An AI step does not: it produces an answer that is usually good and occasionally wrong in a confident, fluent way. Treat it as a capable but unsupervised junior placed in the middle of a production line. The design question is not how clever the step is. It is what happens downstream when it is wrong.

## The Baseline

In *Co-Intelligence*, Ethan Mollick offers a few working principles for using AI. One is to be the human in the loop. Current models can state false things convincingly, so a person should stay involved: directing the work, checking what comes back, and remaining accountable for it. He presents this as a way to get more from the tools, not as a reason to avoid them, and expects the right form of involvement to shift as models improve.

The advice fits someone working with an assistant in a chat window, where the person reads every answer as it arrives.

## The Upgrade

Inside an automation, nobody reads every answer. The workflow fires at 2 a.m. and passes the output straight to the next step. "Stay in the loop" has to be built into the plumbing, or it does not exist. Five rules do that.

### Rule 1: Give AI the reading and drafting, not the sending

| Job | AI step alone? |
| --- | --- |
| Classify an inbound message into a category | Yes |
| Summarize a call note or form answer for the owner | Yes |
| Extract a detail, such as a date or product mentioned | Yes, with a fallback |
| Draft a reply for a person to approve | Yes, as a draft |
| Send a message to a customer unreviewed | No |
| Change a price, promise, refund or contract term | No |

The first four are internal: an error costs a few minutes. The last two are external: an error costs trust.

### Rule 2: Define the inputs

Pass the step only the fields it needs for the job, named explicitly. Fewer inputs mean fewer ways to go wrong and less personal data sent to a third party. Check what your provider does with submitted data and what your privacy notice permits; rules differ by country, and this is not legal advice.

### Rule 3: Fix the outputs

Do not let the step write free text into a field that drives logic. Give it a closed list and store the result in a picklist field:

```
Allowed output, exactly one of:
  quote_request | service_issue | billing | supplier | other | unsure
```

Then add a validation step after it: if the value is not on the list, treat it as `unsure`. A branch can act on six known values. It cannot act on a paragraph.

### Rule 4: Always build the fallback path

Three situations need a route: the AI step errors or times out, the output fails validation, or the answer is `unsure`. In every case the record goes to a human queue with the original message attached, and the automation continues without the AI's contribution. The system must work, more slowly, if the AI step is deleted.

A caution on confidence scores. If you ask a model how sure it is, the number it returns is not a measured probability. Offering an explicit `unsure` option, and sending short or ambiguous inputs to the human queue by rule, is more dependable than trusting a self-reported score.

### Rule 5: Sample weekly, and gate anything customer-facing

Each week, pull a random sample of the step's outputs, 20 is a workable number, and have a person mark each correct or incorrect against the original input. Record two figures: **agreement rate** (share the reviewer agrees with) and **fallback rate** (share routed to `unsure` or failed). A falling agreement rate, or a fallback rate that climbs, means the inputs have changed or the step needs rework.

For drafts, the gate is simple: the draft is saved to a task or a draft field, and a named person presses send. Track how often they edit before sending. Heavy editing means the step is not saving time; almost no editing across many weeks is evidence, though never proof, that a narrow category could be trusted further.

How to write the instruction itself belongs to the AI track. This lesson is about what surrounds it.

## How to Apply It

1. **Pick one internal job** with real volume: classifying or summarizing is the safest start.
2. **List the exact input fields** and remove any the job does not need.
3. **Create the picklist field** with your allowed values plus `other` and `unsure`.
4. **Add the validation step** that converts anything off-list to `unsure`.
5. **Build the fallback branch** to a human queue for errors, invalid output and `unsure`.
6. **Run it in shadow mode for two weeks**: the AI writes its value, but people still do the job by hand. Compare the two.
7. **Switch on the branch logic** only if agreement is high enough for the cost of an error, then keep the weekly sample.

## Worked Example

*Hypothetical business; numbers are illustrative.* Halden Mechanical maintains heating and cooling systems for commercial buildings. About 60 messages a week arrive through one "contact us" form, and the office manager sorts them by hand, which delays urgent breakdown reports.

The marketer adds an AI step that reads the message text and building type and returns one of: `breakdown`, `maintenance_quote`, `billing`, `supplier`, `other`, `unsure`. A second AI step writes a two-line summary into a note for the assigned person. Neither sends anything to the customer.

In two weeks of shadow mode, the office manager's own sorting matches the AI on 108 of 120 messages. Nine of the twelve mismatches are messages the AI labelled `maintenance_quote` that mention a unit currently not working. The team does not just accept the miss rate. They add a rule before the AI step: any message containing words such as "not working", "down" or "leak" goes to the breakdown queue regardless of the label. The cheap deterministic rule covers the expensive error.

After launch, `breakdown` creates an urgent task for dispatch; `unsure` and failures go to the office manager's queue. The Friday sample of 20 becomes a standing ten-minute task.

## Common Mistakes

- **Letting free text drive a branch.** Use a closed list and validate it.
- **No path for failure.** If the AI service is down, leads must still reach a person.
- **Skipping shadow mode.** Without a comparison against human judgment you have no baseline to measure drift against.
- **Auto-sending because drafts looked good for a week.** Keep the gate for anything involving price, commitments, complaints or sensitive topics.
- **Using AI where a rule would do.** A keyword or field condition is cheaper, predictable and testable. Reach for AI only when the input is genuinely unstructured.

## Action Step

Choose one inbox or form whose messages you sort by hand. Write the closed list of categories you actually use, add `other` and `unsure`, and sketch the fallback branch: who receives `unsure`, and what they see.

## Quiz

### Q1. An AI step classifies inbound messages, and the next step branches on the result. What most reduces the risk of a wrong branch?
- [ ] Asking the model to explain its reasoning at length and storing the explanation beside the result
- [x] Restricting output to a closed list, validating it, and routing anything else to a person
- [ ] Running the step twice and using the longer answer
- [ ] Sending the result to the customer for confirmation

**Why:** A branch can only act safely on known values; validation plus a human fallback handles everything outside them.

### Q2. After a month, reviewers send AI-drafted replies to complaint emails with almost no edits. What should you do?
- [ ] Switch complaint replies to fully automatic sending
- [ ] Stop sampling, since quality is established
- [ ] Remove the fallback path to simplify the workflow
- [x] Keep the human send gate for complaints and continue tracking the edit rate

**Why:** Complaints are high-stakes and customer-facing, so a low edit rate is useful evidence but not grounds to remove review.

### Q3. In shadow mode, most AI errors are urgent breakdowns mislabelled as routine quotes. Which fix fits this lesson best?
- [x] Add a simple keyword rule ahead of the AI step that sends likely breakdowns to the urgent queue
- [ ] Accept the error rate because it is small overall
- [ ] Remove the AI step and return to fully manual sorting
- [ ] Ask the model for a confidence score with each label and act only on those it rates above 90 percent

**Why:** A deterministic rule cheaply covers the costliest error type, while self-reported confidence is not a reliable probability.
