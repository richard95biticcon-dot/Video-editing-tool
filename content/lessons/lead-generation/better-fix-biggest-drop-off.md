---
id: "lead-generation/better-fix-biggest-drop-off"
title: "Better: Find the Biggest Drop-Off in Your Lead Flow and Test One Fix a Week"
track: "lead-generation"
module: 8
order: 2
level: "advanced"
summary: "Chart every step from first impression to qualified lead, find the one furthest below your own history, and test a single fix with a sample large enough to trust."
objectives:
  - "Build a drop-off worksheet that compares each step of your lead flow with your own past numbers"
  - "Choose the step to work on by the qualified leads a fix would recover, not by the lowest percentage"
  - "Run single-variable tests on a weekly rhythm and call them only after a minimum sample"
builds_on:
  - "Alex Hormozi — $100M Leads: better, improving the step where the most people drop off, one test a week"
  - "Eliyahu Goldratt — The Goal: the theory of constraints"
tags: ["conversion-rate", "testing", "theory-of-constraints", "lead-flow", "more-better-new"]
updated: "2026-12"
---

## The Core Idea

A lead flow is a chain of steps, and its output is limited by one of them at a time. Work on any other step and you get a nicer-looking chart with the same number of qualified leads at the end. The job of "better" is to find that one step honestly and change one thing there, then prove the change worked before moving on.

## The Baseline

Alex Hormozi's second scaling move in *$100M Leads* is "better": once you have pushed volume, look along the process for the point where the largest share of people fall out, and test improvements there. He sets the rhythm too: one test a week on each platform, so you can tell which change caused a result. The thinking mirrors Eliyahu Goldratt's theory of constraints from *The Goal*, written about factories: a system's throughput is set by its tightest bottleneck, so an hour spent improving a non-bottleneck is an hour that changes nothing at the output.

Both give you the principle. The hard part in a lead flow is telling which step is the bottleneck, because every step has a different natural conversion rate and the largest percentage drop is not always the step that is underperforming.

## The Upgrade

### Compare each step with itself

An ad's click rate of 1 percent and a booking page's rate of 40 percent cannot be ranked against each other; one is not "worse". Published benchmarks do not help much either, since they blend industries, offers and audiences unlike yours. The fair comparison is each step against **its own past**: the median of the last three to six months, and the best month you have recorded.

### The drop-off worksheet

```text
Step | Entered | Completed | Rate now | Own median | Own best | Recoverable qualified leads
```

Fill one row per step, from first impression to qualified lead. The last column is the tool:

```text
Recoverable qualified leads =
  (qualified leads now x own median rate / rate now) - qualified leads now
```

It answers one question: if this step returned to its normal level and nothing else changed, how many more qualified leads would come out the end? Work on the row with the largest number. When every step is at or near its median, use "own best" in place of the median to find where the most room is.

### One change a week, with a minimum sample

The one-variable, once-a-week rhythm is Hormozi's. The minimum-sample and low-volume rules are this lesson's additions.

- **One variable.** Change the headline or the form or the follow-up timing. If two things change, you learn nothing about either.
- **Weekly rhythm.** Launch at most one test each week, on the same day, so tests cover full weeks and weekday patterns cancel out.
- **Minimum-sample rule.** Do not call a result until each version has run for at least one full week and collected at least 30 completions of the step under test. This is a rough guard against fooling yourself, not a formal significance test. If a test cannot reach it, the verdict is "no call" and the original stays.
- **Low volume.** If 30 completions would take months, stop testing small tweaks. Test a large change, such as a different magnet or a rebuilt page, where the difference is big enough to see with less data, and compare before and after over equal periods.

## How to Apply It

