---
id: "paid-social/choose-the-optimization-event"
title: "Choose the Optimization Event: You Get Exactly What You Ask the Algorithm For"
track: "paid-social"
module: 1
order: 4
level: "beginner"
summary: "Use a five-rung event ladder and one decision rule to pick the optimization event that buys customers instead of cheap actions that go nowhere."
objectives:
  - "Explain why a delivery system told to find an action will find the cheapest people who perform it"
  - "Place your own funnel on the event ladder and count how often each event fires"
  - "Choose the deepest workable event and write a step-up plan when you have to start shallower"
builds_on:
  - "Charles Goodhart — Goodhart's law: a measure that becomes a target stops being a reliable measure"
tags: ["optimization-event", "campaign-objective", "goodharts-law", "lead-quality", "conversion-events"]
updated: "2026-12"
---

## The Core Idea

When you set up a campaign you name one action, and the platform's delivery system goes looking for the people most likely to do that action at the lowest cost. It is extremely literal. Ask for clicks and you get people who click. Ask for form fills and you get people who fill in forms. Whether any of them become customers is not part of the request unless you make it part of the request.

## The Baseline

Goodhart's law, named after the economist Charles Goodhart, is usually summarized like this: once a measure is turned into a target, it stops being a reliable measure. Goodhart was writing about monetary policy, where a statistical relationship that had tracked the economy well tended to break down once policy was aimed at it.

The idea travels because of the mechanism underneath. A measure is useful while it moves together with the thing you care about. Reward people for the measure itself and they find ways to move it that leave the real goal untouched. A call center judged on call length gets short calls, not solved problems.

## The Upgrade

Goodhart described people gaming a target. An ad delivery system does the same thing without any intent, at enormous speed, and with your budget. It sorts the audience by predicted likelihood of doing the named action and buys from the cheap end. The cheapest clickers are habitual clickers. The cheapest leads are people who tap through a pre-filled form without reading it. The measure and the goal come apart exactly as the law predicts.

The fix is to choose the target on purpose, using a ladder and a rule.

### The event ladder

The **optimization event** is the action you tell the system to find more of.

| Rung | Event | What the system finds | Typical trap |
| --- | --- | --- | --- |
| 1 | View or engagement | People who watch and react | Large numbers, no buying intent |
| 2 | Click or landing page view | People who click | Curious clickers who leave at once |
| 3 | Lead or add-to-cart | People who start | Low-effort leads, abandoned carts |
| 4 | Purchase or booked call | People who commit | Fewer events to learn from |
| 5 | Qualified sale | People your sales team actually closes | Rare, and needs sales data sent back |

Each rung up moves closer to money and produces fewer events. That is the whole trade: **depth against volume**. A deep event that fires twice a week gives the system almost nothing to learn from, so delivery turns erratic and expensive.

### The decision rule

**Optimize for the deepest event that still fires often enough for the system to learn. Step down one rung only, and only with a written plan to step back up.**

"Often enough" depends on the platform. Meta has long suggested roughly 50 optimization events per ad set per week as a guide for stable delivery (an ad set is the group of ads that shares one audience and budget); treat that as a planning figure, check the current guidance of whichever platform you use, and watch what your own account does.

A quick volume check:

```text
Expected weekly events = weekly budget / expected cost per event
```

If the answer is far below the platform's guide at rung 4, test rung 3.

### The step-up plan

```text
Today's event:          ______ (rung __)
Event I want:           ______ (rung __)
Step-up trigger:        when the deeper event reaches ____ per week
Guard metric meanwhile: ______ (rate at which today's event becomes the deeper one)
Guard floor:            if that rate falls below ____ %, stop and fix quality
Review date:            ______
```

The guard metric is what stops a shallow event from quietly rotting. You judge the campaign on cost per deeper event, never on cost per shallow event alone. For rung 5, the lesson "Close the Loop on Lead Quality: Send Sales Outcomes Back to the Platform" covers the setup.

## How to Apply It

