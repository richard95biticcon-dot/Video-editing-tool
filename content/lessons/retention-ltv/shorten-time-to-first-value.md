---
id: "retention-ltv/shorten-time-to-first-value"
title: "Shorten Time to First Value: Design a Win New Customers Reach in One Sitting"
track: "retention-ltv"
module: 2
order: 3
level: "beginner"
summary: "Specify a first win customers can reach in one sitting, sort every onboarding task into now, defer or delete, and track how many reach the win in seven days."
objectives:
  - "Write a first-win specification that passes three tests"
  - "Audit your onboarding steps and sort each into needed now, defer or delete"
  - "Measure median time to first value and the seven-day reach rate, and decide what to cut when the rate is low"
builds_on:
  - "Nick Mehta, Dan Steinman and Lincoln Murphy — Customer Success: the law of obsessively improving time-to-value"
tags: ["time-to-value", "onboarding", "first-win", "customer-success", "activation"]
updated: "2026-12"
---

## The Core Idea

Until a customer has received something of value, all they have from you is a cost and a promise. The longer that stretch lasts, the more of them leave during it. You shorten it less by working faster and more by choosing a smaller first result and clearing everything that stands in front of it.

## The Baseline

In *Customer Success*, Nick Mehta, Dan Steinman and Lincoln Murphy set out ten laws for companies that depend on customers renewing. One of them is to **obsessively improve time-to-value**: the time between the customer paying and the customer getting a benefit they recognize. The reasoning is that a subscription customer is continually re-deciding whether to stay, and they cannot decide in your favor before they have seen any return.

The book is written mainly for subscription businesses with customer success teams. The principle travels to any business, but a small operator still needs two things to act on it: a working definition of what counts as "value" on day one, and a method for deciding which onboarding tasks to drop.

## The Upgrade

### Part 1: The first-win specification

"Value" is too loose to design against. Write a first win that passes all three tests:

| Test | Question | Fails when |
| --- | --- | --- |
| **Visible** | Would the customer themselves say "I got something"? | It is a milestone only you notice, such as "account configured" |
| **One sitting** | Can they reach it in a single session without waiting for anyone? | It needs an approval, a delivery, a colleague or a second day |
| **On the path** | Is it a real piece of the main outcome they bought for? | It is a gimmick, a badge or a tour that leads nowhere |

Write it as one sentence:

```text
Within [one sitting of about N minutes], the customer has [visible result],
which is the first part of [main outcome].
```

For a service or a physical product, "one sitting" means one kickoff meeting or one unboxing session.

### Part 2: The step audit

List every task a new customer must do between paying and the first win. Sort each one:

- **Needed now:** the first win is impossible without it.
- **Defer:** useful or required eventually, but not for the first win. Move it to after the win.
- **Delete:** exists for your convenience, out of habit, or for a rare case. Remove it, or do it for them.

The test for "needed now" is strict: if you could deliver the first win with a sensible default, sample data or a guess instead of this step, it is not needed now.

### Part 3: Two numbers and a cutting rule

- **Median time to first value:** for each new customer, the time from payment to the first win; take the middle value. Use the median because a few very slow customers distort an average.
- **Seven-day reach rate:** the share of new customers who reach the first win within seven days of paying.

Set your own target for the reach rate based on where you start; there is no universal benchmark. Then apply this rule whenever it is below target:

1. Find the step where the most customers stop.
2. If that step is not strictly needed now, defer or delete it.
3. If it is needed now, do it for them or supply a default.
4. If nothing more can be removed, the win is too large. Choose a smaller win that still passes the three tests.

Do not respond to a low reach rate by adding reminders first.

## How to Apply It

