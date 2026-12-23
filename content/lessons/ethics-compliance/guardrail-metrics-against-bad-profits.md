---
id: "ethics-compliance/guardrail-metrics-against-bad-profits"
title: "Pair Every Growth Metric With a Guardrail So Targets Cannot Reward Deception"
track: "ethics-compliance"
module: 8
order: 3
level: "advanced"
summary: "Attach a guardrail metric and a pause-the-campaign tripwire to each growth KPI, so wins bought with customer harm show up in the numbers and stop."
objectives:
  - "Choose a guardrail metric that reveals the specific harm each growth KPI can hide"
  - "Set a tripwire with a threshold, a minimum sample and a named person who pauses the work"
  - "Judge tests and pay incentives on downstream outcomes instead of the first click"
builds_on:
  - "Fred Reichheld — The Ultimate Question: bad profits are earned at the expense of customer relationships"
  - "Robert Cialdini — Pre-Suasion: organisations that deceive customers pay internally through poorer performance, higher turnover and more employee misconduct"
  - "Established experimentation practice: guardrail metrics that a test must not damage"
tags: ["guardrail-metrics", "incentives", "ab-testing", "bad-profits", "measurement"]
updated: "2026-12"
---

## The Core Idea

Most misleading marketing is not written by dishonest people. It is written by honest people chasing a number that goes up when customers are misled. If the only thing you count is sign-ups, the page that confuses people into signing up is, by your own scoreboard, the best page you have. Fix the scoreboard and you remove the reward.

## The Baseline

In *The Ultimate Question*, Fred Reichheld separates good profits from **bad profits**: money earned at the expense of the customer relationship. A sale made by leaving the buyer feeling misled or trapped still appears as revenue, but it produces customers who leave, complain and warn others.

Robert Cialdini adds the internal bill. In *Pre-Suasion* he argues that an organisation that deceives customers damages itself from the inside, through weaker employee performance, higher staff turnover, and more fraud and misconduct by employees, partly because honest people are uncomfortable there and leave.

Together: deception has costs outside and inside the company, and both arrive later than the revenue.

## The Upgrade

Neither idea tells you how to see bad profits in next week's dashboard. The harm is delayed and lands in a different report from the win, so nobody connects them. The upgrade is to connect them deliberately, borrowing a tool from experimentation practice: the **guardrail metric**, a number that a campaign or test is not allowed to damage, whatever it does for the target.

### 1. Pair each growth KPI with the harm it can hide

| Growth KPI | How it can be gamed | Guardrail metric |
| --- | --- | --- |
| Trial or sign-up rate | Unclear terms, preselected options | Refund rate; cancellation in first 30 days |
| Revenue per order | Sneaked add-ons, pressure upsells | Add-on refund rate; chargeback rate |
| Email revenue | Over-sending, misleading subject lines | Spam-complaint rate; unsubscribe rate |
| Lead volume | Bait offers, vague forms | Share of leads who say they did not expect contact |
| Ad click-through | Promises the page does not keep | Complaint rate; average review rating |

### 2. Set a tripwire before launch

A guardrail without a consequence is a chart. Write the tripwire in advance:

```text
Guardrail: ____________   Normal level: ____   Tripwire: ____
Minimum sample before it counts: ____
If crossed: [NAME] pauses the campaign or test within ____ hours.
Restart only after: cause found and written down.
```

Set the threshold from your own normal level plus a tolerance you agree in calm conditions. The minimum sample stops three unlucky refunds from halting a launch. The pause is automatic; the debate happens afterwards.

### 3. Write the guardrail into incentives

If a bonus or an agency fee is paid on gross sign-ups, the guardrail loses every argument. Two changes: pay on a **net** figure, such as customers still active and unrefunded at 60 days, and add a **gate**, meaning results from any campaign that crossed a tripwire do not count toward the target.

### 4. Judge tests downstream

Do not declare an A/B test winner on the first click. Hold the decision until each variant's customers have passed the point where regret shows up, such as the first charge or the refund window, and compare **retained customers**, not starts.

## How to Apply It

