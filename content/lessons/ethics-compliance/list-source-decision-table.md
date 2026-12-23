---
id: "ethics-compliance/list-source-decision-table"
title: "Who May You Actually Email? A Source-by-Source Decision Table for Your List"
track: "ethics-compliance"
module: 6
order: 2
level: "intermediate"
summary: "Sort every contact by how it reached your database, apply a mail, limited or do-not-mail verdict to each source, and re-permission the unclear ones once."
objectives:
  - "Classify the contacts in a database by acquisition source and apply a verdict to each source"
  - "State what proof of permission to keep for each way a contact joins the list"
  - "Run a single re-permission email for contacts of unclear origin where sending it is allowed"
builds_on:
  - "Established email practice: confirmed (double) opt-in and a record of where and how each subscriber joined"
tags: ["email-list", "consent-records", "double-opt-in", "list-hygiene", "re-permission"]
updated: "2026-12"
---

## The Core Idea

Permission belongs to the moment a contact was collected, not to the contact. The same address can be fine to email if it came through your signup form and off limits if it came from a bought spreadsheet. So the question to ask of any list is how each row got there and what that person was told. This lesson is educational, not legal advice; the rules differ by country.

## The Baseline

Careful email teams follow two habits.

**Confirmed opt-in**, also called double opt-in: after someone submits a form, you send one email asking them to click to confirm. Only confirmed addresses join the list. It filters out typos, bots and addresses entered by somebody else, and the click is strong evidence that the owner of the inbox wanted in.

**A source record**: for each subscriber you store where they joined, when, and what the form said at the time. In consent-based regimes such as the EU and UK data protection rules and Canada's CASL, the sender is the one who must be able to show permission, so the record is what makes a subscriber defensible.

Both habits work well for the front door. Most databases also have side doors.

## The Upgrade

Real databases fill up through imports: the box of business cards, the trade-show scanner export, the giveaway a partner ran, the list someone bought before you arrived. Confirmed opt-in says nothing about these because they never passed through your form. The table below gives each source a verdict under a strict, consent-first standard.

| Source | May you send marketing? | What they were told must include | Proof to keep |
| --- | --- | --- | --- |
| Your own form, confirmed | Yes | Who you are and what you will send | Form wording, date, confirmation click |
| Checkout email | Order messages always. Marketing only with a ticked opt-in, or a clear notice with a way to decline, and then only for similar products | That marketing emails will follow and how to decline | Checkout version, order date, opt-in or decline status |
| Giveaway you ran | Only if marketing was stated beside the entry button, not buried in the rules | That entering means emails from you | Screenshot of the entry form, entry date |
| Co-registration or partner giveaway | Only if your business was named where they entered | Your name, not a phrase such as selected partners | The partner's form as shown, per-contact timestamp |
| Lead-form partner or lead vendor | Same test: named and specific, with per-lead proof supplied. Lead ads you run yourself with your own wording count as your own form | Your name and what you will send | Form wording, lead timestamp, vendor contract |
| Event badge scan | Not the newsletter. One personal follow-up about what you discussed, where local rules allow, with an invitation to subscribe | Nothing, usually; a scan is a convenience, not a consent | Event name, date, note of the conversation |
| Business card | Same as a badge scan | Nothing, unless they asked to be added | Date, context, what they asked for |
| Purchased list | No | They were never told about you | Nothing to keep; suppress it |
| Rented list | Only when the owner sends to its own subscribers and you never receive the addresses | That the owner sends partner offers | The owner's confirmation of how its list was built |
| Unknown origin | Not until re-permissioned | Unknown | The re-permission response |

Two rules sit behind the table. **Named, not implied:** permission given to someone else covers you only if the person saw your name when they gave it. **Told, not assumed:** handing over a card or a badge is permission to continue one conversation.

### The re-permission script

For contacts whose origin you cannot establish, ask once and treat silence as no.

```
Subject: Do you still want emails from [Brand]?

You are on our list, and our records do not show clearly
how you joined. We only want to email people who asked.

If you would like [what you send, how often], click here:
[Yes, keep me on the list]

If you do nothing, we will remove you and you will not
hear from us again.

[Legal name, postal address, unsubscribe link]
```

