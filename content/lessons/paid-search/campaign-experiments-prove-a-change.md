---
id: "paid-search/campaign-experiments-prove-a-change"
title: "Prove a Change Worked With Campaign Experiments, Not Before-and-After Guesses"
track: "paid-search"
module: 5
order: 5
level: "intermediate"
summary: "Write a one-page experiment brief, split a campaign's traffic instead of comparing months, and apply a pre-agreed rule to a win, a loss or an unclear result."
objectives:
  - "Decide which search account changes need a split experiment and which are safe to simply make"
  - "Write an experiment brief with a hypothesis, one primary metric, a guardrail and a run length set in advance"
  - "Read an experiment result, including an inconclusive one, using a decision rule fixed before launch"
builds_on:
  - "Claude Hopkins — Scientific Advertising: settle advertising questions with test campaigns and measured results"
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: choose the metric in advance and distrust results you peeked at"
tags: ["experiments", "testing", "automated-bidding", "measurement", "decision-rules"]
updated: "2026-12"
---

## The Core Idea

"We switched bidding in March and April was better" is not evidence. April also had different weather, different competitors and a different number of weekends. The only fair comparison for a change is the same campaign, over the same days, with and without it. Ad platforms will run that comparison for you. The hard part is deciding, before you look, what would count as a win.

## The Baseline

Claude Hopkins argued in *Scientific Advertising* that advertising questions should be settled by test campaigns and counted results, never by argument around a table. He tested small, compared approaches using traceable responses, and expanded only what the numbers supported.

Hopkins tested in a world of coupons and mail-order replies, where conditions changed slowly. In a search account, conditions shift daily and an automated bidder reacts to everything you do, which makes his principle harder to apply honestly.

## The Upgrade

Ron Kohavi, Diane Tang and Ya Xu's *Trustworthy Online Controlled Experiments* supplies the discipline Hopkins did not need to spell out: many of the ways a test deceives you happen after it starts, when you choose what to look at and when to stop. Combining the two gives four additions.

### 1. Sort the change first

| Needs an experiment | Safe to simply make |
| --- | --- |
| Switching bid strategy or materially changing a target | Adding negatives for clearly irrelevant searches |
| Widening match types or turning on keywordless matching | Fixing broken links, typos or disapproved ads |
| A new landing page for an established ad group | Adding missing ad assets |
| Letting the platform choose destinations or rewrite text | Pausing a keyword with heavy spend and no conversions |

The rule behind the table: **experiment when the change is hard to reverse, affects much of the spend, or has an outcome you honestly cannot predict.** Otherwise just do it and log it.

### 2. Write the brief before launch

```
EXPERIMENT BRIEF
Change:            (one change only)
Hypothesis:        If we [change], then [primary metric] will [direction] by at least [amount],
                   because [reason].
Primary metric:    (one; this alone decides the result)
Guardrail:         (one metric that must not get worse by more than X)
Split:             50/50 of this campaign's traffic
Run length:        (see rule below) — end date: ____
Decision rule:     Win -> apply. Loss -> end. Inconclusive -> (see rule below)
```

One primary metric matters because a test with six metrics will nearly always show one of them "up" by chance. Choosing afterwards is choosing the answer.

### 3. Split, and run long enough

Use the platform's experiment feature, which divides the campaign's traffic between the original and the changed version over the same period. If you can assign by user instead of by individual search, prefer that when people search several times.

Run length:

```
Run length = at least two full weeks
             + your typical delay from click to conversion
             + the bidding system's learning time, if bidding changed
```

Then **exclude the last conversion-delay period from the reading**, because recent clicks have not finished converting and both arms will look worse than they are.

### 4. Decide what "inconclusive" means now

Most small-account tests end without a statistically clear winner. Decide the response in advance:

- **Clear win** on the primary metric, guardrail intact: apply it.
- **Clear loss**, or guardrail broken: end it.
- **Inconclusive:** if you can extend once, by the original run length, do so. Still unclear after that: **keep whichever arm is simpler or cheaper to operate, record the test as "no detectable difference", and move on.** Do not re-slice the data by device, hour or region looking for a pocket where it won.

