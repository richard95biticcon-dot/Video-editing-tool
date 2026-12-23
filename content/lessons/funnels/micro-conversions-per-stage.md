---
id: "funnels/micro-conversions-per-stage"
title: "Put a Number on Every Stage: Micro-Conversions That Predict a Sale"
track: "funnels"
module: 2
order: 5
level: "intermediate"
summary: "Pick one micro-conversion per journey stage and keep it only if eventual buyers took that action clearly more often than people who never bought."
objectives:
  - "Distinguish a micro-conversion that signals buying progress from one that only signals activity"
  - "Run a buyer versus non-buyer comparison to validate a candidate micro-conversion"
  - "Choose first-hand actions to measure when tracking limits hide on-site behavior"
builds_on:
  - "Avinash Kaushik — Occam's Razor and Web Analytics 2.0: macro and micro conversions"
tags: ["micro-conversions", "funnel-metrics", "leading-indicators", "first-party-data", "measurement"]
updated: "2026-12"
---

## The Core Idea

A stage metric is only useful if moving it moves sales. Many of the small actions teams track, and then work hard to increase, are no more common among buyers than among everyone else. Before you put a number on a stage, test whether that number has anything to do with buying.

## The Baseline

Avinash Kaushik, the analytics author behind the blog *Occam's Razor*, separates two kinds of outcome. A **macro conversion** is the main thing a site exists to produce, such as an order or a signed client. **Micro conversions** are the smaller actions people take along the way or alongside it: subscribing, watching a demo, downloading a guide, creating an account.

His argument is that judging a site only by its macro conversion ignores most visitors, since most will not buy on a given visit, and hides most of the value the site creates. Measure the micro conversions too and you see where people are making progress, where they stall, and what the non-buying majority came to do.

## The Upgrade

The gap is that nothing in the idea tells you which small actions deserve the name. Anything countable can be called a micro-conversion, and the easiest things to count, such as scroll depth, time on page and video starts, are often the least connected to purchase. A team can raise them for a year without selling more.

### The validation test

For each candidate action, take a group of people who entered your funnel in the same period, long enough ago that they have had time to buy. Split them into eventual buyers and non-buyers, then compare.

```text
Buyer rate      = buyers who took the action before purchasing ÷ all buyers
Non-buyer rate  = non-buyers who took the action ÷ all non-buyers
Signal ratio    = buyer rate ÷ non-buyer rate
```

Then apply three checks:

| Check | Keep the action when | Why |
| --- | --- | --- |
| **Signal** | Buyers clearly did it more. As a working threshold, a signal ratio of 2 or higher | Near 1 means the action says nothing about buying |
| **Reach** | A meaningful share of buyers did it. As a working threshold, at least a third | An action only a handful of buyers take cannot steer a stage |
| **Timing** | It happens before the purchase, early enough to act on | Something that occurs at checkout predicts nothing useful |

The thresholds are starting points for judgment, not laws. With fewer than about 30 buyers in the sample, treat any result as a hint.

**One per stage.** Choose the single action with the best signal for each stage of your journey map. A stage with four metrics has no clear owner and no clear target.

**A caution about cause.** The test shows that buyers do the action more. It does not show that the action makes them buy. Buyers may open the pricing page because they already intend to purchase, and pushing everyone there creates no new intent. So after choosing a micro-conversion, make one change that raises it and watch whether sales from that group follow. If the micro number rises and sales do not, demote it.

### When you cannot see the data

Browser privacy settings, consent choices and ad-blocking mean page-level tracking misses part of your audience, and can miss different people in different ways. Prefer actions you record first-hand, inside systems you run, tied to a known person:

- a reply to an email
- a booked call or appointment
- a login, or a return login
- a completed form, quiz or application
- a sample, trial or file actually used

These are harder to earn than a page view, which is the reason they carry more signal.

## How to Apply It

