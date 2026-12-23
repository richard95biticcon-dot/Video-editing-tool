---
id: "marketing-automation/lead-status-and-reason-codes"
title: "Separate Lead Status From Lifecycle Stage to See Where Leads Stall"
track: "marketing-automation"
module: 3
order: 2
level: "intermediate"
summary: "Set up a five-value lead status field with required reason codes, so every stalled or lost lead tells you which part of your marketing or follow-up to fix."
objectives:
  - "Explain what lifecycle stage and lead status each measure and why one field cannot do both jobs"
  - "Configure a five-value status set with a required reason picklist for disqualified and lost records"
  - "Read a monthly reason-code count and send each reason to the team that can fix it"
builds_on:
  - "HubSpot CRM convention: lifecycle stage and lead status kept as two separate properties"
tags: ["lead-status", "reason-codes", "crm", "pipeline-diagnostics", "sales-follow-up"]
updated: "2026-12"
---

## The Core Idea

Lifecycle stage answers "what is this person to us?" Lead status answers "what is happening with our follow-up right now?" Cram both into one field and you lose the second answer, which is the one that shows where leads stall. Keep them apart, and require a reason whenever a lead leaves the path, and your dead leads start producing instructions.

## The Baseline

HubSpot's CRM keeps two distinct contact properties, and the same separation is common in other CRMs. **Lifecycle stage** describes the relationship as a whole, with values such as subscriber, lead, qualified lead, opportunity and customer. It moves slowly and mostly forward. **Lead status** describes the progress of sales outreach on a lead that has been handed over: not yet touched, being worked, reached, parked, ruled out. It can change several times in a week.

The separation matters because the two questions have different owners and different clocks. Marketing cares that 200 people are at the qualified stage. A sales manager cares that 60 of those have never been called. One field cannot show both without turning into a list of fifteen hybrid values nobody uses consistently.

## The Upgrade

Default status lists tend to be long, overlapping, and silent about *why* a lead stopped. Two changes turn the field into a diagnostic.

### A compact status set

Five values, each defined by what has happened, not by how the rep feels about the lead:

| Status | Meaning | Leaves this status when |
| --- | --- | --- |
| New | Assigned, no outreach attempt logged | First attempt is logged |
| Attempting | At least one attempt, no two-way contact | They respond, or the cadence ends |
| Connected | A real two-way exchange has happened | A deal is opened, or the lead is parked or ruled out |
| Nurture | Could buy, not now; returned to marketing | A re-entry trigger fires |
| Disqualified | Will not be pursued | Stays unless reopened by a manager |

### A required reason that points to a fix

Make a `Status reason` picklist mandatory whenever status becomes Nurture or Disqualified, and whenever a deal is marked lost. No free text as the main field; free text cannot be counted. Write each reason so it names an owner:

| Reason | What it tells you | Goes to |
| --- | --- | --- |
| Wrong fit | You attracted people you cannot serve | Targeting and form questions |
| Bad timing | Real need, wrong month | The recycle path, with a revisit date |
| No response | Cadence ended with no contact | Follow-up cadence and speed |
| Chose alternative | Lost to a competitor or to doing it in-house | Offer and positioning |
| No budget | Need and fit, cannot pay | Pricing, or fit criteria if it is common |
| Bad data | Fake or unreachable contact details | Form validation |

Keep the list to six or seven. If reps pick "Other" more than about one time in ten, a reason is missing; read the notes and add it.

### The reading rule

Once a month, count reasons as a share of all closed-out leads. The largest share decides where the next improvement goes. This stops the habit of responding to every bad month by asking for more leads.

## How to Apply It

1. **Audit your current field.** Export the values in use. Mark any value that mixes relationship and activity, such as "Customer - follow up".
2. **Create or trim the lead status property** to the five values, and map old values onto them.
3. **Create the `Status reason` picklist** and make it conditionally required: the record cannot be saved as Nurture, Disqualified or Closed Lost without it.
4. **Automate the obvious transitions.** A logged call or sent sales email moves New to Attempting. A logged reply or completed meeting moves Attempting to Connected. Humans set only Nurture and Disqualified.
5. **Build two reports:** leads by status with age in status, and reasons by lead source for the last 30 days.
6. **Hold a 20-minute monthly review** where each top reason gets an owner and one change.

## Worked Example

*Hypothetical business; numbers are illustrative.* Castlegate Waste sells commercial waste-collection contracts to shops and restaurants. Its CRM has one field, "Lead Stage", with eleven values including "Warm", "Hot", "Called twice" and "Dead". The owner sees that 46 percent of last quarter's leads are "Dead" and concludes the ad agency is sending junk.

The office manager splits the field. Lifecycle stage keeps four values. Lead status gets the five above, and reason becomes required. After six weeks, 180 leads have been closed out:

| Reason | Count | Share |
| --- | --- | --- |
| No response | 81 | 45% |
| Wrong fit | 34 | 19% |
| Bad timing | 31 | 17% |
| Chose alternative | 22 | 12% |
| Other reasons | 12 | 7% |

The age-in-status report adds the detail: leads sit in New for a median of 26 hours before a first call, and most "No response" leads got two attempts.

The agency was not the main problem. The fix goes to follow-up: a same-hour first call and a longer cadence. "Wrong fit" turns out to be mostly households wanting a one-off clearance, so the quote form gains a "Type of premises" question. The 31 "Bad timing" leads, mostly locked into an existing contract, get revisit dates instead of being forgotten.

## Common Mistakes

- **Using status as a temperature gauge.** "Hot" and "Warm" are opinions. Define each status by an event that either happened or did not.
- **Making reason optional.** Optional fields get filled in on the easy cases only. Enforce it at the moment of saving.
- **Writing reasons that blame the lead.** "Tire kicker" tells nobody what to change. Every reason should map to something you control.
- **Leaving status set after the sale.** Clear lead status when someone becomes a customer, or old values pollute the stalled-lead reports.
- **Letting "No response" hide slow follow-up.** Always read it beside time-to-first-attempt and number of attempts before blaming lead quality.

## Action Step

Open your CRM and export the last 30 leads that went nowhere. In a spreadsheet, add one column and assign each a reason from the six in this lesson, using notes and activity history. Count them, then write one sentence naming the largest reason and who owns its fix.

## Quiz

### Q1. Your report shows 300 contacts at the "qualified lead" lifecycle stage. What does lead status add that the stage cannot?
- [ ] Which contacts have the highest lifetime value
- [ ] Which marketing channel produced each contact
- [x] How many have been contacted, are being chased, or have never been touched
- [ ] Whether the contacts gave consent to email

**Why:** Lifecycle stage shows where people are in the relationship. Status shows the state of follow-up inside that stage, which is where stalls become visible.

### Q2. Over a month, half of closed-out leads carry the reason "No response", and the median first attempt came a day after the inquiry. Where should the fix go first?
- [x] Follow-up speed and the length of the outreach cadence
- [ ] A new ad campaign aimed at a different audience
- [ ] A lower price to make leads more eager
- [ ] Removing the reason field because it is discouraging the team

**Why:** The reason points to follow-up, and the slow first attempt supports it. Changing targeting or price would treat a problem the data does not show.

### Q3. Reps are choosing "Other" for about a third of disqualified leads. What is the right response?
- [ ] Remove "Other" so reps must pick an existing reason
- [ ] Switch the reason field to free text so reps can explain properly
- [ ] Accept it, since some leads have unusual circumstances
- [x] Read the notes on those records, find the recurring cause, and add it as a named reason

**Why:** Heavy use of "Other" means the picklist is missing a real category. Forcing a wrong choice corrupts the counts, and free text cannot be counted at all.
