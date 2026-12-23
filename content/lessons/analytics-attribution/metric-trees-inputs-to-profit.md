---
id: "analytics-attribution/metric-trees-inputs-to-profit"
title: "Metric Trees: Connect Daily Inputs to the Profit Number You Report"
track: "analytics-attribution"
module: 6
order: 2
level: "intermediate"
summary: "Draw a tree from contribution after marketing down to the inputs your team controls, then run a lagged check that retires inputs which never move their output."
objectives:
  - "Break contribution after marketing into branches that end in inputs the team controls this week"
  - "Run a lagged high-versus-low check on each input against the output it is supposed to move"
  - "Decide whether to keep, confirm or retire an input based on that check"
builds_on:
  - "Colin Bryar and Bill Carr — Working Backwards: Amazon's weekly business review and controllable input metrics"
tags: ["metric-trees", "input-metrics", "contribution-margin", "weekly-review", "reporting"]
updated: "2026-12"
---

## The Core Idea

You cannot do anything about last month's profit. You can only change the things you do this week that produce next month's profit. A metric tree draws the line between the two, so a weekly meeting talks about work the team controls. The tree is only worth keeping if you check that the inputs at the bottom really move the outputs above them.

## The Baseline

In *Working Backwards*, Colin Bryar and Bill Carr describe how Amazon runs its weekly business review. The central distinction is between **output metrics** (revenue, profit, orders) and **controllable input metrics** (things the team directly does or sets, such as selection, price, availability or delivery speed). Outputs are the result you want but cannot act on directly. Inputs are where the effort goes.

Two parts of their account are worth keeping exactly as they tell it. First, the review spends most of its time on inputs, on the logic that if the inputs are right, the outputs follow. Second, choosing the right input is hard and takes iteration. They describe the definition of a selection metric being revised several times because early versions could be hit without customers benefiting.

## The Upgrade

Amazon has analysts and long data histories. A marketing team of two has neither, and tends to fail in one of two ways: reporting only outputs, or adopting a list of "inputs" on faith and reporting them forever. The upgrade is a template small enough to fill in and a check that tests each input.

### The template tree

Start at contribution after marketing (revenue minus variable costs minus marketing spend) and split until every branch ends in something a person can change this week.

```text
Contribution after marketing
|- New-customer contribution
|  |- New customers
|  |  |- Qualified visits      <- INPUT: new ad creatives launched
|  |  |                        <- INPUT: partner placements live
|  |  |- Visit-to-order rate   <- INPUT: landing page tests shipped
|  |- Contribution per first order
|                              <- INPUT: share of orders with a bundle
|- Returning-customer contribution
|  |- Active customers         <- INPUT: at-risk customers contacted
|  |- Orders per active customer
|                              <- INPUT: replenishment emails sent on time
|- Marketing spend             <- INPUT: budget by channel
```

**The controllability test:** an input is something your team can move by its own effort within a week, counted in units of work or decisions. "Click-through rate" fails. "New creatives launched" passes.

### The lagged check

For each input, name the one output it should move and the lag, meaning how many weeks pass before the effect should show. Then:

1. Log the input and the output weekly for at least 12 weeks.
2. Shift the output column up by the lag so each input week sits beside the output it should have caused.
3. Split the weeks into the higher-input half and the lower-input half.
4. Compare the average output of the two halves.

| Result | Verdict |
| --- | --- |
| High-input weeks clearly beat low-input weeks, more than the usual week-to-week wobble | **Keep**, then confirm with a deliberate push |
| No visible difference after 12 weeks | **Retire** or redefine the input |
| Input barely varied, so there are no real "high" and "low" weeks | **Vary it on purpose** for 4 weeks, then re-check |

This check is a screen, not proof. It is a correlation over a handful of weeks, and a seasonal lift can make any input look good. That is why "keep" comes with a confirmation: deliberately raise the input for three or four weeks and see whether the output follows on schedule. What the check does well is catch the input that never shows any relationship at all. *Signal or Noise? Use Process Behavior Charts Before Reacting to a Bad Week* gives you a stricter way to judge the wobble.

