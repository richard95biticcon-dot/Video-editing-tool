---
id: "money-models/ai-next-best-offer-with-guardrails"
title: "Money Models in the AI Era: Personalize the Next Offer Without Losing Trust"
track: "money-models"
module: 8
order: 5
level: "advanced"
summary: "Write a next-offer rulebook that lets AI choose and word each customer's next offer inside fixed limits, then prove its worth against a holdout group."
objectives:
  - "Write a rulebook that defines what an AI system may select, say and use when choosing a next offer"
  - "Set up a holdout group to measure whether personalization adds gross profit per customer"
  - "Use complaint and unsubscribe rates to detect when relevance has become pressure"
builds_on:
  - "Established e-commerce practice: recommendation-based cross-selling from purchase history"
  - "Alex Hormozi — $100M Money Models: the menu upsell's instruction to prescribe what the customer needs"
tags: ["money-models", "ai", "personalization", "next-best-offer", "holdout-testing", "trust"]
updated: "2026-12"
---

## The Core Idea

AI can now do for every customer what a good salesperson does for one: look at what they bought and how they use it, and suggest the next thing that fits. The same capability can also find whoever is easiest to push. Decide the limits in writing before you switch it on, and keep a group of customers outside it so you can tell whether it is helping at all.

## The Baseline

Online stores have long practised recommendation-based cross-selling: use purchase history to suggest related items, in the familiar form of "people who bought this also bought that." It is selection by correlation.

Alex Hormozi's menu upsell in *$100M Money Models* asks for something more deliberate. You act like a clinician: tell the customer what they do not need, prescribe what they do, and make the choice easy. The lesson The Menu Upsell: Prescribe What They Need and Unsell What They Don't covers that conversation when a person runs it.

## The Upgrade

Language models collapse the two. A system can read a customer's orders and usage, pick an offer and write the message, for thousands of people a day, with nobody watching each one. Three things go wrong when that runs without limits: the model invents discounts, deadlines or claims; it learns that anxious or struggling customers convert and aims at them; and everyone assumes it works because the messages look clever.

The answer is a **next-offer rulebook**: one page a person owns and reviews.

```text
NEXT-OFFER RULEBOOK

1. Catalogue     The AI chooses only from this list. Same price for every customer.
                 [offer A] [offer B] [offer C] [no offer]
2. Allowed data  Purchases, product usage, preferences the customer told us.
3. Banned data   Health, finances, family circumstances, failed payments,
                 time-of-day or mood signals, anything used to guess distress.
4. Rules         Written as plain if-then lines a person can read:
                 IF [fact] AND NOT [exclusion] THEN [offer] AFTER [timing].
5. Wording       AI drafts from approved claims only. It may not create prices,
                 discounts, deadlines, stock levels or testimonials.
6. Reason line   Every message says why: "Because you bought X in March."
7. Limits        Max [n] offers per customer per month. Stop after two declines.
8. Holdout       [10-20]% of customers, chosen at random, get the standard sequence.
9. Review        [Name] reads 20 sent messages and the three metrics every month.
```

Four of those lines carry most of the weight.

**"No offer" is in the catalogue.** A prescriber sometimes prescribes nothing. A system that must always pick something is a pitch machine.

**One price for everyone.** Personalize which offer, never what it costs. Charging more to whoever seems most willing destroys trust the moment customers compare notes.

**The banned list is about intent as much as fields.** The test is whether an input is being used to guess need or to guess vulnerability. Privacy rules also restrict some categories outright, and they differ by country.

**The holdout is the proof.** Compare gross profit per customer over a fixed window, say 60 days, between the personalized group and the holdout. If the difference does not cover the cost and risk of running the system, the standard sequence wins. Beside it, compare **complaint rate** and **unsubscribe rate**. Higher profit with clearly worse rates on either means relevance has turned into pressure, and the rules need tightening before the system grows.

## How to Apply It

