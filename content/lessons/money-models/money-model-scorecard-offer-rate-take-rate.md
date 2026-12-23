---
id: "money-models/money-model-scorecard-offer-rate-take-rate"
title: "The Money Model Scorecard: Offer Rate, Take Rate and the Leak to Fix First"
track: "money-models"
module: 7
order: 4
level: "advanced"
summary: "Build a four-number scorecard for every offer in your sequence and use a fixed repair order to find the one fix that adds most to 30-day cash."
objectives:
  - "Calculate offer rate, take rate, gross profit per taker and 30-day contribution for each offer slot"
  - "Identify the constraint in an offer sequence by estimating the gain from fixing each slot"
  - "Apply the repair order: offer rate first, then take rate, then the offer itself, and price last"
builds_on:
  - "Eliyahu Goldratt and Jeff Cox — The Goal: the theory of constraints, a system improves only when its constraint improves"
tags: ["money-models", "scorecard", "offer-rate", "take-rate", "theory-of-constraints", "cash-flow"]
updated: "2026-12"
---

## The Core Idea

Most weak money models are not short of offers. They are short of customers who ever heard the offers. Before you rewrite a pitch or cut a price, count how many eligible customers were actually shown each offer. That number, the offer rate, is usually the cheapest thing in the whole sequence to fix and the last thing anyone measures.

## The Baseline

In the business novel *The Goal*, written with Jeff Cox, Eliyahu Goldratt set out what became the theory of constraints. Any system that produces something has one step that limits its output more than the others. Improve that step and the whole system produces more. Improve any other step and you have spent effort for no gain, because the limit has not moved. His method is to find the constraint, get everything you can from it as it stands, and only then invest in expanding it. Once it is no longer the limit, you look for the new one.

Goldratt wrote about factories. The logic applies to any chain of dependent steps, which is what an offer sequence is.

## The Upgrade

To use the idea on a money model you need a way to see the constraint. Take rate alone will not show it. An upsell that 50 percent of people accept looks healthy, until you learn that only a third of customers were ever asked.

### The scorecard: four numbers per slot

| Number | Definition |
| --- | --- |
| **Offer rate** | Customers shown the offer divided by customers eligible for it |
| **Take rate** | Customers who bought divided by customers shown |
| **Gross profit per taker** | Cash collected in the first 30 days minus delivery cost, fees and refunds |
| **Contribution per new customer** | Offer rate x take rate x gross profit per taker |

Contribution is the number that lets you compare slots. It says what each offer adds to first-30-day cash for every new customer who walks in, whether or not they saw it.

Offer rate takes some care to measure. On a web page it is close to 100 percent unless a step is skipped on mobile or for some payment methods. Where a person makes the offer, you need a record: a tick box on the job sheet, a field in the booking system, a line in the call notes. No record means the true rate is unknown, and unknown usually means low.

### Size the leak

For each slot, estimate contribution at a realistic target and subtract today's figure:

```text
Gain from fixing = (target contribution - current contribution)
                   x new customers per month
```

The slot with the largest gain is your constraint.

### The repair order

When a slot underperforms, work down this list and stop at the first step that applies:

1. **Offer rate.** Is everyone eligible being shown it? Fix with a checklist line, a required field or an automated step. Cost: almost nothing.
2. **Take rate.** Is it offered at the moment the need is felt, in clear words? Fix timing and wording.
3. **The offer itself.** Does it solve a problem buyers have at that point? Redesign what is included.
4. **Price.** Only after the first three are sound.

The order runs from cheapest and most reversible to most expensive and hardest to undo. It also mirrors Goldratt's point about getting the most from the constraint as it is before paying to change it. A price cut applied to an offer that most customers never hear simply lowers the profit on the few sales you were already making.

## How to Apply It

1. **Write an eligibility rule for each offer slot**: who should be shown it, and when.
2. **Pull last month's counts** for eligible, shown, bought and gross profit collected. Where shown is not recorded, write unknown and start recording today.
3. **Compute the four numbers** for every slot.
4. **Set a realistic target** for the weakest number in each slot and calculate the gain.
5. **Pick the largest gain** and apply the repair order to that slot only.
6. **Re-score in 30 days.** The constraint will have moved. Find it again.

