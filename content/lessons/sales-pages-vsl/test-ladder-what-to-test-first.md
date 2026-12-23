---
id: "sales-pages-vsl/test-ladder-what-to-test-first"
title: "What to Test First: The Test Ladder for Sales Pages and VSLs"
track: "sales-pages-vsl"
module: 8
order: 3
level: "advanced"
summary: "Rank possible page tests on a seven-rung ladder, work out the smallest lift your order volume can detect, and write a hypothesis that ties each test to a measured leak."
objectives:
  - "Rank candidate tests by expected effect using a seven-rung ladder"
  - "Estimate the smallest lift your weekly order volume can detect within a set number of weeks"
  - "Write a test hypothesis that names the leak, the change, the expected movement and the stop date"
builds_on:
  - "Ed Mayer — the 40/40/20 rule of direct marketing: list, offer, creative"
  - "John Caples — Tested Advertising Methods: test the appeal and the headline first, and let results overrule opinion"
tags: ["split-testing", "test-prioritization", "sample-size", "sales-page-optimization"]
updated: "2026-12"
---

## The Core Idea

Most small businesses cannot test button colors. They do not have the orders. What you can test is limited by how many sales you make in a week, and that limit, more than any list of ideas, should decide your test queue. Rank changes by how large their effect is likely to be, then run only those your volume can actually read.

## The Baseline

Ed Mayer's 40/40/20 rule is a rule of thumb from direct mail: roughly forty percent of a campaign's success comes from the list (who receives it), forty from the offer, and twenty from the creative, meaning copy and design. The figures are a heuristic rather than a measurement, but the ordering has held up: who and what outweigh how it is worded.

John Caples, in *Tested Advertising Methods*, added the discipline. He spent a career running split tests on advertisements and drew two lessons that matter here: the appeal and the headline are where the largest differences in response are found, and the result stands even when it contradicts your own preference.

## The Upgrade

Mayer gives three broad categories. Caples points you to the appeal and the headline. A page owner needs a finer ranking and, above all, a way to know which rungs are within reach.

### The ladder

| Rung | What changes | Example test |
| --- | --- | --- |
| 1 | Audience-to-page fit | A dedicated opening for one traffic source versus the shared page |
| 2 | Offer and guarantee | Adding onboarding and a stronger guarantee versus the current deal |
| 3 | Lead and headline | A proof-first opening versus a story opening |
| 4 | Proof | A demonstration block versus testimonials only |
| 5 | Price presentation | Price shown early versus after the proof; a payment-plan framing |
| 6 | Format | Video on top versus text only |
| 7 | Layout and micro-copy | Button wording, image choice, section spacing |

Higher rungs tend to produce larger differences because they change what is being said and to whom. Lower rungs change how it looks. The order is a default; a leak you measured can promote a rung, which is why every test starts from the diagnosis in Find the Leak: Read a Long-Form Page Section by Section.

### The traffic rule

A split test can only separate a real difference from random variation when enough orders have accumulated. A common planning approximation for a two-version test at conventional settings (about 95% confidence, 80% power) is:

```text
orders needed per version ≈ 16 ÷ (relative lift)²

50% lift  ->  16 ÷ 0.25  =    64 orders per version
30% lift  ->  16 ÷ 0.09  ≈   178
20% lift  ->  16 ÷ 0.04  =   400
10% lift  ->  16 ÷ 0.01  = 1,600
```

It is an estimate for planning, not a substitute for a proper calculator, but it is close enough to tell you what is out of reach.

Turn it into a decision rule. Set a maximum test length (eight weeks is a reasonable ceiling, since markets and seasons shift), then:

```text
orders per version available = weekly orders × weeks ÷ 2
smallest detectable lift ≈ 4 ÷ √(orders per version available)
```

- **Smallest detectable lift above 40%:** rungs 1-2 only, or whole-page rewrites that change several things at once.
- **Between 20% and 40%:** rungs 1-4.
- **Below 20%:** the full ladder is open.

### The hypothesis line

No test starts without this written down:

```text
Because [measured leak], we believe [change] will raise [metric]
from [current] to at least [target]. We will run it until [date or
orders per version], and we will not stop early on a good-looking day.
```

