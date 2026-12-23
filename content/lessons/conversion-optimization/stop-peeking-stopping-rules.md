---
id: "conversion-optimization/stop-peeking-stopping-rules"
title: "Stop Peeking: Why Early Winners Vanish and How to Set a Stopping Rule"
track: "conversion-optimization"
module: 6
order: 3
level: "intermediate"
summary: "Understand why stopping a test the moment it looks significant creates false winners, and commit to one of three valid stopping rules before launch."
objectives:
  - "Explain why repeated checks with the option to stop raise the false positive rate"
  - "Choose and write down one of three valid stopping rules before a test launches"
  - "Read a mid-test dashboard figure without treating it as permission to stop"
builds_on:
  - "Evan Miller — How Not to Run an A/B Test: stopping a fixed-sample test when it first looks significant inflates false positives"
  - "Abraham Wald — sequential analysis: the statistical basis for tests designed to be monitored as data arrives"
tags: ["ab-testing", "peeking", "stopping-rules", "statistical-significance", "sequential-testing"]
updated: "2026-12"
---

## The Core Idea

Looking at a running test does no damage. Acting on the look does. If you allow yourself to stop the first time the result crosses the significance line, you give random noise many chances to cross it, and sooner or later it will. The cure is a stopping rule written before launch that takes the decision out of your hands on the day the dashboard turns green.

## The Baseline

Evan Miller's essay *How Not to Run an A/B Test* laid the problem out for practitioners. A standard significance test assumes you decided the sample size beforehand and looked once, at the end. The promised 5 percent false positive rate holds only under that assumption. Check after every batch of visitors and stop the first time the figure dips below the threshold, and the real rate of false winners climbs well above what you set, rising with every extra look. His advice: fix the sample in advance and do not stop early.

The idea that a test *can* be watched safely is older. During the 1940s the statistician Abraham Wald developed sequential analysis, a family of methods built for checking data as it arrives. They work because the boundary for declaring a result is designed around repeated looks. In many of the versions built into testing tools today, that boundary demands much stronger evidence at early looks than a single-look test would. Monitoring is legitimate when the method was designed for it and a mistake when it was not.

## The Upgrade

"Do not peek" is advice people break by Wednesday. A rule that is easier to keep: **you may look whenever you like, but you may stop for only three reasons, and you choose them before launch.**

### The three acceptable stopping rules

| Rule | Stop when | Use it when |
| --- | --- | --- |
| **1. Fixed sample** | The pre-calculated sample and the planned number of whole weeks are both reached | Your tool reports classic significance or you are unsure what it uses |
| **2. Designed sequential method** | The tool's own sequential boundary is crossed, in a tool whose documentation says its statistics allow continuous monitoring | Your tool was built for it and you have read how |
| **3. Harm threshold** | A guardrail metric crosses a pre-set limit showing the variation is doing damage | Always, alongside rule 1 or 2 |

Rule 3 is deliberately one-sided. Stopping a test that is plainly hurting customers is a business safety decision. Stopping one because it is winning is a statistical claim, and that claim needs rule 1 or 2. Set the harm limit wide enough that normal daily wobble cannot trip it, for example a broken checkout, or the variation trailing on completed orders by a stated margin after the first full week.

Even under rule 2, keep a minimum of one whole week, preferably two. A sequential method protects the error rate. It does not protect you from a sample made up only of Tuesday-to-Thursday visitors.

### Reading the dashboard mid-test

Testing tools show reassuring figures from day one. What each actually tells you:

- **"Confidence" or "significance" percentage.** In a fixed-sample design this is valid only at the planned end. Mid-test it swings widely on small numbers.
- **"Probability to be best" or "chance to beat control".** A different calculation with the same practical weakness early on: with little data it can sit above 90 percent and fall back. It is not, on its own, a stopping signal unless the tool's documented decision rule says so.
- **A lift figure with a wide interval.** If the interval runs from a small loss to a large gain, the honest reading is "not known yet".
- **A "winner" badge.** Find out what triggers it. If the documentation does not say the method accounts for repeated looks, treat the badge as decoration.

