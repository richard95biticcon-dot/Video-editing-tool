---
id: "retention-ltv/recover-failed-payments"
title: "Stop Losing Customers to Failed Payments: Build a Payment Recovery Sequence"
track: "retention-ltv"
module: 6
order: 4
level: "intermediate"
summary: "Separate involuntary churn from real cancellations, then build a five-part recovery sequence that gets failed payments fixed while telling customers plainly what is happening."
objectives:
  - "Measure involuntary churn and payment recovery rate apart from voluntary churn"
  - "Set up a pre-expiry notice, spaced retries, an update link, a plain message and a grace period"
  - "Apply the honesty line: clear notice of what failed and what happens next, with no quiet charging"
builds_on:
  - "Established subscription practice: dunning, the process of retrying failed payments and prompting customers to update their details"
tags: ["failed-payments", "dunning", "involuntary-churn", "subscriptions", "billing"]
updated: "2026-12"
---

## The Core Idea

Some of the customers you lose every month never decided to leave. Their card expired, was replaced after fraud, or was declined on the day, and nobody fixed it. This is **involuntary churn**, and it is usually the cheapest churn to reduce because the customer still wants what you sell. You only have to notice, tell them clearly and make the fix take one minute.

## The Baseline

Subscription businesses call the standard process **dunning**: when a recurring charge fails, the system retries the card on a schedule and emails the customer asking them to update their payment details. Most billing tools include a version of it, switched on with default settings. Many payment providers can also refresh stored card details automatically when a bank issues a replacement card, which fixes some failures before anyone notices.

The defaults recover some payments. They also tend to be generic: a system-generated "payment failed" notice, a few retries, then cancellation.

## The Upgrade

Default dunning has three weaknesses. It starts only after the failure, although an expiring card is visible weeks ahead. Its messages read like phishing, so careful customers ignore them. And the results are buried inside the overall churn figure, so nobody knows whether it works. Fix all three.

### 1. Report it separately

- **Involuntary churn rate** = subscriptions that ended because payment was never recovered ÷ active subscriptions at the start of the period.
- **Recovery rate** = failed payments later collected within your recovery window ÷ all failed payments in the period.

Report both beside voluntary churn, never blended into it. They have different causes and different fixes.

### 2. The five-part recovery checklist

| Part | What good looks like |
| --- | --- |
| **Pre-expiry notice** | A message a few weeks before the stored card expires, with an update link |
| **Spaced retries** | A handful of attempts spread over roughly two weeks, on different days, not daily hammering |
| **Easy update link** | Goes straight to the payment form on a phone, with no hunt through account settings |
| **Plain message from a person** | Says what failed, what you will do next and when; signed with a real name; replies are read |
| **Grace period** | Access or service continues for a stated number of days while it is sorted out |

Retry spacing matters because many declines are temporary, such as a card over its limit until payday. Check what your payment provider allows before setting the schedule, since card networks set their own rules on retries.

### 3. The message

```text
Subject: Your payment for [product] did not go through

Hi [first name],

We tried to charge your card ending [last 4] on [date] for [amount]
and the bank declined it. This is usually an expired or replaced card.

What happens next:
- We will try the card again on [date].
- Your [membership/box/access] continues as normal until [grace end date].
- If it is still unpaid then, we will pause your account. Nothing is deleted,
  and you will not be charged again unless you restart.

Update your card here (about a minute): [link]

If you meant to stop, reply and I will cancel it for you. No hard feelings.

[Name], [Company]
```

### 4. The honesty line

Tell the customer what failed, when you will retry and what happens if it stays unpaid. Do not keep attempting charges indefinitely without saying so, do not charge an amount they have not agreed to, and do not bill for past unpaid periods unannounced once a card finally works. A failed payment is also sometimes a customer leaving quietly, so offer the exit in the message. Rules on recurring billing and notices differ by country and by card network; treat this as education, not legal advice, and check what applies to you.

## How to Apply It

