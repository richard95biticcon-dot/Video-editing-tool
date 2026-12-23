---
id: "growth-strategy/judge-the-decision-not-the-outcome"
title: "Judge the Decision, Not the Outcome: Learn the Right Lesson from Every Test"
track: "growth-strategy"
module: 6
order: 5
level: "intermediate"
summary: "Review each finished experiment with three diagnostic questions so you retire, rerun or reframe the idea for the right reason, and track how often tests change a decision."
objectives:
  - "Separate the quality of a test decision from the luck in its result"
  - "Diagnose a losing or flat test as a wrong hypothesis, weak execution or an undersized test"
  - "Track learning rate as the health measure of an experiment program"
builds_on:
  - "Annie Duke — Thinking in Bets: resulting, the habit of judging a decision by its outcome"
tags: ["experiment-review", "decision-quality", "resulting", "learning-rate", "growth-experiments"]
updated: "2026-12"
---

## The Core Idea

A test result is part signal and part luck, and the lesson you take from it depends on telling them apart. Teams that skip this step retire good ideas after one clumsy attempt and build strategy on wins that were accidents. A short, fixed review after every test prevents both.

## The Baseline

Annie Duke, a former professional poker player, wrote *Thinking in Bets* about deciding under uncertainty. She borrows a poker term, **resulting**, for a common error: grading a decision by how things turned out. A good decision can end badly and a careless one can pay off, because outcomes come from the decision plus chance plus information you did not have.

Her remedy is to examine the decision on its own terms. What did you know at the time? Was the reasoning sound given that? What part of the outcome was within your control? Only then is it safe to draw a lesson.

## The Upgrade

Duke's idea is about judgment in general. Applied to growth experiments, it needs a procedure, because "the test lost" hides three very different situations that call for opposite responses.

### The three diagnostic questions

Ask them in this order for any loss or flat result.

| Question | How to check | If yes |
| --- | --- | --- |
| **1. Was execution weak?** Did the audience actually receive the change as designed? | Delivery numbers: how many saw it, opened it, attended, reached the step. Any bugs, bad timing or mixed audiences. | **Rerun stronger.** Fix the delivery and test once more. The idea has not been tested yet. |
| **2. Was the test too small to see the effect?** | Compare the result with the metric's normal range and the sample with what you planned. A plausible effect smaller than the wobble could not have shown up. | **Reframe.** Redesign the test: a bolder version, a metric closer to the change, a longer window, or a qualitative test instead. |
| **3. Was the hypothesis wrong?** People received it properly, in sufficient numbers, and did not respond. | Questions 1 and 2 are both answered no. | **Retire.** Record what this says about your customers and move on. |

The order matters. Execution and size are checked first because they are the cheap explanations, and an idea should only be declared wrong once they are ruled out. The opposite failure is real too: "execution was weak" is a tempting excuse, so an idea gets **one** rerun. If the stronger version also fails, it is retired.

### Wins get reviewed too

Resulting cuts both ways. For every win, ask two questions before scaling: did it win for the reason in the hypothesis, and was anything unusual happening during the test, such as a promotion, a holiday or a mention elsewhere? A win you cannot explain is logged as "unconfirmed" and repeated before you build on it.

### Rate the decision separately

Give each test a decision grade, independent of the result: was there evidence behind the idea, was the brief written in advance, and was the test the cheapest that could answer the question? A well-run loss deserves a good grade. A sloppy win does not.

### The program metric: learning rate

```
Learning rate = tests that changed a decision / tests completed
```

A test changed a decision if, because of it, you shipped something, stopped something, re-ranked the backlog or retired an idea. A test that ended in "interesting, let us keep watching" did not. Count per quarter. There is no universal benchmark, so watch your own trend; as a working guide, if fewer than half your tests change a decision, look at how they are being designed before running more.

## How to Apply It

