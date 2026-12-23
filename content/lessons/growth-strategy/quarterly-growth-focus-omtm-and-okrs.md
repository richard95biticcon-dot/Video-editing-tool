---
id: "growth-strategy/quarterly-growth-focus-omtm-and-okrs"
title: "Set a Quarterly Growth Focus: One Metric That Matters, Written as an OKR"
track: "growth-strategy"
module: 7
order: 4
level: "advanced"
summary: "Pick the one metric your growth work concentrates on next quarter, write it as an objective with input-based key results, and agree in advance when to switch."
objectives:
  - "Distinguish a stable north star metric from a focus metric that changes with the current constraint"
  - "Choose next quarter's focus metric from the most sensitive input in your growth model"
  - "Write an objective with input-based key results and a pre-agreed switch condition"
builds_on:
  - "Alistair Croll and Benjamin Yoskovitz — Lean Analytics: the One Metric That Matters"
  - "John Doerr — Measure What Matters: objectives and key results, which he learned from Andy Grove"
tags: ["omtm", "okrs", "quarterly-planning", "focus-metric", "growth-model"]
updated: "2026-12"
---

## The Core Idea

Your north star tells you whether customers are getting value. It does not tell you what to work on for the next thirteen weeks. That needs a second, temporary number: a **focus metric** aimed at the current constraint, written so that the team is judged on actions it controls, and replaced by rule when the constraint moves.

## The Baseline

In *Lean Analytics*, Alistair Croll and Benjamin Yoskovitz argue that at any given moment one metric deserves more attention than all the others. They call it the **One Metric That Matters**. Which metric it is depends on your business model and stage, and it is expected to change as you solve one problem and meet the next. The discipline lies in ignoring the other numbers for a while.

John Doerr's *Measure What Matters* popularised **objectives and key results**, a goal system he learned from Andy Grove at Intel. An objective says what you want to achieve in plain, motivating language. Key results are a short list of measurable outcomes that show whether you got there. Goals are set for a fixed period and graded at the end.

Together they should produce focus. Two things go wrong. Teams confuse the focus metric with the north star and either never change it or change it every month. And key results get written as outcomes nobody directly controls, so the quarter ends with a missed number and no idea what was tried.

## The Upgrade

### 1. Two metrics, two jobs

| | North star | Focus metric |
| --- | --- | --- |
| Measures | Value customers receive | The current constraint on growth |
| Lifespan | Years | A quarter, sometimes two |
| Changes when | The business model changes | The constraint moves |
| Example | Weekly active paying members | Share of trials that finish setup |

The focus metric should be an input to the north star, never a rival to it.

### 2. Choose the focus by sensitivity, not opinion

Open your growth model and run the sensitivity check from the lesson Build a One-Page Growth Model That Shows Where the Next Customer Comes From: raise each input by ten percent in turn and note the effect on the output. Then apply two filters to the ranking:

- **Movable:** can you name three tests that could shift it inside a quarter?
- **In scope:** does your growth charter let you change the surfaces involved?

The highest-ranked input that passes both is the focus metric.

### 3. Write key results on inputs

An outcome key result ("raise activation to 45 percent") describes a hope. An input key result describes work whose completion is within your control and which you believe causes the outcome. Keep one outcome line as the scoreboard and make the rest inputs.

```text
QUARTERLY GROWTH FOCUS — Q[n]

North star (unchanged): [metric, current value]
Focus metric:           [metric] from [now] to [target]
Why this one:           [sensitivity rank + what the evidence says]

Objective: [one plain sentence describing the change for customers]

KR1 (input):  [volume of work, e.g. launch 8 tests on the setup flow]
KR2 (input):  [coverage or quality, e.g. interview 15 stalled trials]
KR3 (input):  [capability, e.g. setup-step tracking live by week 2]
Scoreboard:   [focus metric target]
Counter-metric: [what must not worsen, with a floor]

Switch conditions (checked at week 6 and week 13):
  WIN:   target held for 3 consecutive weeks -> pick next constraint
  STALL: all input KRs on track, metric moved < [x] -> change focus
  SHOCK: [named number] crosses [floor] -> focus moves there at once
```

### 4. Agree the switch conditions in advance

Without a rule, teams switch because they are bored or because a louder problem appears. The three conditions cover the legitimate reasons. **Win** means the constraint has moved. **Stall** means you did the work and the metric did not respond, which is evidence the lever is weaker than the model suggested. **Shock** names the one emergency that would override the plan. Anything else waits for the quarter boundary.

