---
id: "ecommerce/store-flow-map-what-to-build-first"
title: "The Store Flow Map: Which Automations to Build and in What Order"
track: "ecommerce"
module: 5
order: 1
level: "intermediate"
summary: "Rank your store's automated flows by volume and buying intent, give each one entry, exit and suppression rules, and prove their value with a holdout group instead of platform-reported revenue."
objectives:
  - "Rank the core store flows into a build order using entry volume and closeness to purchase"
  - "Write entry, exit and suppression rules so one person is never in several flows at once"
  - "Measure a flow's true contribution with a holdout group rather than attributed revenue"
builds_on:
  - "Ezra Firestone — DTC lifecycle marketing practice: automated email flows matched to the customer's stage before and after the first purchase"
  - "Established practice: holdout (control group) testing from direct marketing"
tags: ["email-flows", "automation", "lifecycle-marketing", "holdout-testing", "ecommerce"]
updated: "2026-12"
---

## The Core Idea

A flow is a set of automated messages started by something a person does: subscribing, leaving a cart, placing an order. A store needs only a handful of them, but the order you build them in and the rules that keep them from overlapping decide whether they add sales or just add noise. Build by volume and intent, wire the plumbing before the copy, and judge the result against people who received nothing.

## The Baseline

Ezra Firestone, who runs DTC (direct-to-consumer) brands and teaches store marketing, is one of the practitioners who have taught lifecycle flows widely to small stores. The approach he and other store-email practitioners teach: stop treating the list as one audience that gets one newsletter. Instead, match automated messages to where each person is. Before the first purchase, that means a welcome series and cart recovery. After it, order follow-up, a prompt to buy again, and a win-back attempt for customers who have gone quiet.

The logic holds up. A message triggered by behavior reaches a person at the moment the topic matters to them, which a scheduled campaign cannot do. And because flows run every day without anyone pressing send, a small team gets steady output from work done once.

## The Upgrade

Most flow lists stop at "here are the seven flows you need." Three things are missing: which to build first, how to stop them colliding, and whether the revenue they report is real.

### 1. Rank by volume times intent

For each candidate flow, estimate two things. **Entries per month** comes from your own data: checkouts started, new subscribers, orders. **Intent** is how close the person is to a purchase when they enter. Score it 1 to 3.

| Flow | Trigger | Intent score |
| --- | --- | --- |
| Checkout abandonment | Started checkout, no order | 3 |
| Cart abandonment | Added to cart, no checkout | 3 |
| Welcome | New subscriber, no order yet | 2 |
| Post-purchase | Order placed | 2 |
| Browse abandonment | Viewed product, nothing added | 1 |
| Win-back | No order for well past the normal repurchase gap | 1 |

Multiply entries by intent and build from the top. A flow with a high intent score and four entries a month can wait. One tiebreak: when two scores are within about 10 percent of each other, build the higher-intent flow first, because low-intent messages annoy more people per sale.

### 2. Write the plumbing before the copy

Every flow gets three rules, written down:

- **Entry:** the exact event, plus who is excluded at the door.
- **Exit:** the event that removes someone mid-flow. For any pre-purchase flow, placing an order is an exit.
- **Suppression:** what happens when a person qualifies for two flows.

For suppression, use a priority ladder. When flows compete, the higher one wins and the lower one waits or is skipped:

```text
1. Transactional (order, shipping, delivery)
2. Post-purchase
3. Checkout and cart abandonment
4. Welcome
5. Browse abandonment
6. Win-back
Cap: no more than one marketing flow message per person per day.
```

### 3. Hold some people out

Your email platform typically credits a flow with any order placed within a set window after a message is opened or clicked. Many of those buyers would have ordered anyway, especially people who had already started checkout. The only honest test is a holdout: a randomly chosen slice of people who qualify for the flow and receive nothing from it.

Compare revenue per entrant, or better, contribution margin per entrant, between the group that got the flow and the group that did not. The difference is what the flow earned. With small numbers the result is noisy, so let the test run until each group has a few hundred entrants before trusting it, and treat a small gap as "no clear effect".

## How to Apply It

