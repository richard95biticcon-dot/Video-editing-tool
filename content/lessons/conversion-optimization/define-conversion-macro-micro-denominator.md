---
id: "conversion-optimization/define-conversion-macro-micro-denominator"
title: "Define the Conversion Before You Try to Raise It: Macro Goals, Micro Steps and the Right Denominator"
track: "conversion-optimization"
module: 1
order: 1
level: "beginner"
summary: "Write a one-page definition of what counts as a conversion, who counts as a visitor and what each visitor is worth, so a rising rate can never hide falling value."
objectives:
  - "Write a conversion definition that names one macro action, its micro-steps and the exact denominator"
  - "Check whether a micro-step really leads to the macro action before you optimize for it"
  - "Use value per visitor to catch a higher conversion rate that brings in less money"
builds_on:
  - "Avinash Kaushik — Web Analytics 2.0 and the Occam's Razor blog: macro and micro conversions"
tags: ["conversion-rate", "analytics", "micro-conversions", "value-per-visitor", "measurement"]
updated: "2026-12"
---

## The Core Idea

A conversion rate is a fraction, and both halves are choices somebody made. Change what you count on top or who you count underneath and the same page reports a different number. Until those choices are written down, two people can look at one page and argue about two different rates, and a "win" can be nothing more than a change of definition.

## The Baseline

Avinash Kaushik, in *Web Analytics 2.0* and on his Occam's Razor blog, separates two kinds of outcome. A **macro conversion** is the main thing the site exists to produce: an order, a booked consultation, a paid subscription. **Micro conversions** are the smaller actions that show a visitor moving toward it or getting value in another way: viewing a product, starting a form, joining an email list, downloading a guide.

His point is that most visitors on most sites will not complete the macro conversion on a given visit. If you measure only that one outcome, you ignore nearly everything the rest of your visitors did, and you have nothing to learn from on a page where the main outcome is rare. Micro conversions give you more signal and a fuller picture of what the site is worth.

## The Upgrade

The distinction is right, but in practice it gets used loosely. Teams pick whichever micro-step moved this month and call it progress. The fix is a **conversion definition sheet**: one page, four parts, written before any optimization work starts.

### Part 1: One macro action, stated so it can be counted

Not "sales" but "a first paid order completed, confirmation page reached." If refunds or cancelled bookings are common, say whether they are subtracted.

### Part 2: Up to three micro-steps, each one proven

A micro-step earns its place only if it passes two checks in your own data:

- **Path check.** Do most people who complete the macro action do this step first?
- **Separation check.** Do visitors who take the step complete the macro action at a clearly higher rate than visitors who do not?

A step that fails either check is an activity, not a micro conversion. Video plays and scroll depth often fail. Passing shows association, not cause, so treat a micro-step as an early indicator and still judge changes by the macro action.

### Part 3: A stated denominator

Two decisions. A session is one visit; a unique visitor is one person, however many visits they make.

| Decision | Options | What changes |
| --- | --- | --- |
| Unit | Unique visitors or sessions | Someone who visits three times and buys once is one conversion from one visitor, or one from three sessions. Session rates come out lower whenever people visit more than once before acting. |
| Scope | All traffic or qualified traffic | Qualified traffic leaves out people who could never convert: existing customers logging in, staff, visitors from places you do not serve. |

Neither choice is wrong. Mixing them is. Pick one unit and one scope per page and keep them. Because consent choices and browser limits make "unique visitor" an estimate, compare periods measured the same way and distrust small differences.

### Part 4: Value per visitor

```text
Value per visitor = revenue (or gross margin) from the page's conversions / visitors in the denominator
                  = conversion rate x average value per conversion
```

This is the guard. A change that raises the rate while lowering the value of each conversion shows up here as flat or negative. Gross margin is revenue minus the direct cost of what was sold; use it if you know it. For lead generation, count qualified leads (enquiries that fit the customers you can actually serve) and multiply by your estimated value per qualified lead.

**Decision rule:** a change counts as an improvement only if value per visitor rises, or holds while the rate rises. A higher rate with lower value per visitor is recorded as a loss.

## How to Apply It

