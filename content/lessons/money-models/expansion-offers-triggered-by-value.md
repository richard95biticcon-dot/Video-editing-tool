---
id: "money-models/expansion-offers-triggered-by-value"
title: "Expansion Offers: Trigger the Upgrade When the Customer Has Just Seen the Value"
track: "money-models"
module: 8
order: 2
level: "advanced"
summary: "Build a trigger table that pairs each sign a customer has outgrown their plan with one upgrade and one message, then keep only the triggers that earn it."
objectives:
  - "Identify usage and result signals that show a customer has outgrown what they bought"
  - "Pair each signal with a specific upgrade and a message built on the customer's own numbers"
  - "Use upgrade rate per trigger and net revenue retention to decide which triggers to keep"
builds_on:
  - "David Skok — SaaS metrics writing: expansion revenue and negative churn"
  - "Established software practice: land and expand"
tags: ["money-models", "expansion-revenue", "upsells", "net-revenue-retention", "triggers"]
updated: "2026-12"
---

## The Core Idea

An upgrade offer lands when the customer can already feel the limit of what they have. Made a week earlier it is a sales pitch; made a month later the frustration has turned into shopping around. So the schedule for upgrade offers should be set by what customers do, not by your calendar.

## The Baseline

David Skok's writing on software-as-a-service metrics helped make **expansion revenue** a standard idea: the extra recurring revenue you earn from customers you already have, through more seats, higher tiers or add-ons. When expansion from existing accounts is larger than the revenue lost to cancellations and downgrades, you reach what he describes as negative churn. The customer base grows in value even before a single new customer arrives.

Software companies put this to work with **land and expand**: start an account with a small purchase that is easy to say yes to, then grow it as usage spreads.

## The Upgrade

Two things limit the baseline. It is framed for software, where usage is logged automatically, and it describes an outcome without saying when to make the offer. Most businesses outside software fall back on a calendar: the annual review, the quarterly "have you seen our premium plan" email. A calendar offer reaches most customers at a moment when nothing has changed for them.

Replace the calendar with a **trigger table**. A trigger is an observable event showing that a customer has outgrown their current purchase. There are three families:

| Family | What it looks like | Typical upgrade |
| --- | --- | --- |
| Limit | They keep hitting the edge of the plan: overage fees, rush orders, a waitlist | The next size up |
| Growth | Their situation got bigger: new staff, new location, new product line | A multi-user or multi-site plan |
| Result | They just reached a milestone your service helped produce | The offer for the next goal |

A signal earns a row in the table only if it passes four tests:

1. **You can already see it** in invoices, orders, bookings or support records, without asking.
2. **The customer has felt it** too. A number only you noticed is not a moment.
3. **It points to exactly one upgrade.**
4. **The customer is better off** after upgrading, and you can show the arithmetic.

Test four is the honesty line. If the upgrade costs more than the overage it removes, you are not prescribing, you are pushing.

Each row gets a message built from the customer's own facts:

```text
You [observed fact, with their number] in the last [period].
That usually means [what they have outgrown].
[Upgrade] would [specific benefit, with the arithmetic].
Want me to switch you from [date]? You can move back any time before [date].
```

Then measure. **Upgrade rate per trigger** is acceptances divided by offers made on that trigger. Compare it with the rate your old calendar offer achieved; a trigger that cannot beat the calendar after about 20 offers is retired or redefined. **Net revenue retention** checks the whole system: take the recurring revenue a group of customers paid at the start of a period, add expansion, subtract downgrades and cancellations, and divide by the starting figure. Above 100% means the existing base is growing on its own.

## How to Apply It

