---
id: "marketing-automation/journey-map-to-ops-table"
title: "Turn Your Customer Journey Map Into Triggers, Owners and Handoffs"
track: "marketing-automation"
module: 1
order: 3
level: "beginner"
summary: "Convert each stage of your journey map into a row with an observable trigger, a CRM field, a named owner and a response, and find the gaps where rows will not fill in."
objectives:
  - "Rewrite each journey stage as an observable event that a system or person can detect"
  - "Build an operations table naming the trigger, data field, owner and response for every stage"
  - "Identify the stages with no event or no owner and prioritize them as the first gaps to close"
builds_on:
  - "Ryan Deiss — the Customer Value Journey: eight stages a customer moves through, from Aware to Promote"
tags: ["customer-journey", "triggers", "crm-fields", "handoffs", "operations"]
updated: "2026-12"
---

## The Core Idea

A journey map describes what you want customers to experience. It does not make any of it happen. Until each stage is tied to an event you can detect, a field that records it, a person who owns it and a response that fires, the map is a poster. The work of this lesson is translating the poster into a table your CRM (customer relationship management system, the database of your leads and customers) and your team can execute.

## The Baseline

Ryan Deiss's Customer Value Journey lays out eight stages a person passes through with a business: **Aware** (they learn you exist), **Engage** (they consume something of yours), **Subscribe** (they give you permission to contact them), **Convert** (they make a first small commitment of money or time), **Excite** (they get value from that commitment), **Ascend** (they buy more), **Advocate** (they speak well of you when asked) and **Promote** (they actively refer others).

Its strength is that it makes you plan the whole relationship in sequence, including the stages after the first sale that most marketing plans ignore. It is a strategy tool: it tells you what should happen next for the customer.

How to draw and choose the offers for each stage is covered in the funnels track. Here you take a finished map and wire it up.

## The Upgrade

The stages are written from the customer's point of view: they become excited, they become an advocate. Software cannot see excitement. Neither can a busy team member. For a stage to run, it needs four things the map leaves out.

### The ops table

One row per stage, five columns:

| Column | Question it answers | Test for a good answer |
| --- | --- | --- |
| **Trigger** | What observable event says a person has entered this stage? | Could two people look at the record and agree it happened? |
| **Field** | Where is it recorded? | A named CRM field with a specific value or date |
| **Owner** | Who is accountable for this stage working? | One named person, not a department |
| **Response** | What happens next, and is it automated or manual? | Starts with a verb and has a deadline |
| **Exit** | What event moves them to the next stage? | It is the trigger of another row |

### Writing triggers that can be detected

Replace feelings with behavior. A few translations:

- "Engaged with our content" becomes "watched the sample lesson to the end" or "replied to an email".
- "Excited" becomes "completed the first session" or "logged in three times in the first week".
- "Advocate" becomes "gave a rating of 9 or 10" or "agreed to a testimonial request".

Not every stage belongs in the CRM. Aware and much of Engage happen to anonymous people; record those in analytics and start your CRM rows where a person becomes identifiable, usually Subscribe.

### The gap rule

After a first pass, mark every blank cell. Then sort the gaps:

```text
No trigger  -> you cannot tell when it happens. Fix first: define one event.
No owner    -> everyone assumes someone else has it. Fix second: assign a name.
No field    -> it happens but leaves no trace. Fix third: add one field.
No response -> you notice and do nothing. Fix last, because now you can.
```

The order matters. A response cannot be automated without a trigger, and an automation without an owner goes unmaintained.

## How to Apply It

