---
id: "retention-ltv/hook-model-natural-frequency"
title: "Use the Hook Model at Your Product's Natural Frequency, Not Every Day"
track: "retention-ltv"
module: 4
order: 1
level: "intermediate"
summary: "Find how often your customer's problem really occurs, then build a trigger, action, reward and investment loop at that cadence and measure it with usage intervals."
objectives:
  - "Run a natural-frequency check to find how often your customer's underlying problem occurs"
  - "Design a four-part habit loop at that cadence instead of manufacturing daily engagement"
  - "Replace daily-active counts with an on-cadence rate based on the gap between uses"
builds_on:
  - "Nir Eyal — Hooked: the Hook Model of trigger, action, variable reward and investment"
  - "Nir Eyal — Hooked: the Manipulation Matrix"
tags: ["habit-formation", "hook-model", "engagement", "usage-metrics", "ethics"]
updated: "2026-12"
---

## The Core Idea

A habit can only form as often as the problem behind it shows up. If your customer needs you once a month, a loop built for daily use produces ignored notifications, not loyalty. Match the loop to the real cadence of the problem and judge engagement by whether customers come back on that schedule.

## The Baseline

In *Hooked*, Nir Eyal describes how products become habits through a repeating four-step loop he calls the Hook Model:

- **Trigger.** Something prompts the behavior. External triggers are things you send or show, such as a notification. Internal triggers are feelings or situations the customer already has, such as boredom or worry. The goal is for the internal trigger to do the work eventually.
- **Action.** The simplest behavior done in anticipation of a reward.
- **Variable reward.** The payoff, which holds attention better when it is not perfectly predictable.
- **Investment.** A small piece of work by the user (data, content, preferences) that improves the product for them and sets up the next trigger.

Eyal also offers the Manipulation Matrix, two questions for the maker: would I use this myself, and does it materially improve the user's life? Yes to both makes you a facilitator. He is clear that frequency matters, and that products used rarely have a harder time becoming habits.

## The Upgrade

The model's famous examples are products people open many times a day. Most businesses do not sell one of those. An invoicing tool, a dentist, a quarterly box and a tax service all solve problems that occur on a slower clock. Teams who copy the daily playbook anyway add streaks, digests and badges, and train customers to ignore them. Three additions fix this.

### 1. Run the natural-frequency check first

Ask how often the underlying problem occurs when you do nothing at all. Use evidence, not hope:

| Evidence | What to look at |
| --- | --- |
| The customer's calendar | Pay runs, deadlines, seasons, appointments, restock points |
| Your best retained customers | The median gap between their uses or purchases |
| The alternative | How often they did this job before they found you |

Write the answer as one line: **"The problem occurs every ___, signalled by ___."** That interval is your cadence. If your best customers use you every 30 days, 30 days is healthy use, not weak engagement.

### 2. Design the loop at that cadence

Each part of the loop changes when the interval is long:

- **Trigger:** tie it to the event that signals the problem, not to a fixed daily send.
- **Action:** make it completable in one sitting, because the customer has forgotten how the product works since last time.
- **Reward:** a slow cadence needs a reliable, concrete payoff more than a surprising one. Variation can come from fresh information each cycle, never from withholding the result.
- **Investment:** ask for the one input that makes the next cycle faster.

### 3. Gate it, then measure intervals

Before building, pass the two Manipulation Matrix questions, plus a third that this lesson adds: **would the customer agree this trigger arrived at a useful moment?** If not, cut it.

Then replace daily-active counts with a usage-interval metric:

```text
On-cadence rate = customers whose last use was within 1.5 x the natural interval
                  / all active customers
```

A customer past 1.5 times the interval is late. Past 2 times, treat them as drifting and reach out.

## How to Apply It

1. **Do the frequency check.** Pull the dates of the last five uses or purchases for 20 well-retained customers and find the median gap.
2. **Write the cadence line** with the interval and the real-world signal that starts each cycle.
3. **Draft the loop in four lines**, one each for trigger, action, reward and investment, all sized to that interval.
4. **Delete every prompt that fires more often than the cadence** unless the customer asked for it.
5. **Apply the gate.** Answer the three questions honestly and in writing.
6. **Calculate your on-cadence rate today**, then again after one full cycle of the new loop.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ledgerleaf is a tool that helps freelancers set money aside for tax. The team sent a daily "check your balance" notification and watched daily actives stay near 4%. They read that as failure.

The frequency check tells a different story. Among 20 long-term customers, the median gap between sessions is 31 days, clustering just after clients pay invoices. Cadence line: *the problem occurs monthly, signalled by income arriving.*

The redesigned loop:

- **Trigger:** a message when new income is detected, saying how much arrived and that a set-aside figure is ready.
- **Action:** one tap to confirm the suggested amount.
- **Reward:** an updated "covered so far" figure for the coming tax payment. It changes every month because income does.
- **Investment:** the customer tags one expense category, which sharpens next month's estimate.

The daily notification is removed. With a 31-day interval, on-cadence means used within 46 days. On the first count, 58 of 100 active customers qualify. One cycle later it is 71, and the 14 customers past 62 days get a personal check-in.

## Common Mistakes

- **Borrowing a daily metric.** Daily actives make a healthy monthly product look broken. Report on-cadence rate instead.
- **Adding content to create visits.** A feed nobody needed adds noise. If you want a higher frequency, find a second real problem that occurs more often.
- **Making the result unpredictable.** Customers of a utility product want certainty. Vary the information, not whether they get paid off.
- **Skipping investment.** If nothing the customer does carries forward, every cycle starts cold. Ask for one small input per cycle.
- **Treating the gate as a formality.** If you would mute your own notification, your customers already have.

## Action Step

List the last five use or purchase dates for ten of your best retained customers. Calculate the gap between each pair, take the median, and write your cadence line. Then write down every automated prompt you send and cross out any that fires more often than that interval.

## Quiz

### Q1. Your best customers use your reporting tool about every 14 days, after each pay run. Daily active use is 6%. What should you conclude?
- [ ] Engagement is poor and a daily streak feature is needed
- [ ] The product cannot become a habit and retention work is pointless
- [x] Use is on cadence for a fortnightly problem, so measure the share returning within about 21 days
- [ ] The trigger should move to a fixed weekly email

**Why:** The problem occurs every two weeks, so healthy use is fortnightly. The right measure is the share of customers inside 1.5 times that interval, not daily activity.

### Q2. A customer of a monthly-cadence product was last active 65 days ago. How should you classify them?
- [ ] On cadence, because they have not cancelled
- [ ] Late, so wait for the next automated trigger
- [ ] Lost, so remove them from all messages
- [x] Drifting, because they are past twice the natural interval, so reach out personally

**Why:** With a roughly 30-day interval, 45 days marks late and 60 days marks drifting. Past twice the interval, the loop has stopped working for this customer and a person should step in.

### Q3. Which reward design best fits a product used once a quarter?
- [x] A dependable result every cycle, with new information in it each time
- [ ] A random chance of receiving the result, to build anticipation
- [ ] Points that expire unless the customer logs in weekly
- [ ] A surprise discount shown only to customers who open the app daily

**Why:** At a slow cadence customers need certainty that the action pays off. Fresh information gives variety without withholding the payoff or inventing a reason to visit.
