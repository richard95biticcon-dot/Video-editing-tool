---
id: "analytics-attribution/reconcile-analytics-with-backend-sales"
title: "Reconcile Before You Report: Make Your Analytics Agree With Your Bank Account"
track: "analytics-attribution"
module: 2
order: 4
level: "beginner"
summary: "Run a 15-minute weekly check of analytics and ad platforms against real sales, and rule out broken plumbing before explaining any surprising number."
objectives:
  - "Rank your data sources in a source-of-truth hierarchy and say which one settles each metric"
  - "Run a weekly reconciliation with a tolerance band set from your own history"
  - "Work through a five-step plumbing checklist before attaching a marketing explanation to a sharp move"
builds_on:
  - "Established practice: payment and order records as the system of record"
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: Twyman's law"
tags: ["data-reconciliation", "source-of-truth", "data-quality", "twymans-law", "reporting"]
updated: "2026-12"
---

## The Core Idea

Your payment records say what happened. Analytics and ad platforms offer estimates of it, each built with different rules and different blind spots. Compare them on a schedule so you know their normal gap, and when a number suddenly looks remarkable, suspect the measurement before you credit the marketing.

## The Baseline

This lesson joins a habit from finance to a warning from experimentation.

The habit is the **system of record**. Finance teams treat one system as the authority for each kind of fact, and for sales that is the place money is recorded: the payment processor and the order or billing system. Everything else is a copy or an estimate.

The warning is **Twyman's law**, usually credited to Tony Twyman and brought to a wide digital audience by Ron Kohavi, Diane Tang and Ya Xu in *Trustworthy Online Controlled Experiments*. Its message is that a figure which looks unusually interesting or different is more likely to be a mistake than a discovery. The authors apply it to experiments; the same reflex belongs in marketing reporting.

## The Upgrade

Neither changes a Monday report by default, because nobody has written down which source wins, how much disagreement is normal, or what "look for the bug" means in steps. Three tools close that gap.

### Tool 1: the source-of-truth hierarchy

When two systems disagree about the same metric, the higher one wins.

