---
id: "market-selection/concierge-test-segment-pull"
title: "Concierge Tests: Serve Five Customers by Hand to See Which Segment Pulls Hardest"
track: "market-selection"
module: 6
order: 4
level: "intermediate"
summary: "Deliver the same result by hand to about five customers in each of two segments, log four measures for every one, and let a decision log choose the segment for you."
objectives:
  - "Set up a concierge test that compares two candidate segments under the same offer and price"
  - "Log time to yes, price accepted, effort to deliver and unprompted repeat or referral for each customer"
  - "Turn the log into a segment choice using a written decision rule and tie-breaker"
builds_on:
  - "Eric Ries — The Lean Startup: the concierge minimum viable product"
tags: ["concierge-mvp", "validation", "segment-choice", "decision-log", "manual-delivery"]
updated: "2026-12"
---

## The Core Idea

Doing the work by hand for a few customers is usually taught as a way to learn what product to build. It is just as good at answering an earlier question: which customers to build it for. Serve two segments manually, record the same four facts about each customer, and the segment that pulls harder shows itself in the numbers.

## The Baseline

In *The Lean Startup*, Eric Ries describes the concierge minimum viable product. Instead of building software or systems first, you deliver the result personally to a handful of customers, doing by hand everything a finished product would eventually do. It does not scale and is not meant to. Its purpose is learning: you see exactly what customers ask for, where they get stuck and what they will pay for, before spending anything on automation.

The customers know they are getting a personal service. Nothing is faked; it is simply unbuilt.

## The Upgrade

As Ries presents it, the concierge test is mainly a way to learn what to make for customers you have already chosen. Many founders are a step earlier, torn between two segments that both look reasonable on paper. Interviews will not settle it, because both groups will be polite. Delivery will.

The upgrade is to run the concierge test as a controlled comparison.

### Same offer, two segments, four measures

Pick two segments. Offer both the same result at the same starting price, delivered by you. Aim for about five customers in each; three is the minimum for a pattern to show. For every customer, record:

| Measure | What to record | What it tells you |
| --- | --- | --- |
| **Time to yes** | Days from first conversation to payment | Urgency and how many people must agree |
| **Price accepted** | What they paid, and whether they pushed back | Purchasing power and perceived value |
| **Effort to deliver** | Your hours, start to finish | Whether you can serve them profitably |
| **Unprompted repeat or referral** | Did they ask for more, or send someone, without being asked? Yes or no | Whether the result mattered enough to act on |

"Unprompted" is strict. If you asked for the referral, it does not count.

### The decision log

```text
Segment A: [name]             Segment B: [name]
Customers served:    __       Customers served:    __
Median days to yes:  __       Median days to yes:  __
Median price paid:   __       Median price paid:   __
Median hours:        __       Median hours:        __
Unprompted repeat/referral: __ of __     __ of __

Wins (out of 4):     __       Wins (out of 4):     __
Earned per hour:     __       Earned per hour:     __   (median price / median hours)
Decision:
What would change my mind:
```

Use medians so one odd customer does not swing the result.

### The decision rule

1. A segment with **zero** unprompted repeats or referrals cannot win outright, however good its other numbers. Nobody acted on the result.
2. Otherwise, the segment that wins **three or four** of the measures is the choice.
3. If neither segment wins three, because of a **two-two split** or a level measure, the tie-breaker is earned per hour of delivery.
4. If both segments have zero on the fourth measure, neither is validated. Change the result you deliver, not just the audience.

With five customers a side, this is a directional read, not proof. The rule exists to stop you choosing the segment you liked serving.

## How to Apply It