1. **State the main outcome** the customer bought for, in one line.
2. **Draft three candidate first wins** and run each through the three tests. Keep the one that passes all three with the shortest sitting.
3. **Write out every current step** from payment to that win, including forms, verifications, downloads, meetings and waits.
4. **Sort the steps** into needed now, defer and delete. Challenge every "needed now" with the default test.
5. **Rebuild the path** using only needed-now steps, and schedule deferred ones for after the win.
6. **Decide how you will record the win**: an event in your software, a tick on a kickoff form, or a reply to a message.
7. **Measure both numbers** for the next 30 new customers and apply the cutting rule if the reach rate is below your target.

## Worked Example

*Hypothetical business; numbers are illustrative.* RotaPilot is staff scheduling software for independent cafes at $49 a month. The main outcome is a weekly rota that staff can see and swap shifts on without texting the owner.

Current onboarding has nine steps before a rota exists, including connecting payroll, setting wage rates, inviting all staff by email and waiting for them to accept. Median time to a published rota is 9 days, and 12 of the last 40 sign-ups (30 percent) got there within seven days.

**First win:** within one sitting of about 15 minutes, the owner has next week's rota built and viewable as a shareable link, which is the first part of running the rota without texts.

**Step audit:**

| Step | Sort | Reason |
| --- | --- | --- |
| Create account | Needed now | Nothing works without it |
| Enter opening hours | Needed now | Rota depends on it |
| Add staff by first name | Needed now | Names only, no emails yet |
| Set wage rates | Defer | Costing is not needed to build a rota |
| Connect payroll | Defer | Matters at month end |
| Staff accept email invites | Defer | Replaced by a shareable link for the first week |
| Upload logo | Delete | Cosmetic |
| Choose notification preferences | Delete | Use sensible defaults |
| Watch product tour | Delete | The rota builder is the tour |

Three steps remain. The team sets a target of half of new sign-ups reaching a shareable rota within seven days and will check after the next 40. If it is still under half, the cutting rule sends them to the step with the most drop-off, likely adding staff, where they could pre-fill three placeholder staff members to edit.

## Common Mistakes

- **Calling setup a win.** "Profile complete" is your milestone. Ask what the customer would show someone else.
- **Choosing a win that needs a third party.** If staff, an accountant or a delivery must act, it is not one sitting. Pick a win the customer controls alone.
- **Deferring nothing because everything is "required".** Required eventually is not required now. Apply the default test.
- **Using the average.** One customer who takes 90 days hides real progress. Report the median and the reach rate together.

## Action Step

Write your first-win sentence using the template. Then list every step between payment and that win and put N, D or X (now, defer, delete) beside each. Count the N steps; if there are more than five, challenge each with the default test until there are not.

## Quiz

### Q1. An accounting firm proposes this first win for new clients: "Client is fully set up in our portal with all documents uploaded." Which test does it most clearly fail?
- [ ] On the path, because the portal is unrelated to accounting
- [ ] None; it is a good first win
- [x] Visible, because it is a milestone the firm values rather than a result the client would say they received
- [ ] It fails only because it should include a welcome gift

**Why:** Being set up is the firm's progress marker. The client has done work and received nothing they would describe as a benefit, and uploading all documents is unlikely to fit one sitting either.

### Q2. Your seven-day reach rate is well below target, and most customers stop at a step where they must import their full contact list. What does the cutting rule say to try first?
- [ ] Send three reminder emails about importing contacts
- [ ] Extend the measurement window to 30 days so the rate looks better
- [ ] Offer a discount to customers who complete the import
- [x] Check whether the win can be delivered with sample data or a handful of contacts, and defer the full import

**Why:** The rule removes obstacles before adding pushes. If a default or a small sample can produce the first win, the full import is not needed now.

### Q3. Why report median time to first value instead of the average?
- [x] A few very slow customers pull an average up and hide what the typical customer experiences
- [ ] The median is always lower, which looks better in reports
- [ ] Averages cannot be calculated for time
- [ ] The median includes customers who never reached the win

**Why:** The median shows the middle customer and is not distorted by outliers. Customers who never reach the win are captured by the reach rate, which is why the two are read together.
