---
id: "marketing-automation/lean-crm-data-model"
title: "Design a CRM Data Model With Only the Fields You Will Use"
track: "marketing-automation"
module: 2
order: 2
level: "beginner"
summary: "Cut your CRM down to fields that each do a named job, and document every one in a field dictionary so the model stays small."
objectives:
  - "Choose the objects your CRM needs and place each fact on the right one"
  - "Apply the earn-its-place test to keep, fix or cut any field"
  - "Write a field dictionary entry that states who sets a field and what uses it"
builds_on:
  - "Established CRM practice: a data model of contacts, companies and deals extended with custom fields"
tags: ["crm", "data-model", "custom-fields", "field-dictionary", "data-hygiene"]
updated: "2026-12"
---

## The Core Idea

Every field in a CRM is a small promise that somebody, or something, will keep it filled in and correct. Most teams make far more promises than they can keep, and the result is a database of half-empty columns nobody believes. A lean data model has fewer fields, each with a job, and each written down.

## The Baseline

A data model is the set of things your CRM stores and how they connect. Most CRMs start from much the same three **objects** (types of record):

- **Contacts:** individual people.
- **Companies** (sometimes called accounts): the organisations those people belong to.
- **Deals** (or opportunities): specific potential sales, each linked to contacts and usually a company.

Each object comes with standard fields such as name, email and deal value. When a business needs something the standard set does not cover, it adds **custom fields**. This is established practice with no single originator. A person, an organisation and a sale are different things, and storing them separately lets one company have several contacts and several deals over time.

## The Upgrade

The baseline tells you how to add fields. Nothing in it tells you when to stop, and adding a field takes seconds. Two tools set the limit.

### The earn-its-place test

A field stays only if you can name at least one of five jobs it does, and point to the actual thing that uses it:

| Job | The field is used to... | Proof it is real |
| --- | --- | --- |
| **Segment** | decide who is in a list or audience | A saved list filters on it |
| **Route** | decide who owns or handles the record | An assignment rule reads it |
| **Score** | raise or lower priority | A scoring rule reads it |
| **Personalize** | change what a message says | A template inserts or branches on it |
| **Report** | show up in a report someone reads | A named person opens that report |

"It might be useful one day" is not a job. Neither is a report nobody opens. If you cannot name the list, rule, template or reader, the field goes.

### The field dictionary

Every surviving field gets one row:

```
Field name:      plain label, plus the object it sits on
Type:            text / number / date / single-select / checkbox
Allowed values:  the exact picklist, or the format
Set by:          which person, form or automation writes it, and when
Used by:         the specific list, rule, template or report
```

The **Set by** line is the one most models skip, and it catches a different failure from the test. A field can have a real job and still be dead because nothing reliably fills it. If the honest answer to "set by" is "whoever remembers", either wire it to a form or automation, make it required at a specific moment, or cut it.

Two supporting rules keep the model honest:

- **Prefer picklists (fixed lists of options to choose from) to free text** for anything you will filter on. "Dental", "dentist" and "dental practice" are three segments to a computer.
- **Put the fact on the object it describes.** Employee count describes a company, so it lives on the company record, not copied onto each contact.

## How to Apply It

1. **Confirm your objects.** If you sell to individuals, you may only need contacts and deals. Add companies only when several people from one organisation are involved in a purchase.
2. **Export your field list** for each object, including how many records have each field filled.
3. **Run the test on every custom field.** Write the job and the proof next to it. No proof, mark it for removal.
4. **Check "set by" on the survivors.** Mark any field with no reliable writer as fix or cut.
5. **Merge duplicates and convert free text to picklists** where the field is used for segmenting, routing or scoring.
6. **Hide before you delete.** Remove cut fields from forms and layouts for 30 days. If nobody asks for them, archive them.
7. **Publish the dictionary** somewhere the team can read it, and make a new row the price of adding any new field.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tessera Workplace Safety sells first-aid and fire-safety courses to employers. Its CRM has grown to 64 custom fields across contacts, companies and deals. The sales coordinator says the deal screen takes two scrolls to get through, so she skips most of it.

The ops lead exports the list and runs the test. Results:

- **19 fields pass.** For example, *Course type* (single-select on the deal) routes the deal to the right lead trainer and personalizes the proposal template.
- **11 are duplicates.** Three fields hold headcount under different names, two of them on the contact.
- **34 fail.** *Office decor style*, *Preferred biscuit* and a set of fields from a campaign that ended two years ago have no list, rule, template or reader.

Of the 19 that pass, four fail "set by". *Training budget* is used in scoring but is filled on only 9 percent of deals, because nobody is prompted for it. The fix is to make it required when a deal enters the proposal stage, as a banded picklist instead of an exact figure buyers hesitate to give.

One dictionary row reads:

```
Field name:      Learner headcount (Company)
Type:            single-select
Allowed values:  1-10 / 11-50 / 51-200 / 201+
Set by:          enquiry form question; coordinator corrects after discovery call
Used by:         routing rule (51+ goes to senior rep); "Large accounts" list
```

The 11 duplicates merge into four fields that pass the test, so Tessera ends with 23 custom fields, all documented. The deal screen fits on one view, and fill rate on the scoring fields is something the ops lead can now check monthly.

## Common Mistakes

- **Adding a field for every question someone asks once.** Put one-off details in a note. Create a field only when the test passes.
- **Capturing exact numbers when bands will do.** If the field only routes or segments, a four-option picklist is easier to fill and cleaner to filter.
- **Deleting fields on day one.** Hide first. Some forgotten integration may still write to a field, and you want to find out safely.
- **Documenting the name but not the writer.** A dictionary without "set by" describes a wish, not a system.
- **Storing company facts on contacts.** When the fact changes, you will update one contact and leave four others wrong.

## Action Step

Pick the object your team uses most, probably deals. List its ten most visible custom fields and write next to each the job it does and the list, rule, template or report that proves it. Cross out every field where you left the proof blank, and hide those from the layout today.

## Quiz

### Q1. A manager asks for a new contact field, "Favourite sports team", because reps could mention it on calls. Under the earn-its-place test, what is the right response?
- [ ] Add it, because rapport helps close deals and a field is the surest way to make reps collect it
- [ ] Add it as free text so reps can write anything
- [x] Keep that detail in notes unless a list, rule, template or report will use it
- [ ] Add it but make it required so it is always filled

**Why:** None of the five jobs applies, since nothing would read the field. A note serves a rep preparing for a call without adding a promise the team must keep on every record.

### Q2. "Annual revenue band" is used by your lead-scoring rule, but only 12 percent of company records have it filled. What does the dictionary tell you to do?
- [ ] Keep it as is, because it passed the test
- [x] Fix the "set by" line: give it a reliable writer such as a form question or a required step, or cut it from the score
- [ ] Change it from a picklist to free text so it is quicker to fill
- [ ] Copy it onto the contact record so more people see it

**Why:** The field has a real job but no reliable writer, so the score built on it is mostly empty. Passing the test is not enough; something specific has to set the value.

### Q3. You have three fields called "Industry", "Sector" and "Vertical", all free text with overlapping values, and a saved list filters on "Sector". What is the best cleanup?
- [ ] Delete all three and start again later
- [ ] Leave them, since the list still works
- [ ] Make all three required so they stay consistent
- [x] Merge them into one single-select field with a fixed picklist, and repoint the list to it

**Why:** One field with controlled values is the only version a filter can rely on. Merging keeps the job the field does while removing the duplicates and spelling variants.
