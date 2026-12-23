---
id: "growth-strategy/measure-loop-cycle-time-and-amplification"
title: "Does Your Loop Compound? Measure Amplification and Cycle Time"
track: "growth-strategy"
module: 4
order: 4
level: "intermediate"
summary: "Calculate two numbers for any loop, its amplification factor and its cycle time, and use them to decide whether the loop is an engine or a multiplier on your other channels."
objectives:
  - "Calculate the amplification factor and cycle time of a viral, content, paid or sales loop"
  - "Convert a factor below one into a multiplier and an effective acquisition cost"
  - "Decide whether to plan a loop as the engine or as an amplifier of other channels"
builds_on:
  - "David Skok — Lessons Learned: Viral Marketing (For Entrepreneurs): the viral coefficient and viral cycle time"
tags: ["growth-loops", "viral-coefficient", "cycle-time", "amplification", "growth-metrics"]
updated: "2026-12"
---

## The Core Idea

Whether a loop compounds is not a matter of opinion. It comes down to two numbers: how many new inputs each input generates in one turn, and how long a turn takes. Most loops in real businesses generate less than one new input per input. Those are amplifiers, and they need a different plan from an engine.

## The Baseline

In his article on viral marketing, David Skok defines two measures. The **viral coefficient** is the number of new customers each existing customer brings in: the invitations a customer sends multiplied by the share of invitations that convert. The **viral cycle time** is how long it takes from a customer joining to their invitees joining.

Skok makes two points that still surprise people. First, a coefficient above one means each generation of customers is larger than the last, so growth feeds itself; below one, each generation is smaller and the effect dies out. Second, cycle time has an outsized effect. Because the cycle count sits in the exponent, halving the time per cycle does far more than a modest improvement in the coefficient.

The limits are scope and what to do next. Skok writes about virality, yet content, paid and sales loops have the same two properties. And the article's focus on getting above one leaves the usual case, a factor well below one, without a plan.

## The Upgrade

### Generalize the two measures

Define the **amplification factor** for any loop as:

```text
factor = new inputs generated per input, per cycle
```

| Loop | One input | Factor is |
| --- | --- | --- |
| Viral | A new customer | New customers that customer brings |
| Content | A new customer | New customers arriving through the content that customer creates or funds |
| Paid | A dollar of ad spend | Dollars of margin from that spend that are put back into ads |
| Sales | A dollar of sales cost | Dollars of margin from those deals that are put back into selling |

**Cycle time** is the time from an input entering to the new inputs it generates entering.

To measure, take a cohort of inputs from a period at least one cycle in the past, count the new inputs traceable to it, and divide. Give a range when tracing is imperfect.

### The decision rule

**If the factor stays at or above one,** the loop is an engine: each turn is at least as large as the last. This is rare, and it usually falls over time as the easiest-to-reach people are used up, so re-measure quarterly.

**If the factor is below one,** the loop is an amplifier. The generations shrink and add up to a fixed total:

```text
multiplier = 1 / (1 - factor)
```

A factor of 0.2 gives 1.25. A factor of 0.5 gives 2. Every customer you acquire by other means eventually becomes that many customers in total. Three planning consequences follow:

1. **Plan it as a boost to other channels.** The loop cannot start itself. It multiplies whatever your primary channel delivers, so growth still depends on that channel.
2. **Recalculate acquisition cost.** Effective cost per customer equals the paid cost times one minus the factor. That may make a channel affordable that looked too expensive alone.
3. **Use cycle time to decide what to improve.** The multiplier tells you the total; cycle time tells you how soon it arrives. If a cycle takes months, shortening it is often easier than raising the factor.

One caution: the multiplier formula assumes the factor holds for later generations. Referred customers may refer more or less than the original ones, so treat the result as an estimate and check it against real counts.

## How to Apply It

1. **Define the input and the cycle** for one loop in a single sentence.
2. **Pick a past cohort** old enough for at least one full cycle to have finished.
3. **Count new inputs traced to that cohort** and divide by the cohort size to get the factor.
4. **Measure cycle time** as the median gap between an input's start and the start of the inputs it produced.
5. **Apply the rule.** At or above one: protect it and re-measure quarterly. Below one: calculate the multiplier and your effective acquisition cost.
6. **Choose one lever.** Raise the factor (more people act, more of their actions convert) or shorten the cycle (prompt the action earlier).

## Worked Example

*Hypothetical business; numbers are illustrative.* The Rooftop Brief is a free weekly newsletter for solar installers, earning money from sponsors. It gains subscribers through paid social ads at about $4 each and has a referral link in every issue. The editor has been describing referrals as "our viral engine".

The measurement uses the 1,000 subscribers who joined in March:

- 120 of them shared their referral link at least once.
- Those shares produced 180 new subscribers.
- **Factor: 180 divided by 1,000 = 0.18.**
- The median referred subscriber joined 24 days after their referrer did. **Cycle time: 24 days.**

The factor is far below one, so this is an amplifier. The multiplier is 1 divided by 0.82, about 1.22. Every 1,000 subscribers bought through ads become roughly 1,220 over the following months. Effective cost per subscriber is $4 times 0.82, or $3.28.

That changes two decisions. The editor stops forecasting as though referrals will carry growth when ad spend is cut; they will not. And the ad budget case improves, because the true cost per subscriber is lower than the dashboard shows.

Then the lever. Reading the data, most shares happen after a subscriber's fourth or fifth issue, which explains the 24-day cycle. The editor moves the referral ask into the welcome email, alongside the newsletter's most-forwarded past issue. Two months later the next cohort shows a factor of 0.21 and a cycle time of 9 days: a slightly larger total, arriving much sooner.

## Common Mistakes

- **Calling any referral activity viral growth.** Measure the factor. Below one, say "amplifier" and plan accordingly.
- **Measuring a cohort too young.** If the cycle has not finished, the factor is understated. Wait a full cycle.
- **Chasing a factor of one with incentives that distort behavior.** Large rewards attract people who want the reward, not the product, and can encourage spam. Check the retention of referred customers before raising any incentive.
- **Ignoring cycle time.** A good factor that takes a year per turn is of little practical use. Always report the two numbers together.

## Action Step

Pick one loop. Write its input and cycle in one sentence, pull the counts for one past cohort, and calculate the factor, the cycle time, and the multiplier if the factor is below one. Write the three numbers where you keep your growth metrics.

## Quiz

### Q1. A loop's amplification factor is 0.4. You acquire 500 customers through ads. Roughly how many customers do you end up with in total, if the factor holds?
- [ ] 700
- [ ] 500
- [ ] 1,250
- [x] About 830

**Why:** The multiplier is 1 divided by 0.6, about 1.67, and 500 times 1.67 is roughly 830.

### Q2. Two changes are available: raise the factor from 0.30 to 0.33, or cut cycle time from 60 days to 20. The team needs results this quarter. Which is the better bet?
- [ ] Raising the factor, because the factor is the only number that matters
- [x] Cutting cycle time, because the total changes little and it arrives much sooner
- [ ] Neither, because the factor is below one
- [ ] Both are equal

**Why:** The multiplier moves only from about 1.43 to 1.49, while a cycle three times shorter delivers the amplification inside the quarter.

### Q3. Your referral loop has a factor of 0.25 and your paid channel is switched off to save money. What should you expect?
- [x] Referral-driven signups shrink toward zero, because an amplifier needs another channel to feed it
- [ ] Referrals keep growth steady at the current level
- [ ] Growth accelerates because the loop is no longer diluted
- [ ] The factor rises to compensate

**Why:** Below one, each generation is smaller than the last, so without fresh inputs from a primary channel the loop fades out.
