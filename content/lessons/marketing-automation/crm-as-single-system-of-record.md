---
id: "marketing-automation/crm-as-single-system-of-record"
title: "Make Your CRM the One Place Where Customer Truth Lives"
track: "marketing-automation"
module: 2
order: 1
level: "beginner"
summary: "Name one owning system for every piece of customer data, then make the CRM the easiest place to work so the team actually keeps it current."
objectives:
  - "Decide whether a spreadsheet is still enough or it is time to move to a CRM"
  - "Build a source-of-truth table that names one owning system per data point"
  - "Measure adoption with the share of open deals that have activity logged in the last seven days"
builds_on:
  - "Geoffrey Moore — Systems of Engagement and the Future of Enterprise IT: systems of record versus systems of engagement"
tags: ["crm", "system-of-record", "data-ownership", "crm-adoption", "marketing-ops"]
updated: "2026-12"
---

## The Core Idea

When two systems disagree about a customer, one of them has to win, and you should decide which one before the disagreement happens. A CRM (customer relationship management system) earns its keep only when it is the agreed winner for customer facts and the team trusts it enough to stop keeping private copies. Every automation you build later reads from this record, so an untrusted record means untrusted automation.

## The Baseline

Geoffrey Moore, in his paper *Systems of Engagement and the Future of Enterprise IT*, separated two kinds of software. **Systems of record** hold the authoritative data a business runs on: the transaction, the account, the contract. **Systems of engagement** are where people actually interact: messaging, email, social tools, mobile apps. His argument was that the centre of attention in business software was shifting toward engagement, while the systems of record stayed essential underneath.

Applied to a small marketing and sales team, the distinction is simple. Conversations happen in inboxes, phones, chat widgets and booking tools. Those are engagement. The facts those conversations produce (who this person is, what they want, where the deal stands, what happens next) need one authoritative home. That home is the system of record.

## The Upgrade

Moore gives you the vocabulary. He does not tell a five-person team when to adopt a CRM, which system owns which fact, or how to get people to use it. Three tools fill those gaps.

### 1. The spreadsheet exit rule

A spreadsheet is a perfectly good system of record for a while. Move to a CRM when **any two** of these are true:

- More than one person updates lead or customer information.
- You need something to happen on a trigger or a date without a person remembering it.
- You cannot answer "what was our last contact with this person, and what is next?" in under 30 seconds.
- The same customer appears in two places with different details.
- You have more open conversations than one person can keep in their head.

One condition is an annoyance. Two means the sheet is costing you leads.

### 2. The source-of-truth table

List every data point more than one tool touches, and give each exactly one owner.

| Data point | Owning system | Other systems may | If they disagree |
| --- | --- | --- | --- |
| Contact name, email, phone | CRM | Read and display | CRM wins |
| Deal stage and value | CRM | Read only | CRM wins |
| Invoices and payment status | Accounting tool | Push a status to the CRM | Accounting wins |
| Email subscription status | Email platform | Push to the CRM | Email platform wins |
| Appointment times | Booking tool | Create a CRM activity | Booking tool wins |

Notice the CRM does not own everything. It owns the relationship; specialist tools own their specialism and report in.

### 3. Capture instead of data entry

Most rollouts fail for one reason: the CRM is extra work stacked on top of the real work. Asking people to "log their activity" is a memory system, and memory systems fail. Reverse it. Connect the engagement tools so activity lands on the record with no typing:

- Email and calendar sync, so sent messages and meetings attach to the contact.
- Web forms and the booking tool create or update the record directly.
- Calls and texts go through a number that logs to the CRM.

Then measure whether it worked with one number:

```
Activity coverage = open deals with activity logged in the last 7 days / all open deals
```

As a working target, not an industry benchmark: aim for 90 percent or more. Below about 70 percent, assume real work is happening somewhere the CRM cannot see, and go find where.

## How to Apply It

