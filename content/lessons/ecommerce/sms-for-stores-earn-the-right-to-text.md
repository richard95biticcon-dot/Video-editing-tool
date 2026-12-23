---
id: "ecommerce/sms-for-stores-earn-the-right-to-text"
title: "SMS for Stores: Decide What Deserves a Text and What Belongs in Email"
track: "ecommerce"
module: 5
order: 5
level: "intermediate"
summary: "Write a one-page SMS policy for your store: a two-question test for what earns a text, a frequency cap, rules that stop texts and emails colliding, and paired metrics that expose list damage."
objectives:
  - "Apply a two-question test to decide whether a message is sent by text or by email"
  - "Set a frequency cap and cross-channel suppression rules for SMS"
  - "Judge SMS with revenue per message and opt-outs per send read together"
builds_on:
  - "Established practice: SMS as an opt-in channel with its own consent rules, used by stores for order updates and time-sensitive offers"
tags: ["sms-marketing", "consent", "channel-strategy", "frequency-cap", "ecommerce"]
updated: "2026-12"
---

## The Core Idea

A text interrupts. It buzzes in a pocket and sits among messages from family, which is why it gets read and why a careless one gets you blocked. Treat SMS as a narrow channel for messages that are both urgent and about that specific person, and send everything else by email.

## The Baseline

Stores commonly use SMS in two ways. **Transactional texts** report on an order: confirmed, shipped, out for delivery. **Marketing texts** promote: a sale starting, a product returning, a cart left behind.

The channel carries its own consent requirements, generally stricter than email. In many countries a marketing text needs the person's explicit, prior opt-in for texts specifically; an email sign-up does not cover it, and a phone number typed at checkout for delivery purposes is not marketing consent. Messages normally must identify the sender and offer a simple way to stop, such as replying STOP, and some jurisdictions restrict the hours you may send. The details differ by country and change over time. This lesson is education, not legal advice: confirm the rules for every country you ship to.

Standard practice, then, is to collect opt-ins at checkout and in a pop-up, send order updates, and add promotional texts for big moments.

## The Upgrade

Consent tells you whether you *may* text. It says nothing about whether you *should*. Most stores answer the second question with "when we want more revenue this week", and the list shrinks accordingly. Use a policy instead.

### The two-question test

Before any message goes by SMS, ask:

1. **Is it time-sensitive?** Would it be worth less to the customer if they read it tomorrow?
2. **Is it personally relevant?** Is it about something this person ordered, asked for, or signed up to hear about?

Both must be yes.

| Message | Time-sensitive | Personal | Channel |
| --- | --- | --- | --- |
| Out for delivery today | Yes | Yes | Text |
| Back in stock, for someone who asked to be told | Yes | Yes | Text |
| Reorder window closing before a subscription ships | Yes | Yes | Text |
| Early access they signed up for, with limited stock | Yes | Yes | Text |
| 48-hour sitewide sale | Yes | No | Email |
| Care guide for the product they bought | No | Yes | Email |
| New blog post, brand news | No | No | Email |

A sitewide sale fails the second question. If you want to text one, narrow it until it passes: only people who viewed or bought from that category, or only those who asked for sale alerts when they opted in.

### Frequency cap

Set a ceiling on **marketing** texts per person and write it into the policy. A reasonable starting point for most stores is no more than four a month and never two on the same day; transactional updates sit outside the cap. Tell people the expected frequency at opt-in and keep to it.

### Suppression between channels

- **Never the same message on both channels at once.** Pick one. If the text goes, the email on that topic is suppressed for that person, or held 24 hours and sent only if they did not click.
- **A purchase cancels everything pending** on both channels for that promotion.
- **Quiet hours** by the recipient's time zone, tighter than whatever the law allows.

### Paired metrics

Read these two together, per send:

- **Revenue per message** (better: contribution margin per message, after the sending cost).
- **Opt-outs per send**, as a share of recipients.

An opt-out is permanent in a way a low open rate is not. To make the trade visible, estimate what a subscriber is worth: your trailing 12-month SMS margin divided by average list size. Multiply by the opt-outs a send caused and set that against what the send earned.

### The policy template

