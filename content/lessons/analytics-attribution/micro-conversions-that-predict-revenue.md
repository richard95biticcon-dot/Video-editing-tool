---
id: "analytics-attribution/micro-conversions-that-predict-revenue"
title: "Micro-Conversions That Predict Revenue: Put a Value on the Steps Before the Sale"
track: "analytics-attribution"
module: 2
order: 2
level: "beginner"
summary: "Test which pre-purchase actions really lead to sales in your own data, value each one, and stop paying for cheap actions that never become customers."
objectives:
  - "Distinguish macro conversions from micro-conversions and list candidates for your own funnel"
  - "Calculate a downstream purchase rate and a value for each micro-conversion from your own records"
  - "Apply a keep-or-cut rule so campaigns are only optimized toward actions that predict buying"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0: macro and micro conversions and their economic value"
tags: ["micro-conversions", "conversion-tracking", "lead-quality", "funnel-metrics"]
updated: "2026-12"
---

## The Core Idea

A step before the sale is worth tracking only if people who take it go on to buy noticeably more often than people who do not. Check that with your own numbers, attach a value to the steps that pass, and drop the rest. Otherwise you pay for activity that produces no customers.

## The Baseline

In *Web Analytics 2.0*, Avinash Kaushik separates two kinds of outcome. A **macro conversion** is the main thing the site exists to produce: an order, a signed contract, a paid subscription. **Micro-conversions** are the smaller actions that happen along the way or alongside it: starting a trial, requesting a quote, watching a demo, joining an email list.

He makes two arguments. First, only a small fraction of visits end in the macro conversion, so a site judged on that alone ignores what most visitors did. Second, each micro-conversion should carry an **economic value**, an estimate of what it is worth to the business, so different actions can be compared and progress short of a sale still counts.

That thinking is now built into most ad platforms. You choose a conversion event, optionally give it a value, and the platform's delivery system finds more people likely to complete it.

## The Upgrade

Values for micro-conversions are usually guessed once and never tested. And when an ad platform is told to maximize an event, it tends to find the cheapest people who will do that thing, not necessarily the people who will later buy. A download that predicted purchase among visitors who arrived on their own can stop predicting it once you pay to produce downloads in bulk.

The fix is a validation step, run on your own data.

### The two numbers

```text
Downstream purchase rate = people who did the action and bought within the window
                           / people who did the action

Value per action         = downstream purchase rate x gross profit per purchase
```

Use a window that fits your sales cycle: 30 days for a low-priced product, 90 or more for a considered purchase. Use gross profit (revenue minus the direct costs of delivering the sale), not revenue, so the value is money you keep.

### The keep-or-cut rule

Compare each action's downstream purchase rate with your **baseline rate**: buyers divided by all visitors or all leads over the same window. Then apply three tests.

| Test | Pass condition | Why |
| --- | --- | --- |
| Lift | The action's purchase rate is at least three times the baseline rate | Small differences are easily noise or coincidence |
| Volume | At least 30 purchases followed the action in the window | A rate built on a handful of buyers will swing wildly |
| Holds for paid traffic | The rate among people who arrived from ads is not far below the rate for everyone | Shows the signal survives when you buy the action |

The thresholds are starting points, not laws; tighten them if you have plenty of data. An action that passes all three is a **predictive micro-conversion**: track it, value it, and consider it as an optimization event. One that fails is still fine to count as a diagnostic, but give it no value and never point a campaign at it.

One honest limit: a high purchase rate shows that the action marks out likely buyers, not that the action causes buying. Pushing more people into a step does not guarantee more sales, which is why the paid-traffic test matters and why you re-check every quarter.

## How to Apply It

