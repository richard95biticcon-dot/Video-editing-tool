---
id: "funnels/find-the-funnel-constraint"
title: "Find the Funnel's Constraint: Why the Lowest Conversion Rate Is Often the Wrong Answer"
track: "funnels"
module: 7
order: 4
level: "advanced"
summary: "Use three evidence tests - queues, each stage against its own best, and downstream absorption - to name the one stage that limits your funnel's output right now."
objectives:
  - "Explain why the stage with the smallest conversion rate is not necessarily the constraint"
  - "Run the queue, own-best and absorption tests on a funnel using data you already have"
  - "State the current constraint in one sentence with the evidence that supports it"
builds_on:
  - "Eliyahu Goldratt — The Goal: a system's output is set by its constraint, and the first focusing step is to identify it"
tags: ["theory-of-constraints", "funnel-diagnosis", "bottleneck", "funnel-math", "capacity"]
updated: "2026-12"
---

## The Core Idea

At any moment one stage sets how much your funnel can produce, and work anywhere else changes little until that stage is dealt with. The trap is how teams pick it: they scan the report, find the smallest percentage and declare it the problem. Stages convert at naturally different levels, so a small number is not evidence. You need tests that are.

## The Baseline

In *The Goal*, Eliyahu Goldratt teaches the theory of constraints through the story of a struggling factory. The central claim is that a system built from dependent steps can only produce as much as its most limited step allows. Improving any other step does not raise output; it only builds up unfinished work or idle time.

From that follows a sequence he calls the five focusing steps. The first is simply to **identify the constraint**. In the factory this turns out to be almost a matter of walking the floor: the limiting machines are the ones with heaps of parts waiting in front of them.

## The Upgrade

A funnel has no floor to walk. Nothing piles up where you can see it, and two features of funnels mislead people further:

- **Rates differ by nature.** A cold visitor requesting a quote at 3% and a qualified prospect buying at 40% can both be performing well. Comparing them tells you nothing.
- **Some stages are rate-limited and some are capacity-limited.** A page can serve unlimited visitors. A person can only take so many calls. These fail in different ways.

Three tests replace the walk across the factory. Run all three; the constraint is the stage they point to together.

### Test 1: the queue test

Find where people wait. Queues are the funnel's version of the pile of parts.

| Where to look | What counts as a queue |
| --- | --- |
| Calendar | Days until the next available appointment or call |
| CRM or lead list | Leads not yet contacted, proposals not yet sent |
| Inbox and chat | Enquiries waiting on a reply |
| Fulfilment | Orders or new clients waiting to start |

A growing wait in front of a stage means that stage receives more than it can process. If there is no queue anywhere, no stage is short of capacity, and Tests 2 and 3 decide between the rate-limited stages.

### Test 2: the own-best test

Compare each stage with itself, not with its neighbours.

```
Own-best ratio = current rate / best sustained rate for this stage
```

"Best sustained" means a level the stage held for at least a full month with similar traffic, not a single lucky week. The stage with the lowest ratio has fallen furthest from what it has already proven it can do.

### Test 3: the absorption test

For each stage ask: **if this stage's output doubled tomorrow, could the next stage handle it?**

- If the next stage could not, the stage you are examining is not the constraint. Something downstream is.
- If every later stage could, and the extra output would reach revenue, you have a real candidate.

### Reading the verdict

| Pattern | Constraint |
| --- | --- |
| A queue in front of a stage, and upstream stages fail the absorption test | That stage's capacity |
| No queues, one stage far below its own best, downstream can absorb | That stage's rate |
| Queue at the very end (delivery, onboarding) | Fulfilment, not marketing |
| No queues, every stage near its best, everything can absorb | Volume at the top of the funnel |

Write the result as one sentence: the stage, the evidence, the date.

## How to Apply It

1. **List your stages in order** with last month's count and rate for each.
2. **Mark each stage** as rate-limited or capacity-limited, and write the weekly capacity of the second kind.
3. **Run the queue test.** Record the size of each queue and the wait in days.
4. **Run the own-best test.** Pull each stage's best sustained month and compute the ratio.
5. **Run the absorption test** from the top stage down, answering yes or no for each.
6. **Use the verdict table** and write your one-sentence statement.
7. **Stop work that feeds a queue.** Until the constraint is addressed, extra volume into it is waste.