One important limit. In strict consent regimes, regulators have treated an email that asks for marketing consent as marketing in its own right. In the UK, EU or Canada, if you have no basis to email someone at all, you have no basis to email them this either: suppress those contacts without writing. Send the script only where a cold message is itself lawful, or where an existing customer relationship still supports contact. Send it once, with no reminders and no incentive.

## How to Apply It

1. **Add a source field** to your database and fill it for every contact, using the ten rows of the table. If you cannot tell, the value is unknown origin.
2. **Count contacts per source** so you can see how much of the list rests on each door.
3. **Apply the verdict.** Yes stays in the mailing segment. No goes onto a suppression list (keep the address there so it cannot be re-imported). Limited sources get their one follow-up and nothing more.
4. **Split the unclear contacts by location.** Where a first message is lawful, send the script. Elsewhere, or where you do not know the country, suppress.
5. **Process the answers.** Clicks become confirmed subscribers with the click as proof. After 14 days, everyone else is suppressed.
6. **Close the side doors.** From now on nothing is imported without a source value and its proof, and events use a signup form on a tablet instead of the scanner export.

## Worked Example

*Hypothetical business; numbers are illustrative.* Corvid Labelling, based in the US, sells label printers to small food producers in the US, Canada and the UK. A new marketing manager inherits 9,400 contacts and tags each by source.

| Source | Contacts | Verdict |
| --- | --- | --- |
| Website form, confirmed | 3,900 | Mail |
| Checkout with notice, bought in the last two years | 1,400 | Mail |
| Checkout with notice, older purchase | 700 | Re-permission where allowed |
| Trade-show badge scans | 1,200 | No newsletter |
| List purchased in 2023 | 1,500 | Suppress |
| Unknown origin | 700 | Re-permission where allowed |

Of the 700 lapsed customers, 520 have US addresses; of the 700 unknowns, 450 do. The script goes to those 970 people. The other 430 are suppressed unsent, because Canada and the UK would need a basis that no longer exists.

Within 14 days, 155 people click yes, about 16% of those asked. Of the badge scans, the 300 from this spring's show receive a personal note from the rep they met, with a link to the signup form; the older 900 are suppressed.

The mailing list is now 3,900 + 1,400 + 155 = 5,455 contacts, 58% of the original, and every row has a source and proof.

## Common Mistakes

- **Reading a partner's vague consent as yours.** If the form did not name you, get the partner to send on your behalf or leave the contacts alone.
- **Deleting instead of suppressing.** A deleted address comes back with the next import. Keep it on a do-not-mail list.
- **Sending re-permission emails everywhere.** Check the limit above first; in strict regimes the request itself needs a basis.
- **Chasing non-responders.** Three reminders turn a courtesy into pressure. One email, then remove.
- **Uploading event scans straight into the newsletter.** Follow up personally and invite them to subscribe.

## Action Step

Export your contact list and add a column called source. Fill it in for the 50 most recently added contacts using the table's ten rows, then count how many fall under no, limited or unknown. That count tells you how urgent the full audit is.

## Quiz

### Q1. A partner ran a prize draw and shares 2,000 entrants with you. The entry form said entrants agree to hear from the organiser and its selected partners. What is the verdict under the table?
- [ ] Mail them, because they agreed to partner emails
- [ ] Mail them once with a discount to see who engages
- [x] Do not mail them, because your business was not named where they entered
- [ ] Mail only those with business email addresses

**Why:** Named, not implied. Permission given to an unnamed group of partners does not tell the entrant that your emails are coming, so it does not cover you.

### Q2. You find 600 contacts of unknown origin, and 200 of them have UK postal addresses. What should happen to those 200?
- [x] Suppress them without sending the re-permission email
- [ ] Send the script twice to give them a fair chance to respond
- [ ] Send the script with a prize draw to lift the response
- [ ] Move them into the customer segment so the soft opt-in applies

**Why:** In strict consent regimes a request for marketing consent has been treated as marketing itself, so with no basis to email them there is no basis to send the request either.

### Q3. A sales rep scans 80 badges at a conference. Which follow-up fits the table?
- [ ] Add all 80 to the weekly newsletter, since they visited the stand
- [ ] Add them to a three-month automated nurture sequence
- [ ] Sell the scans to a list broker to recover the cost of the stand
- [x] Send each a personal note about the conversation with an invitation to subscribe

**Why:** A badge scan is permission to continue one conversation, not to receive ongoing marketing. The invitation lets those who want more join through the front door, with proof.
