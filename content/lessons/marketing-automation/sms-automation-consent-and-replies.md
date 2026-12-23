---
id: "marketing-automation/sms-automation-consent-and-replies"
title: "Run SMS Automation People Welcome: Consent, Timing and Real Replies"
track: "marketing-automation"
module: 6
order: 3
level: "intermediate"
summary: "Set up automated texting with per-channel consent records, quiet hours in the recipient's time zone, automatic opt-outs and a reply path a person answers on a deadline."
objectives:
  - "Store SMS consent as its own record with status, date, source and scope"
  - "Configure quiet hours and opt-out handling that apply to every automated text"
  - "Build a reply path that routes inbound texts to a named person within a set time"
builds_on:
  - "Seth Godin — Permission Marketing: messages that are anticipated, personal and relevant"
tags: ["sms-automation", "consent", "quiet-hours", "opt-out", "two-way-messaging"]
updated: "2026-12"
---

## The Core Idea

A text message lands on the most personal screen a person owns, usually with a sound. That is why it gets read, and why a careless one does more damage than a careless email. SMS automation works when four operating rules are in place before the first message goes out: recorded consent, sensible hours, an instant way out, and a human on the other end of every reply.

## The Baseline

In *Permission Marketing*, Seth Godin contrasts two ways of getting attention. Interruption marketing takes attention the person never offered. Permission marketing earns the privilege of delivering messages that are **anticipated** (the person expects them), **personal** (they relate to that individual) and **relevant** (they are about something the person cares about). Godin treats permission as something granted gradually that the person can withdraw at any moment, not a box ticked once.

He wrote in 1999, before text-message marketing was common. His online examples centre on email, where an unwanted message costs the reader a second and a delete.

## The Upgrade

A principle will not hold up inside an automation tool unless it becomes a field, a setting or a rule. Four rules make permission operational for SMS.

### Rule 1: Consent is a record, stored per channel

An email opt-in is not permission to text. A phone number typed into a form is not permission to text. Store SMS consent as its own set of fields:

| Field | Example value |
| --- | --- |
| `sms_consent_status` | granted / not asked / revoked |
| `sms_consent_date` | 2026-11-04 |
| `sms_consent_source` | booking form checkbox |
| `sms_consent_scope` | appointment reminders only / reminders and offers |

Scope matters. Someone who agreed to appointment reminders has not agreed to promotions. Every SMS automation carries a condition that checks status and scope, and the wording people agreed to is saved somewhere you can find it.

### Rule 2: Quiet hours follow the recipient's clock

Set a sending window, for example 9 a.m. to 8 p.m., in the **recipient's** time zone. A message triggered outside the window is held and released when the window opens, or dropped if it is no longer useful by then.

### Rule 3: Opting out is automatic and total

Standard keywords such as STOP must revoke consent instantly, with no person involved, and remove the contact from every SMS automation, including ones built later. Also handle the plain-language versions a keyword filter misses ("please stop texting me"): route unrecognized replies to a person who can revoke consent by hand. Tell people how to opt out in the first message.

### Rule 4: Every text can be answered, and someone answers

People reply to texts. If your automated reminder goes out from a number nobody monitors, a customer's "can we move it to 3?" disappears and they assume you read it. Set a reply rule:

```text
REPLY PATH
Inbound text arrives  ->  pause all automated SMS to this contact
                      ->  create conversation assigned to: [named role]
                      ->  response target: __ minutes in business hours
                      ->  outside hours: auto-reply once with the time
                          a person will respond
                      ->  unanswered at target: alert [backup person]
```

If you cannot staff the reply path, you are not ready to automate that message.

### The pre-send check

Before any SMS automation goes live, it must pass all five:

1. Consent condition checks status and scope.
2. Quiet hours are on, in recipient time.
3. The first message names the business and says how to opt out.
4. A reply pauses automation and reaches a named person.
5. Skipping this text would leave the person worse off or annoyed. If they would not miss it, send an email instead.

The fifth check is Godin's "anticipated" turned into a test.

