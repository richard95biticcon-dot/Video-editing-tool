---
id: "marketing-ai/first-ai-workflow-at-the-constraint"
title: "Automate the Bottleneck, Not the Easy Part: Choose Your First AI Workflow"
track: "marketing-ai"
module: 7
order: 2
level: "advanced"
summary: "Score your candidate AI workflows by their effect on what actually ships, so the first one you build shortens the queue at your constraint instead of adding to it."
objectives:
  - "Locate the constraint in a marketing team's path from brief to shipped work"
  - "Score candidate AI workflows on frequency, minutes saved, ease of verification and added review load"
  - "Track cycle time and review queue size to confirm a workflow improved throughput"
builds_on:
  - "Eliyahu Goldratt — The Goal (written with Jeff Cox): the theory of constraints, in which a system's output is limited by its slowest step"
tags: ["ai-workflows", "theory-of-constraints", "prioritization", "review-queue", "cycle-time"]
updated: "2026-12"
---

## The Core Idea

Your team ships only as fast as its slowest step. AI makes drafting faster, and drafting is often not the slowest step, so the usual first AI project can produce more unfinished work and no more finished work. Choose the first workflow by what it does to the slowest step.

## The Baseline

Eliyahu Goldratt's novel *The Goal*, written with Jeff Cox, follows a plant manager who learns that a factory is a chain of dependent steps and that one of them, the constraint or bottleneck, sets the output of the whole plant. An hour lost at the constraint is an hour lost for the entire system. An hour saved anywhere else changes nothing except the size of the pile waiting in front of the constraint.

Goldratt's method, known as the five focusing steps, is a sequence: identify the constraint, get everything you can out of it as it stands, make every other step serve its pace, add capacity to it only after that, and then look again, because the constraint will have moved. He also warns against local efficiency. A machine running flat out looks productive, but if what it makes cannot get through the bottleneck, it is producing inventory, not output.

## The Upgrade

A marketing team is the same kind of chain: brief, research, draft, review, approval, production, publish. In many teams the constraint is not writing. It is the person whose judgment the work needs before it can go out, such as a subject expert, a legal reviewer or a founder. Faster drafting sends that person more to read. The visible sign is a growing folder of finished drafts nobody has approved.

So the question for a candidate workflow is not how much time it saves the person running it. It is what happens to the constraint. Use two steps.

**Step 1. Classify each candidate by its effect on the constraint.**

| Class | Meaning | Treatment |
| --- | --- | --- |
| Relieves | Takes minutes away from the constrained person or step | Considered first |
| Neutral | Touches only steps that have spare capacity | Considered second |
| Loads | Sends more work to the constraint | Count its review minutes twice |

**Step 2. Score it.**

```text
Score = F x ( (S x V) - R )

F = runs per month
S = minutes saved per run
V = ease of verification:
    1.0  the person running it can check the output in two minutes
    0.5  it needs a careful read by a colleague
    0.2  it needs the expert, or cannot be fully checked
R = review minutes each run adds for anyone
    (doubled when they fall on the constraint)
```

V discounts the saving because time you cannot trust has to be re-earned through checking. R is subtracted because review is a real cost that enthusiastic estimates leave out. A negative score means the workflow slows the system while feeling fast.

Build the highest-scoring workflow in the Relieves class first, even when a Neutral one scores higher. A Neutral workflow that speeds up a step downstream of the constraint has nothing extra to process.

Relieving the constraint with AI rarely means replacing the reviewer's judgment. It means preparing work so the judgment takes less time: checking drafts against source documents before review, flagging only the claims that need an expert eye, batching similar items, or rejecting incomplete briefs before they are drafted.

**Change the metrics too.** Pieces generated is the factory's busy machine. Track:

- **Cycle time:** days from approved brief to shipped, for each piece.
- **Review queue:** the number of items waiting, and the age of the oldest.

If the queue grows after a workflow launches, you automated the wrong step.

## How to Apply It