1. **List your stages** from your journey map, from first visit to purchase.
2. **Write two or three candidate actions per stage**, favouring first-hand ones.
3. **Pull a cohort**: everyone who entered in a past period, with enough time since to have bought.
4. **Mark each person** as buyer or non-buyer and note which candidate actions they took before buying.
5. **Calculate buyer rate, non-buyer rate and signal ratio** for each candidate.
6. **Apply signal, reach and timing**, and keep one action per stage.
7. **Run one change** aimed at the chosen action and check whether sales follow.
8. **Revalidate twice a year**, or whenever the offer or the traffic source changes.

## Worked Example

*Hypothetical business; numbers are illustrative.* Crumbwell sells a $180 online sourdough course through a free three-lesson sample, followed by a ten-day email sequence. The owner has been optimizing email open rate for the nurture stage.

She pulls the 1,200 people who joined the sample four months ago. 60 bought; 1,140 did not.

| Candidate (nurture stage) | Buyer rate | Non-buyer rate | Signal ratio | Verdict |
| --- | --- | --- | --- | --- |
| Opened 3 or more emails | 52 of 60 = 87% | 798 of 1,140 = 70% | 1.2 | Drop: weak signal, and opens are unreliably recorded |
| Finished sample lesson 2 | 45 of 60 = 75% | 228 of 1,140 = 20% | 3.8 | **Keep** |
| Replied to the "show me your first loaf" email | 15 of 60 = 25% | 23 of 1,140 = 2% | 12.4 | Strong signal, but fails reach |

Finishing lesson 2 passes all three checks, and she records it herself in the course platform. It becomes the nurture-stage number. The reply is kept as a flag for personal follow-up, not as the stage metric.

Next she tests cause. She moves the lesson 2 link to the top of the day-two email and adds a reminder for anyone who has not started. Completion among new sign-ups rises from 23 percent to 31 percent. Over the next two months she watches whether purchases from those sign-ups rise as well, before treating lesson 2 as a lever and not just a sign.

## Common Mistakes

- **Choosing what is easy to count.** Start from actions that cost the person some effort, then validate them.
- **Skipping the non-buyer comparison.** "Most buyers watched the video" means little if most non-buyers did too. Always compute both rates.
- **Tracking several micro-conversions per stage.** Pick one. Keep the others as notes.
- **Inflating the action with tricks.** Forcing a click or auto-playing a video raises the count and destroys the signal. Make the step easier or more appealing instead.
- **Validating once and trusting it forever.** New traffic behaves differently. Rerun the test when the source or offer changes.

## Action Step

Export your last 20 buyers and 20 people who entered at the same time and did not buy. Pick one action you suspect matters, such as booking a call or finishing a sample. Count how many in each group took it, compute both rates and the signal ratio, and write "keep", "drop" or "need more data" beside it.

## Quiz

### Q1. 80% of your buyers viewed the FAQ page before purchasing. So did 72% of non-buyers. What should you conclude?
- [ ] The FAQ view is a strong micro-conversion, since most buyers do it
- [x] It carries almost no signal, because the two rates are nearly the same
- [ ] The FAQ page should be removed from the funnel
- [ ] Non-buyers need to be sent to the FAQ more often

**Why:** The signal ratio is about 1.1. An action that buyers and non-buyers take at similar rates tells you nothing about who is progressing.

### Q2. A candidate action has a signal ratio of 9, but only 6% of buyers ever take it. How should you use it?
- [ ] As the stage metric, because no other candidate will have a ratio this strong
- [ ] Not at all, because an action so few buyers take is statistical noise
- [ ] As the macro conversion
- [x] As a flag for personal follow-up, with a wider action as the stage metric

**Why:** It fails the reach check, so it cannot steer a stage, but the few who do it are worth prompt personal attention.

### Q3. You redesign an email so that far more people click through to the pricing page, your chosen micro-conversion. Sales from that group do not change. What is the right response?
- [ ] Keep optimizing the click, since the metric you chose is improving
- [ ] Lower the price, since more people saw it
- [x] Demote the metric: it marked existing intent and did not create it
- [ ] Add a second pricing link to every email

**Why:** The validation test shows association, not cause. When raising the micro number leaves sales flat, it is not a lever for that stage.
