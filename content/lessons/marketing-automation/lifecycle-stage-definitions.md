---
id: "marketing-automation/lifecycle-stage-definitions"
title: "Write Lifecycle Stage Definitions That Marketing and Sales Both Accept"
track: "marketing-automation"
module: 3
order: 1
level: "intermediate"
summary: "Write a one-page lifecycle document where every stage has an entry rule you can check against CRM fields, so nobody argues about what a qualified lead is."
objectives:
  - "Rewrite a vague stage definition as a field condition that a CRM filter can test"
  - "Set movement rules that say who or what may change a stage, and in which direction"
  - "Choose between the full waterfall and a four-stage version based on team size"
builds_on:
  - "SiriusDecisions — the Demand Waterfall: inquiry, marketing qualified lead, sales accepted lead and sales qualified lead as shared stages"
tags: ["lifecycle-stages", "crm", "lead-qualification", "sales-alignment", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

A lifecycle stage is only useful if two people looking at the same record would put it in the same stage. That happens when the definition is a rule about data, not a description of a feeling. Write each stage as a condition on fields you already collect, and the argument about lead quality turns into a filter anyone can run.

## The Baseline

The Demand Waterfall, introduced by the research firm SiriusDecisions, gave marketing and sales a shared vocabulary for the path from first contact to revenue. In its classic form a person starts as an **inquiry** (they responded to something), becomes a **marketing qualified lead** or MQL (marketing judges them worth a salesperson's time), then a **sales accepted lead** or SAL (sales agrees to work them), then a **sales qualified lead** or SQL (sales confirms a real opportunity), and finally a closed deal.

Its lasting contribution is the middle of that list. By separating "marketing thinks this is good" from "sales agrees", the model made the handoff a visible, countable step instead of a gap where both teams blame each other. Later versions of the waterfall added more detail, but the shared-stages idea is the part many CRMs and marketing platforms have inherited.

## The Upgrade

The waterfall names the stages. It does not tell you how a specific record qualifies for one, and that is where teams fall apart. "A lead that shows buying interest" is a sentence two people will read two ways. Three additions fix it.

### 1. Write every entry criterion as a field condition

A criterion passes the test if you can build a saved filter from it without asking anyone what they meant.

| Vague version | Checkable version |
| --- | --- |
| "Shows real interest" | `Last form submitted` is Demo Request or Pricing Inquiry |
| "Good fit company" | `Employee count` is 10 or more AND `Country` is in served list |
| "Sales has engaged" | `Accepted date` is known AND `Owner` is not the unassigned queue |
| "Real opportunity" | An open deal exists with `Amount` and `Close date` filled in |

If a criterion needs a field you do not have, you have two honest choices: add the field, or drop the criterion.

### 2. Add a movement rule to each stage

For every stage, state **who or what** may move a record into it, and **which direction** is allowed. Automation may move records forward on field conditions. Only a named human role may move a record backward, and only with a reason filled in. Nothing skips a stage silently: a record that jumps from inquiry to customer gets the intermediate dates stamped on the same day, so your conversion reports still add up.

### 3. Use four stages if your team is one to five people

The full waterfall assumes separate marketing and sales teams. When the person who runs the ads also takes the calls, "sales accepted" is a meeting with yourself. Use this instead:

| Stage | Entry rule |
| --- | --- |
| Lead | Has an email or phone number and a known source |
| Qualified | Meets your fit condition AND asked for a conversation or quote |
| Opportunity | An open deal exists with an amount and a dated next step |
| Customer | A deal is marked won, or the first payment is recorded |

Add the MQL and SAL split only when a second team starts receiving leads it did not generate.

## How to Apply It

1. **List the stages you use now** and, beside each, the sentence people currently say to define it.
2. **Rewrite each sentence as a field condition** using the table format above. Mark any field that does not exist yet.
3. **Pull 20 recent records and sort them by the new rules.** Have one marketing person and one sales person do it separately. Every disagreement points to a rule that is still vague; rewrite it.
4. **Add the movement rules**: for each stage, who or what moves a record in, and who may move it back.
5. **Stamp a date on every stage change.** Create one date field per stage, set once on entry and never overwritten.
6. **Put it on one page**, get both sides to sign off, and build one saved filter per stage so the document and the CRM cannot drift apart.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallgrass Payroll runs payroll for independent restaurants. It has one marketer, two salespeople and an implementation lead. The marketer reports 140 MQLs last month; the salespeople say about 30 were worth calling. The current MQL definition is "downloaded something and seems like a restaurant."

They rewrite it. MQL becomes: `Business type` is Restaurant or Cafe AND `Employee count` is 8 or more AND (`Last form submitted` is Quote Request OR `Pricing page views in last 14 days` is 2 or more). Employee count was not on the guide download form, so they add it as a required dropdown.

Both sides sort 20 recent records independently. They disagree on four, all food trucks. The rule gets one more line: `Business type` is not Mobile Vendor.

Movement rules: the workflow sets MQL automatically. A salesperson sets SAL by clicking Accept, which stamps `Accepted date`. Only a salesperson can send a record back to Lead, and a reason is required.

Run against last month, the new filter returns 41 MQLs instead of 140. The number is smaller and nobody disputes it, which means the weekly meeting can move on to why only 41 qualified.

## Common Mistakes

- **Defining a stage by a score nobody can explain.** "Score above 50" is checkable but opaque. Until scoring is validated, use plain field conditions people can read.
- **Letting anyone edit the stage field by hand.** Restrict manual edits to backward moves with a reason; let conditions drive forward moves.
- **Overwriting stage dates.** If a record re-enters a stage and the date resets, time-in-stage reports break. Keep the first entry date and log re-entries separately.
- **Copying the full waterfall into a three-person business.** Stages with no handoff behind them create data entry, not insight. Start with four.
- **Writing the document and skipping the filters.** A definition that is not built into the CRM gets reinterpreted within a month.

## Action Step

Take the stage your team argues about most. Write its current definition at the top of a page, then rewrite it underneath as one field condition using AND and OR. Build that condition as a saved filter in your CRM and write down how many records it returns compared with what your report says today.

## Quiz

### Q1. Your MQL definition reads "a contact who has engaged meaningfully with our content." What is the best first fix?
- [ ] Ask the sales team to be more patient with early leads
- [x] Replace it with a condition on specific fields, such as the form submitted
- [ ] Raise the number of MQLs marketing must deliver each month
- [ ] Add a second approval meeting before leads reach sales, so both teams look at every record

**Why:** The definition cannot be tested against a record, so two people will classify the same lead differently. A field condition removes the interpretation.

### Q2. A two-person consultancy where the founder does both marketing and sales is setting up its CRM. Which lifecycle design fits?
- [ ] The full waterfall, so the data is ready when the company grows
- [ ] No stages at all until a sales hire is made
- [ ] MQL and SAL only, since those are the stages that matter
- [x] Four stages: lead, qualified, opportunity and customer, each with a field-based entry rule

**Why:** The MQL-to-SAL split measures a handoff between teams. With no handoff, those stages add upkeep without information, while four checkable stages still show where people stall.

### Q3. A salesperson wants to move a record from opportunity back to lead because the prospect went silent. What should your movement rules require?
- [x] That a permitted role makes the change and records a reason, with the original stage dates left intact
- [ ] That the record is deleted and re-created so reports stay clean
- [ ] That automation moves it back after a set number of days with no human involved
- [ ] That backward moves are blocked entirely so stages only ever progress

**Why:** Backward moves are legitimate but should be deliberate and explained. Keeping the first-entry dates protects conversion and time-in-stage reporting.
