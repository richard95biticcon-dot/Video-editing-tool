---
id: "funnels/blueprint-funnel-handoffs"
title: "Blueprint the Handoffs Where Leads Die Between Marketing, Sales and Delivery"
track: "funnels"
module: 6
order: 5
level: "intermediate"
summary: "Add a backstage row of people and systems to your funnel map, check every handoff for an owner, a trigger and a time limit, and measure the wait at each one."
objectives:
  - "Extend a funnel map with a backstage row showing who or what acts after each customer step"
  - "Run the owner, trigger and time-limit check on every handoff and spot the ones that fail"
  - "Measure the wait at each handoff and set a backstop for when the limit is missed"
builds_on:
  - "G. Lynn Shostack — Designing Services That Deliver (Harvard Business Review, 1984): service blueprinting, mapping what the customer sees with the backstage actions that support it"
tags: ["funnels", "service-blueprint", "handoffs", "speed-to-lead", "sales-operations"]
updated: "2026-12"
---

## The Core Idea

Pages and emails rarely lose a lead outright. The gaps between them do: the form that lands in an inbox nobody watches, the signed proposal that waits a week for a kickoff. These gaps are invisible on a normal funnel map because the map shows only what the customer sees. Draw what happens behind each step and the gaps appear.

## The Baseline

G. Lynn Shostack set out service blueprinting in the Harvard Business Review in 1984. Her argument was that a service is a process, and that it should be designed deliberately instead of being left to form by habit. A blueprint lays out the steps the customer goes through in sequence and, beneath them, the work that makes each step possible. A **line of visibility** separates what the customer can see from what happens out of sight.

Two things follow. Each step can be examined for where it is likely to fail, and each step can be given a time standard so that delays are designed out. Later service designers added more rows and lines, but the central move is hers: put the visible and the hidden on the same page.

## The Upgrade

A funnel map is a customer-facing blueprint with the bottom half missing. Add it back, then test every join.

### Step one: add a backstage row

Under each step of your funnel, write who or what acts next: a named role, an automation, or a piece of software. Wherever responsibility moves from one actor to another, draw a vertical mark. That mark is a **handoff**. Typical ones are form to salesperson, salesperson to proposal writer, signed contract to delivery team, and delivery back to marketing for a review or referral request.

### Step two: the three-point check

Every handoff must answer three questions.

| Point | Passes when | Fails when |
| --- | --- | --- |
| **Owner** | One named role is responsible, with a named cover for absences | "The sales team" or a shared inbox |
| **Trigger** | An event pushes the work to the owner: an alert, a task, a calendar entry | Someone has to remember to go and look |
| **Time limit** | A stated maximum wait, in working hours or days | "As soon as possible" |

Add a **backstop** to each: what happens automatically when the limit is missed, such as an alert to the cover or a holding message to the customer.

### Step three: measure the wait

For each handoff, record the time from the triggering event to the owner's first action. Look at the **middle value and the worst case**, not the average alone. A handful of leads left for four days disappear inside a respectable mean, and they are the ones you lost.

### Step four: cover the wait from the customer's side

A handoff that takes two days is acceptable if the customer was told it would. At every handoff longer than a few minutes, the frontstage needs a message that states what happens next, who will do it and by when. Silence is read as neglect.

## How to Apply It

1. **Lay out your funnel steps in a row**, from first enquiry through to delivered work and the request for a review or referral.
2. **Write the backstage actor under each step** and mark every change of actor as a handoff.
3. **Fill in the handoff table** for each mark:

```text
Handoff: [from] -> [to]
Owner (and cover):
Trigger:
Time limit:
Backstop if missed:
What the customer is told meanwhile:
Current wait (middle / worst):
```

4. **Pull timestamps for the last 20 cases** at each handoff. Form submissions, sent emails and calendar entries are enough.
5. **Fix failures in this order:** missing owner, then missing trigger, then missing time limit. A time limit with no owner changes nothing.
6. **Start with the earliest failing handoff**, the one nearest the first enquiry, then work downstream. A lead lost at the first join never reaches the later ones.
7. **Review waits monthly** and tighten a limit only after it has been met consistently.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brightwell Cleaning provides contract cleaning to office buildings at around $1,900 a month. The funnel map shows five tidy steps: a cleaning-standards checklist download, a request for a site survey, the survey visit, a proposal and onboarding. Survey requests are steady, yet only a few turn into visits.

The operations lead adds the backstage row and finds four handoffs. She pulls timestamps for the last 20 cases.

| Handoff | Owner | Trigger | Limit | Middle wait | Worst |
| --- | --- | --- | --- | --- | --- |
| Request form to first reply | Shared inbox | None | None | 19 working hours | 6 days |
| Call to scheduled visit | Account manager | Manual | None | 2 days | 5 days |
| Visit to proposal sent | Surveyor, then account manager | None | None | 6 days | 15 days |
| Signature to kickoff call | Nobody named | None | None | 8 days | 21 days |

Every handoff fails at least two points. The first is fixed first: the account manager becomes owner with the service coordinator as cover, the form creates a task and a phone alert, the limit is two working hours, and the backstop alerts the cover at the two-hour mark. The form's confirmation page now says who will call and by when.

The proposal handoff turns out to be two handoffs hiding as one. The surveyor's notes sat until the account manager asked for them. A notes template due the next working day, with a task created when the visit is marked complete, splits and closes it. For signature to kickoff, the coordinator is named owner and the signed contract triggers a scheduling email within one working day.

## Common Mistakes

- **Naming a team as the owner.** Shared responsibility is nobody's. Write one role and one cover.
- **Buying a tool before assigning an owner.** Automation delivers alerts; it does not make anyone responsible for them.
- **Tracking only the average wait.** Check the worst case every month and find out what happened to it.
- **Stopping the map at the sale.** The handoff from sales to delivery is often where a new customer first doubts the purchase. Include it.
- **Setting limits nobody can meet.** A two-hour limit ignored daily is worse than a one-day limit kept. Start achievable and tighten.

## Action Step

Take your most important handoff, the one between a lead asking for something and a person answering. Look up the last ten cases and write down the wait for each. Then fill in the handoff template for that single join, including the cover and the backstop, and send it to the person you have named.

## Quiz

### Q1. Enquiries from your contact form go to a shared inbox that three people check "when they can". The handoff fails all three checks. Which do you fix first?
- [ ] The time limit, because a stated maximum wait forces a faster reply
- [x] The owner, because a trigger or a limit needs one person to act on it
- [ ] Nothing, because three people give better cover than one
- [ ] The trigger, because an alert sent to all three gets the quickest response

**Why:** Ownership comes first in the fix order. Without one named person, a trigger or a time limit has nobody to act on it.

### Q2. A handoff shows an average wait of five hours across 20 leads. What should you check before calling it healthy?
- [ ] Whether the average stays at or below five hours for a second month running
- [ ] The number of emails in the follow-up sequence
- [ ] The opt-in rate of the form
- [x] The middle value and the worst case, to see if a few leads waited days

**Why:** An average can hide a small number of very long waits. Those outliers are the leads most likely to have gone elsewhere.

### Q3. Your proposal process honestly needs three working days. What does the lesson recommend?
- [x] Keep the three-day limit and tell the prospect exactly what happens and when
- [ ] Promise same-day proposals to appear responsive
- [ ] Say nothing until the proposal is ready
- [ ] Remove the proposal step from the funnel map

**Why:** A wait is acceptable when it is expected. A frontstage message stating who will do what by when covers the gap; an unkept promise or silence reads as neglect.
