---
id: "conversion-optimization/form-fields-cost-versus-value"
title: "Every Field Has a Price: Decide Which Form Questions Earn Their Place"
track: "conversion-optimization"
module: 4
order: 1
level: "intermediate"
summary: "Audit a form field by field with a ledger that shows who uses each answer, then keep, cut, relax or postpone each question and judge the result by qualified completions."
objectives:
  - "Build a field ledger that records who uses each answer and what decision it changes"
  - "Sort every field into keep, remove, make optional or ask after the conversion"
  - "Measure a form change by qualified completions instead of raw submissions"
builds_on:
  - "Luke Wroblewski — Web Form Design: Filling in the Blanks: question every field on a form"
tags: ["forms", "form-fields", "lead-quality", "friction", "lead-generation"]
updated: "2026-12"
---

## The Core Idea

A form field is a charge the visitor pays in effort and exposure, and your business is the one that has to justify the bill. Most forms carry questions nobody remembers adding and nobody uses. But the cure is not "always shorter": a field is worth its price when the answer changes what happens next, and worthless when it does not. Your job is to find out which is which, field by field.

## The Baseline

In *Web Form Design: Filling in the Blanks*, Luke Wroblewski argues that the first design decision on any form is whether each question needs to be there at all. Every field asks the visitor to read, recall something, type it, and wonder what you will do with it. Each of those is a moment in which a person can decide the form is not worth it. So he advises challenging every field: who asked for this, do we really need it, and could we get it another way or at another time?

The practice that grew from this is the familiar one. Strip the form to what is essential, and completions tend to rise because the task got smaller.

## The Upgrade

The baseline is right about cost. Its blind spot is that it only counts one side of the ledger.

**Where "fewer is better" breaks down.** If a salesperson, estimator or adviser handles every submission, the form is also a filter. Remove the questions that let the team prioritise, and you may get more submissions that are worse: students, tiny accounts, people outside your service area. The form looks healthier while the sales team's calendar fills with calls that go nowhere. For a self-serve signup with no human follow-up, this risk barely exists; for a sales-led business it is the main risk.

So judge each field on both sides, using three tools.

**1. The field ledger.** One row per field:

| Column | What to write |
| --- | --- |
| Field | The label as the visitor sees it |
| Cost to the visitor | Low (a tap, or autofilled), medium (typing), high (has to look it up, or it feels intrusive) |
| Who uses the answer | A named person or system, not "marketing" |
| Decision it changes | What happens differently depending on the answer |
| Needed for the next step? | Yes or no |
| Verdict | Keep, remove, optional, or after |

**2. The verdict rule.**

- **No named user, or no decision changes:** remove.
- **Changes a decision, and the next step cannot be delivered without it:** keep, required.
- **Changes a decision, but the next step can be delivered without it:** ask after the conversion, on the confirmation page, in the booking flow, or in the first conversation.
- **Useful to some visitors and harmless to skip:** optional, and labelled optional.

"The next step" is the literal next thing you do: send the guide, book the call, produce the quote. An email address is needed to send a guide. A job title is not.

**3. The measure: qualified completions.** Write down, before you change anything, what counts as a qualified submission: for example, one that the sales team accepts as worth a conversation. Then track two numbers for the old and new form:

```
Qualified completion rate = qualified submissions / visitors who saw the form
Qualified share           = qualified submissions / all submissions
```

The first number is the one you are trying to raise. The second tells you whether the team's time is being diluted. A change that raises raw submissions while the qualified completion rate stays flat has only created sorting work.

## How to Apply It

