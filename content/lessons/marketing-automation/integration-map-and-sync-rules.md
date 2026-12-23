---
id: "marketing-automation/integration-map-and-sync-rules"
title: "Plan Integrations So Two Tools Never Fight Over the Same Field"
track: "marketing-automation"
module: 7
order: 2
level: "advanced"
summary: "Draw a one-page integration map with an owner, direction, trigger and conflict rule for every shared field, then run three single-record failure tests."
objectives:
  - "Draw an integration map that names the owner, sync direction, trigger and conflict rule for each shared field"
  - "Choose one unique identifier to match records across tools"
  - "Test an integration for duplicate creation, update loops and silent overwrites using a single record"
builds_on:
  - "Established practice in data integration: a system of record for each data element, with other systems synchronized from it"
tags: ["integrations", "data-sync", "system-of-record", "crm", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

When two connected tools can both write to the same field, one of them will eventually erase something true. Integrations fail at the field level, so they have to be planned at the field level: for every shared field, decide which tool owns it, which way it flows, and what wins when the values disagree.

## The Baseline

Data integration practice has a long-standing answer to conflicting copies: give each data element a **system of record**, the one place whose value is treated as correct, and have every other system receive that value instead of maintaining its own. It is standard in data management, with no single originator.

Applied to marketing, it usually becomes a sentence like "the CRM is the source of truth." That is a good start, and the lesson Make Your CRM the One Place Where Customer Truth Lives covers how to get a team there. The trouble begins when you connect tools. A connector's setup screen asks field-by-field questions the sentence does not answer: sync which way, on what event, and overwrite or skip when both sides have a value?

## The Upgrade

"The CRM is the source of truth" is too coarse. Ownership is rarely one system for everything: the billing tool knows the plan, the email tool knows who unsubscribed, the CRM knows the deal stage. The upgrade is a map a marketer can read, one matching key, and three tests.

### The integration map

One row per shared field:

| Field | Owner | Direction | Trigger | Conflict rule |
| --- | --- | --- | --- | --- |
| Example: Lifecycle stage | CRM | CRM to email tool | On change | Owner always wins |

The columns mean:

- **Owner:** the only system where people and automations may edit this field.
- **Direction:** one-way from the owner whenever possible. Two-way sync is allowed only with a written reason.
- **Trigger:** what causes the sync, such as on create, on change, or on a schedule.
- **Conflict rule:** choose one of four. *Owner always wins. Fill only if blank. Most recent change wins. Most restrictive wins.*

Use "most restrictive wins" for consent and opt-out fields: if any system says a person unsubscribed, every system treats them as unsubscribed. Consent rules differ by country; this is a safe default, not legal advice.

### One matching key

Tools match records to decide whether to update or create. Pick one identifier and store it in every tool. Email address is the common choice, and it is weak: people change jobs, mistype, and use two addresses. A sturdier pattern is to store the owning system's record ID in a dedicated field in each other tool, match on that first, and fall back to a lowercased, trimmed email only when the ID is absent.

### Three failure checks, one record each

| Failure | What it looks like | Single-record test |
| --- | --- | --- |
| Duplicate creation | The same person exists twice after a sync | Create the test person in tool B with different capitalization and a trailing space in the email. Sync. Count records in tool A. |
| Update loop | A changes B, which changes A, endlessly | Edit one synced field once. Wait. Check the record's change history: one update per system is a pass. |
| Silent overwrite | A good value is replaced by a blank or older one | Put a known value in the owner, a different value in the other tool, and blank a third field there. Sync. The owner's values must survive. |

## How to Apply It

1. **List every field that exists in two or more tools.** Export the field lists and compare them; do not work from memory.
2. **Cut the list.** If a field is not used for a route, a segment, a message or a report in the receiving tool, do not sync it.
3. **Fill in the map** for what remains. Assign each field exactly one owner.
4. **Challenge every two-way row.** Ask who edits this in the second tool and why. Usually the answer lets you make it one-way.
5. **Set the matching key** and add the ID field to each tool.
6. **Configure the connector to match the map,** row by row, and lock non-owner fields as read-only where the tool allows.
7. **Run the three checks** with one test record. Fix, rerun, then enable for a small segment before everyone.

## Worked Example

*Hypothetical business; details are illustrative.* Larkfield Roasters sells coffee to cafes on wholesale accounts and to households through an online store. It runs a CRM, a store platform and an email tool. After connecting all three, wholesale buyers started receiving consumer discount emails, and a rep's carefully entered cafe names were replaced by whatever the buyer typed at checkout.

The marketer exports the field lists and finds 31 shared fields. Only 12 are used downstream, so 19 stop syncing. Part of the map as it stands after testing:

| Field | Owner | Direction | Trigger | Conflict rule |
| --- | --- | --- | --- | --- |
| Company name | CRM | CRM to store, CRM to email | On change | Owner always wins |
| Customer type (wholesale or retail) | CRM | CRM to email | On change | Owner always wins |
| Last order date | Store | Store to CRM, store to email | On order | Owner always wins |
| Marketing opt-out | Email tool | Two-way, all three | On change | Most restrictive wins |
| Phone | CRM | Store to CRM | On create | Fill only if blank |

The CRM contact ID becomes the matching key, stored as a custom field in the store and the email tool.

Testing with one record named "Test Cafe" exposes two problems. An email entered with a capital letter creates a second contact, so matching is changed to lowercased email as the fallback. And the store sync blanks the CRM phone when checkout phone is empty, so that row's rule is changed from most recent change wins to fill only if blank. Only then is the sync enabled, first for 50 wholesale accounts.

## Common Mistakes

- **Syncing everything because the connector offers it.** Each extra field is another place for conflict. Sync only what the receiving tool uses.
- **Defaulting to two-way.** It feels safe and causes loops and overwrites. Start one-way and justify exceptions.
- **Letting blanks count as values.** Check whether your connector treats an empty field as an update. If it does, use fill-only-if-blank or exclude the field.
- **Testing with the whole database.** A mistake then touches every record. One test record, then a small segment.
- **Keeping the map in someone's head.** Store it next to the automation register so the next person can read it.

## Action Step

Pick the two tools in your stack that exchange the most data. Write down five fields that exist in both, and fill in the five map columns for each. Circle any row where you could not name a single owner: that is your first conflict to resolve.

## Quiz

### Q1. Your email tool and CRM both store "marketing opt-out," and they disagree for one contact. Which conflict rule should apply?
- [ ] Most recent change wins
- [ ] The CRM's value wins in every system, because the CRM is the source of truth for contact data
- [ ] Fill only if blank
- [x] Most restrictive wins, so the contact is treated as opted out everywhere

**Why:** For consent, the cost of wrongly emailing someone who opted out is far higher than wrongly suppressing them, so the restrictive value should win in every system.

### Q2. After enabling a two-way sync, a record's history shows the same field updated dozens of times in an hour with no human edits. What is happening?
- [ ] Duplicate creation
- [x] An update loop, where each system's update triggers the other
- [ ] A silent overwrite
- [ ] Normal behavior for a scheduled sync, which rewrites every field each time it runs

**Why:** Repeated updates without a human change mean each side treats the other's write as a new change. Making the field one-way from its owner ends the loop.

### Q3. A connector offers to sync all 40 matching fields between two tools. What is the best first move?
- [ ] Enable all 40 so the tools stay identical
- [ ] Enable all 40 two-way to be safe
- [x] Keep only the fields the receiving tool uses for routing, segments, messages or reports
- [ ] Disable the integration and export spreadsheets weekly

**Why:** Every synced field needs an owner and a conflict rule. Fields nobody uses downstream add risk and maintenance with no benefit.
