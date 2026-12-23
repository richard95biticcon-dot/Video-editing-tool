---
id: "marketing-ai/rubric-scoring-to-reduce-review-noise"
title: "Score AI Output With a Rubric: Cut the Noise Out of 'Looks Good to Me'"
track: "marketing-ai"
module: 8
order: 2
level: "advanced"
summary: "Replace gut-feel approval with a five-criterion rubric, calibrate two reviewers on ten outputs, and delegate first-pass scoring to an AI judge only after it agrees with them."
objectives:
  - "Write a five-criterion rubric with anchored scores for one marketing asset type"
  - "Run a calibration session that exposes and reconciles reviewer disagreement"
  - "Validate an AI judge against human scores and track its agreement rate over time"
builds_on:
  - "Daniel Kahneman, Olivier Sibony and Cass Sunstein — Noise: unwanted variability in judgment and decision hygiene"
tags: ["ai-evaluation", "rubric", "review-process", "noise", "quality-control", "llm-judge"]
updated: "2026-12"
---

## The Core Idea

When two reviewers read the same AI draft and one approves it while the other sends it back, the draft did not change. The review did. Until your team scores output the same way, you cannot tell whether a prompt improved, and handing review to an AI only automates the inconsistency.

## The Baseline

In *Noise*, Daniel Kahneman, Olivier Sibony and Cass Sunstein separate two kinds of error in judgment. Bias is error in a consistent direction. Noise is scatter: different people reaching different verdicts on the same case, and the same person reaching different verdicts on different occasions depending on mood, order and fatigue. Their argument is that organizations badly underestimate noise, in part because judges rarely see how a colleague would have ruled on the same case.

The remedy they propose is decision hygiene. Break a judgment into defined dimensions, assess each dimension separately and on evidence, have judges score independently before they discuss, and hold back the overall impression until the parts are scored.

## The Upgrade

Content review is a noisy judgment that nobody treats as one. "Looks good to me" is a single holistic impression, often formed early in the read. Decision hygiene translates into three tools.

### Tool 1: a five-criterion rubric

Score each criterion on its own, 0 to 2, before forming any overall view.

| Criterion | 0 | 1 | 2 |
| --- | --- | --- | --- |
| Accurate | Contains a claim not in the source material | All claims traceable, one imprecise | Every claim matches the source exactly |
| Specific | Could describe any competitor | Some concrete detail | Names features, numbers or situations only you could claim |
| On voice | Reads like a different brand | Mostly right, one or two off phrases | Indistinguishable from your best human-written piece |
| On brief | Misses the goal or the reader | Right goal, wrong length or format | Meets goal, reader, format and call to action |
| Compliant | Breaks a rule in your rules file | Borderline wording that needs a check | No issue |

**Gate rule:** a 0 on Accurate or Compliant rejects the piece regardless of total. Otherwise, 8 or more out of 10 passes. The gate matters because a total lets charm on one criterion pay for a defect on another.

### Tool 2: a calibration session

Two reviewers score the same ten outputs without conferring. Then compare criterion by criterion. Where scores differ, do not average them. Ask what each person saw, agree which reading is right, and rewrite the anchor wording so the next reviewer would land in the same place. Add the disputed output to the rubric as a worked example.

Measure **agreement rate**: the share of criterion scores where the two reviewers gave the identical number. With ten outputs and five criteria that is 50 comparisons.

### Tool 3: an AI judge, validated

Only after humans agree with each other does it make sense to ask whether a model agrees with humans. Give the judge the rubric, the anchors, the worked examples, the source material and one output at a time. Ask for a score and a one-line reason per criterion, with the reason written first.

```text
DELEGATION RULE
- Humans agree with each other on at least 40 of 50 scores: rubric is ready.
- Judge matches the reconciled human score on at least 40 of 50: judge may do first-pass scoring.
- Judge never has final say on Accurate = 0 or Compliant = 0 calls: a human confirms every rejection and
  spot-checks a sample of passes.
- Recheck the judge on 10 fresh human-scored outputs monthly, and after any model change.
```