1. **Map the path.** List every step a typical piece passes through from brief to shipped, with who does it.
2. **Find the pile.** Count the items waiting before each step today. The constraint is the step with the largest and oldest pile. Confirm by asking what the team most often waits for.
3. **List four to six candidate workflows** and classify each as Relieves, Neutral or Loads.
4. **Estimate F, S, V and R** for each from last month's actual work, then calculate the score.
5. **Pick the top scorer in the Relieves class.** If nothing relieves the constraint, design a candidate that does before building anything else.
6. **Record baseline cycle time and queue size**, launch, and compare after four weeks.
7. **Find the constraint again.** Once the queue shrinks, the slowest step will be somewhere else.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harlow Fluid Power distributes pneumatic fittings to factories. Its marketing team of four publishes technical articles, and each one must be checked by Imran, a product engineer who can give marketing about three hours a week. Fourteen drafts are waiting for him and the oldest is seven weeks old. Imran's review is the constraint.

The team scores three candidates.

| Candidate | Class | F | S | V | R | Score |
| --- | --- | --- | --- | --- | --- | --- |
| A. AI drafts articles from product notes | Loads | 8 | 90 | 0.2 | 40, doubled to 80 | 8 x (18 - 80) = -496 |
| B. AI checks each draft against the spec sheets and lists every technical claim with its spec line | Relieves | 8 | 25 | 1.0 | 5 | 8 x (25 - 5) = 160 |
| C. AI turns approved articles into newsletter items | Neutral | 8 | 30 | 1.0 | 3 | 8 x (30 - 3) = 216 |

Candidate A was the plan everyone wanted. Its score shows why it would fail: each fast draft would cost Imran 40 more minutes he does not have. Candidate C scores highest, but it only works on approved articles, and approvals are what the team is short of.

They build B. In B, the minutes saved are Imran's: he reads a claim list with spec references instead of a whole article, and V is 1.0 because each flag points to a line he can confirm at a glance. The team records its baseline: 14 items in the queue and a typical cycle time of about six weeks. They agree to judge B on those two numbers after a month and to look at A again only once the queue is nearly empty.

## Common Mistakes

- **Starting with drafting because the demo is impressive.** Check where work is waiting first, and score the drafting workflow honestly.
- **Leaving review out of the estimate.** Every generated piece needs someone's attention. Put a number on R before you build.
- **Measuring volume.** More drafts is not more marketing. Report cycle time and queue size.
- **Trying to remove the reviewer.** Where judgment carries accountability, shorten the review. Do not skip it.
- **Scoring once.** After a successful workflow the constraint moves. Repeat the pile count each quarter.

## Action Step

List the steps from brief to shipped for one asset type your team makes. Next to each step, write how many items are waiting there today and the age of the oldest. Circle the biggest pile, then write one sentence describing an AI workflow that would take minutes away from that step.

## Quiz

### Q1. A team's legal reviewer has 22 emails waiting for approval. The team proposes an AI workflow that doubles the number of email drafts produced each week. What is the likely result?
- [ ] Twice as many emails are sent
- [x] The approval queue grows and the number of emails sent stays about the same
- [ ] The legal reviewer works faster because there is more to review
- [ ] Cycle time falls because drafting is quicker

**Why:** Output is set by the constraint, which is legal review. Adding work upstream of it increases waiting inventory, not shipped work.

### Q2. A candidate workflow runs 10 times a month, saves 60 minutes per run, needs a careful read by a colleague (V = 0.5) and adds 20 review minutes that do not fall on the constraint. What is its score?
- [ ] 600
- [ ] 400
- [ ] 300
- [x] 100

**Why:** 10 x ((60 x 0.5) - 20) = 10 x 10 = 100. The verification discount and the review cost remove most of the apparent saving.

### Q3. Your highest-scoring candidate is Neutral and reformats approved case studies into sales one-pagers. Your second-highest is in the Relieves class and pre-checks case studies before the founder approves them. Which do you build first?
- [x] The pre-check, because it increases how many case studies get approved at all
- [ ] The reformatter, because it has the higher score
- [ ] Both at once, to save time
- [ ] Neither, until the founder agrees to stop approving case studies

**Why:** The reformatter can only process what the constraint releases. Relieving the constraint raises throughput for every step after it.
