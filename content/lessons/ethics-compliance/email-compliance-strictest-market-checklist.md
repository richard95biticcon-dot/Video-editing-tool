---
id: "ethics-compliance/email-compliance-strictest-market-checklist"
title: "One Email Standard for Every Market: The Strictest-Rule Send Checklist"
track: "ethics-compliance"
module: 6
order: 1
level: "intermediate"
summary: "Compare the US, Canadian, EU and UK email rules side by side, then run every send through one ten-point checklist built on the strictest of them."
objectives:
  - "Explain how opt-out and opt-in email regimes differ on permission, identity, content and unsubscribing"
  - "Decide when a small team should adopt one strictest-rule standard instead of segmenting by country"
  - "Run a ten-point pre-send checklist covering permission, sender identity, subject lines and opt-out"
builds_on:
  - "US CAN-SPAM Act: honest headers and subject lines, identification as advertising, a postal address and a working opt-out"
  - "EU GDPR and ePrivacy rules, UK PECR and Canada's CASL: permission before marketing email, with narrow exceptions"
tags: ["email-compliance", "can-spam", "casl", "gdpr", "pre-send-checklist"]
updated: "2026-12"
---

## The Core Idea

An email list does not respect borders, and most small teams cannot reliably say which country each subscriber lives in. So stop trying to run four rulebooks. Pick the strictest rule that applies to anyone on your list, make it the standard for everyone, and check each send against it. This lesson is educational, not legal advice; rules differ by country and change.

## The Baseline

Email marketing law falls into two families.

The **opt-out** family is represented by the US CAN-SPAM Act. You do not need permission before sending a commercial email, but the message must meet the conditions in the table, and you stay responsible when someone else sends on your behalf.

The **opt-in** family asks for permission first. Canada's CASL requires express or implied consent; implied consent from a purchase or an enquiry expires after a set period. In the EU, the ePrivacy rules (written into each member state's law) require prior consent to email individuals, with a narrow exception for your own customers and similar products, and GDPR sets the quality bar for that consent. The UK's PECR follows the same pattern, and its customer exception is commonly known as the soft opt-in.

| Requirement | US (CAN-SPAM) | Canada (CASL) | EU and UK (GDPR, ePrivacy, PECR) |
| --- | --- | --- | --- |
| Permission before sending | Not required | Express or implied consent; implied consent expires | Consent for individuals; existing-customer exception for similar products if an opt-out was offered at collection and in every email; business-address rules vary by country |
| Sender identity | No false or misleading headers | Identify the sender and anyone you send for | Identity must not be disguised or concealed |
| Subject line and content | Subject must not be deceptive; message identified as an ad | No false or misleading sender or subject information | Misleading content caught by consumer-protection law; commercial messages must be recognisable as such |
| Contact details | Valid physical postal address | Mailing address plus one other contact method | A valid address for opt-out requests |
| Opt-out | Clear mechanism, honoured within ten business days | In every message, honoured within ten business days | In every message, free and simple; withdrawing must be as easy as consenting |
| Proof | None prescribed | Sender must be able to prove consent | Sender must be able to demonstrate consent |

## The Upgrade

The table is accurate and nearly useless in the middle of a campaign. Nobody pauses a Thursday send to work out whether a subscriber with a generic address is in Ohio or Ontario. The upgrade is a decision rule and a checklist.

### The decision rule

Adopt the strictest applicable rule as your default when any of these is true:

- You cannot state the country of at least nine in ten contacts from data you trust.
- Nobody on the team owns compliance as a named part of their job.
- You sell, or are willing to sell, to people in an opt-in country.

Most small teams meet all three. Segmenting by country only pays when you hold reliable location data and have someone to maintain several rule sets.

The cost is real: the strictest standard stops you mailing some people you could lawfully mail in a looser market. What you buy is one process and a list of people who asked to hear from you.

### The ten-point pre-send checklist

The first six points are built on the strictest legal rules in the table. The last four extend it into honesty and housekeeping, which the laws only partly cover.

```
PERMISSION
1. Every recipient either opted in, or bought from us in the
   last 24 months after seeing a notice with a way to decline.
2. Each has a record: source, date, wording they saw.
3. The segment excludes unsubscribes, bounces and contacts
   of unknown origin.

IDENTITY
4. The From name is the brand they signed up to. Replies
   reach a person.
5. The footer shows our legal name, postal address and one
   other way to contact us.

EXIT
6. The unsubscribe link is visible, needs no login, and was
   clicked and tested on this send.
7. The suppression list was synced from every tool today.

HONESTY
8. The subject line describes what is inside. No Re: or Fwd:
   on a message that is not a reply or a forward. No urgency
   that is not real.
9. It is obvious at a glance that this is a promotion.
10. Every claim, price and deadline in the body is true and
    backed, and any partner sending for us used this list.
```

