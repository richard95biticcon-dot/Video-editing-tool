---
id: "analytics-attribution/one-page-measurement-plan"
title: "The One-Page Measurement Plan: From Business Objective to Tracked Target"
track: "analytics-attribution"
module: 2
order: 1
level: "beginner"
summary: "Fill in a one-page plan that ties every tracked number to a business objective, a target, a source of record and the action you take on a miss."
objectives:
  - "Translate a business objective into goals, KPIs, targets and segments in the right order"
  - "Name one data source of record for every KPI so two reports never argue about the same number"
  - "Write an if-missed action for each target before the first results arrive"
builds_on:
  - "Avinash Kaushik — Occam's Razor: the Digital Marketing and Measurement Model"
tags: ["measurement-plan", "kpis", "targets", "analytics-foundations"]
updated: "2026-12"
---

## The Core Idea

Decide what you need to know before you decide what to track. A measurement plan is a single page that starts with what the business is trying to achieve and works down to a handful of numbers, each with a target, a place it is read from and a response when it falls short. Without it, whatever the tool offers by default becomes "the metrics".

## The Baseline

Avinash Kaushik's Digital Marketing and Measurement Model, published on his blog Occam's Razor, lays out five steps to complete, in order, before anyone opens an analytics tool:

1. **Business objectives.** Why does this website, campaign or program exist? A short list of answers, in plain business language.
2. **Goals.** The specific things marketing must do for each objective to be met.
3. **KPIs (key performance indicators).** A metric for each goal that shows whether it is being met.
4. **Targets.** The value of each KPI that counts as success, agreed in advance.
5. **Segments.** The groups of people, sources or behaviors worth splitting each KPI by, because the total rarely tells you where to act.

The order is the lesson. Most teams start at step three, picking metrics from a tool's menu, and never connect them upward to an objective or forward to a target.

## The Upgrade

The model tells you what to measure. Two things it leaves implicit cause most of the trouble once the plan meets real reports. Add them as columns.

### Column six: source of record

Every KPI gets exactly one named place its official value is read from. "Bookings" can be read from the booking system, the payment processor, the analytics tool or an ad platform, and all four will give different counts. If the plan does not pick one, each meeting begins with a debate about whose number is right.

Choose the system closest to the money or the customer record.

### Column seven: if missed

For each target, write what you will do when the KPI falls short for a stated length of time. This is the test of whether a KPI deserves its place: if a miss would lead to no action, the number is decoration.

A usable if-missed entry has three parts: the **trigger** (how far below, for how long), the **first check** (what you look at) and the **owner**.

### Write it so it survives a tool change

Define each KPI in plain words, not in a tool's event names. "Paid bookings completed" outlives a platform migration; an event label from one tool does not.

### The template

```text
MEASUREMENT PLAN: [business / program]        Reviewed: [date]   Next review: [date]

Objective (why this exists):
  Goal (what marketing must do):
    KPI (plain-language definition):
    Target (value + period):
    Segments to watch (max 3):
    Source of record (one system):
    If missed (trigger / first check / owner):
```

Limits that keep it to a page: at most three objectives, two goals per objective, one KPI per goal.

## How to Apply It

1. **Get the objectives from the person who owns the profit.** Ask what must be true in twelve months for the marketing to have been worth it. Write down their words.
2. **Write one or two goals under each objective.** Start each with a verb: acquire, convert, retain, increase.
3. **Pick one KPI per goal and define it in a sentence** that someone outside marketing would understand.
4. **Set each target from evidence:** last year's figure, capacity, or the number the budget requires. Record where the target came from.
5. **Choose up to three segments per KPI.** Pick the splits that would change what you do, such as new versus returning or one channel against another.
6. **Name the source of record.** One system per KPI, plus who can pull it.
7. **Fill in if-missed.** If you cannot think of an action, delete the KPI.
8. **Put a review date on the page** and revisit it each quarter.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Paddle Co. runs guided kayak tours from May to September. The owner, Marit, fills in the template in one evening. Two of her entries:

| Field | Entry one | Entry two |
| --- | --- | --- |
| Objective | Fill weekday tours, which run half empty | Sell more through the website and less through resellers who take a commission |
| Goal | Convert more site visitors into weekday bookings | Increase the share of bookings made direct |
| KPI | Seats sold on Monday to Thursday tours as a share of seats available | Direct bookings as a share of all bookings |
| Target | 70 percent for June to August, up from 52 percent last season | 60 percent for the season, up from 45 percent |
| Segments | Locals versus visitors; group size; booking lead time | Reseller by name; tour type |
| Source of record | Booking system seat report | Booking system, channel field |
| If missed | Below 60 percent for two weeks running: check weekday tour page visits and checkout starts in analytics, then test a weekday offer for locals. Owner: Marit | Below 50 percent at the end of June: compare reseller listing prices with site prices and review what the booking page shows first. Owner: Marit |

Filling in the source column exposes a problem immediately. The analytics tool counts booking confirmations, but phone bookings entered by staff never appear there, so it would understate weekday fill. The booking system becomes the record.

The finished page has three objectives and five KPIs. Marit removes eleven widgets from her dashboard that connect to none of them.

## Common Mistakes

- **Starting from the tool's menu.** Default reports answer generic questions. Start with the objective and only then look for the metric.
- **Several KPIs per goal.** When one rises and another falls, nobody knows whether the goal was met. Pick one and move the rest to diagnostics.
- **Targets with no origin.** A round number chosen in a meeting invites argument later. Note the evidence each target came from.
- **Two sources for one KPI.** Reporting ad-platform conversions in one slide and store orders in the next guarantees a dispute. One KPI, one system.

## Action Step

Copy the template into a document and complete it for one objective only. Write the objective in the owner's words, one goal, one KPI with a plain-language definition, a target with its origin, and the source of record. Finish with the if-missed line; if you cannot fill it in, replace the KPI.

## Quiz

### Q1. Your plan lists "newsletter signups" as a KPI, but when you reach the if-missed column you cannot think of anything you would change if signups fell. What should you do?
- [ ] Keep it and write "monitor closely" in the column so the page has no empty cells
- [ ] Raise the target so a miss feels more urgent
- [x] Remove it, or move it to diagnostics, and pick a KPI a miss would change
- [ ] Add two more signup metrics to give a fuller picture

**Why:** A KPI earns its place by changing a decision. If no miss would trigger action, it is a diagnostic at best and should not sit on the one-page plan.

### Q2. A studio reports "new memberships" from its ad platform on Monday and from its billing system on Friday, and the two never match. Which fix follows from the plan?
- [x] Name the billing system as the single source of record for that KPI and use the ad platform only for diagnosis
- [ ] Average the two figures each week
- [ ] Report whichever figure is higher, since some sales are always missed
- [ ] Stop reporting memberships until the tools agree

**Why:** Each KPI gets one source of record, chosen closest to the money. Other systems stay useful for explaining movement, not for the official value.

### Q3. Why should KPI definitions on the plan avoid a specific tool's event names?
- [ ] Tool event names are usually inaccurate
- [ ] Plain language makes the targets easier to hit
- [ ] Stakeholders reading the page are not allowed to see technical details
- [x] Plain definitions still hold when the analytics tool is replaced

**Why:** The plan describes what the business needs to know. Tool setup changes far more often than objectives do, so it belongs in a separate technical document.