1. **List your triggers and count them.** Pull last month's checkouts started, carts created, new subscribers, orders and product viewers who are identifiable subscribers.
2. **Score and rank.** Multiply each count by its intent score. That is your build order.
3. **Write the three rules** for the top three flows before drafting any message.
4. **Set the priority ladder and daily cap** in your platform, using flow filters such as "has not placed an order since starting this flow" and "is not currently in" a higher-priority flow.
5. **Build one flow at a time,** shortest useful version first: two messages beat five unwritten ones.
6. **Add a holdout** using your platform's random split or a random-sample segment. Hold out roughly one entrant in ten.
7. **Review after enough entrants,** keep what shows a lift, and shorten or cut what does not.

## Worked Example

*Hypothetical business; numbers are illustrative.* Gallery Wren sells framed art prints online. The owner planned to start with a win-back flow because a course listed it as essential.

Last month's counts: 420 checkouts started without an order, 610 new subscribers, 380 orders, 800 product viewers who are identifiable subscribers, and about 90 customers passing the 120-day quiet mark.

| Flow | Entries | Intent | Score |
| --- | --- | --- | --- |
| Checkout abandonment | 420 | 3 | 1,260 |
| Welcome | 610 | 2 | 1,220 |
| Post-purchase | 380 | 2 | 760 |
| Browse abandonment | 800 | 1 | 800 |
| Win-back | 90 | 1 | 90 |

Two pairs are within 10 percent of each other, so the tiebreak applies twice: checkout abandonment (1,260) goes ahead of welcome (1,220), and post-purchase (760) goes ahead of browse (800) even though browse scores slightly higher. Build order: checkout abandonment, welcome, post-purchase, then a single browse message. Win-back goes last.

The plumbing catches a real problem. A new subscriber who starts checkout would have received a welcome email and a cart email within the same hour. With the ladder, the welcome flow pauses while the cart flow runs.

After ten weeks, the checkout flow's platform report claims $6,400 in revenue. The holdout tells a smaller story: 1,000 entrants who got the flow produced $21.00 each, and 110 held-out entrants produced $17.50 each. The lift is $3.50 per entrant, about $3,500 across the mailed group. Still worth running, but worth just over half the claimed figure, and not enough to justify the discount the owner was about to add to message two. With only 110 people held out, the owner treats this as an early read and keeps the holdout running until it passes a few hundred.

## Common Mistakes

- **Building the flow list in the order a template presents it.** Rank with your own entry counts.
- **Writing copy before rules.** A lovely welcome series that fires at someone who bought yesterday reads as careless. Set exits first.
- **Reporting attributed revenue as profit.** Use the holdout difference, in margin where you can.
- **Ending the holdout early because it "costs sales".** That cost is the price of knowing. Keep a small holdout running permanently on your largest flows.
- **Adding messages to raise flow revenue.** More sends raise attributed revenue almost automatically. Judge extra messages by lift and unsubscribes.

## Action Step

Open your store and email reports and fill in a table with one row per flow you run or plan: flow, monthly entries, intent score, product of the two. Apply the tiebreak and circle the top flow. Under the table, write its entry, exit and suppression rule in one sentence each.

## Quiz

### Q1. Your store has 900 new subscribers a month, 150 abandoned checkouts and 40 customers reaching the lapsed mark. Using volume times intent, which flow do you build first?
- [ ] Win-back, because lapsed customers already know the brand
- [x] Welcome, because 900 entries at intent 2 outscores 150 at intent 3
- [ ] Checkout abandonment, because intent always outranks volume
- [ ] All three in parallel so nothing is left out

**Why:** Welcome scores 1,800 against 450 for checkout abandonment and 40 for win-back. The scores are not close, so no tiebreak applies.

### Q2. A subscriber in the middle of your welcome flow abandons a checkout. What should the plumbing do?
- [ ] Send both flows, since each message is relevant
- [ ] Remove them from both flows to avoid over-mailing
- [ ] Keep the welcome flow running and skip the cart flow
- [x] Let the cart flow run and hold the welcome flow until it finishes

**Why:** Cart abandonment sits above welcome on the priority ladder, so it wins the conflict and the daily cap prevents two messages on one day.

### Q3. Your platform says the post-purchase flow earned $9,000 last quarter. The holdout shows mailed customers spent $31 each and held-out customers $30 each. What do you conclude?
- [x] The flow is adding little in its current form and needs rework before more messages are added
- [ ] The flow is your best performer and should get more emails
- [ ] The holdout is broken because the two numbers disagree
- [ ] Attributed revenue is the more reliable figure because it is larger

**Why:** The holdout difference measures what the flow caused. A $1 gap means most of the attributed revenue would have happened without it.
