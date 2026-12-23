---
id: "conversion-optimization/why-shipped-wins-shrink-discount-lifts"
title: "Why Shipped Wins Shrink: Discount the Lift, Watch for Novelty and Verify With a Holdback"
track: "conversion-optimization"
module: 8
order: 2
level: "advanced"
summary: "Report a winning test as a range, forecast from its cautious end, stop adding lifts together, and use a holdback or re-run to confirm the wins your plans depend on."
objectives:
  - "Explain why a lift selected for significance tends to overstate the true effect"
  - "Write a win report that states the interval and forecasts from its cautious end"
  - "Decide when a win needs a holdback or a re-run, and read the result for novelty effects"
builds_on:
  - "Andrew Gelman and John Carlin — Type M (magnitude) error: significant results overstate effect size, most in low-powered studies"
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: novelty and primacy effects, long-term holdbacks"
tags: ["ab-testing", "forecasting", "type-m-error", "novelty-effect", "holdback"]
updated: "2026-12"
---

## The Core Idea

The lift a winning test reports is, on average, bigger than the lift you will get after shipping. This is not bad luck or poor implementation. It follows from how winners are chosen. Once you know why, you can report wins in a way that survives contact with next quarter's numbers.

## The Baseline

Two bodies of work explain the shrinkage.

**Type M error.** Statisticians Andrew Gelman and John Carlin describe the magnitude error: when you only pay attention to results that cross a significance threshold, the ones that cross are disproportionately those where noise happened to push the estimate upward. A true effect of two percent will sometimes measure as six and sometimes as minus two; only the six gets declared a winner. The filter itself inflates the figure, and the inflation is worst when the test had little power, which describes most tests on small sites.

**Novelty and primacy.** In *Trustworthy Online Controlled Experiments*, Kohavi, Tang and Xu describe effects that change with time. A novelty effect is a temporary boost because returning visitors notice and try something new. A primacy effect is the reverse: a temporary dip while people used to the old version adjust. They recommend long-term holdbacks, where a small group stays on the old version after launch, to measure what a change is worth once the dust settles.

## The Upgrade

Knowing that wins shrink is not a procedure. The following reporting rule and verification rule are.

### The win report

Every winning test is written up in this form, and no other figure leaves the team:

```
Observed lift:        +__%  (relative, on the deciding metric)
Interval:             +__% to +__%
Planning figure:      the cautious end of the interval
Monthly forecast:     baseline conversions x planning figure = __
Upside if it holds:   baseline conversions x observed lift = __
Verification:         none / holdback / re-run, by (date)
```

Three rules sit behind it.

**Forecast from the cautious end.** Budgets, hiring and targets use the planning figure. The observed lift is recorded as the middle of the range, never as the promise. If the cautious end is close to zero, the honest statement is "probably positive, size unknown".

**Never add lifts together.** Three wins of 12, 8 and 10 percent are not a 30 percent improvement. Each is individually inflated, changes at different steps multiply rather than add, and two changes that answer the same hesitation overlap. Report each win on its own. The only cumulative figure worth quoting is the business metric itself, compared over matched periods.

**Label the fragile ones.** A win that barely cleared the threshold from a short test is the classic candidate for magnitude error. Mark it "fragile" in the report.

### The verification rule

Verify a win after launch when either condition is true:

- someone will make a spending, staffing or pricing decision that depends on the size of the lift, or
- the win is labelled fragile and the change is expensive to maintain.

Two ways to verify:

| Method | How | Good for | Limit |
| --- | --- | --- | --- |
| Holdback | Keep a small share of traffic, such as a tenth, on the old version for several weeks | Seeing whether the effect persisted or faded | A small group gives a wide interval; it detects a collapse, not a precise size |
| Re-run | Repeat the same test at an even split some weeks later | A second, independent estimate of size | Delays the full rollout again |

**Novelty read.** In either method, look at two things: the lift week by week, and the lift among new visitors only. New visitors never saw the old page, so they cannot be reacting to newness. A lift that is large in week one, falls each week, and is absent among new visitors was novelty. These slices are thin, so use them as a diagnostic, not as findings.

## How to Apply It