1. **Write your funnel as events.** A funnel is the sequence of steps from first view to paid customer. Match each step to a rung.
2. **Count last month's volume** for each event. No history? Estimate from budget and expected cost.
3. **Find the deepest rung that meets the volume guide** for your platform at your budget. That is your event.
4. **If you had to step down, fill in the step-up plan** before launching.
5. **Pick the campaign objective that contains your event.** Objectives are menus; the event is the real choice.
6. **Report cost per deeper event weekly,** alongside the guard metric.

## Worked Example

*Hypothetical business; numbers are illustrative.* Copperline Solar installs home solar systems. Its funnel: ad, quote form, qualifying phone call, site survey, signed contract. It spends $1,500 a week.

The first campaign optimizes for landing page views because the cost per result looks wonderful: $1.20. After three weeks, 3,750 visits have produced 31 forms and 2 surveys.

The owner applies the ladder. Across every source of business, signed contracts (rung 5) happen about three times a month and surveys about twice a week. Quote forms could plausibly reach 40 to 50 a week if the system looked for form-fillers at around $35 each. So rung 3 is the deepest event with workable volume.

Rung 3 has a known trap, so the form gains two qualifying questions: whether the person owns the home, and their approximate monthly electricity bill. Only forms from homeowners count as the conversion event.

The step-up plan reads:

```text
Today's event:          qualified quote form (rung 3)
Event I want:           booked site survey (rung 4)
Step-up trigger:        when surveys hold at 40 per week for a month
Guard metric meanwhile: form-to-survey rate
Guard floor:            below 20%, stop and fix form quality
Review date:            first Monday of each month
```

Four weeks later the account shows 44 qualified forms a week at $34 and 11 surveys, a 25% form-to-survey rate. Cost per form is twenty-eight times the old cost per result, and cost per survey has fallen from $2,250 to about $136. The trigger is still far off at this budget, so the campaign stays on rung 3 and the guard rate is checked at each monthly review.

## Common Mistakes

- **Choosing the event with the cheapest cost per result.** Cheap results are cheap because they are shallow. Compare cost per customer.
- **Jumping to the deepest event with tiny volume.** Two purchases a week cannot teach a system much. Step down one rung and plan the climb.
- **Stepping down with no way back.** A temporary shallow event becomes permanent by neglect. Write the trigger and the review date.
- **Making forms effortless at rung 3.** Add a qualifying question so the event means something. A small amount of effort filters out accidental leads.

## Action Step

List your funnel events, write last month's count beside each, and circle the deepest one that meets your platform's volume guide. If your current campaigns optimize for something shallower or deeper than the circled event, fill in the step-up plan with real numbers.

## Quiz

### Q1. A shop gets about 8 purchases a week from ads and around 70 add-to-carts. Its campaigns optimize for purchases and delivery is erratic. What does the decision rule suggest?
- [ ] Switch to optimizing for video views to gather more data
- [x] Step down one rung to add-to-cart, with a written trigger for returning to purchase
- [ ] Keep purchase optimization and edit the ads daily
- [ ] Optimize for clicks, since clicks are the most plentiful

**Why:** Purchase volume is too thin for learning, so you move down one rung only, and the plan to step back up keeps the shallower event temporary.

### Q2. A campaign optimized for leads delivers them at $4 each, down from $15, but the share of leads that answer the phone has collapsed. What happened?
- [ ] The sales team became less skilled at follow-up calls
- [ ] The ad creative wore out and stopped attracting buyers
- [ ] Competitors raised their bids for the same audience
- [x] The system bought the cheapest form-fillers, not likely buyers

**Why:** This is Goodhart's law in delivery form: the target was the form fill, so the system bought form fills, not buyers.

### Q3. You have stepped down from booked calls to leads. Which number should decide whether the campaign is working?
- [ ] Cost per lead, because leads are the event the system is now optimizing for
- [ ] Click-through rate on the ads
- [x] Cost per booked call, with the lead-to-call rate as a guard
- [ ] Total number of leads collected each week

**Why:** Judging on the deeper event keeps the shallow target honest, and the guard metric warns you when lead quality starts to slip.