1. **Pull your last ten upgrades** and look at the 30 days before each. What customers did just before upgrading gives you the candidate signals.
2. **Sort the candidates** into limit, growth and result, and run the four tests on each.
3. **Write the table**: signal, where you see it, the one upgrade, the message, who sends it, and within how many days.
4. **Set the response window short.** Three working days is a reasonable starting point; the moment fades.
5. **Log every firing**: date, customer, offer made or not, accepted or not.
6. **Review monthly.** Calculate upgrade rate per trigger and net revenue retention, and retire or rewrite the weakest row.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbor Linen rents napkins, aprons and kitchen towels to 120 restaurants at an average of $420 a month. Upgrades were pitched at an annual account review: 4 acceptances from 40 reviews, or 10%.

The owner, Tomasz, builds three rows.

| Trigger | Seen in | Upgrade |
| --- | --- | --- |
| Three rush top-up deliveries in 30 days ($45 fee each) | Delivery log | Next stock level, +$90 a month, no rush fees |
| Customer opens a second site | Driver notes, new delivery address request | Two-site plan with shared stock |
| 12 months with no shortages | Delivery log | Add uniform rental for front-of-house staff |

The first message reads: "You needed three rush deliveries in the last month, $135 in fees. That usually means your weekly stock is one level too low. The next level is $90 a month, $45 less than those fees, and ends the Friday-night scramble. Want me to switch you from the 1st? You can move back any time in the first two months."

In one quarter the rush trigger fires 14 times and 9 restaurants accept: 64%. The second-site trigger fires 3 times with 2 acceptances. The no-shortage trigger fires 11 times with 1 acceptance, below the old 10% calendar rate. Eleven offers is short of the 20 needed to retire a row, but Tomasz can already see why it is weak and flags it for rewriting: a quiet year is a result he noticed, not one the customer felt.

Starting monthly revenue was $50,400. Expansion added $1,900, downgrades removed $600 and cancellations removed $1,260, giving $50,440: net revenue retention of just over 100%.

## Common Mistakes

- **Triggering on your needs.** "End of quarter" is not a customer signal. Every row starts with something the customer did.
- **Offering late.** A trigger answered three weeks later is a calendar offer. Assign an owner and a deadline.
- **Upgrading people who lose by it.** Run the arithmetic first; if staying put is cheaper for them, say so.
- **Watching only the total.** A healthy retention figure can hide a dead trigger. Read the rate row by row.
- **Too many rows.** Start with three triggers you can act on every time rather than ten you act on sometimes.

## Action Step

Pull your last ten upgrades or repeat purchases. For each, write what the customer did in the 30 days before: an overage, a rush request, a new hire, a milestone. Pick the event that appears most often and draft its row: signal, where you see it, the one upgrade, and the four-line message.

## Quiz

### Q1. A shared commercial kitchen rents prep stations by the month. One caterer has also booked an extra station eleven times this month at the hourly rate. Which response fits the lesson?
- [ ] Raise it at the annual renewal conversation, when plans are normally reviewed
- [ ] Email every tenant about the premium plan
- [x] Message that caterer this week with its total and the plan that costs less
- [ ] Raise the hourly station rate

**Why:** Repeated paid bookings are a limit trigger the customer has felt, pointing to one upgrade that leaves them better off, and it should be acted on while the moment is fresh.

### Q2. A trigger has fired 25 times and produced an 8% upgrade rate. Your old calendar offer converted at 12%. What should you do?
- [x] Retire or redefine the trigger
- [ ] Keep it, since any upgrades are extra revenue
- [ ] Send the same offer twice to each customer
- [ ] Add a discount to the upgrade

**Why:** A trigger must beat the calendar to justify its row. A weak rate usually means the signal fails the test that the customer has noticed it too.

### Q3. Your net revenue retention is 104%, but nearly all expansion comes from one trigger and two others convert almost nobody. What does this tell you?
- [ ] The system is healthy and needs no changes
- [ ] Net revenue retention is the wrong metric to use
- [ ] You should add more triggers until all of them perform equally well
- [x] Two rows are wasting offers and should be rewritten or removed

**Why:** Net revenue retention judges the whole base; upgrade rate per trigger shows which signals deserve attention. Both are needed.