Grading follows from this. Hitting the inputs and missing the scoreboard is a useful result about the model. Missing the inputs is an execution problem. Those need different responses, and outcome-only OKRs cannot tell them apart.

## How to Apply It

1. **Write down your north star** and confirm it is not changing this quarter.
2. **Run the sensitivity check** and list the top three inputs.
3. **Apply the movable and in-scope filters** and choose one focus metric.
4. **Set the target** from your model, not from a round number you like.
5. **Write three input key results** covering volume of tests, customer evidence and any missing capability.
6. **Add a counter-metric and three switch conditions** with specific thresholds.
7. **Put two review dates in the calendar** at week six and week thirteen.

## Worked Example

*Hypothetical business; numbers are illustrative.* Staff Notes is a practice-log app for private music teachers and their students, run by Odile with a part-time developer. Its north star is paying teachers who assign practice at least three times a month, currently 1,900.

Her model has four main inputs: free signups per month (1,200), free-to-paid conversion (4 percent), monthly paid churn (5 percent) and average price. That is about 48 new paying teachers a month against roughly 95 cancellations. Improving each input by ten percent in turn, churn has the largest effect on the north star: it keeps nine or ten more teachers a month, where ten percent more signups or ten percent better conversion each add about five. Signups, where she had planned to spend the quarter, are not the constraint.

Churn passes both filters: she can name tests on the first-month experience, and she controls every surface involved.

- **Objective:** new paying teachers have their students logging practice within the first month.
- **KR1:** launch six tests on the first 30 days of a paid subscription.
- **KR2:** speak with 12 teachers who cancelled inside 60 days.
- **KR3:** cancellation reasons captured on every cancellation by week two.
- **Scoreboard:** monthly paid churn from 5 percent to 4 percent.
- **Counter-metric:** free-to-paid conversion stays at or above 3.5 percent.
- **Win condition:** churn over the trailing four weeks at or below 4 percent for three weekly readings in a row.
- **Stall condition:** all three key results on track and churn still above 4.8 percent.
- **Shock condition:** free signups fall below 800 for two consecutive months.

At week six all three inputs are on track and churn sits at 4.6 percent. No condition has tripped, so she continues.

## Common Mistakes

- **Using the north star as the quarterly focus.** It is too broad to direct work. Pick the input that is constraining it.
- **Three focus metrics.** That is a dashboard. Choose one and demote the others to counter-metrics or ignore them.
- **Leaving the stall condition vague.** Put a number on "barely moved" before the quarter starts.
- **Switching for a problem that is merely loud.** If it is not the named shock, log it and decide at the review date.

## Action Step

List the four or five inputs to your growth model on a page. Beside each, write whether you could name three tests to move it this quarter and whether you control the surfaces. Circle the most sensitive one that passes both, and write a single sentence for the win, stall and shock conditions.

## Quiz

### Q1. Midway through the quarter, every input key result is on track but the focus metric has not moved beyond the threshold you set. What does that tell you?
- [ ] The team underperformed and needs tighter deadlines
- [ ] The north star should be replaced
- [x] The lever is weaker than your model assumed, so change focus
- [ ] The key results should be rewritten as outcomes so they are harder to hit

**Why:** The work was done and the metric did not respond. That is evidence about the model, not about effort, and the pre-agreed stall rule tells you to move on.

### Q2. Which key result is written as an input?
- [ ] Increase repeat purchase rate from 22 percent to 28 percent
- [ ] Grow monthly revenue by 15 percent
- [ ] Reduce cost per lead to a set amount
- [x] Launch five tests on the post-purchase email sequence by week ten

**Why:** Launching tests is fully within the team's control and is believed to cause the outcome. The other three are results the team hopes for.

### Q3. Your sensitivity check ranks pricing first, but your charter marks pricing as outside your authority. Referral rate ranks second and you control it. What should the focus metric be?
- [x] Referral rate, while you make the case for pricing authority
- [ ] Pricing, because the model says it matters most and the model should decide
- [ ] Both, with half the quarter on each
- [ ] Neither, until the charter is rewritten

**Why:** A focus metric has to pass the in-scope filter, or the quarter is spent waiting for permission. Take the highest-ranked input you can act on and escalate the other.