## Worked Example

*Hypothetical business; numbers are illustrative.* Clearpile is a carpet-cleaning company with 120 new customers a month and about $110 gross profit on the first job. It has three further offers.

| Offer | Offer rate | Take rate | Gross profit per taker | Contribution |
| --- | --- | --- | --- | --- |
| Upholstery add-on (booking page) | 100% | 12% | $60 | $7.20 |
| Fibre protector (offered by technician on site) | 35% | 50% | $45 | $7.88 |
| Maintenance plan (follow-up email) | 100% | 4% | $15 | $0.60 |

The owner's plan was to cut the price of the maintenance plan, the slot with the lowest take rate. The scorecard points elsewhere.

Job sheets show the protector was mentioned on 42 of 120 visits. Technicians offer it when they have time and skip it when they are running late. At a 90 percent offer rate and the same take rate, contribution would be $20.25, a gain of about $12.37 per customer, or roughly $1,485 a month.

The owner is cautious about one thing: technicians may be offering it to the customers most likely to say yes, so take rate could fall as offer rate rises. Even at a 35 percent take rate, contribution would be $14.18, close to double today's figure.

Doubling the plan's take rate, by contrast, would add $0.60 per customer, about $72 a month.

The fix follows step one of the repair order. The job sheet gets a required line, protector offered yes or no, and technicians get a two-sentence script to use while the carpet is still damp and the result is visible. Nothing is redesigned and no price changes. After 30 days the owner re-scores to check the true take rate and find the next constraint.

## Common Mistakes

- **Reading take rate without offer rate.** A high take rate on a rarely made offer hides the biggest leak. Always score both.
- **Fixing the lowest percentage.** The lowest rate is not necessarily the largest gain. Multiply through to contribution and compare dollars.
- **Starting with price.** It is the most visible lever and the costliest to pull. It comes last.
- **Assuming staff make the offer.** Without a record you are guessing. Add the field before you judge the offer.
- **Working on three slots at once.** Only the constraint moves the total. Fix one, re-score, repeat.

## Action Step

Draw the four-column scorecard for your sequence and fill in what you can from last month. For any slot where you cannot say how many customers were shown the offer, write unknown, then add one way of recording it starting tomorrow: a tick box, a required field or a tag.

## Quiz

### Q1. A salon's retail upsell has a 45 percent take rate, yet contributes little to cash. Stylists mention it to roughly one client in five. What is the first fix?
- [ ] Discount the retail products
- [x] Make the offer a recorded step for every eligible client
- [ ] Replace the products with a different brand
- [ ] Train stylists in closing techniques so that more clients say yes

**Why:** The take rate is strong and the offer rate is weak, so the leak is that most clients never hear it. Offer rate is first in the repair order and costs least to fix.

### Q2. Slot A has a take rate of 6 percent and would gain $90 a month if doubled. Slot B has a take rate of 40 percent and would gain $1,200 a month if its offer rate rose from 50 to 90 percent. Which is the constraint?
- [ ] Slot A, because its take rate is the lowest number on the scorecard
- [ ] Both equally, so work on them together
- [ ] Neither, since Slot B's take rate is already healthy
- [x] Slot B, because fixing it adds the most to 30-day cash

**Why:** The constraint is the slot whose improvement raises the system's output most, measured in contribution, not the one with the smallest percentage.

### Q3. An upsell is shown to every eligible customer at the right moment in clear wording, and still almost nobody takes it. What does the repair order say to do next?
- [ ] Cut the price by half and watch whether the take rate responds
- [ ] Show it twice in the same session
- [x] Ask whether it solves a problem buyers have then, and redesign it
- [ ] Remove the record of how often it is offered

**Why:** Offer rate and take-rate mechanics are already sound, so the next step is the offer itself. Price comes only after the offer is one people want.
