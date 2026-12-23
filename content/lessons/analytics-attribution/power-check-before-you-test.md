---
id: "analytics-attribution/power-check-before-you-test"
title: "Underpowered Tests: Check Whether an Experiment Can Answer You Before You Run It"
track: "analytics-attribution"
module: 7
order: 5
level: "advanced"
summary: "Fill in a four-line power worksheet that compares the smallest lift your test can detect with the lift you need to break even, then decide go or no-go."
objectives:
  - "Calculate the break-even lift a planned test would need to show"
  - "Estimate the smallest detectable lift from your own weekly sales variation and test length"
  - "Apply a go or no-go rule and choose between a longer, more concentrated or pooled test and deciding without one"
builds_on:
  - "Randall Lewis and Justin Rao — The Unfavorable Economics of Measuring the Returns to Advertising: sales noise swamps typical ad effects"
tags: ["statistical-power", "experiment-design", "incrementality", "minimum-detectable-effect", "test-planning"]
updated: "2026-12"
---

## The Core Idea

A test that cannot detect the effect you care about is worse than no test. It costs money, takes weeks, and usually ends with "no significant lift", which people then misread as "the channel does not work". Ten minutes of arithmetic before launch tells you whether your experiment is capable of answering the question at all.

## The Baseline

In their paper on the economics of measuring advertising returns, Randall Lewis and Justin Rao examined large randomized advertising experiments and reached an uncomfortable conclusion. Purchases by individuals vary enormously from one period to the next, while the effect an ad campaign needs to have to pay for itself is small by comparison. Finding a small signal inside that much variation demands very large samples. As a result, many experiments, including big ones, produce intervals so wide that a campaign with a healthy return and a campaign with no return at all are both consistent with the data.

The lesson is not that experiments are futile. It is that the ability to detect a profitable effect must be checked, never assumed.

## The Upgrade

Their finding becomes practical once you put two numbers side by side before every test: the lift you need and the lift you could see.

### The power worksheet

```text
A. Break-even incremental sales = planned test spend
                                  / contribution per sale before ad costs
B. Break-even lift %  = A / baseline sales expected in test cells
                            during the test
C. Weekly noise %     = standard deviation of the weekly % gap between
                        test and control cells, from past weeks with
                        no intervention
D. Smallest detectable lift % = 2.8 x C / square root of (test weeks)
```

Line D uses the conventional settings of 80% power and 5% significance. It treats weeks as independent and ignores uncertainty in the baseline, so it leans optimistic. Treat a narrow pass as a fail.

### The go or no-go rule

| Result | Decision |
| --- | --- |
| D is comfortably below B | **Go.** The test can tell a break-even campaign from a worthless one. |
| D is above B | **No-go as designed.** A break-even campaign would look like noise. Redesign or decide without it. |

### Three ways to redesign

- **Longer.** Noise falls with the square root of weeks, so halving D takes four times the duration.
- **More concentrated.** Put the same spend into fewer test cells. Break-even lift (B) rises in those cells, making it easier to see. The cost: you learn about a heavier spend level than you would run normally, and smaller cells are noisier, so recompute C.
- **Pooled.** Add more regions or customers to each group, or repeat the same test and combine the results.

### If none of those is affordable

Make the call without the experiment and write it down:

```text
We are [scaling / holding / cutting] <channel> without a test.
A test we could afford would detect lifts of about <D>% or more;
break-even needs only <B>%. This decision rests on <evidence used>.
We will revisit if <trigger>.
```

## How to Apply It

1. **Get contribution per sale before ad costs** from your margin figures.
2. **Fill in lines A and B** for the planned spend and test cells.
3. **Pull 12 or more past weeks** of sales for the intended test and control cells, compute the weekly percentage gap between them, and take its standard deviation for line C.
4. **Compute line D** for your planned duration.
5. **Apply the rule.** If no-go, try each redesign and recompute.
6. **Write down in advance** what you will do if the result is a clear lift, a clear absence of lift, or inconclusive.
7. **If you proceed without a test, fill in the statement above** and attach it to the budget decision.

