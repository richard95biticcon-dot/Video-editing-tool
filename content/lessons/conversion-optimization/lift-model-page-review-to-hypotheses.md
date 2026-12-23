---
id: "conversion-optimization/lift-model-page-review-to-hypotheses"
title: "The LIFT Model: Six Questions That Turn a Page Review Into Test Ideas"
track: "conversion-optimization"
module: 1
order: 3
level: "beginner"
summary: "Review any page with six LIFT questions, log what you see as hunches, and promote only those a second source confirms into hypotheses worth testing."
objectives:
  - "Review a page against the six LIFT factors and write observations that another person could verify"
  - "Separate a reviewer's hunch from an evidence-backed hypothesis using a two-source rule"
  - "Choose the cheapest second source to check each kind of observation"
builds_on:
  - "Chris Goward — You Should Test That: the LIFT model"
tags: ["lift-model", "heuristic-review", "hypotheses", "conversion-research", "page-review"]
updated: "2026-12"
---

## The Core Idea

A heuristic review, in which you walk a page against a checklist of principles, gives your opinion a structure. It does not turn it into evidence. The LIFT model is one of the best structures available for looking at a page, and it becomes far more useful when every observation it produces has to earn a second, independent confirmation before it enters your test backlog, the list of changes waiting to be tested.

## The Baseline

In *You Should Test That*, Chris Goward presents the LIFT model, which describes six factors that shape whether a visitor converts. He pictures the **value proposition** as the vehicle: it is the thing that carries the conversion, and the other five factors either help it rise or hold it down.

Three factors lift it:

- **Relevance.** Does the page match what the visitor expected from the link they clicked and the need they came with?
- **Clarity.** Can they understand the offer and the next step, in both wording and layout?
- **Urgency.** Is there a reason to act now, whether from the visitor's own situation or from the offer?

Two drag it down:

- **Anxiety.** What on the page creates doubt about the business, the product or the act of handing over details?
- **Distraction.** What pulls attention away from the main action?

A LIFT review means walking the page and asking, factor by factor, what is helping and what is hurting. Each problem found becomes the seed of a test.

## The Upgrade

Here is the weakness. A reviewer with the six factors in hand will always find problems, and the problems found depend heavily on who is looking. A designer sees clutter. A copywriter sees weak headlines. Two competent reviewers can produce two different lists for the same page, and both lists feel convincing because the framework lends them authority. Fill a backlog this way and you spend months testing one person's taste.

The fix is an **evidence column** and a promotion rule.

**Rule: every LIFT observation is logged as a hunch. It becomes a hypothesis only when one independent source points the same way.**

Independent means it does not come from another person reviewing the page. It comes from visitor behavior or visitor words.

| LIFT factor | Review question | Cheapest second source |
| --- | --- | --- |
| Value proposition | Is there a stated reason to choose this over the alternative? | Poll or interview answers about why people chose you or nearly did not |
| Relevance | Does the first screen repeat the promise of the link? | Analytics: conversion and early exits by traffic source |
| Clarity | Could a newcomer say what this is and what to do? | A short first-impression check with a few outsiders, or a usability session |
| Urgency | Is there an honest reason to act today? | Sales or support conversations: what made buyers act when they did |
| Anxiety | What might worry someone at the point of action? | Poll answers, chat logs, questions asked before buying |
| Distraction | What competes with the main action? | Click maps and recordings: where clicks actually go |

A click map shows where visitors click in aggregate, a recording replays one visit, and a poll is a one-question survey shown on the page; the next module covers each.

Write each observation so it can be checked. "The page feels cluttered" cannot be confirmed by anything. "The header menu has seven links above the signup button" can.

```text
LIFT LOG
Factor | Observation (specific, observable) | Second source checked | What it showed | Status
Status = HUNCH (no second source yet) / HYPOTHESIS (confirmed) / DROPPED (contradicted)
```