1. **Pull last quarter's ended subscriptions** and split them into "cancelled by customer" and "payment never recovered". Calculate both rates.
2. **Turn on automatic card updating** if your payment provider offers it.
3. **Add a pre-expiry notice** triggered by the card's expiry month.
4. **Set retries and the grace period** in your billing tool, and write the dates into the message template so they are always true.
5. **Rewrite the failure emails** using the template above, sent from a monitored address. Add one text message if customers have agreed to receive them.
6. **Test the update link on your own phone.** Count the taps from email to "card saved".
7. **Review recovery rate monthly.** When it is low, check link clicks first: no clicks means a message problem, clicks without updates means a form problem.

## Worked Example

*Hypothetical business; numbers are illustrative.* Paperbark Post sends a monthly children's book box to 1,500 subscribers at $29. Founder Anouk has always reported "about 6% monthly churn" as one number.

She splits last month's 90 lost subscribers: 57 cancelled, 33 simply had payments that never went through. Involuntary churn is 2.2% a month, more than a third of the total. Of 96 failed payments in the month, 63 were eventually collected, a recovery rate of 66%.

Her billing tool was sending one automated notice and retrying on three consecutive days. She makes four changes:

- A pre-expiry email 21 days before a card runs out: "Your card ends this month. Update it here so the March box ships on time."
- Retries on days 3, 7 and 12 after the failure.
- The plain message above, signed by Anouk, with a link that opens the card form directly.
- A 14-day grace period that fits her packing schedule: the box is held, not cancelled, and ships the day payment clears.

Two months later, failed payments are down to 71, because more cards are updated before they expire, and 55 of those are recovered: a rate of 77%. Sixteen subscribers lapse instead of 33. Three people replied to the email asking to cancel, and Anouk cancelled them the same day. They were leaving anyway, and now they are counted in the right column.

## Common Mistakes

- **Blending the numbers.** One churn figure hides a billing problem behind a product problem. Report involuntary churn on its own line.
- **Messages that look like scams.** Vague sender, urgent tone, no details. Name the product, the amount, the last four digits and a person.
- **Cutting off access at the first decline.** Punishing a customer for their bank's decision turns a billing hiccup into a reason to leave. Give a stated grace period.
- **Retrying every day.** Repeated quick retries rarely help and can trigger more declines. Space them out.
- **Treating every recovery as a win.** If recovered customers cancel next month, they were on their way out. Check their retention 60 days later.

## Action Step

Export the subscriptions that ended last month and mark each one V (the customer cancelled) or I (payment never recovered). Count both, calculate your involuntary churn rate, then open the failure email your system currently sends and compare it line by line with the template above. Note the three biggest differences.

## Quiz

### Q1. Your recovery emails have a high open rate and good click-through on the update link, but few customers complete the update. Where should you look first?
- [ ] The subject line and preview text, since that is what customers see first
- [x] The update page itself, especially on a phone
- [ ] The retry schedule
- [ ] The length of the grace period

**Why:** Clicks show the message did its job. Drop-off after the click points to friction on the payment form.

### Q2. A subscriber's card fails, and a retry succeeds on day 12 without them responding to any message. What does the honesty line require?
- [ ] Nothing, since the payment went through
- [ ] Charge a late fee to cover the retry cost
- [ ] Cancel the account because they did not reply
- [x] That your earlier messages already told them when retries would happen, and that they get a normal receipt for the successful charge

**Why:** The retry is fair only because it was announced. The customer should never be surprised by a charge they were not told about.

### Q3. Total monthly churn is 5%. Splitting it shows 1.8% is involuntary. Which statement is the best conclusion?
- [x] A large share of losses are customers who did not choose to leave, so payment recovery deserves attention before more win-back or product work
- [ ] The split is not useful because revenue is lost either way
- [ ] Involuntary churn is the bank's problem and cannot be changed
- [ ] Voluntary churn should be ignored until involuntary churn is zero

**Why:** Involuntary churn has a different cause and a cheaper fix. Seeing it separately tells you where a small effort recovers customers who still want the product.
