---
id: "legends-direct-response/hopkins-offer-service-sample-economics"
title: "Offer Service First: Hopkins's Sampling Logic and the Math That Makes a Free Trial Pay"
track: "legends-direct-response"
module: 1
order: 4
level: "beginner"
summary: "Work out whether a sample or free trial pays for itself with one formula, and use a friction rule and an activation metric so only interested people take it."
objectives:
  - "Explain why Hopkins led with an offer of service and gave samples only to people who asked"
  - "Calculate the cost of a customer won through a sample or trial and compare it with what you can afford"
  - "Decide when to add or remove a qualifying step in a digital trial using an activation metric"
builds_on:
  - "Claude Hopkins — Scientific Advertising: the chapters on offering service and on the use of samples"
tags: ["claude-hopkins", "free-trial", "sampling", "unit-economics", "activation"]
updated: "2026-12"
---

## The Core Idea

A sample is the cheapest salesperson you can hire only if it goes to people who want the product and if enough of them buy afterwards. Both conditions can be put into numbers. Run the numbers before you give anything away, and you will know whether your free first step is an investment or a leak.

## The Baseline

In *Scientific Advertising*, Claude Hopkins makes two connected arguments.

The first is about service. People do not read ads to help the advertiser. An ad that says "buy my brand" asks for a favour; an ad that offers useful information, a trial or a sample offers one. He held that the strongest advertising asks for nothing at first and makes it easy for the reader to find out for themselves.

The second is about samples. He considered the product its own best salesperson, so getting it into the right hands was usually worth the cost. But he was strict about *whose* hands. Samples scattered to everyone are treated as worthless by the people who receive them. A sample that someone has read about, wanted and taken the trouble to request arrives with interest already attached. He also insisted on counting the cost of each request and each resulting customer, so a sampling offer was judged like any other advertising expense.

## The Upgrade

Hopkins did the sums by habit and never wrote them as a formula. He also lived in a world where requesting a sample took effort: a coupon to clip, a stamp, a wait. That effort did his qualifying for him. A digital trial takes ten seconds to start, so the natural filter is gone. The upgrade is the formula, plus a rule for putting the right amount of filter back.

### The trial-economics formula

```text
cost per request   = marketing cost to get one request + cost to deliver one sample
cost per customer  = cost per request / sample-to-buyer rate
allowable cost     = what you can afford to pay for one new customer

The sample pays when:  cost per customer  <=  allowable cost
```

Set the allowable cost conservatively. If you have no reliable repeat-purchase data, use the gross margin on the first order: the price minus what it costs you to supply it. If you do, use the margin from a period you have actually observed, such as the first six months.

The formula also gives you a target. Divide cost per request by allowable cost and you get the **break-even conversion rate**, the minimum share of sample takers who must buy.

### The friction rule

For a physical sample, delivery cost is real and Hopkins's rule holds: make people ask. For a digital trial, delivery cost is near zero, so the risk moves. You will not go broke shipping trials. You will fill your numbers with people who never use the product, which hides whether the sample works at all.

The measure that exposes this is **activation**: the share of trial takers who complete the one action that lets the product demonstrate its value. Define that action precisely, then use this table.

| Activation | Request volume | What to do |
| --- | --- | --- |
| Low | High | Add one small ask that an interested person will not mind: a qualifying question, a setup step, or a booked start time |
| High | Low | Remove a step; the filter is too strong |
| Low | Low | The promise or audience is wrong; friction is not the issue |
| High | High | Leave it alone and watch the sample-to-buyer rate |

Asking for a payment card before a trial is one form of friction. It is legitimate only when the charge date and amount are stated plainly before signup and cancelling is as easy as joining. Hiding either is a dark pattern, and rules on trial billing differ by country.

### Which number shows the sample is selling

Compare the purchase rate of activated and non-activated trial takers. If activated users buy at several times the rate of the others, the product is doing the selling and your job is to get more people to that action. If the two rates are similar, the sample is not demonstrating value and a longer trial will not fix it.

## How to Apply It

1. **Write your allowable cost** using the conservative version.
2. **Gather three figures from the last 60 days:** marketing spend on the sample offer, requests received, and requests that became paying customers.
3. **Add delivery cost per sample,** including postage, product, or staff onboarding time.
4. **Run the formula** and calculate the break-even conversion rate.
5. **Define the activation action** in one sentence and measure what share of takers reach it.
6. **Apply the friction table** and change one thing.
7. **Recheck after one full trial cycle,** looking at cost per customer, not at the number of requests.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pawbook sells booking software to independent dog groomers at $49 a month, with a 14-day free trial that needs only an email address.

- Allowable cost: six observed months at about $39 monthly margin gives $234. The founder rounds down to $200.
- Last 60 days: $7,200 in ads produced 600 trials, so $12 per request. Onboarding emails and support average $3 per trial. Cost per request: $15.
- 36 trials became paying accounts, a 6% sample-to-buyer rate.
- Cost per customer: $15 / 0.06 = $250. That is over the $200 limit.
- Break-even conversion rate: $15 / $200 = 7.5%.

Activation is defined as "received a first client booking through Pawbook". Only 132 of 600 did, or 22%. Of those 132, 33 paid (25%). Of the 468 who never activated, 3 paid (under 1%).

The reading: the product sells well once used, and most takers never use it. That is low activation with high volume. The founder adds one ask at signup, "How many dogs do you groom in a week?", followed by a required step to import or enter five existing clients.

The next cycle brings 410 trials at $17.50 each including the higher ad cost per request. Activation rises to 41%, and 39 convert, a 9.5% rate. Cost per customer: about $184. Fewer requests, more customers, inside the limit.

## Common Mistakes

- **Celebrating signups.** Requests are a cost until they buy. Report cost per customer.
- **Leaving out delivery cost.** Support time and onboarding are part of the sample's price.
- **Using a hopeful lifetime value as the allowable cost.** Use margin you have already observed.
- **Extending the trial to fix low conversion.** If people never activate, more days change nothing. Shorten the path to the first useful action.
- **Adding friction that hides terms.** A qualifying step should screen for interest, never trap people into a charge.

## Action Step

Write the four formula lines on one page and fill them in with your last 60 days of figures. Underneath, write your activation action in one sentence and the break-even conversion rate you need. Circle the cell of the friction table you are in.

## Quiz

### Q1. Each trial request costs you $20 all in, and you can afford $160 per new customer. What is the minimum share of trial takers who must buy?
- [x] 12.5%
- [ ] 8%
- [ ] 20%
- [ ] 5%

**Why:** Break-even conversion is cost per request divided by allowable cost: $20 / $160 = 12.5%.

### Q2. A free digital trial gets thousands of signups, but only a small share ever complete the key first action. What does the friction rule recommend?
- [ ] Double the trial length
- [ ] Remove the email requirement to boost signups further
- [ ] Increase the ad budget
- [x] Add one small qualifying ask or setup step at signup

**Why:** Low activation with high volume means the offer is drawing people with little interest. A light ask filters for intent, as the effort of requesting a sample once did.

### Q3. Activated trial users and non-activated users buy at almost the same low rate. What does that tell you?
- [ ] The trial needs more signups
- [ ] The qualifying question is too strict
- [x] Using the product is not demonstrating enough value to sell it
- [ ] The allowable cost is set too low

**Why:** If reaching the key action does not raise purchase rate, the sample is not doing the selling, so the product experience or the chosen action needs rethinking.