1. **Schedule the review** for the day each test ends, before anyone presents the result.
2. **Reread the brief first** so the original prediction and thresholds are in front of you.
3. **Record the outcome** as win, loss or flat against the lines set in advance.
4. **For a loss or flat result, answer the three questions in order** and write the verdict: rerun stronger, reframe or retire.
5. **For a win, answer the two win questions** and mark it confirmed or unconfirmed.
6. **Write the decision grade and the decision taken,** then add at least one follow-up idea to the backlog.
7. **Update the learning rate** at the end of each quarter.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ledgerwise Academy sells a $400 online course in spreadsheet modelling to accountants. Its email sequence converts about 1.5 percent of new leads. The team tests a live workshop as a replacement, with a success line of 3 percent of invited leads buying.

Result: 1.4 percent. The first reaction in the team chat is that workshops do not work for accountants.

The review says otherwise.

- **Execution:** of 800 invited leads, 210 registered but only 19 attended. The session ran at 2 p.m. on the last Tuesday of the month, in the middle of month-end close, the busiest days in the audience's calendar. Of the 19 who attended, 6 bought.
- **Verdict:** weak execution. The idea was never properly delivered. Rerun stronger, once: early evening in the second week of the month, with a replay available for 48 hours.
- **Decision grade:** good on evidence and brief, poor on scheduling. A new line is added to the brief template: check the audience's calendar.

The same month, a subject-line test "won" with a jump in opens. The win review finds that a partner had mentioned the academy in their own newsletter that week, sending unusually warm leads into the test. It is marked unconfirmed and repeated in a normal week, where the difference disappears.

For the quarter, six tests finished and four changed a decision: a learning rate of 67 percent.

## Common Mistakes

- **Declaring an idea dead after one loss.** Check delivery and size first. Retire only when the hypothesis itself failed.
- **Using weak execution as a permanent excuse.** One rerun, with the fix written down. Then accept the answer.
- **Reviewing only the losses.** Unexamined wins get scaled, which makes their errors more expensive.
- **Skipping the review when the result is flat.** Flat results are the most common and the easiest to ignore. They still need a verdict.
- **Praising or blaming people by outcome.** Reward well-designed tests whatever the result, or people will only propose safe ones.

## Action Step

Take the last test or marketing change you made that disappointed you. Write answers to the three diagnostic questions in order, using whatever delivery numbers you can find, and end with one word: rerun, reframe or retire. If you cannot answer question 1, note which delivery number you will capture next time.

## Quiz

### Q1. A new onboarding email sequence showed no lift in activation. You then find that a sending error meant only 30 percent of the test group received the emails. What is the right verdict?
- [ ] Retire the idea, because the result was flat
- [x] Rerun it once with the delivery fixed, because the idea was not actually tested
- [ ] Reframe it as a qualitative test
- [ ] Count it as a win for the 30 percent who received it

**Why:** Execution is checked first. When most of the audience never received the change, the result says nothing about the hypothesis.

### Q2. A pricing-page test beat its success line during a week when a well-known creator happened to recommend your product. What should you do?
- [ ] Scale it immediately, since it beat the line set in advance
- [ ] Discard the result and retire the idea
- [ ] Lower the success line and rerun it
- [x] Mark the win unconfirmed and repeat the test in an ordinary week before building on it

**Why:** An unusual event during the test means the outcome may be luck. Repeating it separates the effect of the change from the effect of the mention.

### Q3. Over a quarter you completed ten tests. Three led to a shipped change, one led you to retire an idea, and six ended with "inconclusive, keep monitoring". What does this tell you?
- [x] Learning rate is 40 percent, so the design of your tests needs attention before you run more
- [ ] Learning rate is 30 percent, because only wins count
- [ ] Learning rate is 100 percent, because every test produced data
- [ ] Nothing, because learning rate only applies to large teams

**Why:** Four of ten tests changed a decision, and a retired idea counts. Six tests without a verdict point to missing thresholds, undersized tests or skipped reviews.
