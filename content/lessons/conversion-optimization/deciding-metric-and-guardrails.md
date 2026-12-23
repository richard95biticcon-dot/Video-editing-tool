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

A weighted blend of long-term signals works as a criterion when millions of users feed it, which is the setting the book describes. With a few hundred orders a week you face a blunter trade-off: the metric closest to profit is the hardest to measure, and the easiest to measure is the furthest from profit.

### The metric ladder

| Rung | Metric | Closeness to profit | Sample needed |
| --- | --- | --- | --- |
| 1 (deepest) | Revenue per visitor | Highest: captures orders and their size | Most |
| 2 | Completed orders or qualified leads per visitor | High | Large |
| 3 | Starts: form starts, add-to-cart, checkout begun | Medium | Moderate |
| 4 (shallowest) | Clicks on the call to action | Low | Least |

Revenue per visitor needs more sample than order rate for the same relative lift because it carries two sources of variation: whether someone buys and how much they spend. A handful of unusually large orders can swing it. Shallow rungs are quick to read because the events are frequent, but a click is easy to win with a promise the next page does not keep.

**The ladder rule:** run the sample-size calculation for each rung, starting at rung 1, and decide on the deepest rung that fits inside your maximum test length. Record any deeper rung as supporting evidence only. If only rung 4 fits, do not test: a click-only verdict is not worth a test slot, so make the change bolder or use another method.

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
2. **Calculate the sample for each rung** using your planned minimum effect, and convert to whole weeks. Revenue per visitor needs a calculator that takes an average and its spread; if you cannot supply those, treat rung 1 as out of reach.
3. **Circle the deepest rung within your ceiling.** That is the deciding metric.
4. **Choose the quality guardrail** from your business model and look up its current level and normal week-to-week range.
5. **Set veto limits** outside that normal range, so ordinary noise cannot trip them.
6. **Time both versions** on a phone and fix the variation if it is noticeably slower before any visitor sees it.
7. **Fill in the card** and book the quality read date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Copperline Payroll runs payroll for small employers. Its landing page gets 9,000 visitors a week and 2.5 percent request a call. Control's form asks for headcount and current payroll method; the variation drops both questions. The team's ceiling is four weeks, and the smallest lift worth acting on is 20 percent relative.

Working down the ladder, revenue per visitor is out of reach: contracts are signed weeks after the enquiry and their value varies widely with headcount. Call requests need about 15,600 visitors per version: 3.5 weeks, so four. **Rung 2 decides**; revenue is recorded later as supporting evidence.

Guardrails: the sales team currently accepts 70 percent of call requests as a fit, and that share has stayed between 67 and 73 over the past quarter. Veto limit: 62 percent or lower in the variation. Speed: no slower than control by more than half a second on a phone. The quality read date is two weeks after the test ends, when sales has worked every test lead.

After four weeks the variation shows 22 percent more call requests, a clear win on the deciding metric. Two weeks later the quality read comes in: sales accepted 51 percent of variation leads, against 69 percent in control. The veto applies. Counting accepted leads only, the variation produced fewer per 100 visitors than control, about 1.56 against 1.73, while the sales team spent more hours on calls that went nowhere.

The team does not ship. They record what they now believe, that the headcount question was screening out employers too small for the service, and plan a test that keeps the question and explains why it is asked.

## Common Mistakes

- **Deciding on clicks because they reach significance fastest.** Use the deepest rung that fits, and skip the test if only clicks fit.
- **Choosing the deciding metric after the test.** Write the card before launch.
- **A guardrail with no limit.** "Keep an eye on refunds" vetoes nothing. State the number.
- **Declaring victory before quality data exists.** Mark the win provisional until the read date.
- **Loading a dozen guardrails.** With many, one will breach by chance. Keep the two standing ones and add another only for a specific risk.

## Action Step

For your next planned test, write the current rate for all four rungs on the metric card, circle the one that decides, and set a number for each veto limit using the last three months of your quality measure as the normal range.

## Quiz

### Q1. A consultancy's contact page gets 2,000 visitors a week. Its calculations show qualified leads would take eleven weeks to test, form starts three weeks, button clicks one week. The ceiling is four weeks. Which metric should decide?
- [ ] Button clicks, because the answer comes fastest
- [ ] Qualified leads, because it is closest to revenue
- [x] Form starts, provided qualified leads do not fall
- [ ] All three, taking whichever shows a significant result

**Why:** Form starts is the deepest rung that fits the ceiling. Qualified leads cannot be detected in time, and clicks are too far from the outcome when a deeper rung is available.

### Q2. A variation wins on completed orders, but its refund rate ends above the veto limit set before launch. What is the right decision?
- [x] Do not ship; find the cause of the refunds and re-test
- [ ] Ship it, since the deciding metric is what decides
- [ ] Raise the veto limit a little, because the order lift is large
- [ ] Ship to half of visitors as a compromise

**Why:** A guardrail exists to veto a win. Moving the limit after seeing the result removes the protection it was set up to give.

### Q3. Why does revenue per visitor usually need a longer test than order rate?
- [ ] Analytics tools report revenue less often than orders
- [ ] Revenue can only be measured after refunds are processed
- [ ] Order rate is always the larger number
- [x] It varies with both whether people buy and how much they spend, so it is noisier

**Why:** The extra variation in order size adds to the variation in purchase rate, so more visitors are needed to separate a real difference from noise.
