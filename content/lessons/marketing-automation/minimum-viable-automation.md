---
id: "marketing-automation/minimum-viable-automation"
title: "Start With One Small Automation That Works, Then Grow It"
track: "marketing-automation"
module: 1
order: 5
level: "beginner"
summary: "Pick your first automation by closeness to revenue and lead volume, specify it on one page with one trigger and one action, and add branches only after an exception repeats three times."
objectives:
  - "Choose a first automation by scoring candidates on closeness to revenue and monthly volume"
  - "Write a one-page minimum viable automation spec with one trigger, one action, one owner and one success metric"
  - "Keep an exception log and apply the three-strikes rule before adding any branch"
builds_on:
  - "John Gall — Systemantics: Gall's Law, that complex systems which work have evolved from simple systems that worked"
tags: ["minimum-viable-automation", "galls-law", "automation-spec", "exception-log", "prioritization"]
updated: "2026-12"
---

## The Core Idea

The automation most likely to still be running a year from now is one small enough that you can see whether it works. Build one trigger and one action near the money, prove it, and let real exceptions tell you what to add. The elaborate flowchart with twelve branches designed on day one usually breaks somewhere no one is looking.

## The Baseline

In *Systemantics*, John Gall set out a series of wry observations about how systems behave. The best known has become Gall's Law: a complex system that works turns out, on inspection, to have grown from a simple system that worked. The other half matters as much. A complex system designed from scratch tends not to work, and patching it rarely rescues it; you have to go back and begin with something simple that functions.

Gall was writing about systems in general, from institutions to machines. Software teams adopted the idea widely, and it maps neatly onto marketing automation, where modern tools make it easy to draw far more logic than anyone has tested.

## The Upgrade

Gall's Law tells you to start simple. It does not say what "simple" looks like for a marketer, which automation to start with, or when you have earned the right to add complexity. Three tools answer those questions.

### Tool 1: choose the first automation with two scores

List your candidates and score each.

| Score | Closeness to revenue | Monthly volume |
| --- | --- | --- |
| 3 | The person has asked to buy, book or get a price | Happens most days |
| 2 | The person has shown interest but not asked | Happens most weeks |
| 1 | No buying signal yet, or after-sale housekeeping | Happens a few times a month |

Multiply the two. Start with the highest product. Closeness matters because a fix near the sale shows up in revenue quickly; volume matters because a rarely fired automation gives you too few cases to judge. If two candidates tie, choose the one with the simpler trigger.

### Tool 2: the one-page spec

```text
MINIMUM VIABLE AUTOMATION SPEC
Name:            ______________________________
Trigger (one):   When ________________________ happens
Action (one):    Then ________________________ within ____ minutes
Owner (one):     ______________ checks it weekly and fixes it when it breaks
Success metric:  ______________ now ____  ->  target ____ by ________
Out of scope:    ______________________________ (handled by hand for now)
Review date:     ______________
```

The limit of one of each is deliberate. If you find yourself writing "and" in the trigger or action line, you are describing two automations. The out-of-scope line is where every "but what about" goes, so the idea is captured without being built.

### Tool 3: the exception log and the three-strikes rule

Once live, keep a plain list:

```text
Date | What happened | What the automation did | What should have happened
```

The rule: **a new branch is added only after the same exception has appeared three times.** One odd case is handled by hand. Two is a coincidence to watch. Three is a pattern worth building for. This stops you spending an afternoon engineering for something that happens twice a year, and it means each branch you do add is backed by evidence.

One override: if a single exception could harm a customer or break a legal or consent rule, such as messaging someone who has opted out, fix it immediately. Three strikes applies to inconvenience, not to harm.

## How to Apply It

