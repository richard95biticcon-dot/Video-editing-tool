---
id: "marketing-automation/closed-won-handoff-to-delivery"
title: "Automate the Sale-to-Delivery Handoff So New Customers Never Repeat Themselves"
track: "marketing-automation"
module: 3
order: 5
level: "intermediate"
summary: "Build a closed-won handoff with a required packet of buyer context, a same-day welcome and task set, and customer-side stages that keep the record moving."
objectives:
  - "Define a handoff packet of required fields that must be complete before a deal can be marked won"
  - "Build a closed-won automation that welcomes the customer and assigns delivery tasks the same day"
  - "Add customer-side lifecycle stages so progress after the sale is visible in the CRM"
builds_on:
  - "Joey Coleman — Never Lose a Customer Again: the Affirm phase just after purchase"
  - "Jacco van der Kooij, Winning by Design — the bowtie model, as that firm popularized it, extending the funnel past the sale"
tags: ["customer-onboarding", "handoff", "crm-automation", "closed-won", "customer-lifecycle", "retention"]
updated: "2026-12"
---

## The Core Idea

The buyer spent weeks telling your salesperson what they need, why now, and what worries them. If that knowledge stays in the salesperson's head, the customer's first experience of delivery is being asked the same questions again, right when they are least sure they made the right choice. Make the context travel with the deal, automatically, on the day it closes.

## The Baseline

In *Never Lose a Customer Again*, Joey Coleman divides the customer's first stretch with a business into eight phases. The third, **Affirm**, begins right after the purchase. The excitement of deciding fades and doubt arrives: was this the right call? Coleman observes that this is exactly when most businesses go quiet, because the sales team has moved on and delivery has not started. His prescription is to fill that silence deliberately with reassurance that the decision was sound.

That tells you what the customer feels and when, and Coleman offers many ways to respond. What remains for your CRM is making the right response happen every single time, including the week your best salesperson is on holiday.

## The Upgrade

Pair Coleman's phase with the **bowtie model** popularized by Winning by Design, the firm founded by Jacco van der Kooij. The bowtie redraws the funnel: the left side narrows to the sale as usual, but the sale is the knot in the middle, and a right side widens out through onboarding, the customer achieving results, and expansion. Its point is that the won deal is the midpoint of the record's journey.

Coleman supplies the urgency; the bowtie supplies the structure. Together they give you three things to build.

### 1. A handoff packet that gates the close

Create these as required fields on the deal. The stage cannot be changed to Closed Won until all are filled:

```text
Primary goal:        the result the buyer wants, in their words
Success measure:     how they will judge it, with a number or date
Why now:             the event that made them act
Promises made:       anything sales committed to beyond the standard scope
Key people:          day-to-day contact, decision maker, who to invoice
Risks and worries:   objections raised, past bad experiences
Start constraints:   dates, access, things that must happen first
```

Gating matters. A packet requested after the close gets filled in badly or not at all, because the salesperson's incentive ended with the signature.

### 2. A same-day closed-won automation

When the stage changes, one workflow does the following within minutes:

- Sends the customer a welcome from a named delivery person, confirming what happens next and when. It restates the buyer's primary goal, pulled from the packet.
- Creates the internal tasks: owner assigned, kickoff scheduled, access requested.
- Posts the packet to the delivery team's channel or project tool.
- Stamps `Customer start date` and sets the customer stage.

### 3. Customer-side stages

"Customer" as the final lifecycle value hides everything that follows. Add a `Customer stage` field:

| Stage | Entry rule |
| --- | --- |
| Onboarding | Deal marked won |
| Live | Setup checklist complete; customer is using the service |
| Achieved | The success measure from the packet has been met |
| Expanding | A renewal, upgrade or second purchase is recorded |

**The measurement:** track time from close to first customer contact, and time from close to Live. If either grows, the handoff is leaking.

## How to Apply It

1. **Interview delivery for ten minutes.** Ask which questions they currently have to re-ask every new customer. Those become packet fields.
2. **Add the packet fields to the deal** and make them required for the Closed Won stage.
3. **Write the welcome message** with merge fields for the delivery contact's name, the next step with a date, and the primary goal.
4. **Build the closed-won workflow:** welcome, tasks, packet post, date stamp, stage set.
5. **Add the `Customer stage` field** with its four entry rules, and automate the first one.
6. **Close a test deal** and check that every piece arrives where it should within the hour.
7. **Add both time measures to a monthly report.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Cobalt Managed IT provides outsourced IT support to accounting and law firms of 10 to 50 people. Contracts run about $2,800 a month. New clients often wait six working days between signing and hearing from an engineer, and the kickoff call opens with "So, tell us about your setup."

The operations manager asks the engineers what they re-ask. The answers shape the packet. For a newly signed 22-person accounting firm, it reads: primary goal, no downtime during the January to April filing season; success measure, zero lost billable days by the end of April; why now, a server failure in October cost two days; promises made, laptop refresh for four partners included in month one; risks, the previous provider was slow to answer the phone.

The deal closes at 3:10 pm. By 3:15 the managing partner has a welcome from the assigned engineer, by name, with a kickoff slot offered for the next morning and one sentence confirming that filing-season uptime is the priority. The engineer has the packet and three tasks.

Over the following quarter, time from close to first contact drops from six days to the same day, and the kickoff call starts from the packet instead of from zero. The "previous provider was slow" note leads the engineer to share a direct line on day one.

## Common Mistakes

- **Collecting the packet after the close.** Make it a condition of closing, when the salesperson still has a reason to complete it.
- **Sending a welcome from a no-reply address.** The customer is looking for a person. Send from a named individual whose replies are read.
- **Burying promises in call notes.** Non-standard commitments need their own field, or delivery discovers them when the customer complains.
- **Asking for twenty fields.** A long packet gets filled with "n/a". Keep the fields delivery actually uses.
- **Stopping at "Customer".** Without customer-side stages you cannot see who is stuck in onboarding until they cancel.

## Action Step

Message whoever delivers your product or service and ask: "What three things do you wish you knew about every new customer on day one?" Add those three as fields on your deal record, and draft a five-sentence welcome message that uses at least one of them.

## Quiz

### Q1. Your salespeople say they will complete the handoff notes "right after" each deal closes, yet most records are blank. What change is most likely to work?
- [ ] Send salespeople a weekly reminder email
- [ ] Ask delivery to gather the information on the kickoff call instead
- [x] Make the packet fields required before the deal stage can be set to Closed Won
- [ ] Shorten the notes to a single free-text box

**Why:** After the close the salesperson has little reason to go back. Gating the stage change puts the requirement at the moment they are motivated to finish.

### Q2. A new customer signs on Tuesday and hears nothing until the following Monday. According to the baseline idea, why is that gap costly?
- [x] Doubt about the decision peaks just after purchase, and silence leaves it unanswered
- [ ] Customers expect a discount if onboarding is delayed
- [ ] The CRM cannot report on deals with no activity for a week, so the new customer drops out of the numbers
- [ ] Delivery teams work faster when customers are kept waiting

**Why:** The period right after buying is when second thoughts are strongest. A same-day, personal confirmation of what happens next addresses the doubt before it grows.

### Q3. Your CRM shows 180 contacts at lifecycle stage "Customer". You cannot tell which are still being set up. What should you add?
- [ ] A separate CRM for the delivery team
- [ ] A note on each record updated by hand each week
- [ ] A lead score that keeps rising after purchase
- [x] A customer stage field with entry rules for onboarding, live, achieved and expanding

**Why:** Treating the sale as the end of the lifecycle hides post-sale progress. Customer-side stages with checkable entry rules show who is stuck and where.
