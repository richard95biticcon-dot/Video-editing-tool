---
id: "conversion-optimization/test-hypothesis-template-learn-from-losses"
title: "Write a Test Hypothesis That Teaches You Something Even When It Loses"
track: "conversion-optimization"
module: 6
order: 1
level: "intermediate"
summary: "Write a five-part hypothesis and a win, lose or flat plan before launch, so every test changes a decision and a losing test still tells you something about your visitors."
objectives:
  - "Write a hypothesis that names the evidence, the change, the audience, the metric and the mechanism"
  - "Fill in a pre-commitment table that states the action for a win, a loss and no difference"
  - "Drop or redesign a test whose three outcomes would all lead to the same action"
builds_on:
  - "Claude Hopkins — Scientific Advertising: settle advertising questions with small measured tests instead of argument"
tags: ["ab-testing", "hypothesis", "experiment-design", "conversion-research"]
updated: "2026-12"
---

## The Core Idea

A test is only as useful as the question it answers. "Will the green version beat the blue one?" gives you a winner and nothing else. A hypothesis that states *why* a change should work gives you something to keep whichever way the numbers fall: a belief about your visitors that is now stronger or weaker.

## The Baseline

In *Scientific Advertising*, Claude Hopkins argued that advertising questions should be settled by measurement rather than debate. His method was the keyed coupon: run two versions of an ad, count the replies each produced, and let the count overrule the opinions in the room. He held that a small trial campaign could settle nearly any such question at little cost, before real money was committed.

That principle is a direct ancestor of the A/B test. Hopkins went on to draw general rules from many such results, but a single keyed test, as he describes it, compares finished ads and its output is a verdict: this one, not that one. Nothing in the method asks you to say beforehand why one should win.

## The Upgrade

A verdict expires. The winning page gets redesigned, the offer changes, and the result no longer applies to anything. What lasts is an explanation, and you only get one if you wrote down what you expected and why before the data came in.

Two tools make that happen.

### Tool 1: the five-part hypothesis

```text
EVIDENCE:  Because we observed [what, from which source, how often]
CHANGE:    we will [the specific change, on which page]
AUDIENCE:  for [which visitors: source, device, new or returning]
METRIC:    and we expect [one named metric] to [rise or fall]
MECHANISM: because [the reason this change should alter behavior]
```

Each part blocks a specific failure:

| Part | What goes wrong without it |
| --- | --- |
| Evidence | The test is somebody's taste with a statistics label on it |
| Change | Nobody can later say what was actually different |
| Audience | A result from paid mobile visitors gets applied to everyone |
| Metric | You pick whichever number looks best afterwards |
| Mechanism | A loss teaches nothing, because you never said what should have happened |

The mechanism is the part most people skip, and it is the one that turns a loss into information. If you predicted that showing the price range earlier would cut drop-off *because visitors fear a sales call with a surprise number*, and the test is flat, you have learned that surprise pricing is probably not the main fear. That redirects your next three ideas.

### Tool 2: the pre-commitment table

Before launch, write what you will do for each outcome.

| Outcome | What we will do | What we will believe |
| --- | --- | --- |
| Variation wins | | |
| Variation loses | | |
| No detectable difference | | |

Then apply the **same-action rule**: if all three rows of the first column say the same thing, do not run the test. A team that will ship the new design whatever happens is not testing. They are delaying a decision and spending traffic on it. Ship it and use the test slot for a question whose answer is open.

A softer version of the rule catches a subtler waste: if the "what we will believe" column is identical for a loss and for no difference, your mechanism is too vague to be contradicted. Sharpen it until a loss would mean something different from a flat result.

## How to Apply It

1. **Start from a finding, not an idea.** Open your research log and pick an issue with at least two sources behind it, such as poll answers plus a drop-off in analytics.
2. **Write the five parts in order.** If you cannot fill in the evidence line, the idea goes back to research.
3. **Name one metric.** Supporting numbers are fine to record, but one decides.
4. **Write the mechanism as a claim about visitors**, not about the page. "The button is more visible" describes the page. "Visitors do not realise the quote is free" describes people.
5. **Fill in the pre-commitment table** and apply the same-action rule.
6. **Get one other person to read it** and ask them what result would prove the mechanism wrong. If they cannot say, rewrite it.
7. **File it before launch**, dated, where it cannot be edited quietly afterwards.