This lesson is educational, not legal advice. Laws on text consent, sending hours and record keeping differ by country and can be strict. Check the rules where your recipients live.

## How to Apply It

1. **Create the four consent fields** and add a separate, unticked SMS checkbox to every form that collects a phone number, with wording that states what you will send.
2. **Backfill honestly.** Contacts with no recorded consent are "not asked". Do not mark old numbers as granted.
3. **Turn on quiet hours and automatic opt-out handling** at account level so no single automation can bypass them.
4. **Write the reply path**, name the person and backup, and set the response target.
5. **Run the pre-send check** on each existing SMS automation. Pause any that fail.
6. **Track three numbers monthly:** opt-out rate per automation, median time to answer an inbound text, and the share of inbound texts answered within target.

## Worked Example

*Hypothetical business; numbers are illustrative.* Paws & Polish is a mobile dog-grooming service with two vans. It texts appointment reminders from a tool set up years ago and recently added a monthly promotion text to everyone with a phone number: 1,400 contacts.

The owner, Imani, audits against the four rules. Consent: no SMS field exists; numbers came from the booking form, which says nothing about texts. Quiet hours: the promotion sends when the campaign is scheduled, last time at 7:15 a.m. Replies: they go to an inbox nobody opens, which holds 63 unread messages, including eleven reschedule requests.

Her changes:

- The booking form gets a checkbox: "Text me reminders about my appointments." A second optional box covers offers.
- Existing contacts are marked "not asked". An email and the next booking invite them to tick the reminders box; the promotion list is rebuilt only from people who tick the offers box.
- Quiet hours are set to 9 a.m. to 7 p.m. local time.
- The reminder now reads: "Paws & Polish: Biscuit's groom is tomorrow, 2 to 3 pm arrival. Reply C to confirm or tell us if you need to change it. Reply STOP to opt out."
- Replies go to the office coordinator with a 20-minute target; the groomer on the road is the backup.

The next month, the promotion goes to 310 people who asked for it, not 1,400, and three opt out. Reschedule texts are answered the same hour.

## Common Mistakes

- **One consent field for everything.** Split by channel and record scope, date and source.
- **Sending from a number that cannot receive.** If a reply cannot reach a person, change the setup before sending.
- **Using the sender's time zone.** Hold messages by the recipient's clock.
- **Making opt-out hard to find or slow.** State it early, honor it at once, and never send a "sorry to see you go" promotion afterward.

## Action Step

Text your own business number from your personal phone with a simple question, then reply STOP to your most recent automated text. Write down how long a human answer took, whether the opt-out was confirmed, and whether any further text arrived. Each failure is the first thing to fix.

## Quiz

### Q1. A customer ticked "text me appointment reminders" last year. Marketing wants to add her to a weekly offers text. What is the right call?
- [ ] Add her, because she has already given SMS consent and the offers come from the same business number
- [ ] Add her and include STOP instructions
- [x] Leave her out until she agrees to offers, because her consent scope covers reminders only
- [ ] Send one offer to see whether she objects

**Why:** Permission is specific to what the person agreed to. Reminders consent does not extend to promotions, and testing it by sending is taking attention she did not offer.

### Q2. An abandoned-booking text is triggered at 11:40 p.m. recipient time. Your quiet hours end at 9 a.m. What should the automation do?
- [ ] Send at once, since the trigger is time-sensitive
- [ ] Send at 11:40 p.m. the following night
- [ ] Switch to a phone call instead
- [x] Hold it and release it when the window opens, or drop it if it is no longer useful by then

**Why:** Quiet hours apply to every automated text in the recipient's time zone. Holding or dropping respects the person; a late-night text or call does not.

### Q3. Which sign most clearly shows your SMS automation is not ready to run?
- [x] Replies land in an inbox that no named person is responsible for answering
- [ ] The opt-out rate for the appointment reminder was slightly higher this month than it was last month
- [ ] Only a third of contacts have granted SMS consent
- [ ] Some messages are held overnight by quiet hours

**Why:** An unmonitored reply path breaks the conversation the text started and hides opt-out and reschedule requests. The other three are normal features of a well-run setup.