## Worked Example

*Hypothetical business; numbers are illustrative.* Larkfield Hearing is an independent audiology clinic. Last month:

| Stage | Count | Rate |
| --- | --- | --- |
| Website visitors | 4,000 | |
| Hearing test requests | 120 | 3% |
| Tests completed | 60 | 50% |
| Hearing aids purchased | 24 | 40% |

The marketing consultant points at the 3% and proposes a new landing page and a larger ad budget.

**Queue test.** The clinic has one audiologist with 15 test slots a week, about 60 a month. The next free slot is 19 days away, and 40 requests are waiting for an appointment. Nobody waits for a fitting after buying. One queue, in front of testing.

**Own-best test.**

| Stage | Current | Best sustained | Ratio |
| --- | --- | --- | --- |
| Visitor to request | 3% | 3.4% | 0.88 |
| Request to completed test | 50% | 75% | 0.67 |
| Test to purchase | 40% | 45% | 0.89 |

The middle stage is furthest below its own record. The 75% dates from when the wait was under a week; people now book elsewhere or lose interest while waiting.

**Absorption test.** If requests doubled to 240, testing could still complete only about 60. Fail: the request stage is not the constraint. If completed tests doubled to 120, purchases would reach about 48, and the fitting specialist can handle 50 a month. Pass.

**Verdict:** "As of this month the constraint is test appointment capacity: a 19-day wait, 40 requests queued, completion at 67% of its best." The landing page and the budget increase would both have lengthened the queue. What to do about the constraint is the subject of the lesson Exploit, Subordinate, Elevate: Fix the Constraint and Catch It When It Moves.

## Common Mistakes

- **Choosing the smallest percentage.** Compare each stage with its own best, never with other stages.
- **Calling a stage the constraint because it is the one you control.** Marketers find marketing constraints. Include sales and delivery stages in the tests.
- **Reading a queue as healthy demand.** A waiting list feels like success, yet it is where prospects cool and leave. Measure what happens to people in it.
- **Using a best week as the benchmark.** A spike sets a false standard. Require a full month at similar traffic.
- **Naming three constraints.** If everything is the constraint, the analysis is not finished. Rerun the absorption test and pick one.

## Action Step

Write your funnel stages down the page. Beside each, note any queue with its wait in days, the current rate over the best sustained rate, and a yes or no on absorption. Then write the one-sentence constraint statement with today's date.

## Quiz

### Q1. Your funnel shows ad click to lead at 4%, lead to booked call at 30% and call to sale at 25%. Nobody waits more than a day for a call. Lead to booked call ran at 55% for most of last year. Where is the likely constraint?
- [ ] Ad click to lead, because 4% is the lowest rate
- [ ] Call to sale, because it is the last step
- [x] Lead to booked call, because it sits furthest below its own sustained best
- [ ] Nowhere yet, because with no queue anywhere no stage can be called the constraint

**Why:** With no queue, the own-best test decides. The stage running at roughly half of what it has sustained before is the one limiting output, whatever the smallest percentage is.

### Q2. A stage passes the own-best test badly, but if its output doubled the next stage could not process the extra volume. What does that tell you?
- [ ] It is the constraint, and you should fix it immediately
- [x] The constraint is downstream, and improving this stage now would mostly add to a queue
- [ ] The own-best result wins, because the absorption test only applies to stages that have a visible queue
- [ ] The funnel has no constraint

**Why:** A stage whose extra output cannot be absorbed is not what limits the system. The stage that cannot absorb it is the place to look.

### Q3. New clients wait five weeks to start after paying, and refund requests during the wait are rising. Marketing rates are all near their best. What is the correct reading?
- [ ] The opt-in page is the constraint and needs a redesign
- [ ] More traffic is needed to offset the refunds
- [ ] The checkout stage is the constraint because refunds happen after it
- [x] Fulfilment capacity is the constraint, and sending more buyers into it will make the queue and refunds worse

**Why:** The queue sits at delivery, so that is where the system is limited. Pushing more volume through healthy marketing stages only lengthens the wait.