Three outcomes are possible. Confirmed observations are promoted. Contradicted ones are dropped, however sure you felt. Unchecked ones stay as hunches and stay out of the test queue. A quick note on urgency: only real reasons count. An invented deadline is not an urgency fix; it is a deception.

## How to Apply It

1. **Open the page as a visitor would**, on a phone first, arriving from your largest traffic source.
2. **Go through the six factors in order** and write one to three observations for each, in specific, observable terms.
3. **Log every one as a hunch** in the LIFT log.
4. **Pick the cheapest second source** for each from the table and check it. Give yourself a time limit, such as an hour for the whole list.
5. **Update the status** of each line. Record what the source showed, including when it disagreed with you.
6. **Carry only hypotheses forward** to prioritization. Review the remaining hunches when new research arrives.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rota is a staff scheduling app for independent restaurants. Its free-trial signup page converts poorly, and the marketing lead does a LIFT review, logging nine observations. Three of them:

- **Distraction:** "An autoplaying product tour video sits above the signup form and pushes it below the first screen."
- **Anxiety:** "The form asks for a card number with no statement of when or whether it is charged."
- **Clarity:** "The headline, 'Scheduling, reimagined,' does not say what the product does."

She was most confident about the video. Then she checks second sources. The click map shows the video is played by a large share of visitors, and recordings show many of those viewers going on to start the form. The hunch is contradicted and marked dropped.

The card field is different. The on-page poll asking what nearly stopped people has 41 answers, and 17 mention being charged or not wanting to enter a card. Confirmed; it becomes a hypothesis.

For the headline, she shows the first screen to four restaurant owners outside the company. Three cannot say what the product does. Confirmed.

Nine observations became four hypotheses, three hunches awaiting data and two dropped. The item she would have tested first is the one the evidence removed.

## Common Mistakes

- **Writing impressions.** Replace "weak," "busy" and "confusing" with what is physically on the page.
- **Counting a colleague's agreement as evidence.** Two opinions are still opinions. The second source must be visitor behavior or visitor words.
- **Keeping a contradicted favorite.** If the source disagrees, mark it dropped and write down why.
- **Reviewing only on desktop.** Review on the device most of your visitors use.
- **Treating urgency as a gap to fill at any cost.** If there is no honest reason to act now, leave urgency alone and strengthen relevance or clarity.

## Action Step

Choose one page and write two observations for each of the six LIFT factors in the log format, all in observable terms. Mark all twelve as hunches. Then, for the three you feel surest about, write down which second source you will check and when.

## Quiz

### Q1. Which of these is written as a usable LIFT observation?
- [ ] The page lacks emotional impact
- [ ] The design looks dated compared with competitors
- [x] The pricing link in the header sits directly above the signup button and uses the same color
- [ ] Visitors probably do not trust the brand

**Why:** It describes something on the page that anyone can verify and that a second source, such as a click map, can confirm or contradict.

### Q2. You and a senior designer both believe a testimonial carousel is distracting. The click map shows almost nobody interacts with it and scroll data shows visitors pass it quickly. What is its status?
- [ ] Hypothesis, because two reviewers agree
- [x] Dropped, because visitor behavior contradicts it
- [ ] Hypothesis, because distraction is a LIFT factor
- [ ] Ready to test, because carousels are known to hurt conversion

**Why:** Agreement between reviewers is not an independent source. Promotion requires visitor behavior or words pointing the same way. Here the behavior points the other way, so the observation is dropped.

### Q3. Your review notes that the page gives no reason to sign up today. Your business has no real deadline or limited stock. What should you do?
- [ ] Add a countdown timer that resets for each visitor
- [ ] State that only a few places remain
- [ ] Promote it to a hypothesis and test a deadline
- [x] Leave urgency alone and look in customer conversations for what actually prompts people to act

**Why:** Urgency must be true. Invented scarcity is deceptive, and the honest route is to find the real triggers that make buyers act and reflect those.
