---
id: "ethics-compliance/sms-consent-and-sending-rules"
title: "Text Without Trespassing: SMS Consent, Wording and Sending Rules"
track: "ethics-compliance"
module: 6
order: 4
level: "intermediate"
summary: "Write a separate SMS opt-in, a sending policy with quiet hours and a frequency cap, a consent log, and an interrupt test for every text you plan to send."
objectives:
  - "Write SMS opt-in wording that is separate from email consent and not a condition of purchase"
  - "Set a sending policy covering quiet hours, a frequency cap, opt-out handling and a consent log"
  - "Apply an interrupt test to decide which messages belong in SMS and which belong in email"
builds_on:
  - "US Telephone Consumer Protection Act: prior express written consent for marketing texts"
  - "CTIA — Messaging Principles and Best Practices: clear opt-in, opt-out by reply and help information"
tags: ["sms-marketing", "tcpa", "consent", "opt-in-wording", "messaging-policy"]
updated: "2026-12"
---

## The Core Idea

A text message lands on the lock screen and buzzes in a pocket, with none of the folders or filters that soften email. Because it interrupts more, the consent bar is higher, and a business that texts carelessly loses the channel quickly. Treat a phone number as the most trusted contact detail a customer can give you.

## The Baseline

In the United States, the Telephone Consumer Protection Act (TCPA) and the rules made under it require **prior express written consent** before a business sends marketing texts using automated technology. Written includes a ticked box or a texted keyword, but the person must have been shown a clear disclosure of what they are agreeing to, including that agreeing is not a condition of buying anything. Service messages such as appointment reminders face a lower bar, though they still rest on the person having given the number for that purpose. The Act gives individuals the right to sue, which is why SMS mistakes are expensive.

Alongside the law sits industry self-regulation. The CTIA, the US wireless industry's trade association, publishes Messaging Principles and Best Practices that carriers expect business senders to follow: a clear opt-in, a way to opt out by replying, and help information. Carriers can block traffic that ignores them.

Elsewhere the label differs but the direction is the same. The EU and UK treat marketing texts under the same electronic-marketing rules as email, which generally means consent, and Canada's CASL covers texts too. This lesson is educational, not legal advice; get qualified advice before launching a texting programme.

## The Upgrade

Knowing that consent is required does not tell you what to put on the form or what to send afterwards. Four tools turn the baseline into a working programme.

### 1. A consent template that stands alone

SMS consent gets its own unticked box. It is never bundled with email signup, never pre-ticked, and never required to complete a purchase or booking.

```
[ ] Text me offers from [Program name].

By ticking this box you agree to receive recurring marketing
texts from [Business] at the number above, which may be sent
using automated technology. Consent is not a condition of
purchase. Up to [N] messages a month. Message and data rates
may apply. Reply STOP to cancel, HELP for help.
[Terms] [Privacy policy]
```

Follow it at once with a confirmation text that repeats the essentials:

```
[Program name]: You are signed up for offers, up to [N]
msgs/month. Msg & data rates may apply. Reply HELP for help,
STOP to cancel.
```

The elements (program name, message type and frequency, rates notice, STOP and HELP) follow the CTIA's guidance; the wording here is my own and should be reviewed for your market.

### 2. A sending policy

| Rule | Policy |
| --- | --- |
| Quiet hours | Send only within a daytime window in the recipient's local time. US telemarketing rules bar calls before 8 a.m. and after 9 p.m., and some states are stricter, so choose a narrower house window such as 10 a.m. to 7 p.m. |
| Frequency cap | Never exceed the number promised in the opt-in. If you said four a month, the fifth is a broken promise |
| Opt-out | STOP works on every message and takes effect immediately. Honour plain-language requests such as a reply asking you to stop |
| Identity | Every message begins with the program or business name |
| Scope | Consent covers the program described. A new kind of message needs a new opt-in, and consent is never passed to another business |

### 3. A consent log

For each number, record: the number, date and time of opt-in, the source (which form, keyword or tablet), the exact disclosure wording shown, the confirmation text sent, and the opt-out date if any. Keep the record after the person leaves, because it is how you answer a complaint.

### 4. The interrupt test

Before any text is scheduled, ask three questions:

1. **Timely:** does it lose its value if read tomorrow?
2. **Personal:** is it about this customer's own order, appointment, account or stated interest?
3. **Complete:** can they act on it from the message itself?

A message that scores fewer than two yeses goes to email instead. This is my own rule, built on the principle that SMS should carry only what a customer would want to be interrupted for.

## How to Apply It

1. **Split your numbers.** Separate phone numbers collected for service messages from numbers with marketing consent on record. Only the second group may receive promotions.
2. **Install the template** wherever you collect numbers: the booking form, checkout, a counter sign with a keyword. Keep the box unticked and optional.
3. **Send the confirmation text** automatically and log it.
4. **Write the policy** as one page using the five rules, with your chosen window and cap filled in.
5. **Build the log** in your texting tool or a spreadsheet, and confirm that the tool stores the disclosure version.
6. **Run the interrupt test** on next month's planned texts and move the failures to email.
7. **Test STOP and HELP** from your own phone before the first campaign.

## Worked Example

*Hypothetical business; numbers are illustrative.* Juniper Row is a hair salon with two locations. Its booking system holds 2,600 mobile numbers, all given for appointment reminders. The owner wants to text everyone a 20% colour offer.

The split in step 1 stops this plan. None of the 2,600 numbers has marketing consent on record, so the reminders continue and the promotion does not go out by text.

Instead the salon adds the unticked box to its booking form and a keyword sign at reception, promising up to four messages a month. After six weeks, 540 clients have opted in, about 21% of the reminder base, each with a log entry.

The owner then runs four planned messages through the interrupt test:

| Planned text | Timely | Personal | Complete | Verdict |
| --- | --- | --- | --- | --- |
| A 2 p.m. slot opened today after a cancellation; reply YES to take it | Yes | No | Yes | Send |
| Your colour is due a refresh; reply BOOK for times | Yes | Yes | Yes | Send |
| Our monthly newsletter is out | No | No | No | Email |
| We posted a new article on summer hair care | No | No | No | Email |

Two texts survive. Both go out between 10 a.m. and 7 p.m., and the month's total stays under the cap of four.

## Common Mistakes

- **Treating a number on file as consent to market.** A number given for reminders or delivery updates covers those messages only. Ask separately.
- **Bundling SMS with email in one checkbox.** People who wanted the newsletter did not agree to texts. Use two boxes.
- **Making the box a condition.** If checkout or booking cannot be completed without agreeing to texts, the consent is not freely given. Keep it optional.
- **Exceeding the stated frequency during a sale.** The cap you disclosed is part of the agreement. Pick the best message, not all of them.
- **Sending by your own clock.** A 9 a.m. send from the east coast arrives at 6 a.m. on the west. Schedule by the recipient's time zone.

## Action Step

Write your SMS opt-in using the template: fill in the program name, the message type and a monthly cap you will truly keep. Then list the next five texts you planned to send and score each on the interrupt test, marking which move to email.

## Quiz

### Q1. A furniture store has 8,000 mobile numbers collected for delivery notifications. The owner wants to text them all a holiday sale. What should happen?
- [ ] Send it, since the customers have an existing relationship with the store
- [ ] Send it once with STOP instructions and remove anyone who objects
- [x] Do not send it; collect separate marketing consent first
- [ ] Send it only to customers who bought in the last year

**Why:** The numbers were given for delivery updates. Marketing texts need their own prior written consent with a clear disclosure, and an opt-out afterwards does not create it.

### Q2. An opt-in promised up to four messages a month. During a big promotion the team wants to send seven. What does the sending policy require?
- [x] Stay within four and choose the most valuable messages
- [ ] Send seven, because promotions are an exception
- [ ] Send seven and mention the new frequency in the last one
- [ ] Send the extra three to the reminder-only numbers instead

**Why:** The disclosed frequency is part of what people agreed to. More messages need a new opt-in, and reminder-only numbers have no marketing consent at all.

### Q3. Which planned message best passes the interrupt test?
- [ ] A link to the brand's new podcast episode
- [ ] A general announcement that the spring collection has arrived
- [ ] A reminder that the business has a loyalty scheme
- [x] A notice that the customer's back-ordered item is in stock, held for 48 hours, with a reply keyword to claim it

**Why:** It is timely, about the customer's own request, and can be acted on from the message. The others lose nothing by arriving in email tomorrow.
