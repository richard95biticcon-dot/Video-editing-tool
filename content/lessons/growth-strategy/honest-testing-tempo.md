---
id: "growth-strategy/honest-testing-tempo"
title: "Set an Honest Testing Tempo: How Many Experiments You Can Really Run"
track: "growth-strategy"
module: 7
order: 3
level: "advanced"
summary: "Work out how many measured tests your conversion volume supports, then sort every proposed change into ship, measure or learn by talking to customers."
objectives:
  - "Calculate the number of measured tests your weekly conversions can support at one time"
  - "Sort proposed changes into three lanes: ship without testing, measured test, or qualitative test"
  - "Set a weekly tempo target that counts learning, not just split tests"
builds_on:
  - "Sean Ellis — high-tempo testing: more experiments produce more learning and faster growth"
  - "Jeff Bezos — Amazon shareholder letters: reversible two-way-door decisions should be made quickly"
  - "Common statistical practice: the rule-of-thumb sample size for comparing two groups"
tags: ["testing-tempo", "experiment-capacity", "sample-size", "two-way-doors", "qualitative-testing"]
updated: "2026-12"
---

## The Core Idea

The number of split tests you can read is set by your conversion volume, not by your ambition. A business with sixty orders a week that tries to run three A/B tests at once is not learning quickly. It is producing noise and calling it results. Calculate your real capacity first, then fill the rest of your tempo with work that does not need statistics.

## The Baseline

Sean Ellis made **high-tempo testing** a core growth principle: most experiments fail, you cannot know in advance which will win, so the team that runs more of them finds more winners and learns faster. A weekly target for tests launched keeps the process from drifting.

Jeff Bezos added a complementary idea in his letters to Amazon shareholders. He distinguished decisions that are hard to undo from those that work like **two-way doors**: if you walk through and dislike what you find, you walk back. He argued that reversible decisions should be made fast, by individuals or small groups, without the heavy process that irreversible ones deserve.

Both ideas are sound. The trouble starts when a small business adopts the tempo target without the traffic that sat behind it.

## The Upgrade

A tempo target pushes low-volume teams toward two bad habits: tests so small that their effect could never be detected, and tests stopped the moment one version looks ahead. The fix is to budget measured tests like money.

### 1. The capacity calculation

Statisticians use a rule of thumb for comparing two groups at conventional settings (a 5 percent false-positive rate and an 80 percent chance of detecting a real effect). For low conversion rates it simplifies to:

```text
Conversions needed per version ≈ 16 / (relative lift)²

Lift you hope to detect:   20%     30%     50%
Conversions per version:   400     ~180    64
Total for an A/B test:     800     ~360    128

Capacity = (weekly conversions × max weeks per test) / total needed
```

It is an approximation, and it assumes you fix the test length in advance. But it is close enough to show which tests are impossible. Set the maximum length at about four weeks; longer tests get polluted by seasons, promotions and returning visitors.

If capacity comes out below one, you cannot read that size of lift at all. You have three honest options: test bolder changes that could plausibly produce a larger lift, measure a step earlier in the funnel where events are more frequent (accepting it is a weaker signal), or do not split test.

### 2. Three lanes for every change

| Lane | Use it when | What "done" looks like |
| --- | --- | --- |
| **Ship** | The change is reversible within a day, cheap, and nobody credible expects harm | Live, with a before-and-after check on one guardrail number |
| **Measure** | It is costly or slow to undo, or the team truly disagrees about direction, and capacity exists | A test with a fixed length and a success line set in advance |
| **Learn** | It is risky or uncertain, but you lack the volume to measure it | Five or more customer conversations or observed sessions, with a written finding |

The sorting question is Bezos's, made specific: **if this is wrong, what does it cost to put back, and how long would it take to notice?** Typo fixes, clearer button labels and reordered FAQ sections are two-way doors. Shipping them without a test is correct, not lazy. A price change is closer to a one-way door: customers remember the old price.

### 3. Count tempo as learning cycles

