---
id: "ecommerce/replenishment-reminders-timed-to-run-out"
title: "Replenishment Reminders: Time the Reorder to When the Product Runs Out"
track: "ecommerce"
module: 6
order: 3
level: "intermediate"
summary: "Work out each product's real reorder gap from your order history, send the reminder just ahead of it with a pre-filled cart, and prove the timing with a split test."
objectives:
  - "Calculate the typical reorder gap for a product and size from past orders"
  - "Set a reminder send day and build a one-tap reorder message"
  - "Compare send dates by reorder rate within a fixed window and invite repeat reorderers to subscribe"
builds_on:
  - "Established practice: replenishment emails sent a set number of days after purchase, based on how long the product should last"
tags: ["replenishment", "repeat-purchase", "email-flows", "reorder-timing", "retention"]
updated: "2026-12"
---

## The Core Idea

A reorder reminder has a narrow useful window. Too early and the customer still has half a bottle, so the message is noise. Too late and they have already bought a replacement somewhere closer. Your order history already records when people really run out, so use it instead of the number on the label.

## The Baseline

The standard replenishment flow is simple and worth having. For each consumable product, you estimate how long one unit lasts, usually from the recommended usage on the packaging, and trigger an email that many days after purchase: a 30-day supply gets a reminder around day 25. It is established practice across store email platforms, with no single originator, and it works better than sending nothing because it arrives closer to the need than a general newsletter would.

## The Upgrade

The label describes ideal use. Real customers skip days, share a product with a partner, use half the suggested amount or twice as much. The baseline also tends to use one delay for every size, and it rarely checks whether the timing was right. Four changes fix that.

### 1. Measure the gap per product and size

For each product-and-size combination, take customers who ordered it at least twice and list the number of days between consecutive orders. Take the **median** (the middle value), not the average, because a few customers who return after a year drag an average far too high. Thirty or more gaps give a usable figure; with fewer, treat the result as provisional.

Adjust for quantity: if someone bought two units, divide their gap by two before adding it to the list.

### 2. Set the send day with a formula

```
Send day = median reorder gap - delivery days - buffer

Delivery days = your usual time from order to doorstep
Buffer        = 5 to 7 days for the customer to act
```

Exclude anyone who has already reordered, holds an active subscription for the item, or returned it.

### 3. Remove the work from reordering

The message links to a cart already holding the same product, size and quantity as last time, so the path is tap, check, pay.

```
Subject: Running low on [product]?

You ordered [product, size] on [date]. Most customers
are close to the end about now.

[Reorder the same again]   goes to a pre-filled cart

Not there yet? [Remind me in two weeks]
```

The snooze link matters: it keeps slower users on the list and tells you that your gap is short for them.

### 4. Prove the timing, then invite the regulars to subscribe

The metric is **reorder rate within the window**: of customers who reached the send day, the share who reorder that product within a fixed period, for example by 30 days after the median gap. Split new entrants randomly between two send days, an earlier and a later one, and compare that rate after enough people have passed through. Do not judge by clicks; an early reminder can get curious clicks and no orders.

Then apply one rule: when a customer has reordered the same item **three times**, the next reminder offers a subscription set to *their own* average gap, not a store default. They have already shown the habit, so the offer describes what they do rather than asking them to change. One invitation, and if they decline, reminders continue as before.

## How to Apply It

1. **Pick your five most reordered products.** List each size separately.
2. **Export orders and calculate gaps** between consecutive purchases of the same item by the same customer, dividing by quantity.
3. **Find the median for each item** and note how many gaps it rests on.
4. **Apply the formula** to set a send day for each.
5. **Build the message** with a pre-filled cart link and a snooze option, plus the exclusions.
6. **Split entrants between two send days** about ten days apart and record reorder rate within the window for both.
7. **Add the three-reorder subscription invitation** using the customer's own gap.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pale Harbor Skincare sells a gel cleanser in 150 ml and 400 ml bottles. The label says the small bottle lasts eight weeks, so the existing reminder goes out on day 50 for both sizes.

The owner exports a year of orders. For the 150 ml bottle there are 212 repeat gaps with a median of 74 days: customers use less per wash than the label assumes. For the 400 ml bottle, 64 gaps give a median of 171 days. The day-50 email was reaching large-bottle buyers almost four months early.

Delivery takes four days and the buffer is six, so:

- 150 ml: 74 - 4 - 6 = **day 64**
- 400 ml: 171 - 4 - 6 = **day 161**

For the small bottle, new entrants are split between day 54 and day 64, and the window is set at day 104, which is 30 days past the median. The owner waits until 300 customers in each arm have reached day 104. In the day-54 arm, 66 reordered by day 104, a rate of 22 percent. In the day-64 arm, 87 reordered, a rate of 29 percent. Snooze clicks were also twice as common in the earlier arm. Day 64 becomes the default, and the next test compares it with day 70.

Forty-one customers have reordered the small bottle three or more times. Each receives one invitation to subscribe at their own interval, rounded to the nearest week.

## Common Mistakes

- **One delay for every size.** A larger pack needs its own measured gap; calculate each combination separately.
- **Using the average gap.** Long-absent customers inflate it. Use the median.
- **Reminding people who already reordered or subscribed.** Add exit conditions so the message stops the moment the need is met.
- **Linking to the homepage.** Send them to a pre-filled cart with last time's item and quantity.
- **Attaching a discount by default.** A well-timed reminder often earns the order at full price. Test timing first, and add an incentive only if a holdout shows it is needed.

## Action Step

Choose your single most reordered product in one size. Pull its last 30 repeat-order gaps, sort them, and take the middle value. Subtract your delivery time and a six-day buffer, and compare the result with the delay your reminder uses now. Write down both numbers and the difference.

## Quiz

### Q1. A protein powder label says 30 servings, and your reminder goes out on day 25. Order history shows a median reorder gap of 46 days and delivery takes 3 days. What should you do?
- [ ] Keep day 25, since the label states the intended use
- [x] Move the send day to roughly day 36 to 38 and test it against a nearby date
- [ ] Send reminders on both day 25 and day 46
- [ ] Add a discount to the day-25 email to prompt earlier orders

**Why:** The measured gap, less delivery time and a short buffer, puts the reminder near the real run-out point. A discount on a mistimed message pays people to stockpile.

### Q2. Two send days are being compared. The earlier one has a higher click rate; the later one has a higher reorder rate within the window. Which wins?
- [ ] The earlier one, because higher engagement shows the timing is right
- [ ] Neither, since the two results conflict and the test must be rerun
- [ ] The earlier one, because customers see it sooner
- [x] The later one, because reorders are the goal

**Why:** The reminder exists to produce reorders. Clicks without orders suggest the message arrived before the customer needed the product.

### Q3. A customer has reordered the same shampoo four times, about every 60 days. What is the best subscription invitation?
- [x] One offer to subscribe at a 60-day interval, with reminders continuing if they decline
- [ ] The store's default 30-day subscription with a large discount
- [ ] A subscription invitation in every reminder until they accept
- [ ] No invitation, because reminders are already working

**Why:** Matching the offer to the interval they already keep makes it a convenience rather than a change of habit, and asking once respects a customer who prefers to reorder manually.