```text
SMS POLICY — [Store]
We text only when a message is time-sensitive AND personal.
Allowed types: ______________________
Never by text: ______________________
Marketing cap: __ per person per month; max 1 per day
Quiet hours: before __ and after __ local time
Same topic on both channels: no; email held __ hours
Purchase cancels pending promos: yes
Review after every send: margin per message, opt-outs per send
Stop rule: if opt-outs per send exceed __%, that message type is paused
Consent: explicit SMS opt-in, sender named, STOP honored; checked for: [countries]
```

## How to Apply It

1. **List every text you sent in the last 90 days** and tag each with the two questions.
2. **Move the failures to email** or narrow their audience until they pass.
3. **Set the cap and quiet hours** in your SMS tool's settings.
4. **Build the cross-channel suppression** so a texted topic holds or cancels the matching email.
5. **Calculate subscriber value** from the past year's SMS margin and list size.
6. **Add both metrics to each send review** and set a stop-rule threshold from your own history.
7. **Check consent wording** at each opt-in point against the rules where you sell.

## Worked Example

*Hypothetical business; numbers are illustrative.* Burrow and Bark sells natural dog chews, with many customers on a monthly box. It has 6,000 SMS subscribers and texts every promotion, about nine marketing texts a month.

The owner audits one month. Six of nine texts were sitewide offers or new-product news: time-sensitive at best, not personal. Three passed: a "your box ships in two days, edit it now" notice, a back-in-stock alert to people who requested it, and early access to a limited seasonal chew for those who joined that list.

Over the past year SMS produced about $54,000 in contribution margin on an average list of 5,000, so a subscriber is worth roughly $10.80 a year.

| Send | Recipients | Margin earned | Opt-outs | Opt-out cost |
| --- | --- | --- | --- | --- |
| Sitewide 15% off | 6,000 | $1,150 | 96 | $1,037 |
| Box ships in two days | 2,100 | $840 | 3 | $32 |

The sitewide text looked like the winner on revenue. After the value of 96 lost subscribers, it earned about $113. The box notice, sent to a third as many people, cleared about $808.

New policy: three allowed types, a cap of four marketing texts a month, sitewide offers by email only, and a stop rule that pauses any message type whose opt-outs exceed 0.8 percent of recipients.

## Common Mistakes

- **Treating a checkout phone number as permission.** Collect a separate, explicit SMS opt-in.
- **Mirroring every email as a text.** The duplicate is what drives opt-outs. Choose one channel per message.
- **Judging a send by revenue alone.** Subtract the value of the subscribers it cost.
- **Stretching "personal" to mean a first name in the text.** Personal means it concerns their order, request or stated interest.
- **Hiding the exit.** Make stopping effortless and honor it immediately; a trapped subscriber reports you instead.

## Action Step

Fill in the policy template for your store. Then take your three most recent marketing texts, run each through the two-question test, and write beside each: keep as text, narrow the audience, or move to email.

## Quiz

### Q1. You are launching a limited batch of 200 units. Which audience passes the two-question test for a text?
- [ ] Every SMS subscriber, because limited stock is urgent
- [ ] Every email subscriber with a phone number on file
- [x] Subscribers who joined the early-access list for this product
- [ ] Customers who ordered anything in the past year

**Why:** The launch is time-sensitive for everyone, but only those who asked to hear about it meet the personal-relevance test. A number on file is not SMS consent at all.

### Q2. A promotional text earned $900 in margin and caused 70 opt-outs. A subscriber is worth about $12 a year. How should you read the send?
- [ ] A clear success, since it made $900
- [x] Roughly break-even or worse, because the opt-outs cost about $840
- [ ] A failure only if the email version did better
- [ ] Impossible to judge without the click rate

**Why:** Seventy lost subscribers at $12 each is $840 of future margin, which nearly erases the gain. The paired metrics exist to show exactly this.

### Q3. A customer receives your back-in-stock text and buys within the hour. What should happen to the matching back-in-stock email and tomorrow's reminder text?
- [ ] Both still send, for consistency
- [ ] The email sends as a receipt of the alert
- [ ] Only the reminder text sends
- [x] Both are cancelled

**Why:** A purchase cancels everything pending for that topic on both channels. Further messages about an item already bought waste permission and invite an opt-out.
