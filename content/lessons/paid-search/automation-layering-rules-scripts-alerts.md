---
id: "paid-search/automation-layering-rules-scripts-alerts"
title: "Layer Your Own Automation on Top of Google's With Rules, Scripts and Alerts"
track: "paid-search"
module: 8
order: 4
level: "advanced"
summary: "Build a five-part safeguard stack, ranked by damage and likelihood, that catches expensive failures in automated campaigns before they drain the budget."
objectives:
  - "Rank account risks by damage and likelihood to decide which safeguard to build first"
  - "Specify five safeguards with a trigger, a threshold and a response for each"
  - "Decide which responses a machine may take alone and which stay with a person, including when AI writes the script"
builds_on:
  - "Frederick Vallaeys — Unlevel the Playing Field: automation layering"
tags: ["paid-search", "automation", "scripts", "alerts", "account-safeguards"]
updated: "2026-12"
---

## The Core Idea

Automated bidding works toward the goal you gave it using the data it receives. It has no idea that your landing page went down at midnight or that a tag stopped firing, and it will keep spending through both. A thin layer of your own checks, watching for the handful of failures that cost real money, is cheap insurance on every automated campaign.

## The Baseline

In *Unlevel the Playing Field*, Frederick Vallaeys describes **automation layering**: advertisers stack their own automations on top of the platform's. The platform's system handles bids and matching at a speed no person can. Your layer watches it, constrains it and pulls it back toward what the business needs, using tools such as automated rules, scripts and alerts. His argument is that when every advertiser has the same platform automation, the advantage lies in what you add around it.

The concept is sound. For a one-person team it also raises an awkward question: which automations, built in what order, and how much should they be allowed to do without asking?

## The Upgrade

Three pieces make the concept buildable.

### 1. A starter stack of five safeguards

| Safeguard | Trigger | Starting threshold | Response |
| --- | --- | --- | --- |
| Budget pacing | Month-to-date spend against the expected pace for the day of the month | 15% ahead or behind | Alert; pause labeled campaigns only at the hard monthly cap |
| Anomaly alert | Yesterday's spend or conversions against the average of the same weekday over four weeks | 40% above or below, or zero conversions | Alert |
| Broken destination | Each ad's landing page returns an error or cannot be loaded | Any failure, confirmed on a second check | Pause the affected ads and alert |
| Negative conflict | A negative keyword blocks an active keyword | Any | Alert |
| Tracking heartbeat | Days since each primary conversion action last recorded a conversion | Three times its normal gap | Alert |

Thresholds are starting points. Tighten or loosen them after a month so you get an alert you act on, not one you learn to ignore.

### 2. Build in order of risk

Score each failure from 1 to 5 on **damage** (what it costs per day unnoticed) and 1 to 5 on **likelihood** (how often it has happened or nearly happened to you). Multiply. Build the highest score first, and do not build the next until the first has run cleanly for two weeks.

### 3. The line between machine and human

A machine may act alone only when all three are true:

- **Certain:** the condition is a fact, not a judgment. A page returning an error is a fact. "Performance looks weak" is a judgment.
- **Reversible:** the action can be undone in one click with nothing lost. Pausing is reversible. Changing a target alters what bidding aims for and takes weeks to judge.
- **Urgent:** every hour of delay costs money.

Everything else gets an alert and a person. By this rule, only the broken destination check and the hard budget cap earn the right to pause anything.

### Using an AI assistant to write scripts

AI assistants make scripts available to people who do not code, and also make it easy to run code you do not understand on a live account. Use this routine:

```text
1. Ask for the script in log-only mode: it reports what it would do and changes nothing.
2. Ask it to list every line that changes the account, in plain words.
3. Limit it to campaigns carrying one label you apply by hand.
4. Run it in the platform's preview mode and read the log.
5. Keep it in log-only mode for two weeks and compare its alerts with reality.
6. Only then enable the single change you approved in the rule above.
```