The thresholds are a starting convention, not a law; set them where your risk allows and write them down. One caution: a model can be lenient towards text that resembles its own, so use a judge prompt with no access to the generating prompt, and watch specifically for missed defects, not just overall agreement.

## How to Apply It

1. **Choose one asset type.** A rubric for "content" is too broad; one for product descriptions is usable.
2. **Draft anchors from real work.** Find a past piece that deserves each score and describe what makes it so.
3. **Collect ten outputs** of mixed quality, including at least two you know are flawed.
4. **Score independently**, criterion by criterion, with total hidden until the end.
5. **Reconcile and rewrite anchors** for every disagreement. Count the agreement rate.
6. **Repeat with ten new outputs** if agreement was below your threshold.
7. **Run the AI judge on the same reconciled set**, compare, and apply the delegation rule.
8. **Log the judge's agreement rate monthly** next to the date and model version.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ridgeback Supply sells hiking and camping gear online and generates product descriptions with AI from supplier spec sheets. Two merchandisers, Imani and Tobias, approve them, and the copy lead suspects approval depends on who is on shift.

They score ten descriptions separately. Agreement is 31 of 50. Most of the gap sits in two places. On Specific, Imani gives a 2 to any description with a number in it; Tobias wants a use situation. On Accurate, Tobias passed a tent description calling the fabric waterproof when the spec sheet gave a water-resistance rating and no such claim.

They rewrite the anchors: Specific 2 now requires one spec and one situation the spec makes possible; Accurate 0 explicitly includes upgrading a spec into a stronger claim. A second round of ten new descriptions reaches 43 of 50.

The AI judge, given the revised rubric and spec sheets, matches the reconciled scores on 44 of 50. Four of its six misses are on voice, where it is generous. So it takes first-pass scoring, humans review every rejection and one pass in five, and voice is flagged as the criterion to watch in the monthly recheck.

## Common Mistakes

- **Scoring the total first.** The overall impression then leaks into every criterion. Score parts, add later.
- **Discussing before scoring.** The more senior person's view becomes the answer. Score alone, then talk.
- **Averaging away disagreement.** A 0 and a 2 averaged to 1 hides a broken anchor. Fix the wording.
- **Validating the judge on easy cases.** Include flawed outputs, or high agreement means nothing.
- **Setting and forgetting.** Models and prompts change. An unchecked judge drifts without telling you.

## Action Step

Pick one asset type and write the Accurate and Specific rows of the rubric with three anchored levels each, using a real past piece as the example for each level. Send five recent outputs to a colleague, both score them alone on those two criteria, and count how many of the ten scores match.

## Quiz

### Q1. Two reviewers score an email 0 and 2 on "on voice". What is the right next step?
- [ ] Record a 1 and move on
- [ ] Take the senior reviewer's score
- [ ] Ask the AI judge to break the tie
- [x] Have each explain what they saw, agree the correct reading, and rewrite the anchor

**Why:** A wide gap means the criterion is ambiguous. Reconciling and tightening the anchor reduces future noise; averaging or deferring hides it.

### Q2. A draft scores 2 on four criteria and 0 on Accurate, for a total of 8 out of 10. What happens?
- [x] It is rejected, because a 0 on a gated criterion overrides the total
- [ ] It passes, because it reached the threshold
- [ ] It passes if the reviewer likes it overall
- [ ] It is sent to the AI judge for a final decision

**Why:** The gate exists so strength elsewhere cannot compensate for an inaccurate or non-compliant piece.

### Q3. Your reviewers agree with each other on 28 of 50 scores. A teammate wants to switch on the AI judge now to save time. What do you say?
- [ ] Yes, the judge will be more consistent than people
- [x] Not yet; without agreed human scores there is nothing reliable to validate the judge against
- [ ] Yes, as long as it explains its scores
- [ ] No, AI judges should never be used for review

**Why:** The judge is validated against reconciled human scores. If humans do not agree, the reference standard does not exist yet.