1. **Brainstorm five to eight candidate automations.** Phrase each as "when X, then Y".
2. **Score and multiply** closeness by volume. Circle the top one.
3. **Fill in the spec.** Write the current value of your success metric before building, or you will have nothing to compare against.
4. **Build only what the spec says.** Use whatever tool you already have. Test it with your own details first.
5. **Start the exception log on launch day** and put it somewhere the owner and anyone handling leads can add a line.
6. **Review on the date in the spec.** Check the metric, count repeated exceptions, and add at most one branch.
7. **Choose a second automation** only once the first has met its target or you understand why it has not.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Commercial Cleaning serves offices and clinics. The operations lead, Dana, has sketched a 14-step nurture flow and has not launched it in three months. She sets it aside and scores four candidates:

| Candidate | Closeness | Volume | Product |
| --- | --- | --- | --- |
| When a quote form is submitted, create a call task for the estimator | 3 | 3 | 9 |
| When a guide is downloaded, start a five-email series | 1 | 2 | 2 |
| When a contract is 60 days from renewal, alert the account manager | 3 | 1 | 3 |
| When a site walk-through is completed, send a thank-you message | 2 | 2 | 4 |

The quote-form task wins. Her spec:

- **Trigger:** a quote request form is submitted.
- **Action:** create a task for the estimator with the form answers attached and send a notification to the estimator's phone, within one minute.
- **Owner:** Dana.
- **Success metric:** share of quote requests called within one business hour, now 40 percent, target 80 percent in 30 days.
- **Out of scope:** after-hours requests, existing customers, requests outside the service area.

It goes live in an afternoon. After 30 days, 71 of 90 requests were called within the hour, about 79 percent. The exception log holds nine entries. Five say the same thing: the request came from a current client and should have gone to the account manager, not the estimator. Two are after-hours requests. Two are one-offs.

The existing-client exception has cleared three strikes, so Dana adds one branch: if the email matches a current client, assign the task to the account manager. After-hours stays on the watch list at two. Nothing else changes.

## Common Mistakes

- **Starting with the most interesting automation.** Nurture sequences are fun to design and far from revenue. Score first, then build.
- **Launching without a baseline number.** Record the metric before you build so the result means something.
- **Adding branches for imagined cases.** Put the "what if" in the out-of-scope line and wait for the log to confirm it.
- **Leaving the owner blank because it is small.** Small automations fail silently too. One name, one weekly check.
- **Applying three strikes to harm.** Anything involving consent, opt-outs or wrong information to a customer gets fixed the first time.

## Action Step

Write four "when X, then Y" candidates, score each on closeness to revenue and volume, and fill in the one-page spec for the winner, including today's value of the success metric. Fifteen minutes, one page.

## Quiz

### Q1. Which candidate should a business with steady daily inquiries build first?
- [ ] A birthday greeting sent to past customers once a year
- [ ] A six-branch nurture sequence for newsletter subscribers
- [x] A task and alert for the salesperson whenever a pricing request comes in
- [ ] A quarterly reminder to update the email footer

**Why:** A pricing request scores highest on both closeness to revenue and volume, so it gives the fastest, clearest evidence of whether the automation works.

### Q2. In the first month your automation hits one odd case: a lead submitted the form twice and got two tasks. No one was harmed. What does the three-strikes rule say?
- [ ] Rebuild the automation with duplicate detection straight away
- [ ] Pause the automation until the cause is understood
- [ ] Ignore it and do not record it
- [x] Handle it by hand, log it, and build a branch only if it recurs twice more

**Why:** A single harmless exception is not yet a pattern; logging it keeps the evidence while avoiding complexity built for a rare case.

### Q3. Your draft spec says: "Trigger: when a form is submitted or a call is missed. Action: send a text and create a task and add to the newsletter." What is the problem?
- [x] It describes several automations at once, so you will not know which part works or fails
- [ ] It has too few actions to be worth building
- [ ] A spec should not name the channels used
- [ ] Triggers should always be based on time, not events

**Why:** The spec allows one trigger and one action so the result is easy to judge; each "and" or "or" is a separate automation to be specified and proven on its own.