## How to Apply It

1. **Count weekly orders** on the page, averaged over the last eight weeks.
2. **Calculate your smallest detectable lift** for an eight-week test using the formula above.
3. **Mark the open rungs.** Cross out every rung below your limit.
4. **List candidate tests** and assign each a rung. Discard any on a closed rung, or bundle several into one whole-page challenger.
5. **Pick the highest open rung that matches your measured leak** and write the hypothesis line.
6. **Fix the stop condition in advance** and run both versions at the same time, with visitors split at random.

## Worked Example

*Hypothetical business; numbers are illustrative.* Porto Landing sells a $480 self-paced relocation course for families moving to Portugal, covering visas, schools, housing and tax registration. The page receives about 700 visitors and 14 orders a week. The marketer, Dara, has a backlog of eleven test ideas, most of them headline variants and a new button label.

Her arithmetic: 14 orders × 8 weeks ÷ 2 = 56 orders per version. Smallest detectable lift ≈ 4 ÷ √56 ≈ 53%. Only rungs 1 and 2 are open. A headline tweak likely to move things by 10% would need about 1,600 orders per version, which is more than four years of sales.

Her leak data shows that visitors from an expat forum partnership scroll past the first screen far less often than email subscribers do. That is rung 1. The partner's article promises help with the visa appointment, while the page opens on the move as a whole.

The test will run on forum traffic alone, so she redoes the sum for that segment. Forum visitors bring about 8 of the 14 weekly orders: 8 × 8 ÷ 2 = 32 orders per version, and 4 ÷ √32 ≈ 71%. That is a high bar, but the change is aimed at an engagement gap of two to one.

Her hypothesis: because forum visitors start engaging at roughly half the rate of email visitors, a dedicated opening about preparing for the visa appointment will raise purchases from that source by at least 70%. She will run it for the full eight weeks and will not stop early. The other ten ideas go into a single future whole-page challenger rather than ten unreadable tests.

## Common Mistakes

- **Testing what is easy to change.** Button text is a two-minute edit and a two-year test. Start from the rung your volume allows.
- **Stopping when one version is ahead.** Early leads reverse often. Hold to the stop condition you wrote.
- **Running a test with no hypothesis.** Without a predicted movement you cannot learn from a loss.
- **Treating 40/40/20 as measured fact.** It is a ranking heuristic. Let your own leak data override it.
- **Testing versions in sequence.** Last month against this month compares seasons, not pages. Split concurrent traffic.

## Action Step

Look up your orders for the last eight weeks and compute your smallest detectable lift. Write your five most recent test ideas in a column, put a rung number beside each, and strike through every one your volume cannot read. For the survivor on the highest rung, fill in the hypothesis line.

## Quiz

### Q1. A page gets 20 orders a week. Using an eight-week limit, which test is worth running?
- [ ] A new button label expected to lift orders by 5%
- [x] A restructured offer with a stronger guarantee, expected to lift orders by half
- [ ] A different hero image expected to lift orders by 10%
- [ ] Five headline variants split across the traffic

**Why:** Twenty orders a week gives 80 per version, a smallest detectable lift near 45%. Only a top-rung change with a large expected effect can be read; splitting five ways makes it worse.

### Q2. Your volume opens every rung. Your leak data shows a cliff at the price reveal and nothing unusual elsewhere. What do you test?
- [ ] The headline, because rung 3 always outranks rung 5
- [ ] Audience fit, because it is rung 1
- [ ] Nothing until more leaks appear
- [x] The price presentation, because a measured leak promotes its rung

**Why:** The ladder is a default ordering. Evidence of where buyers are actually leaving takes precedence over the default.

### Q3. Three weeks into a planned eight-week test, the challenger is well ahead. What is the right move?
- [x] Keep running to the stop condition written in the hypothesis
- [ ] Declare the winner now and use the saved weeks for the next test
- [ ] Send all traffic to the challenger but keep recording
- [ ] Restart the test with a larger difference

**Why:** With few orders, early gaps are frequently noise. The stop condition exists so that a lucky stretch does not get crowned.
