---
id: "email-marketing/sender-reputation-weekly-dashboard"
title: "Why Emails Land in Spam: Read Sender Reputation With a Four-Signal Weekly Dashboard"
track: "email-marketing"
module: 6
order: 1
level: "intermediate"
summary: "Track four signals every week against your own baseline, and use a short diagnostic tree to tell a list problem from a content problem or a technical one."
objectives:
  - "Explain how mailbox providers use sender reputation to decide between the inbox and the spam folder"
  - "Build a weekly dashboard of four signals with amber and red trigger levels set from your own sending history"
  - "Diagnose a drop as a list, content or technical problem before changing anything"
builds_on:
  - "M3AAWG — Sender Best Common Practices: consent-based address collection, list hygiene and complaint handling for senders"
  - "Established deliverability practice: sender reputation shaped by complaints, bounces, spam-trap hits and engagement"
tags: ["deliverability", "sender-reputation", "email-metrics", "spam-complaints", "list-hygiene"]
updated: "2026-12"
---

## The Core Idea

Mailbox providers do not judge an email on its own. They judge the sender, using how recipients have treated that sender's past mail, and then decide where the new message goes. Reputation erodes quietly for weeks before sales fall, so the job is to watch the few signals that move first and to know what each movement means.

## The Baseline

The Messaging, Malware and Mobile Anti-Abuse Working Group (M3AAWG), an industry body that includes mailbox providers and email platforms, publishes Sender Best Common Practices, a guide to collecting addresses with consent, keeping lists clean and handling complaints. The reasoning behind it, and behind what the large providers say publicly, is that filtering runs on **sender reputation**: a running judgment attached to your sending domain and IP address.

Deliverability practitioners generally describe four kinds of evidence feeding it:

- **Complaints.** A recipient presses the spam button. This is among the strongest negative signals.
- **Bounces.** Mail sent to addresses that do not exist suggests a list that was bought, scraped or neglected.
- **Spam-trap hits.** Traps are addresses that should never receive marketing mail: some were never owned by a person, others were abandoned and later repurposed. Hitting them says your collection or hygiene is poor.
- **Engagement.** Whether people open, click, reply, move mail out of spam, or delete it unread.

The established advice follows: mail people who asked, remove bad addresses, and keep complaints low.

## The Upgrade

You cannot see your reputation directly. You can see four numbers in your own platform. Turn them into a dashboard with triggers, then add a tree that tells you where to look.

### The four signals

| Signal | How to calculate | What it warns of |
| --- | --- | --- |
| Complaint rate | Complaints / delivered | People did not expect or want this mail |
| Hard-bounce rate | Permanent bounces / sent | Bad addresses entering or ageing on the list |
| Unsubscribe rate | Unsubscribes / delivered | Mismatch between promise and content or frequency |
| Click rate by mailbox provider | Clicks / delivered, split by recipient domain group | Mail going to spam at one provider |

Two notes. Not every provider passes individual complaints back to your platform, so the platform figure understates reality; where a provider offers its own sender dashboard, such as Google Postmaster Tools, check it too. And the fourth signal uses clicks, not opens, because privacy features generate opens without a human. Group recipient domains into the three or four providers that make up most of your list, plus "other".

### Triggers from your own baseline

Published benchmarks mix industries and list types. Your own history is the better yardstick.

1. Take your last eight regular sends. For each signal, record the **median**.
2. **Amber** = 1.5 times the median for complaints, bounces and unsubscribes; for click rate, a fall of 25 percent below a provider's own median.
3. **Red** = 2 times the median; for click rate, a fall of 50 percent at one provider.

These multipliers are a starting point, not a standard. One override applies: if a mailbox provider publishes a complaint ceiling, treat that as red no matter how your baseline compares.

### The diagnostic tree

```text
1. Did click rate fall at ONE provider while the others held?
   YES -> mail is probably being filtered there. Go to 2.
   NO  -> go to 4.
2. Did anything change in how you send (new platform, new
   sending domain, edited DNS records, new tracking domain)?
   YES -> TECHNICAL problem. Check authentication first.
   NO  -> go to 3.
3. Are complaints or hard bounces amber or red?
   YES -> LIST problem. Find the source or segment causing it.
   NO  -> reputation is slipping on low engagement. Mail your
          most active segment only for two weeks.
4. Did clicks fall everywhere, with bounces and complaints flat?
   YES -> CONTENT problem (topic, offer, subject line).
   NO  -> go to 5.
5. Did hard bounces jump alone?
   YES -> LIST problem at the point of entry: an import, an
          old segment, or a form collecting mistyped addresses.
   NO  -> go to 6.
6. Did complaints and unsubscribes jump after one send?
   YES -> CONTENT or expectation problem with that send,
          unless they cluster in one signup source (then LIST).
   NO  -> no clear pattern yet. Log it and check again next week.
```

