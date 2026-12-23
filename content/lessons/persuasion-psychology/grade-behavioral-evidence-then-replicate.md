---
id: "persuasion-psychology/grade-behavioral-evidence-then-replicate"
title: "Which Findings to Trust: Grade the Evidence, Then Replicate It in Your Own Market"
track: "persuasion-psychology"
module: 8
order: 3
level: "advanced"
summary: "Place any behavioral claim on a four-rung evidence ladder, then run a pre-written replication with a guardrail metric before you rely on it."
objectives:
  - "Grade a behavioral claim by the type of evidence behind it rather than by how often it is repeated"
  - "Write a replication plan that fixes the behavior, barrier, mechanism and expected direction before the test starts"
  - "Pair every success metric with a guardrail that catches lifts bought with customer regret"
builds_on:
  - "Open Science Collaboration — Estimating the Reproducibility of Psychological Science: the large-scale replication project"
  - "Stefano DellaVigna and Elizabeth Linos — RCTs to Scale: nudge-unit trials show much smaller effects than published academic studies"
tags: ["evidence", "replication", "experimentation", "behavioral-science", "guardrail-metrics"]
updated: "2026-12"
---

## The Core Idea

A behavioral finding is a hypothesis about your market, not a fact about it. Grade how well supported the claim is, shrink your expectations, and test it on your own buyers with one metric for the win and one for the damage.

## The Baseline

Two bodies of work reset how much confidence applied behavioral science deserves.

The Open Science Collaboration, a large group of researchers, re-ran one hundred studies that had been published in respected psychology journals. Well under half of the replications produced a statistically significant result again, and the effects they found were, on average, about half the size originally reported. The lesson is not that psychology is wrong. It is that a single published study, however famous, is weaker evidence than it looks.

Stefano DellaVigna and Elizabeth Linos then compared nudge experiments published in academic journals with the full set of trials run by two large nudge units in the United States that work with government agencies, including the ones that never became papers. The average effect in the nudge-unit trials was several times smaller than in the published literature. They trace much of the gap to publication bias: striking results get published, modest ones stay in a drawer. The real-world nudges still worked on average, just modestly.

## The Upgrade

Knowing that findings shrink is not yet a tool. Three pieces make it one.

### 1. The evidence ladder

Before you act on a claim, find its rung.

| Rung | Evidence | How to treat it |
| --- | --- | --- |
| 1 | The effect has shown up repeatedly in field trials with real behavior, across different organizations | Strong starting hypothesis. Test your execution, not the principle. |
| 2 | A meta-analysis that checks and corrects for publication bias | Good starting hypothesis. Read which conditions made the effect larger or smaller. |
| 3 | A single lab study, or several from one team, often with students and hypothetical choices | Worth a cheap test only. Do not rebuild a funnel around it. |
| 4 | An anecdote in a popular book, a conference talk or a vendor case study | An idea, nothing more. Trace it to its source and re-grade. |

Two shortcuts when you cannot find the source: a claim that names an exact percentage lift with no context is almost always rung 4, and an effect described as working on everyone is suspect, because the sturdy findings in this track come with conditions.

### 2. The replication template

Fill this in before the test runs. Writing the prediction first is what stops you from finding a story in whatever happens.

```text
Claim and rung: ______ (rung _)
Behavior: [who] does [what] at [which moment]
Barrier we believe is in the way: ______
Mechanism: this change should work because ______
Expected direction: metric ___ goes up / down
Success metric and smallest lift worth keeping: ______
Guardrail metric and the level that stops the test: ______
Sample and duration, fixed in advance: ______
If it fails, we will conclude: ______
```

### 3. Two rules that protect you

**Expect less.** Plan as though the effect in your market will be a fraction of what the source reports. If the change only pays off at the headline number, it does not pay off.

**Guard the downside.** Every test gets a guardrail: refunds, unsubscribes, complaints, cancellations in the first month. A lift on the success metric with a worse guardrail means you persuaded people into something they regretted, and the test has failed.

## How to Apply It