Never paste passwords or access keys into a chat, and re-run the preview whenever the script is edited.

## How to Apply It

1. **List past incidents.** Write down every costly surprise in the account over the last year.
2. **Score the five risks** on damage and likelihood, and rank them.
3. **Build the top safeguard** with the simplest tool that works: a built-in rule or alert before a script.
4. **Route alerts to one place** you check daily, with the campaign name and the number that tripped in the subject line.
5. **Write a response note** for each alert: who looks, what they check, what they may do.
6. **Review monthly.** Count alerts that led to action against alerts that did not, and adjust thresholds.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ridgeback Movers runs search campaigns in three cities on about $24,000 a month, managed by one marketer alongside other duties. Each city has its own landing page.

| Risk | Damage | Likelihood | Score |
| --- | --- | --- | --- |
| Broken destination | 5 | 3 | 15 |
| Tracking stops | 4 | 3 | 12 |
| Budget overrun | 3 | 3 | 9 |
| Spend or conversion anomaly | 3 | 2 | 6 |
| Negative conflict | 2 | 2 | 4 |

Broken destination ranks first because a website rebuild is planned and a dead page wastes a whole city's daily spend, roughly $270. The marketer has an AI assistant draft a link-checking script, runs it in log-only mode limited to campaigns labeled "guard", and confirms over two weeks that it flags nothing falsely. Then pausing is enabled.

Next comes the tracking heartbeat. Quote-form conversions normally arrive several times a day, so the threshold is set at one full day without any. It alerts only; a person decides what to do, because the fix may involve excluding data from bidding.

Three weeks later the rebuild changes one city's page address. The script finds the error on its morning run, confirms it on a second check, pauses that city's ads and sends an email. The marketer updates the address and re-enables the ads before lunch. Without the check, the fault would have surfaced at the next weekly review.

## Common Mistakes

- **Building all five at once.** You will not know which one is misfiring. Add one at a time.
- **Letting scripts change bids or targets.** That fights the platform's bidding and muddies every later comparison. Keep automatic actions to reversible stops.
- **Alerts that fire daily.** People stop reading them. Raise the threshold until an alert means something.
- **Running AI-written code unread.** Insist on log-only mode and a plain-language list of changes first.
- **No owner for the alert.** An alert nobody is responsible for is decoration. Name the person and the response.

## Action Step

Draw the five-row risk table for your account and score damage and likelihood from your own history. Circle the top row and write its trigger, threshold, response and owner on one line. That line is the brief for your first safeguard.

## Quiz

### Q1. A script detects that conversions fell 45% yesterday. Under the machine-and-human rule, what should it be allowed to do?
- [ ] Raise the cost-per-acquisition target to recover volume
- [ ] Pause the campaign until someone investigates
- [ ] Switch the bid strategy to manual
- [x] Send an alert and leave the decision to a person

**Why:** A conversion drop is not a certain diagnosis and the candidate responses are not cleanly reversible. It fails the test for automatic action, so it gets an alert.

### Q2. You have time to build one safeguard this month. Tracking has broken twice this year; budget has never overrun. How do you choose?
- [ ] Build budget pacing, because overspending is the most visible failure
- [x] Score damage times likelihood for each and build the higher score
- [ ] Build whichever is quickest to set up
- [ ] Build both at once at loose thresholds

**Why:** Ordering by damage times likelihood puts effort where your own history says failures occur. Here that is most likely the tracking heartbeat: a repeated tracking fault outranks an overrun that has never happened.

### Q3. An AI assistant gives you a script that pauses keywords with low conversion rates. What is the right first step?
- [x] Ask for a log-only version, limit it to labeled campaigns and run it in preview
- [ ] Schedule it hourly so it reacts quickly
- [ ] Run it once on the whole account to see what happens
- [ ] Paste in your account login so the assistant can test it for you

**Why:** Log-only mode, a label limit and preview let you see what the code would do before it can change anything. Pausing on low conversion rate is also a judgment, so it may never qualify for automatic action.
