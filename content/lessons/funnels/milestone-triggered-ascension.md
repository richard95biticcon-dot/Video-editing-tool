---
id: "funnels/milestone-triggered-ascension"
title: "Trigger the Next Offer on a Customer Win, Not a Timer"
track: "funnels"
module: 5
order: 5
level: "intermediate"
summary: "Name the observable moment a customer gets value from a first purchase, trigger your next offer on it, and send help instead of a pitch to those who have not got there."
objectives:
  - "Define an excite event for a first purchase that is observable, early and tied to the next offer"
  - "Build a two-branch rule: offer on the event, help on a time-based fallback"
  - "Compare ascension rates between event-triggered and time-triggered offers"
builds_on:
  - "Ryan Deiss (DigitalMarketer) — the Customer Value Journey: Excite comes before Ascend"
tags: ["funnels", "ascension", "upsell-timing", "customer-milestones", "automation"]
updated: "2026-12"
---

## The Core Idea

An upgrade offer lands differently depending on what happened just before it. Sent after a customer has seen the first purchase work, it reads as the natural next thing. Sent to a customer who has not opened the box, it reads as a seller who does not know or care. Most funnels cannot tell these two customers apart, because the offer goes out on day seven to both.

## The Baseline

Ryan Deiss's Customer Value Journey, taught through DigitalMarketer, sets out the stages a person passes through from first hearing of you to recommending you. Two of the later stages are **Excite** and **Ascend**, in that order. Excite is the customer getting real value from what they bought. Ascend is the customer buying more.

The ordering is the lesson. A first purchase is a test the customer is running on you. Until it has produced something, they have no evidence that buying more is wise, and asking them to is premature.

The model sets the order. It leaves open how a funnel is supposed to know that Excite has happened.

## The Upgrade

Timers are popular because they are easy: every email tool can wait seven days. But a timer measures your patience, not the customer's progress. The fix is to replace it with an event, and to decide in advance what happens to people the event never reaches.

### Step 1: Name the excite event

An excite event is something the customer does or receives that shows the purchase worked. Candidates include a completed setup, a first result, a return visit, or a reply saying it helped. Test a candidate against four checks:

| Check | Question | Fails if |
| --- | --- | --- |
| **Observable** | Can your systems or your team see it happen? | You would have to guess or ask everyone |
| **Outcome, not activity** | Does it show value received? | It only shows they opened or logged in once |
| **Early** | Can most successful customers reach it within the first weeks? | It takes months to occur |
| **Connected** | Does reaching it make the next offer more relevant? | The next offer solves an unrelated problem |

If you have no product data, the event can be manual or asked for: a delivered-and-used confirmation, a one-click "Did it work?" in an email, a coach ticking a box.

### Step 2: Write the two-branch rule

```text
WHEN a customer reaches [excite event]:
    wait a short beat (hours, not days)
    send the next offer, opening with the win they just had

IF a customer has NOT reached it by day [F]:
    send HELP, not a pitch:
      - name the step they are probably stuck on
      - give the shortest route past it
      - offer a human
    keep watching for the event; the offer still fires if it comes

NEVER send the next offer to someone who has not reached the event.
```

Set day F a little past the point where most successful customers have already hit the event. The fallback is not a consolation prize. A stuck customer who gets help may reach the event later and then receive the offer in the right frame; a stuck customer who gets a pitch has one more reason to leave.

The offer message should refer to the win in true, specific terms. Do not fake personalization: only say "you just did X" when your data shows they did.

### Step 3: Compare

```text
Ascension rate = customers who took the next offer / customers who were sent it
```

Calculate it for the event-triggered group and for your old timer group, or run both side by side for a period. Then check the number that keeps you honest: next-offer purchases divided by **all** new customers. Event triggering sends fewer offers by design, so a high rate on a tiny group could still mean fewer upgrades overall. If total upgrades fall, the problem is that too few customers reach the event, and the work moves to the fallback and to onboarding.

## How to Apply It

1. **Write down the first purchase and the next offer** you want customers to take.
2. **List three candidate excite events** and run each through the four checks. Pick the one that passes all four.
3. **Find how long successful customers take to reach it**, from records or by asking ten of them. Set day F just beyond that.
4. **Build the trigger.** Automated if your tools emit the event; a weekly manual list if not.
5. **Write the offer message** to open with the win, and the fallback message to open with the likely sticking point.
6. **Switch off the timer-based offer** so nobody receives both.
7. **After 60 days, compare** ascension rate and total upgrades per 100 new customers against the timer period.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pitchfold is proposal software for freelancers. The Starter plan is $19 a month; the Pro plan at $49 adds e-signatures and deposit collection. Today, every Starter customer gets a Pro upgrade email on day seven. Of 400 recent customers, 16 upgraded: 4%.

The founder lists candidate events: logged in twice, sent a first proposal, had a proposal accepted by a client. Logging in is activity, not outcome. Sending a proposal is closer. An accepted proposal passes all four checks: the app records it, it is unmistakably a result, most active users get one within three weeks, and it connects directly to Pro, since the next thing a freelancer wants after a yes is a signature and a deposit.

The rule: when a proposal is marked accepted, wait two hours, then send "Your proposal to [client] was accepted. Here is how to collect the signature and deposit in the same link." Day F is day 21. Anyone without an accepted proposal by then gets a help email: the three reasons proposals stall, a template that tends to get quicker answers, and an offer of a 15-minute review of their draft.

Over the next 400 customers, 150 reach the event and 33 upgrade: 22% of those offered and about 8% of all customers, double the old total. Of the 250 who got the help email, 40 booked a review.

## Common Mistakes

- **Choosing an activity as the event.** A login or an open proves nothing. Pick something that shows a result.
- **No fallback.** Customers who never trigger the event then hear nothing at all. Set day F and send help.
- **Making the fallback a softer pitch.** A discount to someone who has not used the product misreads the problem. Remove the obstacle.
- **Judging by rate alone.** Check upgrades per 100 new customers as well, so a small, eager group does not hide a decline.

## Action Step

Write your first purchase, your next offer, and three candidate excite events. Mark each against the four checks, circle the winner, and write the opening sentence of the offer message that names that win.

## Quiz

### Q1. A fitness coach sells a $29 two-week starter plan and wants to offer a 12-week program. Which is the strongest excite event?
- [ ] The customer downloads the plan PDF
- [ ] Fourteen days pass since purchase
- [ ] The customer opens three emails and clicks through to the plan
- [x] The customer logs a completed first week of sessions

**Why:** A completed week is observable, shows value received rather than mere activity, arrives early, and makes a longer program the obvious continuation.

### Q2. After switching to an event trigger, your ascension rate rises from 5% to 25%, but upgrades per 100 new customers fall from 5 to 3. What should you work on?
- [ ] Return to the day-seven timer for everyone, since it produced more upgrades in total
- [x] Helping more customers reach the event, through the fallback and onboarding
- [ ] Sending the offer to everyone on day F as well
- [ ] Raising the price of the next offer

**Why:** The offer works on those who reach the event; too few are reaching it. The constraint is progress to the milestone, not the offer or its timing.

### Q3. A customer hits day F without reaching the excite event. What should the message contain?
- [x] The likely sticking point, the shortest way past it, and access to a person
- [ ] The next offer at a reduced price
- [ ] A reminder that their subscription renews soon
- [ ] A survey asking why they have not upgraded

**Why:** The fallback exists to get stuck customers to value. A pitch or a discount to someone who has not yet benefited ignores the real obstacle.
