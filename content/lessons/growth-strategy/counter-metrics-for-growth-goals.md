---
id: "growth-strategy/counter-metrics-for-growth-goals"
title: "Pair Every Growth Metric with a Counter-Metric So You Cannot Fool Yourself"
track: "growth-strategy"
module: 3
order: 3
level: "intermediate"
summary: "Give each growth target a counter-metric and a tripwire written in advance, so a number that rose for the wrong reasons can never be declared a win."
objectives:
  - "Predict how a given growth target is likely to be gamed, on purpose or by accident"
  - "Choose a counter-metric for each target using a lookup table of common pairings"
  - "Write a tripwire that cancels a declared win when the counter-metric falls too far"
builds_on:
  - "Andy Grove — High Output Management: pairing indicators so quantity is watched alongside quality"
  - "Charles Goodhart — Goodhart's law: a measure used as a target stops being a good measure"
tags: ["counter-metrics", "goodharts-law", "growth-metrics", "guardrails", "experiment-review"]
updated: "2026-12"
---

## The Core Idea

Any number you reward can be raised in two ways: by creating more value, or by borrowing from something you are not watching. A counter-metric is the second number that shows which one happened. Decide what it is, and how far it may fall, before the result comes in, because afterwards you will be motivated to explain the damage away.

## The Baseline

In *High Output Management*, Andy Grove observes that indicators steer attention, and that people tend to overreact to whatever is being measured. His remedy is to pair indicators, so the effect and the counter-effect are both visible. A measure of output quantity is watched together with a measure of its quality, and neither is read alone.

Goodhart's law, named after the economist Charles Goodhart, describes the same problem from the other side. In its common summary, once a measure becomes a target it stops being a good measure, because behavior bends toward the number and away from what the number was meant to represent.

Nobody has to cheat for this to happen. A marketer told to grow signups will honestly reach for whatever grows signups fastest, and those methods often bring in people who never wanted the product.

## The Upgrade

Grove gives the principle. What a growth team needs is the specific pair for each target, plus a rule that makes the pairing bite.

### The lookup table

| Target you are raising | How it gets gamed | Counter-metric |
| --- | --- | --- |
| Signups or leads | Broader targeting, giveaways, softer qualifying | Activation rate, or share of leads sales accepts |
| Free trials started | Removing friction that screened out poor fits | Trial-to-paid rate and refund rate |
| Email list size | Contests, bought attention, pre-ticked consent | Unsubscribes and spam complaints from new subscribers; clicks per subscriber |
| Revenue | Discounting, pulling next month's sales forward | Share of revenue sold on discount; gross margin |
| Conversion rate | Sending less traffic, or only warm traffic | Total conversions in absolute numbers |
| Cost per acquisition | Chasing the cheapest, lowest-intent audiences | Retention or repeat purchase of the customers acquired |
| Reviews and ratings | Asking only happy customers, or offering incentives | Share of all customers invited; complaints through other routes |
| Content output | Thin, repetitive or machine-generated filler | Engaged time, replies or saves per piece |

When your target is not listed, ask: **"If someone hit this number in the laziest possible way, what would get worse?"** That is your counter-metric.

### The tripwire

A counter-metric you merely "keep an eye on" changes nothing. A tripwire is a threshold agreed in advance that **cancels a declared win**.

```text
Target:          [metric] from [baseline] to [goal] by [date]
Counter-metric:  [metric], baseline [value], measured on [which group, over which window]
Tripwire:        if the counter-metric crosses [threshold: below or above], the result is not a win,
                 whatever the target shows
If tripped:      [stop / roll back / rerun with a fix], decided by [name]
```

Three rules make it work:

- **Measure the counter-metric on the new cohort,** not the whole base. A big healthy base hides a poor batch of newcomers.
- **Set the threshold from normal variation.** Check the counter-metric over the last eight to twelve periods and place the tripwire just outside its usual range.
- **One counter-metric per target.** Five guardrails mean every result trips something and the rule gets ignored.

## How to Apply It