1. **Pull the interval** for your winning test from the testing tool or a calculator, not only the single lift figure.
2. **Fill in the win report**, computing the forecast twice: once from the cautious end, once from the observed lift.
3. **Label the win** fragile or solid based on how far the cautious end sits from zero.
4. **Apply the verification rule.** If verification is needed, choose holdback or re-run and put the read date in the calendar.
5. **Ship**, keeping the holdback in place if you chose one.
6. **On the read date, compare** the holdback or re-run estimate with the original, check the weekly trend and the new-visitor lift, and update the report with the figure you now believe.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallyroom sells scheduling software to music schools. Its pricing page gets about 40,000 visitors a month and 3.0 percent start a free trial, which is 1,200 trials.

A test of a redesigned plan comparison finishes with 20,000 visitors per arm: 600 trials on control, 672 on the variation. The observed relative lift is 12 percent. The interval runs from about 0.5 percent to about 23 percent.

The head of growth wants to tell the sales team to expect 144 more trials a month and to hire one more onboarding specialist. The win report says otherwise:

- **Observed lift:** +12%
- **Interval:** +0.5% to +23%
- **Planning figure:** +0.5%, or about 6 extra trials a month
- **Upside if it holds:** about 144 extra trials a month
- **Label:** fragile
- **Verification:** holdback, read in six weeks, because a hire depends on the size

Tallyroom ships to 90 percent of visitors and keeps 10 percent on the old page. After six weeks the holdback has 6,000 visitors and 180 trials (3.0 percent); the new page has 54,000 visitors and 1,728 trials (3.2 percent). That is a relative lift of roughly 7 percent, with an interval from about minus 9 to plus 22 percent.

The honest reading: the change did not collapse, the best current estimate is about half the original figure, and the holdback is too small to pin it down further. The weekly lift was flat and new visitors showed a similar difference, so novelty is not the explanation; ordinary magnitude error is. The page stays. The hire is postponed until trial volume itself, compared over matched months, shows the need.

## Common Mistakes

- **Announcing the point estimate.** A single number gets remembered as a commitment. Send the range and the planning figure.
- **Summing a quarter of wins into one headline.** Report the change in the business metric over matched periods and list the tests as likely contributors.
- **Expecting a small holdback to confirm the size.** It can show survival or collapse. For a sharper estimate, use a larger holdback or a re-run.
- **Blaming the developers when the lift fades.** Check the weekly trend and the interval first; shrinkage is the expected outcome.
- **Verifying everything.** Holdbacks cost conversions and attention. Reserve them for wins that drive a decision.

## Action Step

Take your most recent winning test. Find its interval, fill in the win report template, and compute the monthly forecast from the cautious end. Send that version to whoever saw the original announcement, with one line stating whether the win is fragile or solid.

## Quiz

### Q1. A test on a low-traffic page finishes just past the significance threshold with an observed lift of 30 percent. What is the most reasonable expectation after shipping?
- [x] A real effect that is probably positive but well below 30 percent
- [ ] A lift of about 30 percent, since the test was significant
- [ ] A larger lift, because the variation will now reach all visitors
- [ ] No effect at all, because low-traffic tests are always wrong

**Why:** Low-powered tests that reach significance do so mostly when noise inflates the estimate. The direction is probably right, but the size is overstated.

### Q2. Your team ran three winning tests this quarter with lifts of 9, 6 and 11 percent. How should the quarter be reported?
- [ ] As a 26 percent improvement in conversion
- [ ] As an 11 percent improvement, using the largest win
- [ ] As the average of the three, about 9 percent
- [x] As three separate wins with intervals, alongside the measured change in the business metric over matched periods

**Why:** Individual lifts are inflated, may overlap and do not add. The business metric over comparable periods is the only honest cumulative figure.

### Q3. After launch, the lift from a new navigation design is strong in week one, weaker each following week, and absent among first-time visitors. What does this suggest?
- [ ] The test suffered from Simpson's paradox
- [ ] The change has a primacy effect that will grow over time
- [x] The early lift was a novelty effect among returning visitors
- [ ] The holdback group was too large

**Why:** A boost that fades and never appears among people who had not seen the old version is the signature of novelty: returning visitors reacting to something new, not a lasting improvement.
