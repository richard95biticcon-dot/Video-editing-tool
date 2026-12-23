---
id: "conversion-optimization/wins-that-cost-you-deceptive-pattern-guardrails"
title: "Wins That Cost You: Catch Deceptive Patterns Before a Test Rewards Them"
track: "conversion-optimization"
module: 8
order: 4
level: "advanced"
summary: "Screen every test variation with four questions before launch and read a downstream scorecard weeks after a win, so tricks never run and harmful wins get reversed."
objectives:
  - "Review a test variation against four questions that identify manipulative design"
  - "Tell a legitimate default, deadline or emphasis apart from a deceptive one"
  - "Set up a downstream scorecard with thresholds that can reverse a shipped win"
builds_on:
  - "Harry Brignull — deceptive patterns (originally dark patterns): interface designs that trick people into choices they would not otherwise make"
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: guardrail metrics"
tags: ["ab-testing", "deceptive-patterns", "ethics", "guardrail-metrics", "retention"]
updated: "2026-12"
---

## The Core Idea

An A/B test cannot tell the difference between a visitor who was persuaded and a visitor who was tricked. Both show up as a conversion. A program that ships whatever wins will, over time, drift toward manipulation without anyone deciding to manipulate. You need one check before a test runs and another after a win ships, because the damage from a trick arrives later and in a different report.

## The Baseline

Harry Brignull, a user experience designer, coined the term dark patterns in 2010 and later adopted the name deceptive patterns. He catalogued interface designs that work against the person using them: costs revealed only at the last step, options ticked on the customer's behalf, invented deadlines, subscriptions that are easy to start and hard to stop. The common thread is that the design gets a result the person would not have chosen if they had understood what was happening.

From the experimentation side, Kohavi, Tang and Xu describe guardrail metrics in *Trustworthy Online Controlled Experiments*: measures that are not the goal of a test but which a winning variation must not damage.

Together they expose a gap: guardrails measured during a two-week test will not catch a deceptive win, because refunds, cancellations and complaints arrive weeks afterwards.

## The Upgrade

Two tools close the gap. Rules on these practices also exist in consumer protection law in many places and differ by country; this lesson is educational, not legal advice.

### Tool 1: The four-question pre-launch review

Someone who did not design the variation answers these before it is built.

| Question | It fails when | It is fine when |
| --- | --- | --- |
| **Is anything hidden?** | A cost, renewal term, condition or data use appears later than in the control, or in smaller, lower-contrast text | The full price and terms are visible before the commitment, at least as clearly as before |
| **Is anything pre-selected?** | A default costs the customer money, shares their data or gives consent on their behalf | A default saves effort with no cost, such as the delivery country |
| **Is anything falsely urgent?** | A timer resets, a stock count is invented, or a deadline is not enforced | The deadline or limit is real, and the page would say the same thing to an auditor |
| **Is anything hard to undo?** | Leaving, cancelling or declining takes more steps than joining, or the decline option is worded to shame | The way out is as easy to find and use as the way in |

**The rule:** one fail and the variation does not run. It is not tested "just to see", because a lift would create pressure to ship it.

A useful tie-breaker for borderline cases: would the conversion still happen if the visitor fully understood this element? If the lift depends on them not noticing, it fails.

### Tool 2: The downstream scorecard

A variation can pass all four questions and still harm customers, for example by setting an expectation the product does not meet. So every shipped win on a purchase or signup step gets a scorecard, read at a fixed point after launch, typically four to eight weeks depending on your billing cycle.

```
Win: ______   Shipped: ______   Read on: ______

Measure                    Before   After   Reversal threshold
Refund rate
Complaints per 100 orders
Cancellation in first cycle
Unsubscribe rate
Repeat purchase / renewal
```

Set each threshold before shipping, based on the ordinary variation you see in that measure. If any measure crosses its threshold, the win is suspended and investigated.

## How to Apply It