The platform reports whether a difference is statistically significant. A significant result on a metric you did not choose in advance does not count.

## How to Apply It

1. Write the change in one sentence. If it contains "and", it is two experiments.
2. Check it against the sorting table. If it is safe to simply make, make it and log the date.
3. Fill in the brief.
4. Check the campaign has enough volume: if each arm would collect fewer than a few dozen conversions in the run, combine similar campaigns or test a higher-volume metric that you have shown tracks the real one.
5. Launch a 50/50 split. Make no other significant changes to that campaign during the run.
6. In the first days, check only for breakage such as zero spend or broken tracking.
7. On the end date, read the primary metric and guardrail, excluding the final conversion-delay period. Apply the decision rule and file the brief with the result.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Self Storage runs one non-brand campaign across six facilities on phrase match. The owner wants to try broad match and fears it will find the wrong searchers.

The brief:

- **Change:** phrase match keywords switched to broad match; nothing else.
- **Hypothesis:** broad match will raise unit reservations by at least 15 percent at a cost per reservation no more than 10 percent higher, because the bidder can reach relevant searches the phrase keywords miss.
- **Primary metric:** reservations. **Guardrail:** cost per reservation.
- **Run length:** two weeks, plus a five-day conversion delay, plus about two weeks of learning. Rounded to five weeks.
- **Inconclusive rule:** extend once; if still unclear, stay on phrase match, which needs less search term policing.

At five weeks, excluding the last five days:

| Arm | Spend | Reservations | Cost per reservation |
| --- | --- | --- | --- |
| Phrase (original) | $6,100 | 88 | $69 |
| Broad (trial) | $6,300 | 97 | $65 |

Reservations are up about 10 percent, short of the 15 percent hypothesis, and the platform reports the difference as not significant. The guardrail is fine. The brief says extend. After five more weeks the totals are 178 against 219, the gap has widened to about 23 percent and the platform now marks it significant. Broad match is applied, with a weekly search terms review added to the calendar.

## Common Mistakes

- **Comparing this month with last month.** Season, competitors and demand all moved. Split the same period instead.
- **Changing two things at once.** You will not know which one worked. One change per experiment.
- **Stopping the day the trial pulls ahead.** Early leads often vanish. Honour the end date you wrote down.
- **Hunting through segments after an unclear result.** With enough slices something always wins by chance. Apply the inconclusive rule.

## Action Step

Pick the one change you have been debating for your largest campaign. Copy the experiment brief and fill in every line, including the end date and the inconclusive rule. If you cannot write a hypothesis with a number in it, write down what you would need to learn first.

## Quiz

### Q1. You plan to switch a campaign to a new bid strategy and launch a redesigned landing page in the same week. How should you test this?
- [ ] One experiment covering both, to save time
- [x] Two separate experiments, one after the other, each with its own brief
- [ ] No experiment; compare the following month with the previous one
- [ ] Launch both together and judge the pair by whichever metric has improved most

**Why:** Two changes in one test cannot be separated. Each needs its own split and its own primary metric.

### Q2. Ten days into a planned five-week experiment, the trial arm shows 30 percent more conversions. What do you do?
- [ ] Apply the change now before the advantage fades
- [ ] End the experiment as a win and write it up
- [ ] Double the trial arm's share of traffic
- [x] Leave it running until the end date in the brief

**Why:** Early differences on small numbers are often chance, and recent clicks have not finished converting. The run length was set in advance for exactly this reason.

### Q3. An experiment ends with no significant difference on the primary metric, even after one extension. A colleague notices the trial arm won clearly on tablets. What is the sound decision?
- [x] Keep the simpler arm and record "no detectable difference"
- [ ] Apply the change to tablets only
- [ ] Extend the experiment a third time
- [ ] Switch the primary metric to click rate, where the trial led

**Why:** Searching segments or swapping metrics after the fact finds chance wins. The pre-agreed rule for an inconclusive result is to keep the simpler option and move on.
