---
id: "ecommerce/subscription-customers-control-skip-swap-pause"
title: "Design a Subscription Customers Control: Skip, Swap and Pause Before Cancel"
track: "ecommerce"
module: 6
order: 2
level: "intermediate"
summary: "Give subscribers a pre-charge reminder, skip, swap and pause controls and an honest exit, then manage voluntary and failed-payment churn as two separate problems."
objectives:
  - "Set up the notifications and controls that let a subscriber adjust instead of cancel"
  - "Build a cancellation flow that offers a pause without hiding the exit"
  - "Separate voluntary churn from failed-payment churn and run a recovery routine for each"
builds_on:
  - "Robbie Kellman Baxter — The Membership Economy and The Forever Transaction: a lasting promise to the customer and less friction in staying"
tags: ["subscriptions", "churn", "retention", "cancellation-flow", "failed-payments"]
updated: "2026-12"
---

## The Core Idea

Many people who cancel a product subscription still like the product. They cancel because cancelling is the only control you gave them. Offer smaller controls (skip one, change the item, slow the schedule, pause) and many of those customers stay. Make the exit easy as well, because a subscriber who feels trapped leaves angrier and tells others.

## The Baseline

Robbie Kellman Baxter's work, in *The Membership Economy* and later *The Forever Transaction*, treats a subscription as a relationship rather than a billing arrangement. The business makes a lasting promise about the result the customer wants, keeps delivering on it, and works to remove friction from staying: a smooth start, steady proof of value, and no obstacles that make the customer regret joining.

For a software or media membership that advice largely covers it. The customer either keeps getting value or does not.

## The Upgrade

Physical products add a problem Baxter's framing does not dwell on: **stockpiling**. A subscriber who loves the product but uses it slower than you ship it ends up with a cupboard full, and "too much product" can become a leading cancellation reason. That is a scheduling failure, and it needs its own design.

### 1. The control set

| Control | What it solves | Where it must appear |
| --- | --- | --- |
| Pre-charge reminder | Surprise charges, unwanted parcels | Email or text a few days before every charge |
| Skip next order | A temporary surplus | One tap from the reminder, no login maze |
| Change frequency | A permanent mismatch in pace | Account page and cancel flow |
| Swap product | Boredom, a changed need | Reminder and account page |
| Pause for a set time | Travel, a tight month | Cancel flow, with a stated restart date |

The reminder is the centerpiece. A script:

```
Subject: Your next [product] ships Thursday

Your order is set to be charged on [date]: [items], [total].

Still have plenty? Skip this one
Want something different? Swap
Need it later? Change the date

Nothing to do if you are all set.
```

Some stores fear the reminder prompts cancellations. More often it prompts skips. The subscribers it loses were likely to leave after an unwanted charge anyway, often with a refund request or a payment dispute.

### 2. A cancellation flow that respects the exit

Ask one question (why are you leaving?), then offer a single remedy matched to the answer: "too much" gets a slower frequency or a pause, "tired of it" gets a swap, "too expensive" gets a smaller size. Show a clearly labelled **Cancel subscription** button on the same screen as the offer. One offer, one screen, then done.

**The line:** cancelling must be as easy as joining. If people sign up online in two minutes, they must be able to cancel online in two minutes. No phone-only cancellation, no hidden links, no repeated guilt screens, no restarting a paused subscription without a reminder. Rules on subscription renewals and cancellation differ by country and are tightening in many places; treat this as education, not legal advice.

### 3. Two kinds of churn, two routines

**Voluntary churn** is a decision. **Failed-payment churn** is an accident: an expired or declined card. Mixing them hides both.

- *Voluntary routine:* read cancellation reasons monthly, and fix the top reason at its source (usually interval or assortment).
- *Failed-payment routine:* warn before a saved card expires, retry the charge a few times over several days, send a plain message with a direct update-card link, and if it still fails, pause the subscription rather than cancel it so one tap restores it.

