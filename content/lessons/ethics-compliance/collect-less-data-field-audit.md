---
id: "ethics-compliance/collect-less-data-field-audit"
title: "Collect Less, Convert More: The Form-Field and Retention Audit"
track: "ethics-compliance"
module: 5
order: 3
level: "intermediate"
summary: "Audit every form field and tracked attribute against a 90-day decision rule, set retention and deletion owners, and measure the result."
objectives:
  - "Apply the 90-day decision rule to every form field and tracked attribute"
  - "Assign a retention period and a deletion owner to the data you keep"
  - "Measure the audit with form completion rate and a breach-exposure count"
builds_on:
  - "Ann Cavoukian — Privacy by Design: build privacy in as the default instead of adding it afterwards"
  - "EU General Data Protection Regulation: the data-minimisation and storage-limitation principles"
tags: ["data-minimisation", "privacy-by-design", "forms", "data-retention", "lead-generation"]
updated: "2026-12"
---

## The Core Idea

Every piece of personal data you hold has a cost: a field someone had to fill in, a record you have to secure, and a line in the notice you would send if it leaked. Most marketing databases are full of data collected because it might be useful one day. The fix is to make each field earn its place by naming the decision it changes.

## The Baseline

Ann Cavoukian developed **Privacy by Design** in the 1990s at the office of Ontario's Information and Privacy Commissioner, which she went on to lead. Its central claim is that privacy should be built into systems from the start and be the default setting, so that a person who does nothing is still protected. She also argued against treating privacy and business goals as a trade-off, describing the aim as positive-sum.

The GDPR turns a similar instinct into two legal principles. **Data minimisation** says personal data should be adequate, relevant and limited to what is necessary for the purpose it is collected for. **Storage limitation** says it should be kept in identifiable form no longer than that purpose requires.

Both are stated as principles. Neither tells a marketer which of the eleven fields on a quote form should go.

## The Upgrade

"Only what is necessary" loses every meeting, because anyone can imagine a future use for any field. The audit below replaces imagination with a rule that has a date on it. The rule and the measures are my own working method, built on those principles.

### The 90-day decision rule

For each field and each tracked attribute, complete this sentence:

```text
In the next 90 days, [named person or system] will use [field]
to decide [specific decision].
```

If you cannot complete it truthfully, the field goes. "Segmentation", "insights" and "personalisation" are not decisions. "Sales will call leads with a bill over $150 first" is.

Three outcomes are possible:

| Outcome | When | Action |
| --- | --- | --- |
| **Keep** | The sentence is true at this step | Stays, with a retention period |
| **Defer** | The sentence becomes true only at a later step | Ask at that step, not before |
| **Remove** | No true sentence, or you can get it without asking | Delete the field and the stored values |

There is one exemption. Records you are legally required to keep, such as invoices and tax records, follow the period the law sets, and a suppression list must keep the minimum needed to honour opt-outs. Ask an accountant or lawyer for those periods; this lesson is educational, not legal advice, and requirements differ by country.

### Retention and ownership

Every field that survives gets two more entries: **how long** it is kept, measured from a clear event such as last contact, and **who** is responsible for deleting it. A retention period without a named owner does not get carried out.

### Measure both sides

- **Form completion rate** = completed forms ÷ form starts. This is the commercial side. Shorter forms often complete better, but not always, and a qualifying question can be worth the friction. So measure instead of assuming.
- **Breach exposure** = person-records held × personal fields per record. This is a rough count of the data points you would have to account for after a breach. Track separately how many records contain a sensitive field such as date of birth, income or health details.

## How to Apply It

1. **Inventory fields.** List every field on every form, plus attributes your tools attach automatically: location, device, pages viewed, lead score.
2. **Write the 90-day sentence** for each, with the person who would use it in the room. Mark keep, defer or remove.
3. **Check for a quieter source.** Campaign source can come from link tags instead of asking how someone heard about you. If the data arrives without asking, remove the field.
4. **Record baselines** for completion rate and breach exposure before changing anything.
5. **Change the form**, and delete the stored values for removed fields. Removing the field while keeping ten years of old answers is half the job.
6. **Set retention and an owner** for each remaining field, and schedule the first deletion run.
7. **Re-measure after a month**, and repeat the audit whenever a form or tool is added.

