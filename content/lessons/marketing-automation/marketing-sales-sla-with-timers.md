---
id: "marketing-automation/marketing-sales-sla-with-timers"
title: "Turn the Marketing-Sales Agreement Into Timers and Alerts"
track: "marketing-automation"
module: 3
order: 3
level: "intermediate"
summary: "Convert each promise in your lead handoff agreement into a timestamp, a breach alert and a reassignment rule, so the agreement enforces itself."
objectives:
  - "Rewrite a handoff promise as a start timestamp, a stop timestamp and a time limit"
  - "Build a warning, breach alert and automatic reassignment for an overdue lead"
  - "Use a required accept-or-reject step to give marketing weekly feedback on lead quality"
builds_on:
  - "HubSpot — the marketing and sales service-level agreement, part of the alignment approach it calls smarketing"
tags: ["sla", "lead-handoff", "crm-automation", "alerts", "sales-alignment", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

An agreement that lives in a document depends on people remembering it at the exact moment they are busiest. An agreement built into the CRM does not. Every promise in a handoff agreement can be expressed as a clock that starts on one event and stops on another, and a clock can raise an alarm.

## The Baseline

HubSpot popularized the marketing and sales service-level agreement, or SLA, as part of the sales-and-marketing alignment approach it calls "smarketing". The idea borrows from IT service contracts: two parties write down what each owes the other, in numbers. Marketing commits to delivering a stated quantity of leads that meet an agreed quality definition. Sales commits to following up on those leads within a stated time and with a stated depth, meaning a minimum number of attempts before giving up.

The strength of the idea is reciprocity. Marketing cannot dump unqualified names on sales, and sales cannot let good leads go cold, without breaking a visible commitment. Deciding what those commitments should be is alignment strategy, covered in the B2B track. This lesson assumes you have the promises and need them kept.

## The Upgrade

Most SLAs are agreed in a meeting, saved as a slide and ignored by the third week. Nobody decided to break them; nothing noticed when they broke. The fix is to write each promise as plumbing: two timestamps and three timed steps.

### The promise-to-plumbing template

```text
Promise:      [who] will [do what] within [time limit]
Start stamp:  field set automatically when the clock starts
Stop stamp:   field set when the promise is met
Warning:      at [50-75%] of the limit -> notify the owner
Breach:       at 100% -> notify owner and manager, set Breached = yes
Consequence:  at [limit + grace] -> reassign automatically
```

A promise you cannot fit into this template is an aspiration. Either sharpen it or take it out of the agreement.

### Three decisions that make the timers fair

- **Count business hours only.** A lead that arrives Friday evening should not be in breach by Saturday morning unless you staff weekends. Either use your platform's business-hours setting or start the clock at the next opening time.
- **Stop the clock on a real action.** A logged call, a sent one-to-one email or a booked meeting counts. Opening the record does not.
- **Reassign to somewhere, never to nowhere.** The consequence step needs a named backup or a round-robin pool, and the reassigned lead starts a fresh clock.

### The accept-or-reject gate

Add a required `Disposition` field the owner must set within the SLA window: **Accepted** or **Rejected**, with a reason picklist on rejection (wrong fit, duplicate, bad contact data, not a buyer). This does two jobs. Accepting stops the first clock with a deliberate act. Rejecting sends structured feedback to marketing on the half of the agreement that is usually unmeasured: quality.

### The weekly scorecard

| Side | Metric | Source |
| --- | --- | --- |
| Sales | Share of leads dispositioned inside the limit | Start and stop stamps |
| Sales | Share reaching the agreed number of attempts | Activity count |
| Marketing | Qualified leads delivered against target | Stage entry dates |
| Marketing | Rejection rate, broken down by reason and source | Disposition field |

## How to Apply It

1. **List each promise in your current agreement** and rewrite it in the template. Expect two to four.
2. **Create the fields:** `Handoff time`, `First response time`, `Disposition`, `Rejection reason`, `SLA breached`.
3. **Build the start trigger:** when a lead meets your qualified definition and gets an owner, stamp `Handoff time` and send the owner a notification with the lead's source and request.
4. **Build the stop trigger:** setting `Disposition`, or the first logged outreach if that comes sooner, stamps `First response time`.
5. **Build the three timed branches** (warning, breach, reassignment) that check whether the stop stamp is still empty.
6. **Test with a dummy lead** and let it breach on purpose. Confirm each alert arrives and the reassignment happens.
7. **Send the scorecard automatically** to both team leads every Monday.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernbank Mortgages arranges home loans for first-time buyers. Marketing passes enquiries to three advisors. The written agreement says advisors respond "promptly" and make "several" attempts.

The operations lead rewrites it. Promise one: an advisor dispositions each enquiry within 2 business hours. Promise two: accepted enquiries get 5 attempts over 8 business days. Promise three: marketing delivers 120 qualified enquiries a month with a rejection rate under 15 percent.

The build: a warning message to the advisor at 90 minutes, a breach alert to the advisor and the team manager at 2 hours, and reassignment to the next advisor in the rotation at 3 hours.

In the first four weeks, 131 enquiries arrive. 88 percent are dispositioned on time, and 11 are reassigned, nine of them on the days one advisor is out at client appointments, which leads to a schedule change in the rotation. On the marketing side, 27 enquiries are rejected, a rate of 21 percent, above the promise. Nineteen carry the reason "wrong fit" and trace to one campaign attracting landlords who want buy-to-let loans, which the firm does not arrange. Marketing adds a question to that form about how the property will be used. Both findings came from fields, not from a tense meeting.

## Common Mistakes

- **Alerting only the person who is already late.** Breach alerts should also reach someone with the authority to act.
- **Setting limits you have never measured against.** Record actual response times for two weeks first, then set a limit that is ambitious but reachable.
- **Letting the rejection reason be optional.** Without it, marketing sees a rejection count and learns nothing.
- **Treating breaches as a disciplinary tool.** Use them to find causes such as coverage gaps and overloaded owners. People hide data that is used against them.
- **Measuring only the sales half.** If marketing's volume and rejection rate are not on the same scorecard, it is a surveillance system, not an agreement.

## Action Step

Take one promise from your handoff agreement, or write one if none exists. Fill in the six lines of the promise-to-plumbing template for it, naming the exact fields and the exact person or pool the lead is reassigned to. Send it to the other team's lead for agreement.

## Quiz

### Q1. Your SLA says sales will contact new leads within one hour, yet the average is nine hours and nobody noticed for a month. What is the most direct fix?
- [ ] Shorten the promise to thirty minutes to create urgency
- [ ] Present the agreement again at the next team meeting
- [ ] Ask marketing to send fewer leads until sales catches up
- [x] Stamp the handoff and first response, then add a breach alert and automatic reassignment

**Why:** The promise failed because nothing detected the breach. Timestamps and alerts make lateness visible at the moment it happens.

### Q2. A lead submitted at 7 pm on Saturday shows as breached on Monday morning, and advisors say the system is unfair. What should you change?
- [ ] Remove reassignment so nobody is penalized
- [x] Run the timer on business hours only
- [ ] Extend the limit to 48 hours for every lead
- [ ] Exclude weekend leads from all reporting

**Why:** The timer should measure what the team can control. Business-hours clocks keep the standard tight on weekdays without recording breaches that nobody could have prevented.

### Q3. After adding the accept-or-reject step, the rejection rate is 30 percent and most rejections say "wrong fit" from one lead source. What does this tell you?
- [x] Marketing's quality promise is being missed, and that source's targeting or form needs fixing
- [ ] Sales is rejecting leads to avoid work and the step should be removed
- [ ] The response time limit is too short
- [ ] The CRM is assigning leads to the wrong advisors

**Why:** Structured rejection reasons by source are the feedback loop for marketing's half of the agreement. A concentrated reason from one source points to a specific fix.