### 4. Measure retention by renewal number

Track what share of each starting group is still active after charge 2, 3, 4 and 6, with skips counted as active. A change that works shows up as a higher share at the renewal where people used to drop.

## How to Apply It

1. **Export three months of cancellations** and label each voluntary or failed payment.
2. **Tally voluntary reasons.** If "too much" leads, your default interval is too short.
3. **Switch on the pre-charge reminder** with skip, swap and date-change links that work without a password where your platform allows.
4. **Rebuild the cancel flow** as one reason question, one matched remedy and a visible cancel button.
5. **Set up the failed-payment routine:** expiry warning, retries, update link, pause as the final state.
6. **Record the retention table** before the change, and again once subscribers who joined after it have passed the renewal where people used to drop.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lantern Roast Coffee ships two bags every two weeks to about 900 subscribers. Last quarter 210 subscriptions ended.

Labelling them shows 150 voluntary and 60 failed payments. Of the 150, 81 chose "I have too much coffee," 27 wanted different beans, 24 cited price and 18 gave other reasons. Lantern had been treating all 210 as people who disliked the coffee.

The changes: a reminder three days before each charge with skip and swap links; a three-week and four-week option; and a cancel screen where "too much" offers "switch to every four weeks" or "pause until a date you choose" above the cancel button. For failed payments, a card-expiry warning, three retries over eight days and a pause in place of automatic cancellation.

A quarter later, among subscribers who joined after the changes, the share still active after their fourth charge is 69 percent, against 58 percent before. Skips now run at about one order in seven. Revenue per subscriber per month dips slightly, but more subscribers remain, and refund requests for unwanted parcels have nearly stopped. Lantern also changes its default sign-up option to every three weeks, since that is where slowed-down subscribers settle.

## Common Mistakes

- **Treating a skip as a loss.** A skipped order is a retained subscriber. Count them as active.
- **Stacking save offers in the cancel flow.** One matched offer is help; three screens of them is obstruction. Show one, with the exit beside it.
- **Leading the save offer with a discount.** If the reason is surplus, cheaper product makes the pile bigger. Match the remedy to the reason.
- **Cancelling on the first failed charge.** Retry, notify and pause before you close the subscription.
- **Reporting one churn number.** Report voluntary and failed-payment churn separately, by renewal number.

## Action Step

Subscribe to your own product with a personal card, then try to skip an order and to cancel. Time each task and write down every screen and click. Anything that takes longer than signing up goes on a fix list, in order of how often customers hit it.

## Quiz

### Q1. Sixty percent of your voluntary cancellations give "I still have plenty left" as the reason. What should change first?
- [x] The default delivery interval and how easy it is to skip
- [ ] The size of the discount offered in the cancellation flow
- [ ] The product formula
- [ ] The number of steps needed to cancel

**Why:** Surplus is a scheduling problem. A longer default interval and easy skips fix the cause, while a discount would only add more unwanted product.

### Q2. A colleague proposes removing the pre-charge reminder because skips rose after it launched. What is the best response?
- [ ] Agree, since each skip is lost revenue
- [ ] Keep it but remove the skip link
- [ ] Send it only to subscribers who have never skipped
- [x] Keep it, and judge it by retention at later renewals and by refunds and disputes, not by skips alone

**Why:** The reminder trades some skipped orders for subscribers who stay and fewer unwanted charges. The retention table shows whether that trade pays.

### Q3. Which cancellation design stays on the right side of the dark-pattern line?
- [ ] Online sign-up, with cancellation handled by phone during office hours
- [ ] A pause offer followed by two more offers before the cancel button appears
- [x] One reason question, one matched offer, and a clearly labelled cancel button on the same screen
- [ ] A cancel link placed in the footer of the returns policy page

**Why:** The test is that leaving is as easy as joining. A single relevant offer shown beside a visible exit helps the customer without obstructing them.