1. **List every field**, including hidden ones, consent boxes and dropdowns. Count them.
2. **Fill in the ledger with the people who receive the submissions.** Ask each of them to show you where the answer appears in their workflow. If nobody can, that is your answer.
3. **Apply the verdict rule** to each row. Expect arguments about "nice to have"; the test is a named decision, not interest.
4. **Find a later home for every "after" field**: the thank-you page, the calendar booking form, an onboarding email, or enrichment from the company's email domain.
5. **Protect one or two qualifying questions** if humans follow up. Make them cheap to answer: a short set of ranges to tap rather than a free-text box.
6. **Define "qualified" in writing** and get the sales team to agree to it before launch.
7. **Run the change** as a split test if you have the volume, or as a careful before-and-after if you do not, and compare qualified completion rate over whole weeks.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brightwater Fleet leases delivery vans to small businesses. Its quote request form has eleven fields: first name, last name, work email, phone, company name, job title, number of locations, number of vans needed, current leasing provider, "How did you hear about us?" and a comments box.

The marketer fills in the ledger with the two sales reps.

- **Number of vans** changes a real decision: for one or two vans, the rep sends the self-serve online order link instead of booking a call. Keep, as four tappable ranges.
- **Work email** is needed to deliver the next step. Keep.
- **First name** is used in the confirmation and the call. Keep; **last name** changes nothing, so remove.
- **Company name** lets the rep check for an existing account before the call. Keep.
- **Phone** is used only when someone misses a call. Move it to the calendar booking step, where giving a number for a scheduled call feels reasonable.
- **Current provider** shapes the call but is not needed to book it. Ask on the confirmation page.
- **Job title, number of locations, how did you hear, comments:** no rep could name a decision they change. Remove; attribution can come from analytics.

Eleven fields become four. Over the next four full weeks, suppose submissions rise from 60 to 84 per 2,000 form viewers, and submissions the reps accept as qualified rise from 33 to 41. Qualified completion rate moves from 1.65% to 2.05%, while qualified share falls from 55% to about 49%. The form is doing better at its actual job, and the lower share is visible and manageable because the van-count question routes small accounts to self-serve ordering automatically. Had the team also cut that question, they would have had no way to sort the extra volume.

## Common Mistakes

- **Counting fields instead of weighing them.** One high-cost field (a phone number on a newsletter signup) can hurt more than three low-cost ones. Rate the cost, then decide.
- **Celebrating raw submissions.** Report qualified completion rate alongside, every time.
- **Making everything optional as a compromise.** A wall of optional fields still looks like a long form. Remove or postpone instead.
- **Postponing a field and never asking again.** An "after" verdict needs a named place and owner, or the data is simply lost.
- **Keeping a field "for reporting".** If the answer only feeds a dashboard, find it in analytics or your CRM rather than charging the visitor for it.

## Action Step

Open your most important form and create the six-column ledger in a spreadsheet. Fill in every row yourself, marking "unknown" wherever you cannot name the person who uses the answer. Send the unknown rows to whoever receives the submissions with one question: "What would you do differently if this answer were missing?"

## Quiz

### Q1. A consultancy shortens its enquiry form from nine fields to three. Submissions rise by half, but the partners complain that most calls are now with people who cannot afford the service. What does the ledger approach suggest?
- [ ] Restore all nine fields, because short forms attract poor leads
- [ ] Keep the three fields and tell the partners to take more calls
- [x] Restore the one field that changes how a lead is routed, in a low-effort format, and compare qualified completion rate
- [ ] Add a required phone field to discourage casual enquiries

**Why:** The problem is a missing qualifier, not form length. Bring back only the field that changes a decision and judge the result on qualified completions.

### Q2. A field's answer is genuinely used by the onboarding team, but only after a customer has signed up. What is the right verdict?
- [ ] Keep it as a required field
- [x] Ask it after the conversion, in a named place with an owner
- [ ] Remove it permanently
- [ ] Make it optional on the signup form so that keen visitors can still answer it

**Why:** It changes a decision but is not needed to deliver the next step, so it belongs after the conversion where it costs no signups.

### Q3. After a form change, raw submissions rise 30% and the qualified completion rate is unchanged. How should you read this?
- [x] The change added unqualified volume and sorting work without adding the outcome you want
- [ ] The change is a clear win because more people completed the form
- [ ] The change failed and the old form should be restored immediately
- [ ] Qualified share must have risen

**Why:** Qualified completions per form viewer did not move, so the extra submissions are all unqualified; qualified share has fallen, and the team now has more to sift.