The stopping-rule card to file with every test:

```text
Test:                 ______________________
Stopping rule:        fixed sample / tool's sequential method
Planned sample:       ______ per version
Planned end date:     ______ (whole weeks: __)
Harm threshold:       stop if ______ falls below ______ after week 1
Who may stop it:      ______
Mid-test looks are for: tracking errors and harm only
```

## How to Apply It

1. **Read your tool's statistics page** and identify whether it uses a fixed-sample or a sequential approach. If you cannot tell, assume fixed sample.
2. **Complete the stopping-rule card** and attach it to the hypothesis.
3. **Name one person** with authority to stop the test, and only for the reasons on the card.
4. **Schedule health checks**, not result checks: day two and weekly, looking at whether traffic is splitting as planned and events are recording.
5. **At the end date, read the result once** and record it, win, loss or flat.
6. **If someone asks to stop early**, show them the card and the date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Chairside makes appointment software for dental practices. Its trial signup page gets about 4,500 visitors a week, and 4 percent start a trial. The growth lead tests a version with a short product video above the form. Her plan: fixed sample of 9,000 visitors per version, four whole weeks, read on day 28. Harm threshold: stop if trial starts in the variation run more than 30 percent below control after the first full week.

On day 6 the dashboard shows the video version ahead, 88 trials against 64, with a "96% chance to beat control" label. The head of sales asks her to call it and roll the video out before a trade show.

She checks the card. The tool's documentation describes a fixed-horizon method, so rule 2 does not apply. The harm threshold is not triggered. The test continues. She offers sales what she can honestly say: nothing is broken, and the answer arrives on the 28th.

On day 28 the versions stand at 371 and 358 trial starts from about 9,000 visitors each, a gap well inside normal variation. She records "no detectable difference". Had she stopped on day 6, the team would have built its trade-show campaign around a lift that did not exist.

## Common Mistakes

- **Stopping at the first significant reading.** Read at the planned end, once.
- **Extending a flat test "a bit longer" until it tips.** This is peeking in the other direction. End on the planned date.
- **Assuming a Bayesian-style label makes early stopping safe.** Follow the tool's documented decision rule, not the label.
- **Setting no harm threshold.** Without one, a damaging variation runs for weeks, or gets stopped on a hunch.
- **Sharing the live dashboard widely.** Share health status mid-test and results at the end.

## Action Step

Open your testing tool's help pages and find how it calculates results. Write one sentence stating whether its method is designed for continuous monitoring. Then fill in the stopping-rule card for your next test and send it to whoever is most likely to ask for an early call.

## Quiz

### Q1. Your tool uses a fixed-sample method. On day 5 of a planned 21, it shows 97 percent confidence for the variation. What do you do?
- [ ] Stop and ship, since 97 exceeds the 95 percent threshold
- [ ] Stop the test and re-run it to confirm
- [ ] Double the traffic allocation to the variation
- [x] Continue to day 21 and read the result once

**Why:** A fixed-sample figure is only valid at the planned end. An early crossing is exactly the kind of noise that repeated looks turn into a false winner.

### Q2. Which of these is a legitimate reason to stop a test before its planned end?
- [x] The variation's checkout is failing for some visitors and completed orders have fallen past the pre-set harm limit
- [ ] The variation has led every day for a week
- [ ] A stakeholder needs the result for a presentation
- [ ] The dashboard shows a winner badge whose trigger nobody has looked up

**Why:** A pre-set harm threshold is a safety decision made in advance. The other three are early wins or convenience, which need a fixed sample or a designed sequential method.

### Q3. A test reaches its planned end with no significant difference. The variation is slightly ahead. What is the correct move?
- [ ] Run one more week to see if it reaches significance
- [x] Record no detectable difference and decide using the plan you wrote before launch
- [ ] Ship the variation because it was ahead
- [ ] Switch to a metric on which the variation did reach significance

**Why:** Extending until the figure tips is peeking in reverse, and swapping metrics afterwards is choosing the result. The pre-written plan decides.
