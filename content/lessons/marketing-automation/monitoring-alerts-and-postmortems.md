---
id: "marketing-automation/monitoring-alerts-and-postmortems"
title: "Catch Silent Failures With Monitoring, Alerts and Blameless Postmortems"
track: "marketing-automation"
module: 8
order: 3
level: "advanced"
summary: "Give each critical automation a heartbeat check, an owned error inbox and a weekly test lead, and close every failure with a one-page postmortem that changes the system."
objectives:
  - "Set heartbeat thresholds that alert when a critical automation drops to zero or spikes"
  - "Route errors and weekly test-lead results to a named owner who acts on them"
  - "Write a one-page blameless postmortem that ends in a single system change"
builds_on:
  - "Google — Site Reliability Engineering: blameless postmortems as a way to learn from failure"
tags: ["monitoring", "alerts", "postmortems", "reliability", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

A broken automation rarely announces itself. A form stops passing leads to the CRM, and what you see is nothing: no error on screen, no angry email, just a quiet week. Silence looks the same as a slow month, which is why these failures run for days. You need the system to tell you when nothing is happening, and you need a way to learn from each break without anyone hiding it.

## The Baseline

Google's Site Reliability Engineering practice, described in the book of the same name by members of its reliability teams, treats failure as a normal property of complex systems. Two habits from it matter here.

One is monitoring: watch a small number of signals that reflect what users experience, and alert a human only when action is needed, because alerts that cry wolf get ignored.

The other is the **blameless postmortem**, an approach the book itself traces to healthcare and aviation. After an incident, the team writes down what happened, the impact, the causes and the follow-up actions. The working assumption is that people acted reasonably with the information they had, so the question is never who made the mistake. It is what about the system allowed the mistake to cause harm. The reasoning is practical: if people are punished for incidents, they stop reporting them, and the organization loses the information it needs.

## The Upgrade

That practice was built for engineers running servers with dedicated tooling. A marketing team has a CRM, a few connected tools and no on-call rota. Here is the same thinking at that size, in four parts.

### 1. A heartbeat for each critical automation

A heartbeat is the volume you expect when things are healthy. Mark an automation critical if it touches a new lead, a booking or a payment; most accounts have five to ten.

For each, look at the last eight weeks and write down the normal daily range. Then set two alerts:

| Alert | Rule | What it usually means |
| --- | --- | --- |
| Flatline | Zero entries for longer than your longest normal quiet gap | A form, integration or trigger broke |
| Spike | Entries above about three times the normal daily high | A loop, a duplicate import or spam |

The flatline window matters. If you normally get leads every weekday, alert after one working day at zero. If you get three a week, daily alerts will fire constantly; use a seven-day window instead.

Most platforms can do this with a scheduled report or a saved count that emails you. If yours cannot, a recurring ten-minute check each Monday against the numbers in a sheet is a legitimate heartbeat.

### 2. One error inbox, one owner

Tools already send failure notices: bounced integrations, failed webhooks, rejected sends. They usually go to whoever created the account. Redirect all of them to a single shared address or channel, and name one person who clears it each working day, with a backup for holidays. Each notice gets one of three outcomes: fixed, ticketed with a date, or silenced because it is noise. An inbox nobody empties is worse than none, because it creates false comfort.

### 3. A weekly test lead

Volume checks miss failures that still produce volume, such as leads arriving with no source or routed to a departed employee. Once a week, submit a clearly labelled test lead through **every** entry point: each form, the chat, the booking page, the phone line. Confirm four things: the record was created, the source is filled, the owner is correct, and the first message arrived. Fifteen minutes, same day each week, results logged in one line per entry point.

### 4. The one-page postmortem

Write one whenever a failure reached a real customer or lead, within three working days.

```
What happened (two sentences, no names):
Impact: who was affected, how many, for how long
Timeline: started / detected / fixed
How we found out:
Why it was possible (ask "why" until you reach a
  missing check, unclear ownership or risky default):
What went well:
The ONE system change: what, owner, due date
```

Two rules keep it useful. Write roles, not names: "the form was edited" rather than who edited it. And commit to exactly one change that makes the failure impossible or quickly visible. "Be more careful" is not a system change. A new alert, a required field, or a line added to your pre-launch checklist is.

Track one number over time: **time to detect**, the gap between "started" and "detected". Your monitoring is working when it shrinks, and when "how we found out" stops being "a customer told us".

## How to Apply It

1. **List your critical automations** and record each one's normal daily range.
2. **Set flatline and spike alerts**, or schedule the Monday manual check if alerts are unavailable.
3. **Redirect every tool's failure notices** to one inbox and name its owner and backup.
4. **Write the test-lead route**: every entry point and the four confirmations.
5. **Run the first test lead today.** It often finds something.
6. **Save the postmortem template** where the team can reach it, and agree the trigger: any failure that reached a real person.

## Worked Example

*Hypothetical business; numbers are illustrative.* Cedar Lane Music School teaches evening instrument lessons to adults. Its trial-lesson form normally produces 6 to 14 requests on a weekday.

On a Thursday the marketer adds a "preferred instrument" dropdown to the form. The integration to the CRM expects the old field layout and begins rejecting every submission. People still see the thank-you page. Failure notices go to a former contractor's address.

Nobody notices until the following Wednesday, when a teacher remarks that trials seem slow. Four working days and, based on the form tool's own log, 41 requests are affected. The team recovers them from that log and calls each with an apology.

The postmortem records detection as "a teacher's hunch" and time to detect as four working days. The cause chain ends at two gaps: no volume alert, and error notices going nowhere. They pick one change, a flatline alert after one working day at zero trial requests, with the office manager as owner. Moving the error notices becomes a separate ticket with its own date. The marketer who edited the form wrote the report herself, which is the point of leaving blame out.

## Common Mistakes

- **Alerting on everything.** Ten alerts a day teach people to ignore all of them. Alert only on critical automations and only when someone must act.
- **Counting sends, not entries.** Messages can keep flowing to people already inside while no one new enters. Monitor entries.
- **Using your real details for test leads.** You will be deduplicated or treated as a known contact. Use fresh, labelled test details and remove them afterwards.
- **Ending a postmortem with five action items.** Lists that long do not get done. One change, one owner, one date.
- **Naming the person.** The next incident will be reported later, or not at all.

## Action Step

Choose your single most important lead-capture automation. Write down its normal daily range from the last eight weeks, decide the flatline window, and set the alert or the calendar check now. Then send one test lead through that entry point and confirm the four things.

## Quiz

### Q1. Your demo-request automation normally receives two or three entries a week. Which flatline alert makes sense?
- [ ] Alert after one hour at zero
- [ ] Alert after one day at zero
- [x] Alert after about a week at zero
- [ ] No alert; low-volume automations cannot be monitored

**Why:** The window should exceed your longest normal quiet gap; with a few entries a week, daily alerts would fire constantly and be ignored.

### Q2. A postmortem draft concludes: "Jordan forgot to retest the form; Jordan will be more careful." What is wrong with it?
- [ ] Nothing; it identifies the cause clearly
- [ ] It should name Jordan's manager as well
- [ ] It is too short to be useful
- [x] It blames a person and changes nothing in the system, so the same failure stays possible

**Why:** A blameless postmortem asks what allowed the mistake to cause harm and ends in a system change, such as a required retest step or an alert.

### Q3. Entries to your quote automation look normal, but a weekly test lead shows records arriving with no owner. What does this show?
- [x] Volume monitoring cannot catch failures that still produce volume, which is why the test lead exists
- [ ] The heartbeat thresholds are set too wide
- [ ] The test lead was submitted incorrectly
- [ ] The error inbox owner missed a notice

**Why:** Heartbeats detect too little or too much activity; only an end-to-end test reveals records that arrive but are wrong.
