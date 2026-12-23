---
id: "marketing-automation/mistake-proof-data-entry"
title: "Mistake-Proof Data at the Point of Entry Instead of Cleaning It Later"
track: "marketing-automation"
module: 7
order: 3
level: "intermediate"
summary: "Apply five factory-style mistake-proofing devices to your forms and CRM fields, and track data quality on a four-number monthly scorecard."
objectives:
  - "Identify the most common data errors in your CRM and the entry point that allows each one"
  - "Redesign forms and fields with picklists, validation, staged requirements, auto-formatting and duplicate checks"
  - "Track completeness, validity, duplicate rate and staleness on a monthly scorecard"
builds_on:
  - "Shigeo Shingo — poka-yoke: mistake-proofing in the Toyota Production System"
tags: ["data-quality", "poka-yoke", "crm", "forms", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

Bad data is rarely a people problem. It is a design problem: the form or field allowed the error. Change the entry point so the mistake cannot be made, or is caught the moment it happens, and you stop paying for cleanup that never ends.

## The Baseline

Shigeo Shingo, an industrial engineer closely associated with the Toyota Production System, developed the practice known as **poka-yoke**, usually translated as mistake-proofing. His starting assumption was that people will always make occasional slips, however careful or well trained they are. Telling workers to pay more attention does not remove errors. Redesigning the work does.

Mistake-proofing devices are commonly described as working in one of two ways. A prevention device makes the error physically impossible, like a part shaped so it only fits one way round. A detection device catches the error immediately, then stops the process or warns the worker before the defect moves downstream. (Shingo's own classification separated devices that halt the process from devices that only warn.) Either way, inspection happens at the source, where fixing costs almost nothing, instead of at the end of the line.

## The Upgrade

Shingo was working with parts and assembly lines. A CRM record is also something assembled in steps by several hands, and a wrong value moves downstream into routing, scoring and messages. Here is his idea translated into five devices for customer data, plus the measurement factories would insist on.

### Five devices

| Device | Error it prevents | How to build it |
| --- | --- | --- |
| **Picklist in place of free text** | Forty spellings of the same industry or source | Any field used in a rule, segment or report gets fixed options. Keep free text for notes only. |
| **Validation on email and phone** | Typos and unreachable contacts | Check format on entry. On forms, show the entered email back or suggest a correction for an obvious domain typo. |
| **Required at the stage it becomes known** | Fake values typed to get past a form, or blanks nobody returns to | Require a field when the record moves to the stage where someone actually knows the answer, not at creation. |
| **Auto-format on save** | Mixed capitalization, stray spaces, inconsistent phone formats | Lowercase and trim emails, standardize phone format, apply title case to names where safe. |
| **Duplicate check on create** | The same person entered twice | Search on normalized email and phone before a new record is saved; offer the existing record instead. |

The first two are *prevention* devices and the last is a *detection* device, in that vocabulary. The third deserves attention because it reverses a common instinct. Making everything mandatory up front does not produce complete data. It produces "n/a," "test" and 000-000-0000, which are worse than blanks because they look like data.

### One rule for picklists

Every picklist needs an escape hatch that is still measurable: an "Other" option with a short text box. Review "Other" entries monthly. If one answer keeps appearing, promote it to an option. If "Other" exceeds roughly a tenth of entries, your list does not match reality and needs rework. That threshold is a working rule of thumb, not a benchmark.

### The monthly scorecard

| Metric | Definition | How to pull it |
| --- | --- | --- |
| Completeness | Share of active records with all critical fields filled | Filtered view: critical fields not empty |
| Validity | Share of filled critical fields holding a usable value | Bounced emails, placeholder values, failed format checks |
| Duplicate rate | Duplicates found as a share of records created this month | Your tool's duplicate report or a match on normalized email |
| Staleness | Share of open records with no activity or update past your age limit | Last-activity date older than the limit |

Limit "critical fields" to five or six: the ones your routing, scoring and reporting depend on. When a number worsens, do not launch a cleanup first. Ask which entry point let the errors in, and add a device there.

## How to Apply It

1. **Sample 100 recent records** and tally the errors you see: blanks, junk values, inconsistent spellings, duplicates, bad contact details.
2. **Rank the errors** by how much downstream damage each causes. A wrong owner or source matters more than a missing job title.
3. **Trace the top three to their entry point:** a web form, a manual create screen, an import or an integration.
4. **Choose one device for each** from the table and build it.
5. **Name your critical fields** and record the four scorecard numbers as a baseline.
6. **Recheck in 30 days.** Keep devices that moved a number; rethink those that did not.

## Worked Example

*Hypothetical business; numbers are illustrative.* Marlow Floors supplies and fits wood flooring for homes. Leads arrive from a website form, showroom walk-ins typed in by staff, and phone calls. The owner cannot trust the report showing which source produces signed jobs.

A sample of 100 records shows why. "Lead source" is free text with 23 variations, including "google," "Google ads," "web" and "online." Budget is blank on 61 records, and on 14 more it holds "not sure." Nine people appear twice, once from the form and once from a showroom visit.

Three devices go in:

- **Lead source** becomes a picklist of eight options plus "Other." The website form fills it automatically; staff choose it for walk-ins and calls.
- **Budget range** stops being asked on the first form. It becomes a picklist required when a record moves to the "Home measure completed" stage, when the estimator has just discussed it.
- **Duplicate check** runs on the staff create screen, matching on phone and lowercased email, and shows the existing record.

Baseline versus one month later, on new records only: completeness of critical fields goes from 48 percent to 86 percent, duplicates created fall from nine to one, and "Other" accounts for 6 percent of sources. The remaining gap is mostly phone leads logged in a hurry, which points to the next device: a shorter create screen for calls.

## Common Mistakes

- **Making every field required on the first form.** People invent answers to get through. Require fields at the stage they become known.
- **Blaming and retraining staff.** Training fades. Change the field so the wrong entry is impossible.
- **Picklists with no "Other."** People pick the nearest wrong option and the error becomes invisible. Offer "Other" and review it.
- **Forgetting imports and integrations.** Spreadsheets and connectors bypass form validation. Apply the same formatting and duplicate rules there.
- **Measuring once.** A single audit is a photo. The monthly scorecard shows whether the devices keep working.

## Action Step

Open your 25 most recently created records. In a short list, tally every error you see by type. Circle the most frequent one, write down which entry point allowed it, and name the one device from the table that would have blocked it.

## Quiz

### Q1. Your first-touch form requires "annual budget," and a third of entries say "1" or "n/a." What is the mistake-proofing fix?
- [ ] Add a warning that false answers will be rejected
- [x] Remove it from the first form and require it at the stage when someone has learned the answer
- [ ] Make the field a longer free-text box
- [ ] Keep it and delete the junk values every month

**Why:** Junk values show the field is required before the answer is known or the person is willing to give it. Moving the requirement to the right stage removes the cause instead of cleaning the result.

### Q2. A "lead source" picklist shows "Other" on 30 percent of new records. What does that tell you?
- [ ] Staff are picking "Other" to save time and need retraining on how to use the list properly
- [ ] The picklist is working as intended
- [ ] "Other" should be removed so people must choose
- [x] The options do not match how leads really arrive, so the list needs revising

**Why:** A high share of "Other" is a signal about the list, not the people. Reviewing those entries shows which options to add.

### Q3. Your duplicate rate rose this month. According to the lesson, what should you do first?
- [x] Find which entry point created the duplicates and add a check there
- [ ] Run a full merge of the database
- [ ] Ask the team to search for an existing record every time before they create a new one
- [ ] Stop tracking the metric until the next cleanup

**Why:** Merging treats the symptom and the duplicates return. Fixing the entry point that allowed them is inspection at the source, which is the heart of poka-yoke.
