---
id: "marketing-ai/failure-log-fix-the-process-not-the-draft"
title: "Fix the Process, Not the Draft: Keep a Failure Log That Improves Every Prompt"
track: "marketing-ai"
module: 8
order: 3
level: "advanced"
summary: "Log each recurring defect in AI output, trace it to one of five root causes, and turn any edit you make three times into a permanent change to the prompt or context."
objectives:
  - "Record AI output defects in a log that captures category, root cause and the fix made"
  - "Apply the three-strikes rule to convert repeated manual edits into system changes"
  - "Track edit time per asset and first-pass acceptance rate to confirm the fixes are working"
builds_on:
  - "W. Edwards Deming — Out of the Crisis: build quality into the process instead of relying on inspection"
tags: ["failure-log", "root-cause", "prompt-improvement", "quality-control", "ai-workflows"]
updated: "2026-12"
---

## The Core Idea

Every time you quietly fix an AI draft and move on, the workflow learns nothing and will hand you the same defect tomorrow. Editing is inspection. The lasting gain comes from asking why the defect appeared and changing the prompt, the context or the input so it cannot appear again.

## The Baseline

W. Edwards Deming, in *Out of the Crisis*, told manufacturers to stop depending on inspection to achieve quality. Inspection finds defects after the cost of making them has been paid, and it does nothing to stop the next one. He also held that most defects come from the system people work within, not from individual carelessness, so the job of management is to study the process and improve it continuously.

Applied to a factory, that meant fewer inspectors at the end of the line and more attention to what happens on it.

## The Upgrade

A marketer editing AI output is the inspector at the end of the line. The process upstream is the prompt, the context files, the examples and the input data. Deming's principle is clear; what is missing is the instrument that connects a defect to its cause. That instrument is a failure log.

### The log

One row per defect, written at the moment you make the edit.

| Field | What to write |
| --- | --- |
| Date and workflow | Which workflow card produced it |
| Defect | What was wrong, in one plain sentence |
| Category | One of the five below |
| Root cause | Why the system produced it |
| Fix | The change made to prompt, context file, example or input |
| Count | How many times you have now seen it |

### Five categories, five different fixes

| Category | The tell | Where the fix goes |
| --- | --- | --- |
| Missing context | The model guessed a fact it was never given | Add it to a context file |
| Unclear instruction | A reasonable person could have read the prompt that way | Rewrite the instruction |
| Wrong example | The output copies a quirk of one of your samples | Replace or vary the examples |
| Bad input | The source data was incomplete, stale or messy | Fix the input or add a check before the prompt runs |
| Model limit | The instruction is clear, the context is there, and it still fails | Add a review step, split the task, or keep it human |

Categorising matters because the instinct is always to add another line to the prompt. If the cause is a bad input, no instruction will help, and a prompt that grows by a sentence per complaint eventually contradicts itself.

### The three-strikes rule

```text
1st time: fix the draft, log the defect.
2nd time: fix the draft, raise the count, write your best guess at the root cause.
3rd time: stop. Do not ship another asset from this workflow until the fix is made
          in the system and the workflow card version is bumped.
Exception: any defect that is inaccurate or non-compliant is a system change on the 1st time.
```

### The monthly review and two metrics

Once a month, count defects by category and take the top one. Then check two numbers:

- **Edit time per asset:** minutes from receiving the draft to approving it.
- **First-pass acceptance rate:** share of outputs approved with no edit beyond trivial ones.

If the log is full of fixes and neither number moves, your fixes are aimed at the wrong causes. If "model limit" tops the list for two months, the task may be on the wrong rung of automation.

## How to Apply It

1. **Create the log** as a shared sheet with the six fields. Keep it one click from where you edit.
2. **Log while editing, not after.** Ten seconds per row. Memory rewrites defects into vague impressions.
3. **Time your edits** for one week to set a baseline for both metrics.
4. **Categorise by asking in order:** was the fact supplied? Was the instruction unambiguous? Are the examples free of this quirk? Was the input sound? Only if all four are yes is it a model limit.
5. **At the third strike, change the system** and record the fix and the new version number.
6. **Verify the fix** by rerunning the inputs that triggered the defect, plus your golden set if you have one.
7. **Hold a 20-minute monthly review:** top category, both metrics, one decision.

## Worked Example

*Hypothetical business; numbers are illustrative.* Aldergate Homes, an estate agency with three branches, uses an AI workflow to turn each valuer's notes into a property listing. Agnieszka, the marketing coordinator, edits about 30 listings a week and averages 11 minutes each. Roughly one in five goes out untouched.

After three weeks of logging she has 64 rows. The count by category:

| Category | Rows | Most common defect |
| --- | --- | --- |
| Bad input | 27 | Room sizes missing, so the draft pads with vague praise |
| Missing context | 18 | Describes commute times and schools the notes never mention |
| Wrong example | 11 | Every listing opens with the same phrase as sample two |
| Unclear instruction | 6 | Length varies widely |
| Model limit | 2 | Misreads an abbreviation in handwritten notes |

She had assumed the prompt was the problem. The log says the biggest issue is the form valuers fill in. She makes three system changes: the notes form gets required fields for room dimensions; the context pack gains a rule that location claims may come only from an approved area sheet, with anything else omitted; and the three samples are replaced with five that open differently.

A month later, average edit time is 5 minutes and just over half of listings pass untouched. The remaining top defect is now length, which becomes next month's fix.

## Common Mistakes

- **Logging only dramatic failures.** The small edit you make every day costs more in total. Log repeats.
- **Patching the prompt for every cause.** Diagnose the category first; many fixes belong in inputs or context.
- **Blaming the model first.** "Model limit" is the last category you may choose, after ruling out the other four.
- **Fixing without verifying.** Rerun the triggering inputs. An untested fix is a hope.
- **Letting the log become a blame sheet.** It records what the system did, not who missed it. People stop logging the moment it is used against them.

## Action Step

Open the last five AI drafts you edited. For each edit you remember making, add a row to a new log with the defect, a category and a count. If any defect appears three times across the five, write the system change that would prevent it and make it today.

## Quiz

### Q1. For the third time this month you delete an invented delivery timeframe from an AI-drafted product email. What does the log tell you to do?
- [ ] Add "be accurate" to the prompt and continue
- [ ] Keep deleting it; it only takes a few seconds
- [x] Stop, find why the model lacks the real timeframe, and add it to the context or input
- [ ] Switch to a different AI model

**Why:** Three repeats trigger a system change, and an invented fact usually means missing context or a bad input, not a wording problem. As an accuracy defect it arguably deserved the fix the first time.

### Q2. Your prompt clearly asks for three bullet points, the context is complete, the examples all show three, the input is clean, and the model still sometimes returns five. Which category fits?
- [ ] Unclear instruction
- [ ] Missing context
- [ ] Wrong example
- [x] Model limit

**Why:** With the other four causes ruled out, the failure belongs to the model, so the fix is a check or review step, not more instructions.

### Q3. After two months of diligent logging and fixing, edit time per asset has not changed. What is the most useful conclusion?
- [x] The fixes are probably aimed at the wrong root causes; re-examine the top category
- [ ] The log is a waste of time and should be dropped
- [ ] The team needs to edit faster
- [ ] First-pass acceptance must have improved anyway

**Why:** The metrics exist to test whether fixes work. Flat numbers mean the diagnosis is off, so revisit how defects are being categorised.