1. **Run the exit rule.** Tick the conditions that are true today. Two or more, and you proceed.
2. **Inventory where customer facts live now.** Inboxes, sheets, notebooks, phones, the accounting tool. Write them all down.
3. **Fill in the source-of-truth table.** One row per shared data point, one owner per row, and a rule for disagreements.
4. **Connect capture before you train anyone.** Email, calendar, forms, booking and calls first. Training people on an empty CRM teaches them it is useless.
5. **Retire the copies.** Import the old sheet once, then make it read-only with a note at the top saying where the data lives now.
6. **Review activity coverage weekly** for the first two months. For every deal with no recent activity, ask whether it is truly quiet or whether the work happened off the record.

## Worked Example

*Hypothetical business; numbers are illustrative.* Oakfield Joinery builds fitted kitchens. Three people handle enquiries: the owner, a designer and an office manager. Leads sit in a shared spreadsheet, quotes in the designer's email, and site-visit times in the owner's phone calendar.

The exit rule scores four out of five: three people edit the sheet, nobody can reconstruct a customer's history quickly, two rows for the same couple show different budgets, and quote follow-ups depend on the designer remembering.

Their table gives the CRM ownership of contacts, deal stage and quote value. The accounting tool owns deposits and invoices and pushes a "deposit paid" flag. The calendar owns visit times and writes each visit to the contact as an activity.

They connect the enquiry form, both work inboxes and the calendar before the first team walkthrough. On day one the CRM already shows last month's emails on each contact, which is what convinces the designer to use it.

Week one, 31 of 46 open deals have activity in the last seven days: 67 percent. The 15 silent deals turn out to be mostly conversations on the owner's personal mobile. He moves customer calls to the logged business number. By week five coverage is 43 of 45, about 96 percent, and the spreadsheet is locked.

## Common Mistakes

- **Letting two systems both edit the same fact.** Pick one owner per data point; the other system reads or pushes, never both.
- **Making the CRM own everything.** Re-keying invoices into the CRM creates a second, worse copy. Let the accounting tool own money and send a status.
- **Launching with training instead of capture.** Connect the tools first so the record is useful before anyone is asked to change a habit.
- **Keeping the old spreadsheet "just in case".** An editable backup becomes the real system within a week. Lock it.
- **Treating low coverage as laziness.** It is usually a sign the easiest path still runs outside the CRM. Fix the path, not the person.

## Action Step

Draw the source-of-truth table for your business with five rows: contact details, deal or order status, payment status, email subscription status and appointments. Write one owning system in each row and the rule for disagreements. Circle any row where you hesitated; that is where your data is currently splitting.

## Quiz

### Q1. Your email platform shows a contact as unsubscribed, but the CRM shows them as subscribed. Your table says the email platform owns subscription status. What should happen?
- [ ] The CRM value wins because the CRM is the system of record for the customer
- [x] The email platform value wins and is pushed to the CRM so the two match
- [ ] Whichever value was edited most recently wins
- [ ] Someone emails the contact to ask which they prefer

**Why:** The table assigns one owner per data point so that conflicts are settled in advance. The CRM owns the relationship, not every fact, and here the email platform is the named owner.

### Q2. A two-person consultancy tracks leads in a spreadsheet. Only one person edits it, they can find any lead's history quickly, but they keep forgetting to follow up on proposals after a week. What does the exit rule say?
- [ ] Move to a CRM now, because any missed follow-up proves the sheet has failed
- [ ] Never move, because spreadsheets are always enough for two people
- [ ] Move only once they have at least a hundred leads
- [x] Only one condition is true, so the sheet can stay for now while they watch for a second one

**Why:** The rule calls for a move when two conditions are true. One condition, needing a date-based reminder, is an annoyance they can patch; a second would signal that the sheet is costing them leads.

### Q3. Three weeks after launch, activity coverage on open deals is 55 percent. What is the most useful first response?
- [x] Check the silent deals to find which channel the work is happening in, and connect that channel
- [ ] Send the team a reminder that logging activity is mandatory
- [ ] Add more required fields so records are more complete
- [ ] Switch to a different CRM product

**Why:** Low coverage usually means the easiest path still runs outside the CRM. Finding the unlogged channel and capturing it automatically fixes the cause, where reminders rely on memory again.
