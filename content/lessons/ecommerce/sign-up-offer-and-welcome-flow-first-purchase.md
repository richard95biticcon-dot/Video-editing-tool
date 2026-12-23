---
id: "ecommerce/sign-up-offer-and-welcome-flow-first-purchase"
title: "From Subscriber to First Order: The Sign-Up Offer and Store Welcome Flow"
track: "ecommerce"
module: 5
order: 2
level: "intermediate"
summary: "Pick a sign-up incentive your order margin can carry, then run a four-message welcome flow where each email has one job and success is counted in first orders, not opens."
objectives:
  - "Choose a sign-up offer from a decision table and check its cost against your one-order P&L"
  - "Write a four-message welcome flow in which each email does a single job"
  - "Track subscriber-to-first-order rate and branch the flow when a purchase happens"
builds_on:
  - "Seth Godin — Permission Marketing: messages that are anticipated, personal and relevant, turning strangers into customers step by step"
tags: ["welcome-flow", "sign-up-offer", "email-marketing", "first-purchase", "permission-marketing"]
updated: "2026-12"
---

## The Core Idea

The pop-up and the emails that follow it are one system with one purpose: a first order at a margin you can live with. Most stores copy a 10 percent discount from a competitor and bolt on a brand story. Choose the incentive from your own numbers, give each welcome email a single task, and count buyers.

## The Baseline

In *Permission Marketing*, Seth Godin argued that attention taken by interruption was losing its value and that the better route is attention people agree to give. His test for a permission message is that it is anticipated (people expect it), personal (it relates to them) and relevant (it is about something they care about). Permission is earned in steps: you offer a reason to raise a hand, deliver on it, and use each exchange to deepen trust until a stranger becomes a customer.

He was also clear that permission can be withdrawn at any time. Use it to send things the person did not ask for and they take it back.

## The Upgrade

Godin gives the principle. A store owner faces a narrower question on day one: what do I offer in the pop-up, and what do the next four emails say?

### The sign-up offer decision table

| Offer | Fits when | Watch for |
| --- | --- | --- |
| Percentage or money off | Healthy margin, price is the main hesitation, low-consideration product | Trains a discount expectation; cost scales with order size |
| Free shipping on first order | Shipping cost is the visible objection and you do not already offer it above a threshold most orders reach | Costs you the full shipping bill on small orders |
| Free gift with first order | You have a low-cost item with real perceived value | Stock and packing complexity |
| Product-finder quiz | Shoppers cannot tell which product suits them | Gives nothing to people who already know what they want |
| Early access or first look | Limited runs, drops, items that sell out | Worthless if nothing ever sells out |

**Margin check.** Run the offer through the template from The One-Order P&L. Take contribution margin on a typical first order before the incentive, subtract what the incentive costs on that order, and compare what is left with what you pay to acquire the visitor. If the remainder is negative, the offer buys orders at a loss; pick a cheaper row.

A quiz and early access cost almost nothing per order, so use them wherever they fit the shopper's real problem.

### Four messages, four jobs

| Message | Timing | Job | Contains |
| --- | --- | --- | --- |
| 1. Deliver | Immediately | Hand over what was promised | The code or result, how to use it, the honest expiry, one product link |
| 2. Prove | Day 2 | Show it works for people like them | Two or three specific reviews, a use photo, no new pitch |
| 3. Answer | Day 4 | Remove the main objection | The single most common pre-purchase question, answered plainly |
| 4. Close | Day before expiry | State the deadline | What ends, when, and the link |

Two rules hold the flow together.

**The deadline must be real.** If message 1 says the code lasts seven days, the code stops working on day seven. An "expiring" code that still works next month teaches subscribers that your deadlines are decoration, and it is deceptive.

**Purchase is an exit.** Anyone who orders leaves the flow at once and moves to post-purchase messages. Nothing reads worse than a close-out reminder the day after buying.

### The metric

Subscriber-to-first-order rate: of the people who subscribed in a given week with no prior order, the share who place an order within 30 days. Open rates are unreliable now that mail apps pre-load messages, and they were never the goal.

## How to Apply It