Your weekly tempo target becomes: measured tests your capacity allows, plus qualitative tests, plus shipped changes with a guardrail check. A solo operator might honestly run one measured test a month, one qualitative test a week and ship two improvements. That is a high tempo for that business.

## How to Apply It

1. **Count weekly conversions** for the event you care about, averaged over the last eight weeks.
2. **Run the capacity calculation** for a 30 percent and a 50 percent lift.
3. **Write your capacity down** as measured-test slots per four weeks. It may be zero or one.
4. **Sort the backlog into the three lanes** using the reversal-cost question.
5. **Fill the measured slot** with the highest-scoring idea that could plausibly produce the lift you can detect.
6. **Schedule qualitative tests** for the risky ideas that did not fit, with a fixed number of conversations each.
7. **Ship the two-way doors** in a batch, noting the date so you can check the guardrail afterwards.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernbank Coffee is an online roaster with about 60 orders a week. The founder, Malik, set a goal of three A/B tests a week after reading about growth teams. Six weeks in he has eighteen "results", most contradicting each other.

Capacity: 60 orders × 4 weeks = 240 conversions. A 50 percent lift needs 128, so he has one slot, with a little to spare. A 30 percent lift needs about 360, which is out of reach. A 20 percent lift would take over thirteen weeks.

He re-sorts twelve backlog ideas:

- **Ship (7):** grind-size selector moved above the fold, clearer shipping-cost line, new product photos, and four copy fixes. All reversible in minutes. Guardrail: checkout completion rate.
- **Measure (1):** replacing one-off bags with a subscribe-first product page. Hard to undo once subscribers exist, and plausibly a large effect. Four weeks, success line set at the start.
- **Learn (4):** a price increase, a decaf range, a gift bundle, and dropping free shipping. He books six customer calls on pricing and shipping, and puts up a "notify me" page for decaf.

His new tempo: one measured test per month, one qualitative test per week, and a batch of shipped changes every fortnight. Fewer experiments on paper, and for the first time every one of them tells him something.

## Common Mistakes

- **Stopping a test when one version pulls ahead.** Early leads often reverse. Fix the length before launch and hold to it.
- **Running several tests on the same visitors and the same conversion.** Each one needs its own share of volume; your capacity is the total, not per test.
- **Testing two-way doors.** Spending a month's capacity on a button colour wastes your only slot. Ship it.
- **Shipping one-way doors because "we move fast".** Pricing, guarantees and anything customers will remember deserve evidence first.

## Action Step

Write down your average weekly conversions and run the capacity calculation for a 50 percent lift over four weeks. Then take the top six ideas in your backlog and label each Ship, Measure or Learn. Circle the single idea that earns your measured slot.

## Quiz

### Q1. A consultancy gets about 12 enquiry-form submissions a week and wants to A/B test a new headline expected to lift enquiries by around 20 percent. What is the honest call?
- [ ] Run the test for two weeks and go with whichever version is ahead
- [ ] Run it alongside two other tests to save time
- [ ] Run it until one version reaches statistical significance, however long that takes
- [x] Do not split test it; ship it if it is reversible, or learn through prospect conversations

**Why:** Roughly 800 conversions are needed to detect a 20 percent lift, which is more than a year of volume. A headline is a two-way door, so shipping it or testing the message in conversation is the useful path.

### Q2. Which change most clearly belongs in the Measure or Learn lane instead of Ship?
- [ ] Rewording an unclear checkout button
- [x] Removing the money-back guarantee from the sales page
- [ ] Moving customer reviews higher on the product page
- [ ] Fixing inconsistent product names across the site

**Why:** Withdrawing a guarantee affects trust and is awkward to reverse once customers have seen it. The others are cheap and quick to undo.

### Q3. Your capacity calculation gives one measured slot per month for a 50 percent lift. Which idea deserves it?
- [x] A restructured offer page that changes what people buy first and would be hard to unwind
- [ ] A slightly different shade for the add-to-cart button
- [ ] A new footer layout
- [ ] Swapping two testimonials on the home page

**Why:** With one slot, spend it on a bold, hard-to-reverse change that could plausibly produce a lift large enough to detect. Small cosmetic changes can simply be shipped.