1. **List the metrics you are actively trying to raise** this quarter. Usually two to four.
2. **Write the lazy route** beside each: the fastest way to hit it without creating value.
3. **Pick the counter-metric** from the table, or by asking what the lazy route would damage.
4. **Pull the counter-metric's history** and note its normal range.
5. **Fill in the tripwire template** for each target, including who decides if it trips.
6. **Show both numbers together** wherever results are reported. Never show the target alone.
7. **Apply the rule at review.** A tripped wire means the test is logged as not a win, even when the headline number looks good.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Paddle runs guided kayak trips and fills most of its places through an email list of 9,000 subscribers. The owner sets a quarterly goal of 12,000 subscribers and plans a gear giveaway with a partner brand.

The lazy route is plain: people enter for the prize and never open a trip email. He would then be planning the season around buyers who are not there, and rising complaints could harm deliverability (whether his emails reach inboxes at all) for everyone on the list.

He chooses clicks as the engagement signal instead of opens, because privacy features in mail apps make open tracking unreliable. Over the last ten weeks, new subscribers have clicked something in their first three emails 31 to 38 percent of the time.

```text
Target:          subscribers from 9,000 to 12,000 by 31 March
Counter-metric:  share of new subscribers who click in their first three emails,
                 baseline 31-38%, measured per weekly signup cohort
Tripwire:        if a cohort falls below 20%, that source is not a win
If tripped:      pause the source, send a "stay or go" email to that cohort, decided by owner
```

The giveaway adds 2,400 subscribers in two weeks. Three emails later, 9 percent of that cohort have clicked, and unsubscribes are four times the usual rate. The wire trips. He logs the giveaway as not a win, sends the "stay or go" email, keeps the 410 who opt to stay, and removes the rest. The list stands at about 9,400 instead of 11,400, and he can still plan trips around a number he believes.

## Common Mistakes

- **Choosing the counter-metric after the result.** You will pick one that looks fine. Write it before launch.
- **Measuring it across the whole base.** Averages bury the new cohort. Isolate the people the campaign brought in.
- **Setting a tripwire inside normal noise.** It will trip every week and be ignored. Place it outside the usual range.
- **Treating a tripped wire as a negotiation.** The value lies in the commitment. If the threshold was wrong, change it for the next test, not this one.
- **Watching only efficiency ratios.** A rising conversion rate with falling totals is shrinkage. Pair rates with absolute counts.

## Action Step

Write down the one metric you are pushing hardest right now. Beside it, write the lazy route, the counter-metric, its range over the last eight periods, and a completed tripwire template. Put both numbers side by side in your next report.

## Quiz

### Q1. A software team cuts its signup form from six fields to two. Signups rise by a third. Which number should decide whether this was a win?
- [ ] Total visits to the signup page
- [ ] Time taken to complete the form
- [ ] The absolute number of signups over the following month
- [x] The activation rate of signups from the new form

**Why:** Removing friction can admit people who were never a fit. The activation rate of the new cohort shows whether the extra signups were real prospects or just easier entries.

### Q2. An online store runs a promotion and monthly revenue hits a record. The pre-agreed tripwire was "discounted share of revenue above 40 percent", and it came in at 55 percent. What is the correct call?
- [ ] Declare the win, since revenue is what the business needs
- [x] Log it as not a win, as agreed, and review the threshold only for future tests
- [ ] Raise the tripwire to 60 percent so the result qualifies
- [ ] Wait a month and decide then

**Why:** A tripwire works only if it is honored after the fact. Moving it to fit the result is exactly the self-deception the rule exists to prevent.

### Q3. A paid ads manager reports that conversion rate doubled this month. What should you check before celebrating?
- [x] Whether total conversions rose or the audience was just narrowed
- [ ] Whether the ad creative or the landing page was changed this month
- [ ] Whether competitors raised their bids
- [ ] Whether the landing page loads faster

**Why:** A rate can improve while the business shrinks if spend was narrowed to a small warm audience. Pairing the rate with absolute conversions reveals which happened.