1. **Find the main hesitation.** Read your last 30 pre-purchase questions from chat, email and social replies. Tally them.
2. **Pick the row** in the table that matches the top hesitation.
3. **Run the margin check** on a typical first order. Adjust the offer or add a minimum spend until the remainder is acceptable.
4. **Set a true expiry** in your discount settings, unique per subscriber if your platform supports it.
5. **Write the four messages,** one job each. Message 3 answers the top question from step 1.
6. **Add the purchase exit** and the suppression for existing customers at entry.
7. **Record the baseline** subscriber-to-first-order rate for the last four weekly cohorts, then compare the next four.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kiln and Loam sells handmade ceramic planters. Average first order: $64. Contribution margin before any incentive: $26. The pop-up offers 15 percent off.

The owner tallies 30 recent questions. Seventeen ask some form of "will this size fit my plant?" or "does it have a drainage hole?" Six are about breakage in transit. Only four mention price.

The current offer costs $9.60 on a typical order and addresses the least common hesitation. The table points to a quiz: a three-question pot finder (plant type, current pot width, indoor or outdoor) that returns a recommended size.

Because breakage is the second concern, the owner adds a modest sweetener that speaks to it rather than to price: free shipping on the first order for seven days, which costs about $7 against the $26 margin, leaving $19.

The flow:

- **Deliver:** "Your match: the 18 cm Dune planter" with the reason, the free-shipping code and its end date.
- **Prove:** three reviews from buyers who name the plant they potted, each with a photo.
- **Answer:** how each planter is packed, plus the replacement promise if one arrives cracked.
- **Close:** free shipping ends tomorrow at midnight; the recommended planter is linked again.

Before the change, 4.1 percent of new subscribers ordered within 30 days. Over the next four cohorts the owner watches that figure and the margin per first order together. If the rate holds or rises while margin per order improves by the $2.60 difference, the switch has paid for itself; if the rate drops sharply, price was a bigger hesitation than the tally suggested and a small discount tier returns as a test.

## Common Mistakes

- **Copying a competitor's discount.** Their margin is not yours. Run the check on your own order.
- **Leading with the founder story.** Message 1 delivers the promise. The story, if it earns its place, supports proof in message 2.
- **Extending the deadline quietly.** If you want a second chance offer, make it a different, smaller one and say so.
- **Showing the pop-up to existing customers.** Suppress it for known buyers, who will otherwise collect a new-customer code.
- **Judging the flow by revenue per email.** That rewards sending more. Judge by first orders per hundred subscribers and the margin on them.

## Action Step

Tally your last 30 pre-purchase questions into categories. Write the top category at the head of a page, choose the matching row from the decision table, and draft the subject line and first two sentences of message 3 answering that question.

## Quiz

### Q1. A store selling $18 phone cases has $6 contribution margin per first order and offers free shipping that costs $4.50 as its sign-up incentive. What is the best reading?
- [ ] The offer is fine because free shipping always converts well
- [ ] The offer should be replaced by a 25 percent discount
- [x] The offer leaves $1.50 before acquisition cost, so it needs a minimum spend or a cheaper incentive
- [ ] Margin does not matter on a first order

**Why:** The margin check shows almost nothing left to pay for the visitor. A minimum order value or a low-cost alternative fixes the economics; a 25 percent discount would cost the same $4.50.

### Q2. A subscriber uses the welcome code on day 2. What should happen next?
- [x] They exit the welcome flow and enter post-purchase messages
- [ ] They receive messages 3 and 4 so the sequence is complete
- [ ] They receive only the deadline reminder
- [ ] They are sent a second code as a thank-you

**Why:** Purchase is an exit. Continuing to sell a first order to someone who has just placed one wastes permission.

### Q3. Your welcome emails have strong open rates, but the share of new subscribers ordering within 30 days has not moved. Where do you look first?
- [ ] Subject lines, since opens drive everything
- [ ] Send time of message 1
- [ ] The number of emails, adding three more
- [x] Whether the offer and message 3 address the hesitation buyers actually report

**Why:** Opens are not the goal and are inflated by mail apps. A flat first-order rate points at a mismatch between the offer or objection handling and the real reason people hold back.
