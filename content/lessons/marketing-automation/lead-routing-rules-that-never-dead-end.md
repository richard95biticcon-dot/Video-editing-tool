---
id: "marketing-automation/lead-routing-rules-that-never-dead-end"
title: "Route Every Lead to the Right Person With Rules That Never Dead-End"
track: "marketing-automation"
module: 4
order: 3
level: "intermediate"
summary: "Write a five-rule routing tree with a catch-all and a reassignment timer, then prove it with test leads so no inquiry is ever left without an owner."
objectives:
  - "Order routing rules so existing relationships are matched before any new assignment is made"
  - "Add a catch-all owner and a reassignment timer so no lead sits unassigned or untouched"
  - "Test a routing tree with sample leads and run a weekly zero-unassigned check"
builds_on:
  - "Aaron Ross and Marylou Tyler — Predictable Revenue: specialize sales roles so inbound leads are qualified by a dedicated responder"
tags: ["lead-routing", "crm", "round-robin", "sales-ops", "lead-assignment"]
updated: "2026-12"
---

## The Core Idea

Routing is the decision about who owns a lead, made in the second it arrives. If the rules have a gap, the lead does not go to the wrong person; it goes to nobody, and nobody notices. A good routing design is judged by one property: every possible lead ends at a named human, and stays there only as long as that human acts.

## The Baseline

In *Predictable Revenue*, Aaron Ross and Marylou Tyler argue that sales teams stall when one person does everything. Their fix is specialization: separate the people who respond to and qualify inbound leads from those who prospect outbound, those who close deals and those who look after existing customers. An inbound inquiry then reaches someone whose whole job is responding, rather than a closer who is in the middle of a negotiation.

The logic holds at any size. Even in a team of three, deciding in advance who handles new inquiries beats the shared inbox where everyone assumes someone else has it.

## The Upgrade

Specialization tells you which *role* should receive a lead. It takes for granted that the lead finds its way there. In a real CRM, several things can be true of a lead at once: it may belong to a current customer, match a territory and arrive during someone's holiday. Without a fixed order, rules conflict or miss. Use this order, top to bottom, and stop at the first match.

| Order | Rule | Why it comes here |
| --- | --- | --- |
| 1 | **Existing owner:** this person already has an open record with an owner | Never hand a known contact to a stranger |
| 2 | **Existing account:** their company or household is already a customer or open deal | The account owner has the context |
| 3 | **Segment or territory:** size, region, product line or language | Sends specialists the leads they are equipped for |
| 4 | **Capacity-weighted round robin:** share what remains among available people | Spreads load fairly |
| 5 | **Catch-all:** one named person receives anything unmatched | Guarantees no dead end |

Three details make it work.

**Round robin weighted by capacity, not equal turns.** Give each person a weight that reflects the hours they have for new leads, and skip anyone marked out of office. A part-timer with a weight of 1 beside a full-timer with a weight of 2 receives one lead in three.

**A catch-all that is a person, not a queue.** A shared queue is a dead end with a nicer name. The catch-all owner has one duty: reassign by hand within a set time and note which rule should have caught the lead.

**A reassignment timer.** Assignment is not the finish line. If a lead has no logged human activity within a set window during working hours, it is automatically moved to the next person and the first owner's manager is told. Thirty minutes suits high-intent requests; choose a window that matches your promised response time.

```text
ROUTING SPEC
1. Email matches an owned contact?        -> that owner
2. Domain/company matches an owned account? -> account owner
3. Segment rule: [field] = [value]        -> [team or person]
4. Otherwise round robin among: [names + weights], skip if out of office
5. Catch-all owner: [name]
Timer: no human activity in [N] working minutes -> reassign to [next], notify [manager]
Weekly check: open leads with no owner = 0
```

## How to Apply It

1. **Fill in the routing spec** above with real names. If you cannot name the catch-all owner, stop and decide that first.
2. **Confirm the matching fields exist.** Rule 2 needs a reliable company or email-domain field; rule 3 needs the segment field to be captured on the form.
3. **Set weights** for the round robin from each person's available hours, and agree who updates the out-of-office flag.
4. **Build the rules in order** in your CRM or form tool, with the catch-all as the final, unconditional step.
5. **Write eight to ten test leads** that each target one rule, plus awkward ones: a personal email address, a blank segment field, a lead arriving while an owner is away.
6. **Submit them and record the actual owner** beside the expected owner. Fix any mismatch and retest.
7. **Schedule the weekly check:** a saved view of open leads with no owner, and a second view of leads with no activity past the timer. Both should be empty.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallybridge sells payroll software to companies with 10 to 500 staff. Amara handles companies with over 100 employees. Ben and Chloe share the rest; Chloe works three days a week. Dev, the operations lead, is the catch-all.

Their spec: existing owner, then existing account by email domain, then "employees over 100 goes to Amara", then round robin between Ben (weight 5) and Chloe (weight 3), then Dev. The timer is 30 working minutes.

Dev writes nine test leads. Seven land as expected. Two do not:

| Test lead | Expected | Actual | Cause |
| --- | --- | --- | --- |
| New contact at a current customer, using a personal email address | Account owner | Round robin to Ben | Domain match cannot see personal addresses |
| Form submitted with employee count left blank | Round robin | Unassigned | Segment rule errored on the empty field and stopped |

The fixes: add a "company name" match as a second test in rule 2, and make employee count a required picklist so the segment rule always has a value. The second failure matters most. Before the test, blank-field leads had been sitting with no owner, and the weekly view turns up four real ones from the previous month.

## Common Mistakes

- **Putting territory before existing owner.** A current customer's new inquiry goes to a stranger. Match relationships first.
- **Equal round robin regardless of hours.** Part-timers and people on leave collect leads that then wait. Weight by capacity and skip absences.
- **Using a shared inbox as the catch-all.** Name one person and give them a time limit.
- **Treating assignment as done.** Add the timer so an untouched lead moves on.
- **Testing only the normal cases.** Gaps appear on blanks, personal emails and absences. Test those on purpose.

## Action Step

Open your CRM and build one saved view: open leads created in the last 90 days where the owner field is empty. Count them. Then write the name of your catch-all owner at the top of the routing spec and send that person the list.

## Quiz

### Q1. A contact who already has an open deal with one of your reps fills in a new form for a different product. Your territory rule would send it to another rep. Who should receive it?
- [ ] The territory rep, because territory rules keep things fair
- [ ] Whoever is next in the round robin
- [ ] The catch-all owner, to decide manually
- [x] The rep who already owns the contact, because existing ownership is checked first

**Why:** Matching an existing owner comes before segment or territory so that a known contact is never handed to someone without the history.

### Q2. Your weekly check finds six open leads with no owner, all with an empty "region" field. What is the right fix?
- [ ] Assign the six by hand and move on
- [x] Add an unconditional catch-all as the last rule and make region impossible to leave blank
- [ ] Remove the region rule entirely
- [ ] Send the six leads to a shared inbox

**Why:** Assigning them by hand treats the symptom. A final catch-all guarantees an owner, and fixing the field stops the rule from failing on empty values.

### Q3. Two reps share a round robin equally. One works two days a week, and her leads regularly wait until she is back. What should change?
- [x] Weight the round robin by available hours and skip anyone marked out of office
- [ ] Remove her from routing altogether
- [ ] Lengthen the reassignment timer so her leads are not moved
- [ ] Send all leads to the full-time rep and let him share them out

**Why:** Equal turns ignore capacity. Weights and an absence flag keep her in the rotation while stopping leads from being assigned to someone who is not there.