1. **List candidate actions.** Write down every pre-purchase step you can record against a person or lead: form fills, trial starts, quote requests, add-to-carts, calculator uses, key page views.
2. **Pick the window** and pull everyone who took each action in a past period old enough for the window to have closed.
3. **Match to purchases.** Use email address, account ID or lead ID to count how many of those people bought.
4. **Calculate the baseline rate** for the same period.
5. **Compute rate, lift and value** for each action, then repeat the rate for paid-traffic arrivals only.
6. **Apply the three tests** and label each action keep or cut.
7. **Update your conversion settings.** Put the calculated value on the keepers. Remove values from the rest and stop using them as campaign goals.
8. **Set a quarterly reminder** to rerun the table.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wrenfield Rings makes engagement rings to order and sells them online. Each sale brings about $1,500 of gross profit. Its ads are set to maximize guide downloads, which cost $6 each, and sales have not followed. The marketing lead, Okonkwo, investigates.

He pulls 90 days of data. In that period 30,000 people visited and 120 became customers, a baseline rate of 0.4 percent.

| Action | People | Bought | Rate | Lift vs 0.4% | Value per action |
| --- | --- | --- | --- | --- | --- |
| Booked a design consultation | 400 | 72 | 18% | 45x | $270 |
| Watched half of the workshop video | 900 | 54 | 6% | 15x | $90 |
| Viewed pricing page | 2,600 | 104 | 4% | 10x | $60 |
| Downloaded ring-size guide | 1,500 | 9 | 0.6% | 1.5x | $9 |
| Joined newsletter | 800 | 4 | 0.5% | 1.25x | $7.50 |

Consultations, video views and pricing views pass lift and volume. The guide and the newsletter fail both.

Then the paid-traffic cut. Among the 1,100 guide downloads that came from ads, 2 bought: under 0.2 percent, worth less than $3 each against a $6 cost. Many downloaders turn out to want a ring size for some other purchase, not a made-to-order ring. Consultations booked from ads convert at 15 percent, close to the overall 18 percent, so that signal holds.

Okonkwo switches the campaign goal to consultation bookings with a value of $270, keeps video views as a secondary event at $90, and leaves the guide on the site as a free resource with no value attached. Cost per conversion in the ad account rises sharply, which is expected: he is now buying a far scarcer action.

## Common Mistakes

- **Assigning values by gut feel.** A guessed value steers budget as firmly as a real one. Calculate it or leave it blank.
- **Counting actions you cannot tie to a person.** A scroll or a time-on-page figure cannot be matched to purchases, so it cannot be validated. Prefer actions with an identity attached.
- **Judging the switch by cost per conversion.** Moving to a rarer, better action always raises that cost. Judge by customers and gross profit per dollar spent.
- **Valuing with revenue.** Multiply by gross profit so the value means money you keep.

## Action Step

Choose the one micro-conversion your ads or reports lean on most. Export everyone who completed it in a closed past period, match them against your customer list, and write down three figures: its downstream purchase rate, your baseline rate, and the value per action.

## Quiz

### Q1. A gym's ads are optimized for "class timetable viewed", which costs very little per event. Timetable viewers join at 1.1 percent against a baseline of 0.9 percent. What does the keep-or-cut rule say?
- [ ] Keep it, because the cost per event is low
- [x] Cut it as an optimization event; the lift is far too small
- [ ] Keep it, because any lift above baseline is a valid signal
- [ ] Raise its assigned value so the platform finds better people

**Why:** A lift of roughly 1.2 times is far short of the threshold, so the action does not mark out likely buyers. Its low cost is exactly why a platform will overproduce it.

### Q2. A quote-request form converts to a sale 20 percent of the time overall but only 4 percent of the time for requests that came from ads. What is the most reasonable conclusion?
- [ ] The overall rate is the true one, so value every request at 20 percent
- [ ] Quote requests should no longer be tracked at all
- [ ] The ad platform's reporting must be broken
- [x] Value paid requests at their own rate and review the targeting

**Why:** The paid-traffic test exists to catch this. Ads are producing form fills from people unlike your organic requesters, so the overall rate overstates what a paid request is worth.

### Q3. After you switch a campaign from guide downloads to trial starts, cost per conversion triples. How should you judge the change?
- [x] By new customers and gross profit per dollar of spend over the purchase window
- [ ] By cost per conversion, which shows the change failed
- [ ] By click-through rate on the ads
- [ ] By the total number of conversion events recorded

**Why:** You are buying a rarer, more valuable action, so each one costs more. The only fair comparison is what the spend produced in customers and gross profit.