1. **Add the four questions to your test brief** as a required section with a named reviewer.
2. **Review at the mock-up stage**, before development time is spent and before anyone is attached to the idea.
3. **Record the outcome** in the test record: passed, revised, or rejected with the reason.
4. **Before shipping a win, fill in the scorecard's "before" column and thresholds** from the last few months of data.
5. **Put the read date in the calendar** and assign an owner.
6. **On the read date, fill in "after"** and suspend any win that crosses a threshold.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saffron Crate is a weekly meal-kit subscription. Three variations are proposed for its plan-selection and checkout pages.

**Variation 1: pre-ticked dessert box.** A box adding 6 dollars a week is selected by default at checkout. Question two fails: the default costs money. Rejected. The revised version shows the dessert box unticked with a photo and a one-line description, and passes.

**Variation 2: countdown timer.** "Order in the next 10:00 to get this week's menu." The timer restarts on reload. Question three fails. The team asks whether a real deadline exists. It does: orders placed after Wednesday noon ship the following week. The revision states that cutoff with the actual day and time, and passes.

**Variation 3: new headline.** "Dinner on the table in 15 minutes." Nothing is hidden, pre-selected, urgent or hard to undo. It passes, runs, and wins: plan signups rise by a tenth.

Before shipping, the team fills in the scorecard: first-cycle cancellation has been 18 percent, with a reversal threshold of 22; complaints run at 2 per 100 orders, threshold 3.

Six weeks later, first-cycle cancellation among customers who joined under the new headline is 27 percent, and the complaint log is full of comments that recipes take closer to 35 minutes. The headline was not a dark pattern, but it was untrue for most of the menu, and the test rewarded it anyway. The win is suspended. The replacement headline promises 15-minute recipes "on every weekly menu" and labels those recipes, which is accurate, and goes into a new test with cancellation as a stated guardrail.

## Common Mistakes

- **Letting the designer review their own variation.** Use a second person; people rationalise their own ideas.
- **Testing a questionable variation "for data".** Once it shows a lift, declining to ship becomes much harder. Reject it at review.
- **Banning all urgency and defaults.** True deadlines and cost-free defaults help customers. The line is truth and cost, not the technique.
- **Reading the scorecard at two weeks.** Refunds and cancellations lag. Wait at least one full billing cycle.
- **Judging harm only by complaints.** Most unhappy customers leave quietly. Watch cancellation and repeat purchase too.

## Action Step

Pick the last variation you shipped on a signup or checkout step. Answer the four questions about it in writing, then fill in the scorecard's "before" column and thresholds from your existing data and set a calendar date to read the "after" column.

## Quiz

### Q1. A proposed checkout variation pre-selects the customer's country based on their location and pre-selects a paid gift-wrap option. How should the review rule?
- [ ] Both pass, because defaults reduce effort
- [ ] Both fail, because nothing should be pre-selected
- [ ] The country default fails; the gift wrap passes
- [x] The country default passes; the gift wrap fails

**Why:** A default that saves effort at no cost is helpful. A default that adds a charge the customer did not choose fails the pre-selection question.

### Q2. A variation fails the review, but a colleague suggests running it for one week only to measure the size of the lift. What is the right call?
- [x] Do not run it; revise it until it passes or drop it
- [ ] Run it, but only on a tenth of traffic
- [ ] Run it and decide after seeing the downstream scorecard
- [ ] Run it only on returning customers, who know the brand

**Why:** A variation that fails the review does not run at any scale. Exposing customers to a trick is the harm, and a measured lift only creates pressure to ship it.

### Q3. A new product-page claim passed the four-question review and won its test. Six weeks later the refund rate for buyers who saw it has crossed the threshold set in advance. What should happen?
- [ ] Keep the win, since the review found nothing deceptive
- [ ] Raise the threshold, because higher sales naturally bring more refunds
- [x] Suspend the win and investigate whether the claim sets an expectation the product does not meet
- [ ] Remove the refund rate from the scorecard for future tests

**Why:** The review catches manipulative design, not every form of overpromising. The downstream scorecard exists for exactly this case, and a crossed threshold suspends the win until the cause is understood.
