---
id: "marketing-automation/quarterly-crm-cleanup-runbook"
title: "Run a Quarterly CRM Cleanup: Duplicates, Decay and Dead Records"
track: "marketing-automation"
module: 7
order: 4
level: "advanced"
summary: "Follow a half-day runbook with written survivorship rules, a staleness definition and a backup-first step to clean your CRM safely every quarter."
objectives:
  - "Write survivorship rules that decide which record and which field values win in a merge"
  - "Define staleness and move inactive records to an archive instead of deleting them"
  - "Run a backup-first cleanup runbook in half a day and log what changed"
builds_on:
  - "Established practice: CRM data hygiene through deduplication, standardization and archiving"
tags: ["crm-cleanup", "deduplication", "data-hygiene", "runbook", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

A cleanup is dangerous in proportion to how many decisions are made on the spot. Write the rules once, before you touch a record: which duplicate survives, which value wins, what counts as dead, and how to undo it. Then the cleanup becomes a routine anyone can repeat every quarter without fear.

## The Baseline

CRM hygiene is established practice with three standard moves. **Deduplication** finds records that describe the same person or company and merges them. **Standardization** brings values into one format, so "UK," "U.K." and "United Kingdom" become a single value. **Archiving** takes records that are no longer active out of daily views.

Most teams know these moves and lack a way to do them consistently. A cleanup happens when the mess becomes painful, one person makes hundreds of judgment calls, nothing is written down, and the next cleanup a year later starts from zero with different judgment.

## The Upgrade

Four rules make the standard moves safe and repeatable.

### Rule 1: Backup first, and prove it

Export every object you will touch, with all fields and record IDs, before any change. Then open the file and check the row count against the CRM. Many merge and bulk-edit actions cannot be reversed inside the tool, so the export is your undo button.

### Rule 2: Survivorship rules

A merge needs two decisions: which **record** survives (keeping its ID, history and integrations), and which **value** survives for each field where the duplicates disagree.

```text
SURVIVING RECORD (first rule that applies):
1. The record linked to an open deal or active customer account
2. Otherwise, the record with the most logged activity
3. Otherwise, the oldest record

FIELD VALUES:
- Owner, lifecycle stage, customer status ... from the surviving record
- Original source, created date ............ from the OLDEST record
- Email, phone, job title .................. most recently updated non-blank value
- Opt-out and consent ...................... most restrictive value
- Notes and activity history ............... combine; never discard
- Any field ................................. a filled value beats a blank
```

Two of these deserve a reason. Original source comes from the oldest record because the newer duplicate often shows the last form filled, not how the person first found you. Opt-out takes the most restrictive value because merging must never re-subscribe someone. Consent rules differ by country, so check what applies to you.

### Rule 3: A staleness definition that archives, not deletes

Write what "stale" means as a testable condition, for example: no logged activity in either direction for 12 months, no open deal, and not a customer. Choose the period from your own sales cycle; a business with two-year buying cycles needs a longer one.

Stale records get an archive status and an archived date. They leave working views, automations and, where your pricing counts contacts, your active count. They are not deleted, because history is needed when someone returns and for reporting. The exception is deletion you are obliged to do, such as a person's erasure request or your own retention policy; handle those under the law that applies to you.

### Rule 4: Half a day, fixed scope

| Block | Time | Task |
| --- | --- | --- |
| 1 | 20 min | Backup, verify row counts, pause automations triggered by field changes |
| 2 | 75 min | Duplicates: run matching, merge using survivorship rules |
| 3 | 45 min | Decay: fix the top broken fields (blank owner, invalid picklist values, bad formats) |
| 4 | 45 min | Dead records: apply the staleness filter, spot-check 20, archive |
| 5 | 25 min | Resume automations, write the log, note root causes |

If a block runs out of time, stop and carry the remainder to next quarter. The log records counts merged, fixed and archived, anything surprising, and which entry point caused the most errors. That last item feeds the lesson Mistake-Proof Data at the Point of Entry Instead of Cleaning It Later.

This runbook covers CRM records. Removing unengaged email subscribers is a separate job covered in the email track.

## How to Apply It

1. **Write your survivorship rules** on one page, adapting the template to your fields. Get sales to agree before the first run.
2. **Write the staleness definition** and create the archive status and archived-date field.
3. **Book a half day** each quarter and name one owner.
4. **Run block 1 without exception.** Pausing change-triggered automations prevents merges from firing emails or reassignments.
5. **Merge in tiers.** Exact matches on email first, in bulk. Likely matches, such as same name and company with different emails, get reviewed one by one.
6. **Spot-check before archiving.** If any of 20 sampled stale records looks alive, tighten the filter.
7. **Write the log** the same day.

## Worked Example

*Hypothetical business; numbers are illustrative.* Meridian Crew is a staffing agency placing warehouse workers with logistics companies. Its CRM holds 14,200 client contacts, and recruiters complain that the same operations manager appears three times with three owners.

The ops coordinator exports contacts, companies and deals, and confirms the contact file holds 14,200 rows. Automations that notify owners on reassignment are paused.

Matching on lowercased email finds 610 exact duplicate pairs, merged in bulk under the written rules. A further 140 likely matches are reviewed by hand; 95 are merged and 45 turn out to be different people at the same company. In one merge, the newer record said the contact came from a webinar, while the oldest showed a referral from an existing client. The rule keeps "referral."

Decay work fixes 380 contacts with no owner and 220 with a company size typed as text. The staleness filter, 18 months without activity for this agency, returns 3,900 records. A spot-check of 20 finds two with a deal reopened last month that the filter missed, so "no open deal" is corrected to include reopened deals, leaving 3,760 to archive.

The log notes the root cause of most duplicates: recruiters creating contacts from business cards without searching first.

## Common Mistakes

- **Merging without a verified backup.** Export, open the file, compare counts. Then start.
- **Letting the newest record win everything.** You lose original source and sometimes consent status. Decide per field.
- **Deleting to save space.** Archive instead, unless erasure is legally required or requested.
- **Bulk-merging fuzzy matches.** Similar names are often different people. Review likely matches individually.
- **Trying to fix everything in one session.** Keep the scope fixed and let the quarterly rhythm do the rest.

## Action Step

Copy the survivorship template into a document and edit it for your CRM: replace the field names with yours, and add any field your team argues about. Then write your staleness definition as a single sentence with a number of months in it. You have the two rules the first cleanup needs.

## Quiz

### Q1. Two duplicate contacts disagree: the older record says "Opted out of marketing: yes" and the newer says "no." What should the merged record show?
- [ ] No, because the newer record is more current and newer values win in a merge
- [ ] Whatever the surviving record shows
- [ ] Blank, so someone can check later
- [x] Yes, because the most restrictive consent value wins

**Why:** A merge must never have the effect of re-subscribing someone. Taking the restrictive value is the safe rule whichever record survives.

### Q2. Your staleness filter returns 2,000 records, and a spot-check of 20 finds three with recent conversations logged in a different field. What do you do?
- [ ] Archive all 2,000, since 17 of 20 were correct
- [x] Adjust the filter to include that activity field and rerun before archiving anything
- [ ] Delete the 17 confirmed stale records and leave the rest
- [ ] Cancel the archive step permanently

**Why:** The sample shows the definition is missing a signal of life, so a meaningful share of the 2,000 may be active. Fix the rule, then apply it.

### Q3. Why does "original source" come from the oldest record in a merge?
- [x] Newer duplicates usually record a later touch, not how the person first found you
- [ ] The oldest record has had the most time to be corrected, so its field values are the most accurate
- [ ] CRMs cannot merge source fields
- [ ] It makes the merge run faster

**Why:** A duplicate is often created by a later form or import. Keeping the oldest source preserves the true first touch for reporting.
