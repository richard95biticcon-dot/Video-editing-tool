---
id: "growth-strategy/one-page-experiment-brief"
title: "Write a Hypothesis You Can Lose: The One-Page Experiment Brief"
track: "growth-strategy"
module: 6
order: 3
level: "intermediate"
summary: "Write a one-page brief that fixes your hypothesis, success line, kill line and the decision for each outcome before the test starts."
objectives:
  - "Turn a backlog idea into a hypothesis that a result could prove wrong"
  - "Set a success line and a kill line that sit outside the metric's normal wobble"
  - "Commit in writing to what you will do if the test wins, loses or lands flat"
builds_on:
  - "Eric Ries — The Lean Startup: build-measure-learn and leap-of-faith assumptions stated as testable hypotheses"
tags: ["experiment-design", "hypothesis", "experiment-brief", "growth-experiments", "decision-rules"]
updated: "2026-12"
---

## The Core Idea

If no result could make you say "we were wrong", you are not running an experiment. You are running a project and collecting numbers afterward. The cure is a single page, written before launch, that states what you expect, what would count as failure, and what you will do in each case.

## The Baseline

In *The Lean Startup*, Eric Ries treats a new venture's plan as a set of assumptions that have not been tested yet. He calls the riskiest of them leap-of-faith assumptions. His build-measure-learn loop exists to check them: build the smallest thing that puts an assumption in front of real customers, measure what they do, and learn whether the assumption holds.

The part people skip is the order of thinking. Ries argues that you plan the loop backward. First decide what you need to learn, then what measurement would show it, and only then what to build. A hypothesis in this sense is a prediction specific enough that customer behavior can contradict it.

## The Upgrade

Ries gives the principle. In day-to-day growth work it erodes in a predictable way. A test ends with a small, ambiguous change, and someone finds a slice of the data where it looks good. The story gets written after the result, so every test becomes a win and nothing is learned.

The one-page brief blocks that by moving every judgment call to before launch.

```
EXPERIMENT BRIEF                                   Date written:
Because we saw:     (the evidence that prompted this)
We believe:         (the change, and the effect it will have)
For whom:           (the specific audience or segment)
Measured by:        (one metric, the event, the time window)
Baseline:           (current value and its recent range)
Success line:       (at or above this, we call it a win)
Kill line:          (at or below this, we call it a loss)
Counter-metric:     (what must not get worse, and by how much)
Runs until:         (end date or sample size, whichever is fixed)
If it wins:         (what we will do)
If it loses:        (what we will do)
If it lands flat:   (what we will do)
```

Three parts of the template do most of the work.

**Two lines, not one.** A single target invites the argument that "close" is good enough. A success line and a lower kill line create three zones: win, loss, and a flat zone between them. Each zone has its own pre-written decision.

**The wobble check.** Your metric moves on its own. Look at its value in each of the last six comparable periods and note the highest and lowest. The success line must sit above that range, or an ordinary good week will be mistaken for a win. If the gap you need is larger than the idea could plausibly produce, the idea needs a bolder version or more volume before it is worth testing. This check is a guard against obvious self-deception, not a substitute for proper statistics on a large test.

**The flat decision.** Most tests land in the middle, and this is where storytelling starts. Decide in advance: one rerun with a stronger version, or revert and move on. Never "keep it running and see".

Once the test starts, the brief is locked. You may add notes. You may not move the lines.

## How to Apply It

1. **Fill in the evidence and belief lines** from the idea's backlog entry. Keep to one change and one audience.
2. **Choose one metric** with a clear event and time window, and record its values for the last six periods.
3. **Run the wobble check** and set the success line above the top of the recent range. Set the kill line at or near the top of the range: a result that normal variation could explain is not a win.
4. **Pick a counter-metric** that would reveal harm, with a limit that cancels a win if crossed.
5. **Fix the end condition:** a date or a sample size, written down.
6. **Write the three decisions.** Each must be an action someone could start the next morning.
7. **Share the brief** with one other person before launch, so the commitment exists outside your own head.

## Worked Example

*Hypothetical business; numbers are illustrative.* The Rent Ledger is a paid newsletter for landlords with one to five rental units. About 1,200 people join the free list each month, and the share who upgrade to paid within 30 days has ranged from 1.6 to 2.4 percent over the last six months.

```
Because we saw:     14 of 20 recent upgrade replies name the deposit-dispute
                    letter templates as the reason they paid
We believe:         giving one full template in the welcome email will raise
                    30-day free-to-paid conversion
For whom:           new free subscribers, half of each week's signups
Measured by:        paid upgrades within 30 days of joining
Baseline:           2.0% (six-month range 1.6% to 2.4%)
Success line:       3.0% or higher
Kill line:          2.4% or lower
Counter-metric:     30-day unsubscribe rate stays under 6% (now 4%)
Runs until:         1,200 subscribers have received the new email
                    and their 30 days have passed
If it wins:         make it the default welcome email; next test puts a
                    template preview on the signup page
If it loses:        revert; record that a sample alone does not move
                    upgrades; retire the idea
If it lands flat:   one rerun with the template as the first thing in the
                    email rather than a link at the bottom, then decide
```

The result comes back at 2.7 percent with unsubscribes at 4.2 percent. Without the brief, 2.7 against 2.0 would be announced as a 35 percent lift. With it, the result sits in the flat zone, and the pre-agreed rerun goes ahead. Nobody has to argue.

## Common Mistakes

- **A hypothesis with no number.** "Will improve engagement" cannot lose. State the metric and the line.
- **Setting the success line inside normal variation.** Do the wobble check first, then set the line.
- **Skipping the flat decision.** It is the most common outcome. Leaving it blank is how tests run forever.
- **Slicing after the fact.** If a segment matters, name it in the "for whom" line. A segment found afterward is a new idea for the backlog, not a result.
- **Moving the lines mid-test.** If the brief was wrong, stop, write a new one and start again.

## Action Step

Pick the next test you plan to run and fill in the brief. Stop when you reach the three decision lines and write each one as a concrete action. If the "wins" and "loses" actions turn out to be the same, the test cannot change anything, so choose a different idea.

## Quiz

### Q1. Your conversion rate has ranged from 4 to 6 percent over the last six months with no changes. You plan a test with a success line of 5.5 percent. What is wrong?
- [ ] Nothing, since 5.5 percent is above the average
- [x] The line sits inside the normal range, so an ordinary good period could be mistaken for a win
- [ ] The success line should always be double the baseline
- [ ] Six months of history is too little to set any line

**Why:** A success line has to sit above what the metric does on its own, or you cannot tell the effect from the wobble.

### Q2. A test ends between the kill line and the success line. The brief says "one rerun with a stronger version". A colleague finds that mobile users alone showed a clear lift and wants to declare a win. What should you do?
- [ ] Declare the win for mobile and ship the change to mobile users
- [ ] Extend the test for two more weeks to see whether the overall number improves
- [x] Follow the brief, and add the mobile observation to the backlog as a new idea with its own test
- [ ] Discard the result because the test was contaminated

**Why:** A segment discovered afterward is a hypothesis, not a finding. The pre-committed flat decision stands.

### Q3. Which line in a brief shows that the experiment is not worth running?
- [ ] The kill line is set at the top of the recent baseline range
- [ ] The counter-metric has a limit that cancels a win
- [ ] The end condition is a sample size instead of a date
- [x] The actions for "if it wins" and "if it loses" are identical

**Why:** If both outcomes lead to the same action, no result can change a decision, so the test only costs time.