1. **Write the claim in one sentence** as you heard it, and note where you heard it.
2. **Trace it one step back.** Is there a named study? Field or lab? One study or many? Has anyone pooled the results?
3. **Assign the rung.** If you cannot trace it, it is rung 4 until shown otherwise.
4. **Check the conditions.** For whom, and in what situation, did it work? Compare that with your buyer and touchpoint.
5. **Complete the replication template,** including the stopping level for the guardrail.
6. **Run it for the pre-set duration.** Do not stop early because the first days look good.
7. **Record the outcome** in a shared log, including nulls. A list of things that did not work in your market is an asset most competitors lack.

## Worked Example

*Hypothetical business; numbers are illustrative.* The Pass is a paid weekly briefing for independent restaurant owners, sold by monthly or annual subscription. Its publisher reads a marketing blog claiming that making an annual plan the pre-selected option on a pricing page reliably increases annual sign-ups by a large margin.

**Grading.** The blog cites no study, so the specific claim is rung 4. The principle behind it, that defaults shift choices, sits much higher: it has been found in many field settings and pooled analyses. So the principle is a strong hypothesis, while the promised size is unsupported. Conditions matter too: a restaurant owner may hesitate over a yearly charge in a slow month, which could blunt the effect or produce regret.

**The plan.**

- Behavior: a restaurant owner starting a paid subscription chooses annual billing at checkout.
- Barrier: monthly is currently pre-selected, and the annual saving is shown in small text.
- Mechanism: the pre-selected option is read as the recommended one and takes less effort.
- Expected direction: annual share of new paid sign-ups rises.
- Success metric: annual share, currently 22%. Smallest lift worth keeping: 4 points.
- Guardrail: refund requests within 30 days on annual plans, currently 3%. Stop if it exceeds 6%.
- Sample: all new checkouts for six weeks, split evenly at random.

**The result.** Annual share rises to 27%, well short of what the blog implied but above the threshold. Refund requests on annual plans reach 5%, close to the stop level, and several mention not noticing the billing period. The team keeps the default, adds a plain line above the pay button stating the total charged today and the renewal date, and re-runs the guardrail check for another month.

## Common Mistakes

- **Grading by fame.** The most repeated studies are not necessarily the most replicated. Grade the evidence, not the storyteller.
- **Dismissing everything after one failed replication.** A null in your market may mean the conditions did not match. Log it with the conditions.
- **Choosing the metric after the test.** Something will always have moved. Only the metric written in advance counts.
- **Skipping the guardrail because the change seems harmless.** Regret shows up weeks later, in a different dashboard.
- **Planning revenue on the published effect size.** Budget on a fraction of it and be pleasantly surprised.

## Action Step

Take one behavioral claim your marketing currently leans on. Trace it one step back, assign its rung, and fill in the first five lines of the replication template. Share it with whoever would run the test.

## Quiz

### Q1. A consultant says a specific wording trick doubles sign-ups, citing a story from a bestselling book. How should you treat it?
- [ ] As proven, because the book is widely read
- [x] As a rung 4 idea to trace to its source and test cheaply before relying on it
- [ ] As false, because stories in popular books are unreliable and should be ignored by default
- [ ] As rung 1, because many marketers repeat it

**Why:** An anecdote from a popular book is the lowest rung. It may be true, but it earns a cheap test, not a rebuild.

### Q2. Your test lifts trial starts by 8%, but unsubscribes among the test group in the first two weeks rise sharply past your pre-set stop level. What is the right reading?
- [ ] A win; unsubscribes are a separate issue
- [ ] Inconclusive; extend until the unsubscribe rate falls
- [ ] A win, as long as the lift is statistically significant
- [x] A failed test, because the lift was bought with regret the guardrail was set to catch

**Why:** The guardrail exists to define unacceptable harm in advance. Passing the success metric while breaching it means the intervention does not ship as designed.

### Q3. Why fill in the mechanism and expected direction before running a replication?
- [x] So the result is judged against a prediction instead of being explained after the fact
- [ ] Because it makes the test run faster
- [ ] Because it guarantees the effect will appear
- [ ] So you can change the success metric if the first one does not move

**Why:** A prediction written beforehand cannot be bent to fit the data. Without it, almost any outcome can be told as a success story.