1. **List your catalogue** of next offers with fixed prices, and add "no offer."
2. **Write your current standard sequence** as it runs today. That becomes the holdout treatment.
3. **Draft five to ten if-then rules** from what you know about who benefits from what.
4. **Fill in the banned-data line** and remove those fields from what the system can see.
5. **Write the approved claims** for each offer, and the reason line format.
6. **Assign customers at random** to personalized or holdout as they join, and record which.
7. **Review after 60 days**: gross profit per customer, complaint rate, unsubscribe rate, plus a read of 20 real messages.

## Worked Example

*Hypothetical business; numbers are illustrative.* Portafilter Supply sells home espresso machines online. Its standard sequence sends every machine buyer a descaling kit offer at day 30 and a grinder offer at day 45.

The marketer, Kofi, writes a rulebook with a catalogue of five offers plus "no offer." Sample rules: if the customer bought a machine without a grinder and has reordered beans twice, offer the grinder after the second reorder; if they already own a grinder from the store, never offer one; if they chose the water-filter option, delay descaling to day 90.

Over a quarter, 3,000 machine buyers arrive: 2,400 personalized, 600 holdout.

| Measure over 60 days | Holdout | Personalized |
| --- | --- | --- |
| Gross profit per customer from follow-up offers | $21.40 | $27.90 |
| Unsubscribe rate | 1.1% | 1.3% |
| Complaint rate | 0.33% | 0.38% |

Profit per customer is higher and the trust measures are close, so the system stays. The monthly read still catches a problem: one drafted message said a grinder was nearly out of stock, which was untrue. Kofi tightens line 5 so the wording step draws only from the approved claims list, and rechecks the next month's sample.

## Common Mistakes

- **No holdout.** Without a comparison group you are measuring your own optimism. Keep one permanently.
- **Letting the model write freely.** Unreviewed copy invents urgency. Restrict it to approved claims.
- **Personalized pricing.** Choose the offer per customer, keep the price the same for all.
- **Optimizing for clicks or take rate.** A system tuned to response finds the easily pressured. Optimize gross profit per customer with complaints as a brake.
- **Rules nobody can read.** If a person cannot explain why a customer saw an offer, you cannot review it. Keep rules in plain if-then lines.

## Action Step

Copy the rulebook template and fill in lines 1 to 4 for your business: the catalogue with "no offer," the data you allow, the data you ban, and three if-then rules. Then write, in one sentence, the standard sequence your holdout group would receive.

## Quiz

### Q1. Your AI system finds that customers who contact support late at night accept upgrade offers at twice the usual rate, and proposes targeting them. What should you do?
- [ ] Approve it, since the data supports it
- [x] Reject it, because time-of-day behaviour is being used to guess vulnerability rather than need
- [ ] Approve it but lower the price for that group
- [ ] Approve it only for a one-month test

**Why:** The rulebook bans inputs used to find who is easiest to push. A fact about what someone bought or uses indicates need; a fact about when they seem worn down does not.

### Q2. After 60 days, personalized customers produce $4 more gross profit each than the holdout, but their unsubscribe rate is three times higher. What is the right call?
- [ ] Scale the system, because profit is the goal
- [ ] Remove the holdout group so the comparison stops
- [ ] Switch the system off permanently
- [x] Tighten frequency limits and rules, then re-measure before expanding

**Why:** Higher profit with clearly worse trust measures means relevance has become pressure. The gain today is being bought with a shrinking audience, so the rules are corrected first.

### Q3. A vendor says a holdout group wastes revenue, because those customers miss out on better offers. How do you respond?
- [ ] Agree and personalize for everyone
- [ ] Agree, and compare against last year's results instead
- [x] Keep it, because it is the only way to know whether personalization adds profit beyond the standard sequence
- [ ] Keep it, but assign your least valuable customers to it

**Why:** A random holdout measured over the same period is the proof. Comparing with last year, or with a hand-picked group, mixes the effect of personalization with everything else that changed.