1. **List the steps** a stranger passes through to become a qualified lead. Four to seven is typical.
2. **Pull last month's counts** for each step and compute the rate.
3. **Add your own median and best** for each step from earlier months.
4. **Calculate recoverable qualified leads** per row and circle the largest.
5. **Ask what changed** at that step since it last performed well. That is usually your first test.
6. **Write the test** in one line: the single change, the metric, the sample needed, the date you will read it.
7. **Call it by the rule**, record the result in a test log, and rerun the worksheet. The constraint often moves.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallyroom sells stock-ordering software to independent pharmacies. Its ads lead to an expired-stock cost calculator; people who finish it are offered a demo.

| Step | Entered | Completed | Rate now | Own median | Recoverable |
| --- | --- | --- | --- | --- | --- |
| Ad impression to click | 80,000 | 1,200 | 1.5% | 1.6% | 0.6 |
| Click to opt-in | 1,200 | 216 | 18% | 19% | 0.5 |
| Opt-in to calculator finished | 216 | 86 | 40% | 62% | 5.0 |
| Finished to demo request | 86 | 13 | 15% | 16% | 0.6 |
| Demo request to qualified | 13 | 9 | 69% | 70% | 0.1 |

The founder had planned to rewrite the ads, because 1.5 percent looked like the worst number on the page. The worksheet says otherwise: restoring calculator completion alone would recover about five qualified leads a month, more than everything else combined.

What changed? Two months ago the team added four input fields to make the result more precise. The test is to return to the original five fields for half of new opt-ins.

At roughly 50 opt-ins a week, split in two, each version needs about three weeks to reach 30 completions. The team launches on a Monday and leaves it alone. After three weeks the short version shows 44 completions from 76 opt-ins (58 percent) against 31 from 75 (41 percent). The short form stays, and the next worksheet points at the demo request step.

## Common Mistakes

- **Chasing the lowest percentage.** Steps have different natural rates. Rank by recoverable qualified leads instead.
- **Borrowing benchmarks.** An average from other industries says little about your flow. Use your own median and best.
- **Calling a test early.** Seven conversions against four is noise. Wait for the minimum sample or record "no call".
- **Stacking changes.** A new headline plus a new form in the same week cannot be untangled. Queue the second change.
- **Optimizing a step past the point of honesty.** A step "improves" if you loosen the qualified-lead definition or overpromise on the page. Check that later steps hold their rates after a win.

## Action Step

Write your lead-flow steps down the left side of a page and fill in last month's entered and completed counts for each. Compute the rates, add the best rate you remember or can look up for each step, and mark the step with the widest gap. That is next week's test candidate.

## Quiz

### Q1. Your landing page converts at 22 percent against its usual 23. Your follow-up email gets a reply from 9 percent of leads against a usual 20. Ad click rate is 0.9 percent against a usual 1.0. Where do you test first?
- [ ] The ads, because 0.9 percent is the lowest rate in the flow
- [x] The follow-up email, because it has fallen furthest below its own normal
- [ ] The landing page, because it handles the most valuable traffic and a one-point drop there costs the most
- [ ] All three, to recover the losses faster

**Why:** The email step is at less than half its own median, so restoring it recovers the most qualified leads. The ad rate is low in absolute terms but close to normal for that step.

### Q2. After five days, version B of your form has 9 completions and version A has 5. What do you do?
- [ ] Switch to version B now, since it has nearly double the completions and every day of waiting costs leads
- [ ] Stop the test and try a third version
- [ ] Add a second change to version B to widen the gap
- [x] Keep the test running until it meets the minimum sample, or record no call

**Why:** Neither a full week nor 30 completions per version has been reached, so the gap could easily be chance. Acting on it risks locking in a change that does nothing.

### Q3. Your flow produces about 12 opt-ins a week, so a split test of button wording would take most of a year to reach the minimum sample. What is the better approach?
- [x] Test a large change, such as a different lead magnet, and compare equal periods before and after
- [ ] Run the button test anyway and call it after two weeks
- [ ] Skip measurement and rely on what looks better
- [ ] Run five small tests at once to save time

**Why:** Small tweaks produce small differences that low volume cannot detect. A big change can produce a difference large enough to see with limited data.