## How to Apply It

1. **Write the top number** your business reports for marketing, ideally contribution after marketing.
2. **Split it arithmetically** two or three levels down. Each level should add or multiply back to the one above.
3. **Attach one to three inputs per bottom branch**, each passing the controllability test and each with a named owner.
4. **Write the hypothesis** for each input in one line: input, output, lag.
5. **Log weekly** in one sheet, one row per week, one column per input and output.
6. **Run the lagged check** at week 12 and assign each input a verdict.
7. **Report only kept inputs** in the weekly review. List retired ones in a note so nobody quietly revives them.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Roasters sells coffee by subscription and one-off bags. Two people run marketing. Their weekly review covers three inputs: new ad creatives launched, Instagram posts published, and free sample kits sent to people who abandoned checkout.

They write the hypotheses:

| Input | Output | Lag |
| --- | --- | --- |
| Creatives launched | Qualified visits from paid social | 1 week |
| Instagram posts | New customers | 1 week |
| Sample kits sent | New subscriptions | 3 weeks |

After 12 weeks they run the check.

| Input | Avg output, high-input weeks | Avg output, low-input weeks | Verdict |
| --- | --- | --- | --- |
| Creatives launched (4+ vs 0-2) | 3,900 visits | 2,800 visits | Keep, confirm |
| Instagram posts (6+ vs 2-4) | 61 new customers | 63 new customers | Retire |
| Sample kits (40+ vs under 20) | 19 subscriptions | 11 subscriptions | Keep, confirm |

Posting more often shows no relationship with new customers at any lag they try. They stop reporting post count and cap the time spent on it. For sample kits, they deliberately send 60 a week for four weeks. New subscriptions three weeks later rise to an average of 24, so the input stays and gets a weekly target. The review now covers two inputs with evidence behind them instead of three taken on faith.

## Common Mistakes

- **Calling an output an input.** Conversion rate, cost per click and open rate are results. Push one level further down to the work that changes them.
- **A tree that does not add up.** If the branches cannot be multiplied or summed back to the top number, a driver is missing or double-counted. Fix the arithmetic before choosing inputs.
- **Ignoring the lag.** Comparing this week's input with this week's output hides slow effects and flatters fast ones. Write the lag down before looking at data.
- **Treating the check as proof.** A good-looking split earns a deliberate test, not a permanent place.
- **Never retiring anything.** An input list that only grows turns the weekly review back into a status report.

## Action Step

Sketch your tree on one page, from your top marketing number down to at most six inputs. For each input, write one line: "If we raise ___, then ___ should rise about ___ weeks later." Add those inputs and outputs as columns in a weekly log and fill in this week's row.

## Quiz

### Q1. A team lists "email open rate" as a controllable input. What is the best correction?
- [ ] Keep it, because email is a channel the team owns
- [x] Replace it with the work that drives it, such as the number of subject-line tests shipped or sends made on schedule
- [ ] Replace it with total revenue so the tree is simpler
- [ ] Move it to the top of the tree

**Why:** Open rate is a result of the team's work, not something they set directly. A controllable input is counted in units of effort or decisions the team can change this week.

### Q2. After 12 weeks, an input shows much higher output in high-input weeks, but all the high-input weeks fell in the run-up to a holiday. What should you do?
- [ ] Retire the input immediately
- [ ] Declare the input proven and double its target
- [ ] Remove the output from the tree
- [x] Keep it provisionally and deliberately raise the input in ordinary weeks to see whether the output follows

**Why:** The check is a correlation and the holiday is an obvious alternative explanation. A deliberate push outside the seasonal period is what separates the input's effect from the calendar's.

### Q3. An input has been reported weekly for six months, but its value has been almost identical every week. What does the lagged check tell you?
- [x] Nothing yet, because without variation there are no high and low weeks to compare, so vary it on purpose first
- [ ] That the input works, because the output has been stable too
- [ ] That the input should be reported daily instead
- [ ] That the lag was chosen incorrectly

**Why:** An input that never changes cannot reveal its effect. You have to move it deliberately for a few weeks before the comparison means anything.
