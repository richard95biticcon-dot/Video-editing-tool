---
id: "ethics-compliance/subscriptions-clear-terms-easy-cancel"
title: "Subscriptions Without the Trap: Clear Renewal Terms and Cancellation as Easy as Sign-Up"
track: "ethics-compliance"
module: 7
order: 1
level: "advanced"
summary: "Apply a renewal-flow standard to sign-up, reminders, cancellation and save offers, then track three signals that show whether subscribers stay by choice."
objectives:
  - "Audit a recurring-billing flow against a standard for terms, reminders and cancellation"
  - "Design a save offer that gives one clear alternative and one click to decline"
  - "Calculate a trapped-customer rate from chargebacks, post-renewal refund requests and cancellation tickets"
builds_on:
  - "US Restore Online Shoppers' Confidence Act (ROSCA): clear disclosure before billing details, express informed consent, and a simple way to stop recurring charges"
  - "California Automatic Renewal Law: renewal terms disclosed near the request for consent, and online cancellation for online sign-ups"
  - "Harry Brignull — dark patterns catalogue: the roach motel, easy to get into and hard to get out of"
tags: ["subscriptions", "auto-renewal", "cancellation", "dark-patterns", "retention"]
updated: "2026-12"
---

## The Core Idea

A subscriber who stays because leaving is difficult is not retained. They are a refund, a chargeback or a one-star review that has not happened yet. Design recurring billing so that every renewal is something the customer saw coming and could have stopped in a minute, and then measure whether that is true.

## The Baseline

Recurring billing is regulated more tightly than a one-off sale because the customer keeps paying without acting again.

In the United States, the Restore Online Shoppers' Confidence Act sets three duties for online sellers that bill on a recurring basis: disclose the material terms clearly before collecting billing information, get the customer's express informed consent before charging, and provide a simple way to stop the charges. State automatic-renewal laws add detail. California's is the best known: the renewal terms must sit close to the request for consent, the customer must receive an acknowledgment they can keep, and someone who signed up online must be able to cancel online. Other countries have their own versions, and the rules in this area change often.

Harry Brignull, who built the first widely used catalogue of dark patterns, gave the failure its name: the **roach motel**, a design that makes it easy to get in and hard to get out.

This lesson is educational, not legal advice. Check the rules in each market you bill in.

## The Upgrade

Clear, express and simple are the legal words. A small team still has to decide what each screen shows and how to tell whether the flow is working. The standard below, this lesson's own, covers both.

### The renewal-flow standard

| Stage | Standard | Fails when |
| --- | --- | --- |
| Sign-up | Price, billing interval, renewal date and how to cancel appear next to the pay button, in body-size text | Terms sit behind a link, below the button or in grey fine print |
| Trial conversion | A reminder goes out before the first charge, with the date, the amount and a cancel link | The first notice is the bank statement |
| Annual renewal | A reminder goes out far enough ahead to act on, with the same three facts | The reminder arrives the day of the charge, or never |
| Cancellation | Same channel as sign-up, no more steps than sign-up, effective at once or at period end as stated | Sign-up is online and cancelling needs a phone call, a chat queue or an email |
| Save offer | One offer, shown once, with a decline button of equal weight | Stacked offers, guilt copy, or a decline link that is hard to find |

**The step-count rule.** Count the screens and required actions from the pricing page to an active subscription. Count them again from the account page to a confirmed cancellation. The second number may not be larger than the first.

**The save-offer line.** A pause, a cheaper plan or a discount can be a real service to someone leaving for a fixable reason. It stays honest when there is exactly one offer, the customer can decline it in one click, and declining completes the cancellation rather than opening another screen.

### The trapped-customer rate

Churn alone cannot tell healthy retention from obstruction, because a roach motel has excellent churn. Track three signals per billing period:

```
Trapped-customer rate =
  (chargebacks on renewals
   + refund requests within 7 days of a renewal
   + "how do I cancel" support tickets)
  / renewal charges in the period
```

Each of the three is a customer who wanted out and could not get out by the front door. One customer can appear in more than one count, so read it as a signal, not a headcount. The formula is this lesson's own convention, not an industry standard; watch the trend.

## How to Apply It