1. **Copy your stages down the left side** of a spreadsheet. Use your own stage names if you adapted the eight.
2. **Write one trigger per stage** as a past-tense event with a subject: "Lead submitted the trial form." If you want two triggers, pick the one that happens most often and note the other.
3. **Name the field and value.** For example, `Lifecycle stage = Trial` plus `Trial start date`. If the field does not exist yet, write "to create".
4. **Put a name in the owner column.** In a small business the same name may appear several times; that is fine. A blank is not.
5. **Write the response** with a verb, a channel and a deadline, and tag it A (automated) or M (manual).
6. **Fill in the exit** and check that it matches the trigger of a later row. Any exit that leads nowhere is a dead end.
7. **Circle the blanks** and apply the gap rule to choose what to fix this month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Calle Abierta is an online Spanish school for adults with a founder, one student-success coordinator named Priya, and six part-time tutors. Its journey map hangs in the founder's notes. Here is the middle of its ops table after the first pass, with the exit column left off to save space:

| Stage | Trigger | Field | Owner | Response |
| --- | --- | --- | --- | --- |
| Subscribe | Submitted the placement quiz | Stage = Lead; Quiz level | Founder | A: email result and trial-class link within 5 minutes |
| Convert | Booked a paid trial class | Stage = Trial; Trial date | Priya | A: confirmation; M: tutor reads quiz answers before class |
| Excite | *blank* | *blank* | *blank* | "Students love their first class" |
| Ascend | Purchased a 12-week plan | Stage = Student; Plan start | Priya | A: welcome and schedule; M: Priya calls in week 1 |
| Advocate | *blank* | *blank* | Founder | M: ask for reviews "when it feels right" |

Two rows will not fill in. Excite has no trigger, field or owner, which explains something the founder had noticed without understanding: of roughly 40 trial classes a month, about 15 students never book again and nobody contacts them.

Applying the gap rule, the trigger comes first. Excite becomes "attended the trial class", recorded by the tutor ticking `Trial attended = yes`. Priya owns it. The response: an automated message the same evening with the tutor's notes and a plan recommendation, and a manual task for Priya if no plan is bought within four days. Advocate gets a trigger too: "completed week 6 and attended at least 10 of 12 classes", which replaces "when it feels right" with an event.

## Common Mistakes

- **Using a feeling as a trigger.** If it cannot be observed, it cannot start anything. Pick the behavior that best signals the feeling.
- **Writing a team as the owner.** "Marketing" owning a stage means no one does. Use one name; that person can delegate the tasks.
- **Building responses before triggers.** An email sequence with no reliable event to start it gets launched by hand, then forgotten.
- **Forcing anonymous stages into the CRM.** Awareness belongs in analytics. Start CRM rows where you have a name or an address.

## Action Step

Take the three stages that sit closest to your first sale and write a row for each: trigger, field, owner, response, exit. Mark any cell you cannot fill honestly. This takes about 15 minutes and gives you your first gap list.

## Quiz

### Q1. Which of these is a usable trigger for the Excite stage of a software product?
- [ ] The customer feels confident using the product
- [ ] The customer has been onboarded successfully
- [ ] The customer is happy with their purchase
- [x] The customer created their first project within seven days of signing up

**Why:** Only the last option is an observable event two people would agree on and a system could detect; the others describe states of mind or vague outcomes.

### Q2. Your table shows a stage with a clear trigger and a field, but the owner cell says "Sales and support." What should you do?
- [ ] Leave it, since two teams means double coverage
- [x] Replace it with one named person accountable for the stage working
- [ ] Remove the stage from the table until the two teams agree between themselves who should have it
- [ ] Automate the response so that no owner is needed

**Why:** Shared ownership means each side assumes the other has it, and even a fully automated response needs one person responsible for keeping it working.

### Q3. A first pass leaves you with four gaps: one stage has no trigger, one has no response, one has no field and one has no owner. Which do you fix first?
- [x] The stage with no trigger, because nothing else can be built until the event is defined
- [ ] The stage with no response, because customers notice silence
- [ ] The stage with no field, because reporting depends on it
- [ ] Whichever stage is earliest in the journey

**Why:** The gap rule puts triggers first: without a detectable event there is nothing to record, own or respond to.