## Worked Example

*Hypothetical business; numbers are illustrative.* Orchard Quay Solar installs home solar panels. Its quote form has eleven fields, and the audit goes through them.

| Field | 90-day decision | Outcome |
| --- | --- | --- |
| First name | Addressing the quote | Keep, merged into one name field |
| Last name | None at quote stage | Remove (merged) |
| Email | Sending the quote | Keep |
| Phone | Surveyor books a visit | Keep, optional |
| Postcode | In service area or not | Keep |
| Homeowner yes/no | Qualifies the lead | Keep |
| Average monthly bill | Sizes the system | Keep |
| Street address | Needed only to book a survey | Defer to booking |
| Date of birth | None; the finance provider asks itself | Remove |
| Household income band | None | Remove |
| How did you hear about us | Budget split, but link tags capture it | Remove |

Five fields leave the form: one merged, one deferred, three removed. Eleven becomes six.

**Retention.** Leads that never became customers are deleted 12 months after last contact. The owner is the operations manager, with a run on the first Monday of each quarter.

**The two measures.** Before the audit, 1,200 people a month started the form and 264 finished: 22%. The month after, 348 of 1,200 finished: 29%. One month is not proof of cause, so Orchard Quay keeps watching the rate and checks that the share of leads who book a survey has not dropped.

On exposure, the database held 9,400 lead records going back six years, each with eleven fields: 103,400 data points, all 9,400 including a date of birth and an income band. After the deletion run and field removal it holds 2,900 records with six fields: 17,400 data points, about 83% fewer, and no record contains either sensitive field.

## Common Mistakes

- **Accepting "we might need it later".** Later is not a decision. If the need appears, ask then, with a reason the customer can see.
- **Removing fields but keeping the history.** Old values are still held and still exposed. Delete them.
- **Auditing forms and ignoring automatic attributes.** Enrichment tools and tracking add data nobody typed. They face the same sentence.
- **Setting retention with no owner or date.** Name the person and put the run in a calendar.
- **Judging by completion rate alone.** If more forms arrive but fewer leads qualify, restore the one qualifying question that earns its friction.

## Action Step

Open your most-used form. For each field, write the 90-day sentence or the word "none". Count the nones, remove or defer at least one field today, and note your current completion rate so you have a baseline to compare against in a month.

## Quiz

### Q1. A webinar sign-up form asks for job title. The team says it is for segmentation, but no email, call list or report has used it in a year. What does the audit say?
- [ ] Keep it, because segmentation is a valid purpose
- [ ] Make it a required field so the data is more complete
- [ ] Keep it but stop storing new answers
- [x] Remove it and delete stored values, since nobody can name a decision it will change in 90 days

**Why:** "Segmentation" is a category, not a decision. With no named decision and a year of non-use, the field fails the rule, and the old values go too.

### Q2. An online shop asks for a phone number at newsletter sign-up because couriers need one for delivery. Which outcome fits?
- [ ] Keep, because the business does use phone numbers
- [x] Defer: ask at checkout, where the delivery purpose applies
- [ ] Remove permanently from every form
- [ ] Keep, but hide the reason to reduce friction

**Why:** The 90-day sentence is true, but only at the delivery step. Deferring collects the data at the point where the purpose exists and the customer can see why.

### Q3. After cutting a lead form from nine fields to four, completions rise, but the sales team reports far more unqualified leads. What should you do?
- [ ] Restore all nine fields
- [ ] Ignore sales, because the completion rate improved
- [x] Add back the single qualifying question that changes who sales calls, and keep the rest out
- [ ] Buy third-party data to qualify leads without asking

**Why:** A qualifying question passes the 90-day rule because it changes a real decision. The other removed fields still do not, and buying data collects more, not less.