| Rank | Source | Settles | Known blind spots |
| --- | --- | --- | --- |
| 1 | Payment processor or bank | Money received, refunds, chargebacks (payments reversed by the buyer's bank) | No marketing context |
| 2 | Store, billing system or CRM (customer database) | Orders, customers, products, new versus returning | Orders not yet paid, test orders |
| 3 | Analytics tool | On-site behavior, traffic source of tracked visits | Blocked scripts, declined consent, cross-device journeys |
| 4 | Ad platforms | Spend, impressions, clicks on their own ads | Each claims conversions by its own rules, so totals overlap |

Ad platforms remain the record for spend and analytics for on-site behavior. Neither is the record for revenue.

### Tool 2: the weekly reconciliation with a tolerance band

Every week, for the same seven days, write down orders and revenue from ranks 1 to 3 and the conversions claimed by each ad platform. Calculate the capture rate:

```text
Capture rate = orders recorded by analytics / orders in the store or billing system
```

The lower sources will not match the higher ones. What matters is that the gap is **stable**. Take the capture rate for your last eight weeks, find its usual range, and set that as your tolerance band. A week inside the band needs no comment. A week outside it is a plumbing alert, whatever revenue did.

### Tool 3: the five-step plumbing checklist

Run this whenever a reported number moves sharply or leaves the band, before anyone writes an explanation.

1. **Same thing, same period?** Confirm matching dates, time zones, currency and tax or shipping treatment, and that the period is complete.
2. **Did the system of record move too?** If payments are flat while analytics revenue jumped, you have a measurement event, not a market event.
3. **What changed in the tracking?** Check for a site release, a new checkout or payment option, a consent banner change, an edited tag, or a new app or plugin.
4. **Duplicates or gaps?** Compare unique order IDs with event counts. Look for purchase events (the signal a page sends to analytics when an order completes) firing twice on a reloaded confirmation page, test orders, or a payment method that never returns the buyer to the confirmation page.
5. **Did a definition change?** Check for an altered attribution setting, a newly counted conversion event, a changed filter, or internal and bot traffic getting through.

Only when all five come back clean does the number earn a marketing story.

## How to Apply It

1. **Write your hierarchy.** Name the actual systems at each rank for your business and the metrics each one settles.
2. **Build a four-row sheet,** one row per source, with a column per week for orders and revenue.
3. **Backfill eight weeks** and calculate the weekly capture rate.
4. **Set the tolerance band** from the range you see, and write it at the top of the sheet.
5. **Pick a fixed weekly slot,** before the report goes out, to add the new column.
6. **Report revenue from rank 1 or 2 only.** Lower-ranked figures are labeled as estimates.

## Worked Example

*Hypothetical business; numbers are illustrative.* Roxbury Picturehouse is an independent cinema that sells tickets through its online box office. Its marketer, Dario, has reconciled for two months. Analytics normally records 86 to 91 percent of box-office orders, so that is the band.

One Monday the analytics dashboard shows last week's revenue up 38 percent. A new video ad launched the same week, and the founder is ready to double its budget. Dario fills in the sheet first.

| Source | Orders | Revenue |
| --- | --- | --- |
| Payment processor | 409 | $51,900 |
| Box-office system | 412 | $52,300 |
| Analytics | 498 | $63,400 |
| Ad platforms, summed | 571 claimed | n/a |

Capture rate is 498 divided by 412, or 121 percent. Analytics cannot honestly see more orders than exist, so the checklist starts.

Step 1: dates and currency match. Step 2: box-office revenue is up 3 percent on the prior week, not 38. Step 3: the release log shows a new order-confirmation page went live on Wednesday, with a "view your tickets" button that customers reopen on the night. Step 4: analytics holds 498 purchase events but only 371 unique order IDs. Customers returning to the page are firing the purchase event again.

The true picture: a 3 percent week, a duplicate-event bug, and underlying capture of 371 out of 412, or 90 percent, inside the band. The developer changes the page so the event fires once per order ID. The video ad gets a normal evaluation, and because ad platforms received the same duplicated events, their claims for the week are marked unreliable.

## Common Mistakes

- **Trying to make every source match.** They measure differently by design. Aim for a known, stable gap and investigate changes in it.
- **Reconciling only when something looks wrong.** Without a history you have no band, so you cannot tell an unusual gap from a normal one. Do it weekly.
- **Checking plumbing only for bad news.** A surprising rise deserves the same suspicion as a surprising fall, and gets it far less often.
- **Adding up ad platform conversions.** Several platforms can claim the same order. Their sum is not a sales figure.

## Action Step

Create the four-row sheet and fill in last week only: orders and revenue from your payment processor, your store or billing system and your analytics tool, plus conversions claimed by each ad platform. Calculate the capture rate and note the largest gap you see.

## Quiz

### Q1. Analytics shows revenue down 25 percent week on week. The payment processor shows it down 2 percent. What is the right next move?
- [ ] Pause the campaigns that analytics shows declining
- [ ] Report the 25 percent drop and look for a creative fatigue explanation
- [ ] Average the two figures and report a 13 percent decline
- [x] Treat it as a tracking problem and check what changed

**Why:** The system of record barely moved, so sales did not fall by a quarter. The gap between sources changed, which points to measurement, and step 3 of the checklist is where to look.

### Q2. Your capture rate has sat between 84 and 89 percent for two months. This week it is 87 percent and analytics revenue is up 20 percent. How should you read that?
- [ ] The rise is probably a bug, because large moves are always errors
- [x] The gap is normal, so the rise is probably real
- [ ] The capture rate should be 100 percent, so nothing can be concluded
- [ ] The tolerance band needs widening

**Why:** A capture rate inside the band means the plumbing is behaving as usual. Twyman's law says to check first, not that every large move is false; here the check passes.

### Q3. Three ad platforms report 120, 95 and 60 conversions for a week in which your store recorded 180 orders. What is the sound conclusion?
- [x] The platforms are claiming overlapping orders under their own rules, so their sum is not a count of sales
- [ ] The store is missing 95 orders
- [ ] Ads drove every order that week, plus some that are still processing
- [ ] The platform with the highest count deserves the most budget

**Why:** Ad platforms rank lowest for sales because each credits itself by its own rules. A total above real orders shows double claiming, not hidden revenue.