1. **List your three to five growth KPIs** and who is rewarded for each.
2. **For each, ask how you would hit it by misleading people.** The answer points to the guardrail.
3. **Find the normal level** of each guardrail from the past 6 to 12 months.
4. **Write the tripwire** using the template, with a named person who has authority to pause.
5. **Put guardrails on the same dashboard** as the KPI, side by side. A guardrail on a separate report goes unread.
6. **Change one incentive** to a net figure with a gate, starting with the next agency brief or bonus cycle.
7. **Set the test-reading rule:** no winner declared before the regret window closes.

## Worked Example

*Hypothetical business; numbers are illustrative.* Verbena is a language-learning app with a seven-day free trial. The growth team tests two trial pages, 10,000 visitors each. Variant A states the annual price in full-size text beside the button. Variant B preselects the annual plan and shows the price in small grey type.

The first-click result:

- A: 400 trial starts (4.0%)
- B: 520 trial starts (5.2%), 30% more than A

On the old rule, B ships. Under the new rule, the team waits 45 days. Guardrails set beforehand: refund rate with a tripwire at 8% of paid customers, chargeback rate with a tripwire at 1%, minimum 100 paid customers.

| | A | B |
| --- | --- | --- |
| Converted to paid (45% of trials) | 180 | 234 |
| Refunds | 9 (5.0%) | 58 (24.8%) |
| Chargebacks | 1 (0.6%) | 9 (3.8%) |
| Retained customers | 170 | 167 |

B crosses both tripwires and is paused. Its 30% lead turned into three fewer retained customers, plus 58 refund conversations, 9 disputes with the card processor, and reviews saying the charge was a surprise. B was also the weaker design under the standards in "Subscriptions Without the Trap: Clear Renewal Terms and Cancellation as Easy as Sign-Up". The guardrail simply made that visible in the team's own numbers.

The growth lead's quarterly target changes from trial starts to customers retained at 60 days.

## Common Mistakes

- **Choosing a guardrail that moves too slowly.** Annual churn cannot pause a two-week campaign. Pick the earliest signal of regret, such as refund requests or complaints.
- **Setting the tripwire after seeing results.** The threshold then gets negotiated upward. Fix it before launch.
- **Treating a low guardrail as proof of honesty.** People who cannot find the refund button do not show up in the refund rate. Guardrails catch harm; they do not replace reviewing the design.
- **Hiding behind averages.** A healthy overall refund rate can conceal one campaign at five times the norm. Break guardrails out by campaign and variant.
- **Removing the gate for a big quarter.** The quarter with the most pressure is the one the gate exists for.

## Action Step

Write your single most important growth KPI at the top of a page. Under it, write the fastest way to inflate it by misleading customers, the guardrail metric that would reveal this, its level over the past six months, and a tripwire with a named person. Add that guardrail next to the KPI on your dashboard today.

## Quiz

### Q1. An agency is paid per lead and delivers twice the usual volume, but sales staff report many leads saying they never asked to be contacted. What change addresses the cause?
- [ ] Ask the sales team to call the leads faster
- [ ] Reduce the fee per lead by half
- [x] Pay on qualified leads and add a gate that excludes any campaign where unexpected-contact reports cross an agreed level
- [ ] Thank the agency and raise next quarter's volume target

**Why:** The fee rewards volume regardless of how it is obtained. A net measure plus a gate removes the reward for misleading sign-ups; a lower fee keeps the same incentive.

### Q2. A subject-line test shows variant B with a much higher open rate after two hours. B's subject implies an order problem that does not exist. What should decide the test?
- [ ] The open rate, since that was the stated goal
- [ ] Whichever variant the team prefers
- [ ] The click rate after 24 hours
- [x] Spam-complaint and unsubscribe rates alongside revenue, and the misleading subject should not have been tested at all

**Why:** Open rate is the first click and is exactly what a misleading subject inflates. The guardrails show the cost, and a deceptive subject line fails the standard before any test.

### Q3. Your refund tripwire is 8% with a minimum sample of 100 paid customers. A new campaign has 12 paid customers and 2 refunds. What should happen?
- [x] Keep running and keep watching: the sample is below the minimum, so the rate does not yet count
- [ ] Pause immediately, because 2 of 12 is about 17%
- [ ] Raise the tripwire to 20% so the campaign can continue
- [ ] Remove the refund guardrail for small campaigns

**Why:** The minimum sample exists so a handful of early refunds does not trigger a pause. The threshold stays where it was set; it applies once the sample is large enough.