Any unticked box holds the send. The 24-month window is a house choice modelled on CASL's two-year limit on implied consent after a purchase; the same-day suppression sync is stricter than any of the laws.

## How to Apply It

1. **List your markets.** Write down every country you ship to or accept customers from. If one opt-in country is on it, the strict standard applies.
2. **Apply the decision rule.** Answer the three conditions honestly. If any is true, commit to one standard in writing.
3. **Sort the list by permission.** Tag each contact as express opt-in, recent customer with notice, or neither. The third group leaves the mailing segment; the lesson Who May You Actually Email? A Source-by-Source Decision Table for Your List covers what to do with it.
4. **Fix the template once.** Put the legal name, address, second contact method and unsubscribe link in the master footer so points 5 and 6 pass by default.
5. **Add the checklist to the send workflow.** The person who schedules the email ticks the ten points; a second person checks points 8 to 10 on anything promotional.

## Worked Example

*Hypothetical business; numbers are illustrative.* Quillfeather Yarns sells hand-dyed yarn from the United States to knitters in the US, Canada, the UK and Germany. Its list holds 18,400 contacts, and a country is recorded for fewer than half. The decision rule points to one strict standard.

Sorting by permission:

| Group | Contacts | Decision |
| --- | --- | --- |
| Signed up through the newsletter form, records kept | 11,900 | Mail |
| Customers who saw a checkout notice with a decline box, bought in the last 24 months | 2,650 | Mail |
| Customers with the same notice, last purchase older than 24 months | 1,650 | Hold |
| Imported from an old craft-fair spreadsheet, no record | 2,200 | Hold |

The autumn launch goes to 14,550 people; 3,850 are held. Some of the lapsed customers could lawfully be mailed under the looser regimes, and the owner accepts that loss as the price of a single rule.

The draft fails two more points. The subject line was "Re: your order", written to look like a reply (point 8), and the footer had no postal address (point 5). The subject becomes "New autumn colourways, and 15% off until Sunday", with a discount that really ends Sunday, and the address goes into the master template.

## Common Mistakes

- **Treating CAN-SPAM as the global rule.** It is the loosest of the main regimes. If you have subscribers elsewhere, build on the opt-in rules instead.
- **Counting old customers as permanent permission.** Set an expiry window and move lapsed buyers out of the promotional segment.
- **Passing the legal points and failing the honest ones.** A fake reply prefix can be deceptive under the law and, even where no one enforces it, teaches readers to distrust your name. Describe the contents.
- **Forgetting partners.** If an affiliate or agency emails for you, your checklist applies to their send too.

## Action Step

Open your most recent promotional email and score it against the ten points, writing pass or fail beside each. For every fail, note whether the fix belongs in the template, the list or the copy, and fix the template items today.

## Quiz

### Q1. A two-person board-game publisher based in the US has subscribers worldwide and location data for about a third of its list. Which approach fits the decision rule?
- [ ] Follow CAN-SPAM for everyone, since the company is American
- [ ] Guess each subscriber's country from their email domain and segment the rules
- [x] Apply the strictest applicable standard to the whole list
- [ ] Stop emailing anyone whose country is unknown

**Why:** With unreliable location data and no compliance owner, one strict standard is the only rule the team can actually run. Rules follow the recipient, and guessing countries fails silently.

### Q2. A draft email to past customers has the subject line "Fwd: your account" but is a sale announcement. Which checklist point holds the send?
- [x] The subject line must describe the contents with no fake reply or forward prefix
- [ ] The footer must show a postal address
- [ ] The suppression list must be synced
- [ ] The recipients must have a consent record

**Why:** The subject line is written to look like forwarded correspondence, which misdescribes the message regardless of how good the permission and footer are.

### Q3. A customer bought once three years ago after seeing a checkout notice with a decline box, and has not interacted since. Under the checklist, what happens to them before a promotional send?
- [ ] They are mailed, because a past purchase is permanent permission
- [ ] They are mailed, but only with the word Advertisement in the subject
- [ ] They are deleted from every system immediately
- [x] They are held out of the segment because the 24-month window has passed

**Why:** The house standard borrows CASL's two-year limit on purchase-based implied consent, so permission based on a purchase lapses after 24 months and the contact leaves the promotional segment.