1. **Record both journeys on a phone.** Screen-record a sign-up and a cancellation as a new customer would do them. Count the steps in each.
2. **Score the five stages.** Mark each row of the standard pass or fail using what the recording shows, not what the team believes.
3. **Fix the cancellation path first.** Put a cancel option in account settings, in the same channel people sign up in, and cut steps until the step-count rule holds.
4. **Write the two reminders.** Subject line states the fact: the trial ends or the plan renews, on what date, for how much. Body: one sentence on what happens, then the cancel link.
5. **Reduce save offers to one.** Pick the offer that matches the most common cancellation reason and delete the rest.
6. **Start the metric.** Calculate the trapped-customer rate for the last full period as a baseline, then monthly.

## Worked Example

*Hypothetical business; numbers are illustrative.* Larkhill Stock is a stock-photo library that charges $24 a month after a 14-day free trial. Sign-up takes three steps: choose a plan, create an account, enter a card. The renewal terms are behind a terms link. Cancelling means emailing support, answering a reply that asks why, receiving two discount offers in turn, and confirming by email again: five steps, in a different channel.

Last month there were 1,000 renewal charges, 9 chargebacks, 41 refund requests within seven days and 63 tickets asking how to cancel.

Trapped-customer rate: (9 + 41 + 63) / 1,000 = 113 / 1,000 = 11.3%.

The owner makes four changes. A line next to the pay button reads: free for 14 days, then $24 a month from the date shown until you cancel, which you can do in account settings. A reminder goes out three days before the trial ends. A cancel button appears in account settings and takes two steps: choose cancel, then confirm. The confirm screen carries the one remaining save offer, a pause for a month, and its decline button is the same size and completes the cancellation.

Two months later, on another 1,000 renewals: 2 chargebacks, 12 refund requests, 8 tickets. Rate: 22 / 1,000 = 2.2%.

Fewer trials converted, because some people who would have forgotten now cancel in time. That revenue was never secure: much of it had been coming back as refunds, disputes and support time.

## Common Mistakes

- **Treating the reminder as a churn risk.** A customer who cancels after a reminder would have been a refund request or a dispute. Send it, and make it useful by saying what they get next.
- **Offering cancellation by chat when sign-up was self-serve.** A queue is an extra step. Match the channel.
- **Turning the exit survey into a wall.** Ask one optional question after the cancellation is confirmed, not before.
- **Reading low churn as proof of loyalty.** Check it against the trapped-customer rate before you celebrate.

## Action Step

Screen-record yourself cancelling your own subscription on a phone, starting from the home page. Write down the number of steps, the number of offers shown and the channel used, next to the same three facts for sign-up. Circle every place where leaving is harder than joining. That list is your fix order.

## Quiz

### Q1. A meal-kit service lets customers join online in four steps. To cancel, they must call during business hours. Churn is low. What is the soundest reading?
- [ ] The low churn shows the product is loved, so the flow should stay
- [ ] The flow is fine as long as the phone number is easy to find
- [x] The flow fails the same-channel and step-count rules, and the low churn may be hiding customers who wanted to leave
- [ ] The only fix needed is a longer free trial

**Why:** Online sign-up with phone-only cancellation is the roach motel pattern, and churn cannot distinguish loyalty from obstruction.

### Q2. A customer clicks cancel. Which save flow stays on the right side of the line?
- [x] One offer to pause for a month, with an equally prominent button that completes the cancellation
- [ ] A discount, then a cheaper plan, then a pause, each on its own screen
- [ ] A single offer whose decline option is a small grey link reading that the customer no longer cares about their health
- [ ] A required survey of five questions before the cancel button appears

**Why:** One clear offer with a one-click decline that finishes the cancellation respects the decision; stacking, guilt copy and survey walls obstruct it.

### Q3. In a month with 2,000 renewal charges you record 10 chargebacks, 50 refund requests within seven days and 40 tickets asking how to cancel. What is the trapped-customer rate, and what does it suggest?
- [ ] 0.5%, so the flow is healthy
- [ ] 2.5%, so only refunds need attention
- [ ] 10%, so prices should be lowered
- [x] 5%, so the reminder and cancellation path need review

**Why:** (10 + 50 + 40) / 2,000 = 100 / 2,000 = 5%, and all three signals point to customers who could not easily leave before being charged.
