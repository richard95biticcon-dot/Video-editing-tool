---
id: "conversion-optimization/deciding-metric-and-guardrails"
title: "Pick One Deciding Metric and Its Guardrails Before the Test Runs"
track: "conversion-optimization"
module: 6
order: 4
level: "intermediate"
summary: "Use a four-rung metric ladder to choose the one number that decides your test, then add a quality guardrail and a speed guardrail that can veto a win."
objectives:
  - "Choose a deciding metric by finding the deepest rung of the metric ladder your traffic can detect"
  - "Set a quality guardrail and a page speed guardrail with veto limits before launch"
  - "Decide what to do when the deciding metric wins but a guardrail is breached"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: the overall evaluation criterion and guardrail metrics"
tags: ["ab-testing", "metrics", "guardrail-metrics", "revenue-per-visitor", "test-planning"]
updated: "2026-12"
---

## The Core Idea

A test with five success metrics has no success metric, because one of them will usually favour whatever you hoped for. Name a single number that decides the test, and a short list of numbers that are not allowed to get worse. Then a "win" means the same thing before and after you see the data.

## The Baseline

Ron Kohavi, Diane Tang and Ya Xu describe two kinds of metric in *Trustworthy Online Controlled Experiments*.

The **overall evaluation criterion** is the agreed measure of success for an experiment. It is settled in advance, it can be measured within the test period, and it is believed to predict the long-term outcome the organisation cares about. One criterion stops teams from choosing among conflicting numbers after the fact.

**Guardrail metrics** protect things the experiment is not trying to improve but must not damage. A change can lift its target while slowing pages, raising errors or harming another part of the product. Guardrails make that visible, and a variation that breaches one is not shipped merely because the main number went up.

## The Upgrade

The book's examples come from products with millions of users, where a criterion can be a weighted blend of long-term signals. A shop with a few hundred orders a week faces a different trade-off: the metric closest to profit is the hardest to measure, and the easiest to measure is the furthest from profit.

### The metric ladder

| Rung | Metric | Closeness to profit | Sample needed |
| --- | --- | --- | --- |
| 1 (deepest) | Revenue per visitor | Highest: captures orders and their size | Most |
| 2 | Completed orders or qualified leads per visitor | High | Large |
| 3 | Starts: form starts, add-to-cart, checkout begun | Medium | Moderate |
| 4 (shallowest) | Clicks on the call to action | Low | Least |

Revenue per visitor needs more sample than order rate for the same relative lift because it carries two sources of variation: whether someone buys and how much they spend. A handful of unusually large orders can swing it. Shallow rungs are quick to read because the events are frequent, but a click is easy to win with a promise the next page does not keep.

**The ladder rule:** run the sample-size calculation for each rung, starting at the top, and decide on the deepest rung that fits inside your maximum test length. Record the rungs above it as supporting evidence only. If only rung 4 fits, do not test: a click-only verdict is not worth a test slot, so make the change bolder or use another method.

When you decide on rung 3, add a condition: the next deeper rung, rung 2, must not move the wrong way. More carts with fewer orders is a loss.

### Two standing guardrails

Every test carries the same two, whatever it changes.

**1. A quality guardrail.** The measure of whether the extra conversions were good ones. Pick the one that fits your model:

- Ecommerce: refund or return rate
- Subscription: cancellation before the second payment
- Lead generation: share of leads the sales team accepts
- Bookings: no-show rate

**2. Page speed.** Variations add scripts, images and video. A slower page can cancel a persuasion gain, or a variation can lose for speed reasons and take a good idea down with it. Measure load time for both versions on a mid-range phone before launch.

Each guardrail gets a **veto limit** written in advance, as in the card below.

```text
DECIDING METRIC:   ______________  (rung __ of the ladder)
Supporting only:   ______________
QUALITY GUARDRAIL: ______________  veto if worse than control by ______
SPEED GUARDRAIL:   load time on phone, veto if slower by ______
Quality read date: ______  (after the test ends, when the data exists)
If a guardrail vetoes a win: do not ship; fix the cause and re-test
```