## How to Apply It

1. **Build the sheet.** One row per week, one column per signal, with the click-rate column repeated for each provider group.
2. **Fill in eight past sends** and calculate medians, amber and red levels. Write the levels at the top of the sheet.
3. **Pick a fixed day.** Update the sheet after your main weekly send has had 48 hours to collect clicks and complaints.
4. **Colour each cell.** One amber: note it and watch. Two ambers in the same signal on consecutive weeks, or any red: run the tree before the next send.
5. **Log the cause and the fix** in a notes column.

## Worked Example

*Hypothetical business; numbers are illustrative.* Glasswater Aquatics sells aquarium equipment and fish food online and mails 16,000 subscribers each Wednesday. Median values over eight sends: complaints 0.02 percent, hard bounces 0.3 percent, unsubscribes 0.25 percent, click rate 3.2 percent overall.

In week 11 the overall click rate reads 2.7 percent, which looks like an ordinary dip. The provider split says otherwise: Gmail addresses clicked at 3.3 percent, Yahoo at 3.0 percent, and Microsoft-hosted addresses at 1.1 percent against a median of 3.1. That is a red trigger.

The owner runs the tree. Question 1: yes, one provider. Question 2: no sending changes. Question 3: hard bounces were 0.7 percent, also red. So it is a list problem. The notes column shows why: five days before this send, 900 addresses from a hobby-show giveaway, typed up from paper forms, were imported, and this was the first email they received.

The fix targets the cause. The show contacts are pulled out of the main list and paused, bounced addresses are removed, and for two weeks only subscribers who clicked or bought in the last 90 days receive the Wednesday email. By week 14 the Microsoft click rate is back near 2.9 percent. Rewriting subject lines would have fixed nothing.

## Common Mistakes

- **Watching only the overall click rate.** A collapse at one provider hides inside the average. Always split by provider.
- **Using opens as the engagement signal.** Machine-generated opens keep the number high while real attention falls. Use clicks.
- **Borrowing someone else's benchmark.** A daily sender and a monthly one have different normal levels. Set triggers from your own medians.
- **Treating unsubscribes as damage.** An unsubscribe is a clean exit. Hiding the link pushes people to the spam button, which costs far more.

## Action Step

Open your email platform's reports for the last eight regular sends. In a spreadsheet, record complaint rate, hard-bounce rate, unsubscribe rate and click rate for each, calculate the four medians, and write the amber and red levels in the top row. If your platform can show results by recipient domain, add the split for your two largest providers.

## Quiz

### Q1. Your overall click rate dips slightly, but the provider split shows one provider at a third of its usual click rate while the others are normal. Nothing in your sending setup changed, and hard bounces doubled. What does the tree point to?
- [ ] A content problem, so rewrite the subject line
- [ ] A technical problem, so rebuild your authentication records
- [x] A list problem, so find the source of the bad addresses
- [ ] Normal variation, so wait a month

**Why:** A single-provider drop with no sending changes and elevated bounces leads to the list branch; the cause is which addresses you mailed, not what you wrote.

### Q2. Why set trigger levels from your own last eight sends instead of an industry average?
- [x] Normal levels differ by list and frequency, so only a move away from your own baseline is a reliable warning
- [ ] Industry averages are always lower than real results
- [ ] Mailbox providers ignore senders who match the average
- [ ] Once you have your own baseline, provider dashboards and published complaint ceilings no longer need checking at all

**Why:** The dashboard exists to detect change early, and change is only visible against what is normal for your program.

### Q3. Clicks fall by a similar amount at every provider in the same week. Complaints, bounces and unsubscribes are flat. What should you do first?
- [ ] Remove all subscribers who did not click
- [ ] Move to a new sending domain
- [ ] Pause all sending for two weeks so reputation can recover before the next email goes out
- [x] Review that email's topic, offer and subject line against recent sends

**Why:** An even fall everywhere with clean list signals suggests readers saw the email and were less interested, which is a content question.