## Worked Example

*Hypothetical business; numbers are illustrative.* Potted Finch sells houseplants online across the country and wants to test connected-TV ads in half its sales regions for four weeks.

- Planned spend: $6,000 a week for 4 weeks, $24,000 in total
- Contribution per order before ad costs: $30
- Baseline in the test regions: 2,000 orders a week, so 8,000 across the test

**Line A:** $24,000 / $30 = 800 orders. **Line B:** 800 / 8,000 = 10% lift to break even.

**Line C:** over the past 16 weeks, the weekly gap between the test and control regions had a standard deviation of 9%.

**Line D:** 2.8 × 9% / √4 = 12.6%.

The smallest detectable lift (12.6%) is larger than break-even (10%). As designed, a campaign that exactly paid for itself would most likely come back inconclusive. No-go.

**Redesign options:**

| Option | B | C | D | Verdict |
| --- | --- | --- | --- | --- |
| Original: 4 weeks | 10% | 9% | 12.6% | No-go |
| Longer: 8 weeks at the same weekly spend | 10% | 9% | 8.9% | Narrow pass |
| Concentrated: same $24,000 in half as many regions, 4 weeks | 20% | 12% | 16.8% | Go, with a caveat |

The eight-week version passes, but narrowly, and the worksheet leans optimistic. The concentrated version has more headroom, yet it tests double the spend per region that Potted Finch would run after rollout, where returns per dollar may differ. The team chooses the concentrated design for eight weeks at $6,000 a week, $48,000 in total (D falls to about 11.9% against a B that stays at 20%) and records that the result describes heavy spend, to be confirmed at normal levels later.

## Common Mistakes

- **Running the test because the budget is approved.** Approval is not power. Do the worksheet first.
- **Treating an inconclusive result as a negative one.** If D exceeded B, the test said nothing. Report it as unanswered.
- **Estimating noise from total sales alone.** What matters is how much test and control cells drift apart with no intervention. Use that gap.
- **Extending the test after peeking.** Decide the length before launch from line D; stretching it only when results disappoint biases the outcome.
- **Hiding the decision to skip a test.** Deciding without evidence is sometimes right. Saying so keeps everyone honest about what is known.

## Action Step

For the next test you are considering, fill in lines A and B only: planned spend, contribution per sale, baseline sales in the test cells, and the break-even lift. Write that percentage at the top of your test plan. If it is under 5%, flag the plan for a full worksheet before anyone commits budget.

## Quiz

### Q1. Your worksheet shows a break-even lift of 4% and a smallest detectable lift of 15%. The test runs anyway and finds no significant lift. What can you conclude?
- [ ] The channel does not work and should be cut
- [ ] The channel roughly breaks even
- [x] Very little; the test could not have detected a break-even or even a clearly profitable effect
- [ ] The channel works but the creative was weak

**Why:** With D far above B, lifts between 4% and 15% would be profitable yet invisible. An inconclusive result from such a test leaves the question open.

### Q2. A four-week test has a smallest detectable lift of 12%. Keeping everything else the same, about how long must it run to bring that down to 6%?
- [ ] 6 weeks
- [ ] 8 weeks
- [ ] 12 weeks
- [x] 16 weeks

**Why:** Detectable lift shrinks with the square root of duration, so halving it requires four times as many weeks.

### Q3. Concentrating the same spend in fewer regions turns a no-go into a go. What caveat belongs in the test plan?
- [x] The result will describe a heavier spend level than normal, so returns at everyday levels still need confirming
- [ ] Concentrated tests always overstate lift and should be halved
- [ ] The control regions should now receive the remaining spend
- [ ] Weekly noise can be assumed unchanged in smaller cells

**Why:** Response to advertising often changes with spend intensity, so a heavy-up result does not transfer automatically. Smaller cells are also noisier, which is why line C must be recomputed.