1. **Pick one page** and write its macro action in a sentence a stranger could count from.
2. **List candidate micro-steps** in the order a visitor meets them. Keep at most three.
3. **Run the two checks** using the last 60 to 90 days of data: see what share of converters took the step, then compare the macro conversion rate of visitors who took it with that of visitors who did not. Drop any step that fails.
4. **Choose the unit and scope** of the denominator and write down what is excluded and why.
5. **Calculate value per visitor** for the same period. This is your baseline.
6. **Put the sheet where reports are made** and report rate and value per visitor side by side.

```text
CONVERSION DEFINITION SHEET
Page:
Macro action (counted when...):
Micro-step 1 / path check / separation check:
Micro-step 2 / path check / separation check:
Micro-step 3 / path check / separation check:
Denominator unit (visitors or sessions):
Denominator scope (what is excluded):
Baseline rate:            Baseline value per visitor:
```

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhollow Candle Co. sells hand-poured candles online and sends paid social traffic to one landing page. The founder reports a 2.0% conversion rate; the freelancer running ads reports 1.3%. Both are right: she counts unique visitors, he counts sessions.

They fill in the sheet. Macro action: a first paid order. Denominator: unique visitors, excluding logged-in customers. Candidate micro-steps: watching the making-of video, adding to cart, joining the email list. The video fails the separation check, since watchers buy at about the same rate as non-watchers. It is dropped.

Baseline month: 10,000 qualified visitors, 200 orders, average first order $42. Revenue $8,400, value per visitor $0.84.

Then a pop-up offering 30% off a set of three mini candles goes live. Next month: 10,000 visitors, 260 orders. The rate is 2.6%, up nearly a third. But the average first order falls to $29. Revenue is $7,540 and value per visitor is $0.75.

Under the old habit this is a celebrated win. Under the sheet it is a loss, and the next question is a better one: do mini-set buyers come back for full-size orders often enough to make up the gap? That is now something to measure, not assume.

## Common Mistakes

- **Optimizing a micro-step nobody checked.** Run the path and separation checks first; clicks that do not lead to orders are decoration.
- **Switching denominators between reports.** Write the unit and scope on the sheet and never compare a visitor rate to a session rate.
- **Counting everyone.** If a third of visitors are customers checking an order, your rate describes a mix you cannot improve. Exclude them and say so.
- **Reporting the rate alone.** Always show value per visitor beside it.
- **Tracking ten micro-steps.** Three is the limit. More than that and one of them will always be up.

## Action Step

Open a blank document and fill in the conversion definition sheet for your single most important page. Leave the two checks blank if you do not have the data yet, but write the macro action, the denominator unit and scope, and last month's rate and value per visitor. Send it to one colleague or client and ask whether they would have counted the same way.

## Quiz

### Q1. A new discount banner lifts a page's conversion rate from 3% to 4%, while average order value drops from $60 to $40. What should you conclude?
- [ ] It is a win, because more visitors became customers
- [ ] Nothing, because rate and order value cannot be compared
- [x] Value per visitor fell from $1.80 to $1.60, so it is a loss unless later purchases make up the difference
- [ ] The denominator must have been measured wrongly

**Why:** Rate multiplied by average value gives value per visitor, which dropped. The higher rate hides lower-value conversions, exactly what the sheet is designed to catch.

### Q2. Visitors who use your size-guide tool buy at the same rate as visitors who never open it. How should you treat size-guide opens?
- [x] As an activity, not a micro conversion: it fails the separation check
- [ ] As your primary metric, since it happens far more often than orders and so gives more signal
- [ ] As proof the size guide should be made more prominent
- [ ] As a macro conversion for mobile visitors only

**Why:** A micro-step must be associated with a clearly higher rate of the macro action. One that shows no separation tells you nothing about progress toward the sale.

### Q3. Your agency reports a 1.1% rate and your own dashboard shows 1.9% for the same page and month. What is the most useful first step?
- [ ] Average the two numbers and report 1.5%
- [ ] Trust the lower number, to be safe
- [ ] Ask the agency to switch analytics tools
- [x] Compare the two definitions: the counted action, visitors versus sessions, and which traffic is excluded

**Why:** Differences like this usually come from different numerators or denominators, not from an error. Agreeing on one written definition removes the argument.