1. **Name the two segments** precisely enough to find people in each.
2. **Write one offer:** the result, what you will do by hand, the price, the delivery time.
3. **Tell customers the truth:** this is a hands-on pilot delivered personally, with a small number of places.
4. **Sell to both segments in the same weeks**, using the same pitch. Start a row in the log the day of each first conversation.
5. **Deliver, and time yourself.** Log hours daily; memory shrinks them.
6. **Wait two to three weeks after delivery** before filling in the fourth measure. Do not prompt.
7. **Fill in the decision log**, apply the rule, and write the line about what would change your mind.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fieldgate Reports is one person, Imre, who writes annual reports for small organisations. He is choosing between small local museums and community sports clubs. Both must report to funders and members, and both have little staff time. He offers each the same thing: one complete annual report, written by him from a single interview and their documents, for $900, delivered in three weeks. Over two months he serves five museums and five clubs.

| Measure (median) | Museums | Sports clubs |
| --- | --- | --- |
| Days to yes | 34 | 9 |
| Price paid | $900 | $900 |
| Hours to deliver | 11 | 19 |
| Unprompted repeat or referral | 3 of 5 | 1 of 5 |

Museums took longer because a board or trustee group had to approve the spend. Clubs said yes quickly, usually through one treasurer, but arrived with scattered records, so each report took far longer to assemble.

Scoring the wins: time to yes goes to clubs. Price is level and awarded to neither. Effort goes to museums. Repeat or referral goes to museums. That is two to one, with one tie, so the three-win rule is not met and the tie-breaker applies. Earned per hour: museums about $82 ($900 over 11 hours), clubs about $47 ($900 over 19).

Decision: museums. In the "what would change my mind" line, Imre writes that he would revisit clubs if a document checklist sent before the interview cut delivery to under 10 hours. He also notes the cost of his choice: a 34-day sales cycle means he must start conversations at least a month before he needs the income.

## Common Mistakes

- **Giving each segment a different offer or price.** Then you are comparing offers. Keep them identical for the test and adapt afterwards.
- **Working for free.** Free pilots erase two of the four measures. Charge a real price, even a modest one.
- **Asking for referrals during the test.** It is good practice later, but here it destroys the signal you are trying to read.
- **Choosing by enjoyment.** The segment that was pleasant to serve is not always the one that pulls. Fill in the log before you discuss it with anyone.
- **Implying the service is automated or bigger than it is.** Say it is done by hand. Customers in a pilot generally like that.

## Action Step

Copy the decision log into a document. Fill in the two segment names, the single offer sentence and the price. Then list five named prospects under each segment that you could contact this week. You have finished when both columns hold five names and the offer line is identical on both sides.

## Quiz

### Q1. Segment A said yes faster, paid more and took fewer hours than Segment B, but none of A's five customers came back or referred anyone. Two of B's did. What does the decision rule say?
- [ ] Choose A, because it wins three of the four measures and the rule gives the choice to any segment with three or more wins
- [ ] Choose B, because referrals are the only measure that matters
- [ ] Average the two segments and serve both
- [x] A cannot win outright with zero unprompted repeats or referrals, so do not commit to A on this evidence

**Why:** The first rule blocks a segment where nobody acted on the result. A's other numbers are attractive, but they show easy sales, not lasting pull.

### Q2. During your test, you are tempted to charge Segment B less because they seem to have smaller budgets. What should you do?
- [ ] Lower the price for B so that you get enough customers to compare, and note the discount in the log beside each sale
- [x] Keep the same starting price and record any pushback, since price accepted is one of the things being measured
- [ ] Remove price from the log and compare on the other three measures
- [ ] Raise the price for A instead, to balance the two segments

**Why:** Whether a segment accepts the price is data. Adjusting it in advance hides exactly the difference in purchasing power the test is meant to reveal.

### Q3. The log shows a two-two split. Segment A: median price $600, median 6 hours. Segment B: median price $800, median 16 hours. Which segment does the tie-breaker favour?
- [x] A, because it earns $100 per delivery hour against $50 for B
- [ ] B, because it pays the higher price
- [ ] B, because more hours means a deeper relationship
- [ ] Neither, because a split means the test must be repeated

**Why:** The tie-breaker is earned per hour of delivery. A's lower price is more than offset by far less effort.