Quality data arrives late. Refunds and cancellations happen weeks after the purchase, so the card has a separate read date, and a win stays provisional until then.

## How to Apply It

1. **List the four rungs** for the page under test with the current rate of each.
2. **Calculate the sample for each rung** using your planned minimum effect, and convert to whole weeks.
3. **Circle the deepest rung within your ceiling.** That is the deciding metric.
4. **Choose the quality guardrail** from your business model and look up its current level and normal week-to-week range.
5. **Set veto limits** outside that normal range, so ordinary noise cannot trip them.
6. **Time both versions** on a phone and fix the variation if it is noticeably slower before any visitor sees it.
7. **Fill in the card** and book the quality read date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Bowl and Biscuit sells fresh dog food by subscription. Its landing page gets 9,000 visitors a week and 2.5 percent order a first box. Control offers 20 percent off the first box; the variation offers 60 percent off. The team's ceiling is four weeks, and the smallest lift worth acting on is 20 percent relative.

Working down the ladder, their calculator says revenue per visitor would need about six weeks, since first-box values vary with dog size. First-box orders need about 15,600 visitors per version: 3.5 weeks, so four. **Rung 2 decides**; revenue per visitor is supporting.

Guardrails: cancellation before the second box currently runs at 30 percent and has stayed between 27 and 33 over the past quarter. Veto limit: 38 percent or worse in the variation. Speed: no slower than control by more than half a second on a phone. The quality read date is five weeks after the test ends, when every test customer has reached their second billing date.

After four weeks the variation shows 22 percent more first-box orders, a clear win on the deciding metric. Five weeks later the quality read comes in: 49 percent of variation customers cancelled before box two, against 31 percent in control. The veto applies. Counting customers who stayed, the variation produced fewer ongoing subscribers per visitor than control, at a deeper discount.

The team does not ship. They record what they now believe, that a steep first-box discount attracts trial-only buyers, and plan a test of a smaller discount spread over the first three boxes.

## Common Mistakes

- **Deciding on clicks because they reach significance fastest.** Use the deepest rung that fits, and skip the test if only clicks fit.
- **Choosing the deciding metric after the test.** Write the card before launch.
- **A guardrail with no limit.** "Keep an eye on refunds" vetoes nothing. State the number.
- **Declaring victory before quality data exists.** Mark the win provisional until the read date.
- **Loading a dozen guardrails.** With many, one will breach by chance. Keep the two standing ones and add another only for a specific risk.

## Action Step

Fill in the metric card for your next planned test. Write the current rate for all four rungs, circle the one that decides, and set a number for each veto limit using the last three months of your quality measure as the normal range.

## Quiz

### Q1. A consultancy's contact page gets 2,000 visitors a week. Its calculations show qualified leads would take eleven weeks to test, form starts three weeks, button clicks one week. The ceiling is four weeks. Which metric should decide?
- [ ] Button clicks, because the answer comes fastest
- [ ] Qualified leads, because it is closest to revenue
- [x] Form starts, with qualified leads recorded as supporting and required not to fall
- [ ] All three, taking whichever shows a significant result

**Why:** Form starts is the deepest rung that fits the ceiling. Qualified leads cannot be detected in time, and clicks are too far from the outcome when a deeper rung is available.

### Q2. A variation wins on completed orders, but its refund rate ends above the veto limit set before launch. What is the right decision?
- [x] Do not ship it; find what caused the refunds and test a revised version
- [ ] Ship it, since the deciding metric is what decides
- [ ] Raise the veto limit, because the order lift is large
- [ ] Ship to half of visitors as a compromise

**Why:** A guardrail exists to veto a win. Moving the limit after seeing the result removes the protection it was set up to give.

### Q3. Why does revenue per visitor usually need a longer test than order rate?
- [ ] Analytics tools report revenue less often than orders
- [ ] Revenue can only be measured after refunds are processed
- [ ] Order rate is always the larger number
- [x] It varies with both whether people buy and how much they spend, so it is noisier

**Why:** The extra variation in order size adds to the variation in purchase rate, so more visitors are needed to separate a real difference from noise.