## Worked Example

*Hypothetical business; numbers are illustrative.* Hollin Barn is a wedding and event venue that takes enquiries through a "Check my date" page. About 6 percent of visitors submit the form.

The marketer's first draft reads: "Test a shorter headline." There is no evidence, audience or reason in it. She goes back to her research. In an exit poll on the enquiry page, 31 of 80 answers ask whether enquiring means paying a deposit or sitting through a sales tour. Session recordings show visitors scrolling up and down the form before leaving.

Her rewritten hypothesis:

```text
EVIDENCE:  Because 31 of 80 exit-poll answers ask whether an enquiry
           means a deposit or a sales tour, and recordings show
           back-and-forth scrolling on the form,
CHANGE:    we will add a three-line "What happens next" panel beside the
           form: availability by email within 1 working day, no deposit
           to enquire, a viewing only if you ask for one,
AUDIENCE:  for first-time visitors from search ads on all devices,
METRIC:    and we expect completed enquiries per visitor to rise,
MECHANISM: because visitors hold back when they think enquiring commits
           them to money or a sales meeting.
```

Her pre-commitment table:

| Outcome | What we will do | What we will believe |
| --- | --- | --- |
| Wins | Ship the panel; add the same wording to ads | Fear of being committed by an enquiry is a real barrier |
| Loses | Remove the panel; poll visitors on what the panel made them think | Naming the process raised a worry or added clutter |
| No difference | Keep the old page; test the next most voiced worry, price | The commitment question is asked but does not decide the outcome |

The three actions differ, so the test runs. She also notes one supporting number: the share of enquiries that lead to a viewing, in case the panel changes who enquires.

## Common Mistakes

- **Writing the hypothesis after seeing the result.** That is a story, not a prediction. Date the document before launch.
- **Listing several metrics "to see what moves".** With enough metrics one will move by chance. Choose the one that decides.
- **A mechanism that restates the change.** "A bigger button will get more clicks because it is bigger" explains nothing. Say what the visitor thinks or feels differently.
- **Treating a flat result as a failed test.** If it was planned with enough sample, flat is an answer: that lever is weak for this audience.
- **Running a test to win an internal argument when the decision is already made.** Apply the same-action rule and save the traffic.

## Action Step

Take the test idea at the top of your list. Write it in the five-part template, then fill in the pre-commitment table. If you cannot complete the evidence line, or the three actions match, cross the idea out and write one sentence on what research would make it testable.

## Quiz

### Q1. A team plans to test a new pricing page. The founder has already said the new page goes live next month regardless. What should the marketer do?
- [ ] Run the test anyway so there is a number to report
- [x] Skip the test and use the slot for an open question
- [ ] Run the test with more metrics so something useful shows up
- [ ] Run the test for half the usual time to save traffic

**Why:** All three outcomes lead to the same action, so the test cannot change a decision. The same-action rule says drop it.

### Q2. Which mechanism statement would make a losing test informative?
- [ ] The new layout is cleaner and more modern
- [ ] The variation should outperform the control because it follows current best practice
- [ ] A larger form will be easier to see
- [x] Visitors leave because they assume the consultation is paid

**Why:** It is a claim about what visitors believe, so a loss or a flat result weakens that specific belief and points research elsewhere.

### Q3. A test with a clear mechanism and enough sample ends with no detectable difference. What is the best reading?
- [x] The stated barrier is probably not what decides the outcome for this audience
- [ ] The test was a waste and should be re-run until it shows a winner
- [ ] The variation should ship because it did not lose
- [ ] The metric was wrong, so pick a different one from the dashboard

**Why:** A well-planned flat result is evidence against the mechanism. Re-running until something wins, or switching metrics afterwards, manufactures a false result.
