---
id: "growth-strategy/fix-the-leaky-bucket-order-of-growth-work"
title: "Fix the Leaky Bucket First: The Right Order to Work on Growth"
track: "growth-strategy"
module: 1
order: 5
level: "beginner"
summary: "Use a four-check sequencing rule to decide which funnel stage to work on next, with retention proxies for businesses that have no usage data."
objectives:
  - "Explain why retention and activation come before acquisition in the order of growth work"
  - "Choose a retention proxy for a business without product usage data"
  - "Apply a sequencing rule, including its small-numbers exception, to pick the next stage to work on"
builds_on:
  - "Sean Ellis — the Startup Pyramid: product-market fit first, then prepare for growth, then scale"
  - "Dave McClure — Startup Metrics for Pirates: the AARRR funnel"
tags: ["leaky-bucket", "retention-first", "growth-sequencing", "startup-pyramid", "retention-proxies"]
updated: "2026-12"
---

## The Core Idea

When growth stalls, the default answer is more traffic. It is the most visible stage and the easiest to buy, and usually the wrong place to start. Customers poured into a business that does not keep them drain straight out, and you pay for each one twice: once to win them and again to replace them. Growth work has an order, and acquisition is near the end of it.

## The Baseline

Sean Ellis describes the order as a pyramid with three levels. The base is **product-market fit**: evidence that a meaningful group of customers consider the product a must-have. The middle is the transition to growth: sharpen the promise around the benefit your must-have customers describe, settle a business model that lets you win customers profitably, and smooth the path that takes a new person to the same experience. Only at the top do you **scale growth** by pushing hard on acquisition.

Each level rests on the one below. Spending on the top while the base is unproven makes the spending bigger without making it work.

## The Upgrade

The pyramid gives the principle. You still need to know which of your five funnel numbers to work on this week. The rest of this section turns that order into a sequence, a set of substitutes for missing data, and a rule.

### 1. The working order across the funnel

Map the pyramid onto the pirate funnel (acquisition, activation, retention, referral and revenue, the five stages from the previous lesson) and you get this sequence:

| Order | Stage | The question it answers | Pyramid level |
| --- | --- | --- | --- |
| 1 | Retention | Do people who get the value come back? | Fit |
| 2 | Activation | Do new people reach that value quickly? | Transition |
| 3 | Revenue | Does each customer earn more than they cost to serve and win? | Transition |
| 4 | Acquisition and referral | Can we bring in more people like our best ones? | Scale |

Retention is first because it tests whether there is anything worth fixing upstream. Activation decides how many arrivals reach what retained customers stay for. Revenue is third because scaling a loss-making sale scales the loss. Referral sits with acquisition because people recommend only what they keep using.

### 2. Retention proxies when you have no usage data

Without logins to read, use the closest repeat behaviour you can count.

| Business type | Retention proxy |
| --- | --- |
| Local or professional service | Rebooked within the normal service interval |
| Online store with consumable products | Second order within the expected reorder window |
| Subscription or membership | Renewed after the first billing period, then after the third |
| Newsletter or content | Still opening or reading eight weeks after joining |
| One-off, high-value purchase such as a wedding or a house extension | Referral or review from past clients, and enquiries that name them |

Where repeat purchase is naturally rare, do not force a retention number. Use the share of new enquiries that come by recommendation as your must-have signal.

### 3. The sequencing rule, with its exception

```text
CHECK 0  Do you have at least 30 customers old enough to have had
         the chance to return?
         NO  -> Acquire small manual batches of 10-20, by hand,
                until you do. Then start again at Check 1.
CHECK 1  RETENTION: does your proxy hold at a steady share from one
         cohort to the next, instead of sliding toward zero?
         NO  -> Work on retention. Stop here.
CHECK 2  ACTIVATION: do most new customers reach the first-value
         moment inside your window?
         NO  -> Work on activation. Stop here.
CHECK 3  REVENUE: is each sale profitable after delivery and
         acquisition cost at today's small volume?
         NO  -> Work on price, margin or cost. Stop here.
CHECK 4  All pass -> Work on acquisition and referral.
```

