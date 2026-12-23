---
id: "paid-search/bid-strategy-ladder-by-data-volume"
title: "Pick a Bid Strategy for the Data You Actually Have"
track: "paid-search"
module: 6
order: 1
level: "intermediate"
summary: "Place any campaign on a four-rung bidding ladder using its monthly conversions and tracking reliability, with clear triggers to move up or step back down."
objectives:
  - "Match a campaign to a bid strategy using its monthly conversion volume and a three-question tracking check"
  - "Apply a graduation trigger before moving a campaign to a more automated strategy"
  - "Step a campaign down a rung when volume drops or tracking breaks, instead of waiting for results to decay"
builds_on:
  - "Established practice, following Google Ads Smart Bidding documentation: automated strategies bid per auction toward a stated goal"
tags: ["bidding", "smart-bidding", "conversion-volume", "target-cpa", "account-management"]
updated: "2026-12"
---

## The Core Idea

An automated bid strategy is a prediction engine, and a prediction engine is only as good as the examples it learns from. The right strategy is therefore not the most advanced one on the menu. It is the most advanced one your conversion data can support today. Pick above your data and the system guesses with your money; pick below it and you leave its best work unused.

## The Baseline

Google Ads documentation describes Smart Bidding as a group of automated strategies that set a bid for each individual auction. You state a goal and the system uses signals from the search — device, location, time, the query itself and more — to estimate how likely that click is to convert.

The goals come in two families:

- **Conversion-based:** get as many conversions as the budget allows, optionally held to a target cost per acquisition (CPA, what you pay on average for one conversion).
- **Value-based:** get as much conversion value as the budget allows, optionally held to a target return on ad spend (ROAS, conversion value divided by ad cost).

Alongside these sit simpler options that aim for clicks rather than conversions, with a ceiling you set on what any click may cost. The documentation explains what each strategy does. It says much less about which one fits an account with eleven conversions a month.

## The Upgrade

Arrange the strategies as a ladder. Each rung asks for more evidence than the one below. The volume figures here are working rules of thumb for making the decision, not platform limits; adjust them once you have seen how your own account behaves.

| Rung | Strategy | Stand here when | Graduate when |
| --- | --- | --- | --- |
| 1 | Click-based bidding with a cost-per-click cap | Under about 15 conversions a month, or tracking fails the check below | 15 or more in a month and tracking passes |
| 2 | Maximize conversions, no target | Roughly 15-30 a month, tracking passes | 30 or more a month for two months running, with weekly CPA no longer swinging wildly |
| 3 | Maximize conversions with a target CPA | 30 or more a month, stable | Values genuinely differ between conversions and are reported reliably, at around 50 a month |
| 4 | Value-based bidding, then a target ROAS | Volume and trustworthy values | Top rung |

### The tracking check

Volume counts only if the conversions are real. Answer three questions before leaving rung 1, and again each month:

1. Does the platform's conversion count for last month sit within about 10 percent of what your booking system, CRM or order records show?
2. Is the conversion the campaign optimizes toward a real business outcome — a booking, a purchase, a qualified enquiry — and not a page view or button click?
3. Has the tag or the conversion setup been untouched, with no double counting, for the last 30 days?

Any "no" means you bid as if you were one rung lower than your volume suggests.

### The fallback rules

A ladder works in both directions.

- **Volume drops** below the floor of your rung for two months in a row: step down one rung.
- **Tracking breaks:** remove the target, or return to rung 1, the same day. Fix the tag, exclude the broken period from bidding data where the platform allows, then climb again.
- **Rung 2 warning:** maximizing conversions without a target will try to spend the whole budget whatever each conversion costs. Set the budget at a figure you can afford to see fully spent.

### Too little volume to climb?

Combine campaigns that share a goal, or place them in a shared portfolio strategy so they learn together. If that still falls short, optimize toward an earlier action that reliably predicts a sale — the lesson "Track the Conversions That Matter and Tell the Algorithm Which Ones Count" covers how to choose one.

## How to Apply It

1. **Count** each campaign's conversions for the last three full months, using only the conversion action you bid toward.
2. **Run the tracking check** and write yes or no against each question.
3. **Place the campaign** on the rung that matches its lowest recent month, dropping one rung for any failed check.
4. **Write the graduation trigger** and the fallback trigger next to it, with the numbers filled in.
5. **Set the first target from reality.** When you move to rung 3, start the target CPA near the average CPA of the last 30 days, then adjust it gradually.
6. **Review on the first working day of each month** and move at most one rung.

## Worked Example

*Hypothetical business; numbers are illustrative.* Copperline Driving School has two branches and spends $2,400 a month on search. Its two campaigns, manual lessons and automatic lessons, each run on a target CPA of $35 because the platform recommended it.

The owner counts online lesson bookings from ads across both campaigns: 11, 14 and 9 over three months. The tracking check exposes a second problem. The platform reports 41 conversions last month because clicks on the phone number and visits to the pricing page are both counted. Question 2 fails.

Placement: rung 1. Both campaigns switch to click-based bidding with a $4.50 cap, and only completed online bookings remain as the conversion that bidding uses.

With only a handful of bookings each, neither campaign can climb alone. They are merged into one campaign with two ad groups so the data pools.

The written triggers: "Move to maximize conversions after a month with 15 or more bookings and a count that matches the booking system. Step back if two months fall under 15." Four months later the merged campaign records 19 bookings, the count matches the booking system, and it moves to rung 2 with the budget held at $2,400. The following month brings 23.

## Common Mistakes

- **Starting on a target because the platform suggests it.** Begin where your volume places you and add the target once the trigger is met.
- **Counting soft actions to reach the threshold.** Thirty page views are not thirty customers. Climb on real outcomes or a proven predictor.
- **Splitting data across many small campaigns.** Five campaigns with six conversions each teach the system less than one with thirty. Consolidate where the goal is shared.
- **Treating a step down as failure.** Dropping a rung during a quiet season or a tracking fault protects the budget. Staying put costs more.

## Action Step

For your highest-spending campaign, write three lines: conversions in each of the last three months, your three tracking-check answers, and the rung this places you on. Underneath, write the graduation trigger and the fallback trigger as full sentences with numbers. Paste them into the campaign's notes or your change log.

## Quiz

### Q1. A campaign records 40 conversions a month, but half are visits to a contact page that rarely lead to an enquiry. Where does it belong on the ladder?
- [ ] Rung 3, because 40 conversions a month comfortably clears the volume threshold for a target
- [ ] Rung 4, because the two conversion types have different values
- [x] A rung lower than its raw volume suggests, counting only the real enquiries
- [ ] Off the ladder entirely until it reaches 100 conversions

**Why:** Volume counts only when the conversions are real business outcomes. With about 20 genuine enquiries, the campaign sits around rung 2 at most.

### Q2. A campaign on a target CPA falls from 35 conversions a month to 12 and then 10 as the season ends. What does the ladder tell you to do?
- [x] Step down a rung, since volume has been under the floor for two months
- [ ] Lower the target CPA so each conversion costs less
- [ ] Move up to value-based bidding to capture better customers
- [ ] Leave everything unchanged until the season returns

**Why:** The fallback rule exists because a target needs steady evidence. Two months below the floor means the strategy no longer matches the data.

### Q3. You move a campaign to maximize conversions with no target. Which setting deserves the most care?
- [ ] The number of headlines in each ad
- [ ] The device bid adjustments
- [ ] The ad schedule
- [x] The daily budget

**Why:** Without a target, the strategy pursues as many conversions as the budget buys regardless of their cost, so the budget is your only spending limit.
