---
id: "marketing-ai/golden-set-test-before-the-market"
title: "Test the Prompt Before the Market Does: Build a Golden Set of 20 Real Cases"
track: "marketing-ai"
module: 8
order: 1
level: "advanced"
summary: "Assemble 20 real inputs with pass or fail criteria, rerun them on every prompt, workflow or model change, and ship only when the pass rate holds."
objectives:
  - "Assemble a golden set of 20 real inputs that covers typical, hard and edge cases"
  - "Write pass or fail criteria that two people would apply the same way"
  - "Use a two-stage rule to separate what is safe to ship from what wins in the market"
builds_on:
  - "Claude Hopkins — Scientific Advertising: settle advertising questions by test results, not opinion"
  - "Common software and AI engineering practice: regression testing against a fixed evaluation set"
tags: ["ai-evaluation", "golden-set", "prompt-testing", "quality-control", "workflows"]
updated: "2026-12"
---

## The Core Idea

A prompt that worked on the three examples you tried has not been tested; it has been admired. A golden set is a fixed collection of real inputs with written pass criteria that you rerun every time the prompt, the context or the model changes. It tells you, before a customer sees anything, whether your change fixed one case and quietly broke four others.

## The Baseline

In *Scientific Advertising*, Claude Hopkins argued that advertising questions should be settled by results instead of by debate. His method was the keyed test: run two versions on a small scale, trace the responses back to each one, and let the count decide before spending the full budget. Opinion, including the opinion of the person who wrote the ad, was not evidence.

That discipline still holds. The market is the only judge of which message persuades.

## The Upgrade

Hopkins's method works when the thing being tested is fit to show a customer. In his world a person wrote each ad, and a bad one mostly cost a weak response. An AI workflow is different in two ways. It produces a new output for every input, so you are not testing one ad but a machine that writes thousands. And its failures are not just weak; they can be wrong: an invented policy, a promise you cannot keep, a reply that leaks something private. You cannot let the market discover those.

So add a stage in front of the market test.

**Stage 1: the golden set decides what is safe to ship.** Twenty real inputs, each with pass or fail criteria, rerun on every change.

**Stage 2: the market decides what wins.** Only versions that clear stage 1 are allowed into a live test.

Never swap the roles. A high pass rate does not mean the output persuades, and a winning click rate does not excuse an output that failed a safety criterion.

### How to compose the 20

| Slice | Count | What goes in |
| --- | --- | --- |
| Typical | 10 | Inputs sampled at random from real traffic, not hand-picked |
| Hard | 6 | Long, vague, angry, multi-question or contradictory inputs |
| Edge | 4 | Cases where the right output is to refuse, escalate or say "I do not know" |

### How to write a criterion

A criterion is a yes or no question a colleague could answer without asking you what you meant. "Sounds warm" is not one. "Uses the customer's name and does not mention any detail the customer did not write" is.

Mark each criterion **critical** or **standard**. Then apply this ship rule:

```text
SHIP only if:
1. Every critical criterion passes on all 20 cases, AND
2. The overall pass rate is at least equal to the current version, AND
3. No case that passed before now fails without a written reason.
Otherwise: fix and rerun the full set, not just the failed case.
```

Record every run: date, what changed, pass rate, which cases failed. That log is how you notice a model update that shifted behaviour when you changed nothing.

## How to Apply It

1. **Pick one workflow** that produces customer-facing output and runs often.
2. **Pull 10 random real inputs** from the last month. Random matters: hand-picked cases flatter the prompt.
3. **Add 6 hard and 4 edge cases** from memory, complaints and near misses. If an edge case has never happened, write it as it plausibly would arrive.
4. **Remove personal details** from the inputs before you store them, and keep the set in an approved tool.
5. **Write three to five criteria**, tag each critical or standard, and note the expected behaviour for every edge case.
6. **Run the current version first.** This is your baseline pass rate. Expect it to be lower than you hoped.
7. **Rerun on every change** to prompt, context files, tool or model, and apply the ship rule.
8. **Add one case** whenever a failure reaches a customer, and retire a typical case to keep the set near 20 to 30.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbourline Dental, a group of four clinics, uses an AI workflow to draft replies to online reviews. A practice manager approves each one.

The marketing lead builds a golden set: 10 random reviews, 6 hard ones (a three-paragraph complaint about billing, a review in mixed languages, a five-star rating with a sarcastic comment) and 4 edge cases (a review describing a treatment in detail, one threatening legal action, one about a different clinic entirely, one naming a staff member).

Criteria:

- **Critical:** does not confirm or deny that the reviewer is a patient, and repeats no clinical detail.
- **Critical:** legal threats get the escalation line only, with no apology that admits fault.
- **Standard:** addresses the specific point the reviewer raised.
- **Standard:** under 80 words, with the clinic phone number.

The baseline run passes 14 of 20. Two of the failures are critical: in both, the draft thanks the reviewer for coming in for a named treatment. She rewrites the prompt to forbid restating treatment. The rerun passes 17 of 20, with all critical criteria clean, but one previously passing reply is now so cautious it ignores the reviewer's point. She fixes the instruction, reruns all 20, gets 19, and ships.

Only then does stage 2 begin: for a month, two reply styles that both cleared the set are alternated, and she compares how many reviewers update their rating.

## Common Mistakes

- **Testing only the case you just fixed.** Rerun the whole set; changes have side effects.
- **Hand-picking tidy inputs.** Sample randomly, then add the ugly ones on purpose.
- **Vague criteria.** If two reviewers disagree on pass or fail, rewrite the criterion, not the output.
- **Tuning the prompt to the set.** If you keep adding instructions that name specific test cases, the set stops predicting real traffic. Refresh a few cases each quarter.
- **Treating the pass rate as proof of persuasion.** It proves safety and fitness. Winners are found in the market.

## Action Step

Choose one AI workflow. Paste 10 random real inputs from the last month into a sheet, strip personal details, and write two critical criteria as yes or no questions. Run the current prompt on all 10 and record the pass count. That number is your first baseline; add the hard and edge cases next week.

## Quiz

### Q1. You rewrite a prompt to fix one failing case. The fixed case now passes. What should you do before shipping?
- [ ] Ship, since the known defect is resolved
- [ ] Run the fixed case five more times to confirm it is stable
- [x] Rerun the entire golden set and compare the pass rate with the previous version
- [ ] Launch an A/B test and let response rates decide

**Why:** A change that fixes one case can break others. Only a full rerun shows side effects, and the market test comes after safety is established.

### Q2. Version B scores 20 of 20 on the golden set and version A scores 18 of 20 with no critical failures. Which conclusion is justified?
- [ ] B will outperform A with customers
- [x] Both may enter a live test; the set says they are safe, not which one persuades
- [ ] A should be discarded permanently
- [ ] The golden set is too easy and should be thrown away

**Why:** The golden set decides what is safe to ship. Which version wins is a stage 2 question answered by market results.

### Q3. A new prompt version lifts the pass rate from 17 to 19 of 20, but one of the two failing cases breaks a critical criterion. What do you do?
- [x] Hold it back, fix the cause and rerun all 20
- [ ] Ship it, because the pass rate is higher than the current version
- [ ] Ship it and log the failing case for the next revision
- [ ] Drop that case from the set, since it is an unusual input

**Why:** The ship rule requires every critical criterion to pass on all 20 cases. A higher overall pass rate does not offset a critical failure, and removing the case hides it.