Check 0 is the exception that keeps the rule honest. With eight customers you cannot read retention at all, so "fix retention first" becomes an excuse to avoid selling. The answer is small batches won by hand: enough to produce a readable number, cheap enough that a leak costs little. The figure of 30 is a practical floor, not a statistical guarantee.

A cohort is a group of customers who started in the same period.

## How to Apply It

1. **Pick your retention proxy** from the table and write its event and time window.
2. **Count eligible customers.** Only those who started long enough ago to have had the chance to return.
3. **Run Check 0.** If you are short, plan the next manual batch and stop.
4. **Run Checks 1 to 3 in order** and stop at the first failure. That stage is your work for the next cycle.
5. **Park everything else.** Move ideas aimed at later stages to a "not yet" list so they are kept but not acted on.
6. **Re-run the checks monthly.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Gloss Mobile Detailing cleans cars at customers' homes for about $140 a visit. The owner, Tomas, spends $900 a month on local ads and wants to double it, because bookings have been flat.

Proxy: rebooked within 12 weeks of the first clean. He exports bookings from his scheduling tool.

- **Check 0:** 64 first-time customers from January to March have had 12 weeks. Pass.
- **Check 1:** of the 30 January and February customers, 7 rebooked. Of the 34 from March, only 4 did. The share is sliding, not holding. He phones ten of the non-returners and seven say some version of "I meant to, I just never got round to it". The service is wanted. The return path is missing.

He stops at Check 1. Doubling ads would have bought about 20 more first cleans a month, of which around 17 would never be seen again.

For six weeks, ad spend stays where it is. He changes three things: he offers the next appointment before leaving the driveway, sends a reminder at week eight with two proposed slots, and introduces a quarterly plan at a slightly lower price per visit. In the next cohort of 28, 11 rebook within 12 weeks. If the following cohort holds near that level, Check 1 passes and he moves to Check 2.

## Common Mistakes

- **Using the rule to avoid selling.** With a handful of customers, polishing retention is guesswork. Run Check 0 and win a small batch by hand.
- **Counting customers who are too new.** Someone who bought last week has not had the chance to return. Count only eligible customers.
- **Treating a pass as permanent.** A new channel can bring customers who behave differently. Re-run the checks each month.

## Action Step

Write your retention proxy as one sentence with an event and a window. Pull your customer list, count how many are eligible, and count how many did the proxy event. Then run the checks in order on paper and write the name of the single stage you will work on at the top of the page.

## Quiz

### Q1. A subscription coffee business has 400 subscribers. Half of last spring's sign-ups cancelled after the first delivery; among this autumn's, seven in ten did. The founder proposes a referral programme. What should come first?
- [ ] The referral programme, because subscribers already know other coffee drinkers
- [ ] A larger ad budget to outpace the cancellations
- [x] Finding and fixing why most subscribers leave after one delivery
- [ ] A price increase to raise revenue per subscriber

**Why:** There are plenty of eligible customers and retention fails Check 1. Referral and acquisition come last, because they would send more people into the same leak.

### Q2. A new bookkeeping practice has seven clients, all signed in the last two months. The owner plans to spend the quarter improving retention. What does the rule say?
- [x] Win a small batch of clients by hand first
- [ ] Carry on, since retention always comes first
- [ ] Launch paid ads at full budget
- [ ] Work on activation instead

**Why:** Check 0 is the exception. Seven clients, none old enough to have had the chance to return, give no readable retention number, so the next step is small manual acquisition.

### Q3. A wedding photographer wants to apply retention-first thinking, but clients rarely book twice. Which signal should she use?
- [ ] Number of followers gained per wedding
- [ ] How many clients open her monthly newsletter
- [ ] Website visits from past clients
- [x] The share of new enquiries that come through recommendations from past clients

**Why:** For one-off, high-value purchases, repeat buying is naturally rare. Referral from past clients is the closest evidence that the service is a must-have.
