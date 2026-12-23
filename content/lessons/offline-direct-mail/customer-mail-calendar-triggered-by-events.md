---
id: "offline-direct-mail/customer-mail-calendar-triggered-by-events"
title: "Stay in the Mailbox: A Customer Mail Calendar Built on Their Dates, Not Yours"
track: "offline-direct-mail"
module: 4
order: 5
level: "intermediate"
summary: "Replace generic monthly cards with a year of mail triggered by each customer's own dates, one next step per piece, and a held-back group that proves the effect."
objectives:
  - "Identify the events in a customer relationship that justify a mailed piece"
  - "Build a trigger table that sets the timing, message and single next step for each piece"
  - "Use a held-back group to check whether triggered mail raises repeat purchases"
builds_on:
  - "Joe Girard — How to Sell Anything to Anybody: a mailed card to every customer every month"
tags: ["customer-retention", "triggered-mail", "repeat-purchase", "holdout-testing", "direct-mail"]
updated: "2026-12"
---

## The Core Idea

Mail to existing customers works best when it arrives because something happened in their relationship with you, not because the month changed. A card that says "your flue is due a sweep before you light the first fire" is read and acted on. A card that says "Happy March" is not.

## The Baseline

Joe Girard sold cars at a Chevrolet dealership in the Detroit area and described his method in *How to Sell Anything to Anybody*. One habit became famous: every customer received a card from him every month. The cards were friendly greetings, not sales pitches, and he varied the envelopes so they would not look like routine advertising.

His reasoning was about memory and timing. People buy a car every few years, and he could not know when any one customer would be ready. By turning up in the mailbox twelve times a year, he made sure that whenever the moment came, his was the name they thought of. He also understood that each customer knows many other people, so being remembered fondly brought referrals as well as repeat sales.

The principle holds: the easiest sale is to someone who already bought, and most businesses lose those customers through silence rather than through any failure.

## The Upgrade

Girard's version has two weaknesses for most businesses now. A generic greeting is easy to ignore, because it asks nothing and says nothing about the reader. And twelve pieces a year to every customer becomes a large fixed cost once the list grows, spent equally on the customer who is about to buy and the one who moved away.

The fix is to change what starts the mailing. Keep the persistence; replace the calendar month with **triggers**, which are dated events in each customer's own record.

### The trigger table

| Trigger | Send | Piece | The one next step |
| --- | --- | --- | --- |
| First purchase | Within 7 days | Hand-signed thank-you card | Save our number; here is who to call |
| Service or replenishment due | 3-4 weeks before the due date | Reminder postcard with the date stated | Book the service |
| Purchase anniversary | The week of the date | Short note with a check-up question | Reply or call if anything is not right |
| Warranty or plan ending | 6-8 weeks before expiry | Letter explaining what ends and the options | Extend, or book a final inspection |
| Referral received | Within 7 days of learning of it | Thank-you card naming the person referred | None; thanks only |
| No purchase for longer than usual | After your normal buying gap plus half again | "We have not seen you" letter | One specific reason to return |

Three rules keep the table honest:

1. **One next step per piece.** Not a catalogue. The step must follow from the trigger.
2. **State the trigger in the first line.** "It is a year this week since we fitted your stove" tells the reader this is about them.
3. **Cap the frequency.** If two triggers fall within three weeks of each other, merge them or send only the more useful one.

Not every piece sells. The thank-you and referral cards do the job Girard's greetings did, with a real reason attached.

### The held-back group

Customers who receive mail might have come back anyway. To find out, before you start, set aside a random one customer in ten who will receive no triggered mail for the test period. After six or twelve months compare:

```
Repeat rate = customers who bought again / customers in the group

Extra repeat customers = (mailed repeat rate - held-back repeat rate)
                         x number of mailed customers

Cost per extra repeat customer = total mail cost / extra repeat customers
```

Choose the held-back group by a random rule, such as every tenth customer number, never by hand. Safety-related notices such as recalls go to everyone regardless.

## How to Apply It

1. **List the dated fields you already hold**: purchase date, product, last service, warranty end, who referred whom.
2. **Pick three or four triggers** from the table that your data can support today.
3. **Write each piece** with the trigger in line one and a single next step.
4. **Create the held-back group** and flag it in your customer file.
5. **Run a weekly pull**: every Monday, list customers whose trigger dates fall in the sending window, remove the held-back group and anyone who has opted out of marketing, and send.
6. **Review at six months** using the three formulas, by trigger where numbers allow.

Opt-out and data rules differ by country; this is educational, not legal advice.

## Worked Example

*Hypothetical business; all figures are illustrative.* Emberline Stoves installs wood-burning stoves and has 1,400 past customers. A stove needs an annual flue sweep and service ($140), and carries a five-year parts warranty. Until now Emberline has sent one Christmas card.

It chooses four triggers: thank-you at installation, sweep reminder four weeks before the anniversary of installation, warranty letter eight weeks before year five ends (offering a $95 inspection), and referral thank-you. Every tenth customer number is held back: 140 customers.

The Monday pull produces about 25 pieces a week. The sweep reminder opens: "Your stove was fitted four years ago next month, which means the flue is due its annual sweep before the cold weather. To book, call or use the card below."

After twelve months:

| | Mailed (1,260) | Held back (140) |
| --- | --- | --- |
| Booked a sweep or inspection | 441 | 35 |
| Repeat rate | 35% | 25% |

Extra repeat customers: (0.35 - 0.25) x 1,260 = 126. Mail cost for the year was $2,650, so each extra booking cost about $21 against $140 of service revenue. The owner notes that 140 is a small comparison group and extends the test for a second year before trusting the exact figure.

## Common Mistakes

- **Starting with twelve monthly themes.** Start with the dates in your customer file and let them set the schedule.
- **Turning every piece into a promotion.** Keep thank-yous free of offers; they earn attention for the pieces that ask.
- **Mailing on stale data.** A reminder for a service the customer had last month damages trust. Refresh the pull weekly.
- **Skipping the held-back group because it "loses sales".** Without it you cannot tell whether the mail earns its cost.
- **Letting pieces pile up.** Apply the three-week cap so a customer never gets two cards in the same week.

## Action Step

Open your customer file and write down every dated field it contains. Beside each, note the trigger it could power and the single next step that piece would ask for. Choose the trigger with the most customers falling due in the next 60 days and draft its first line, beginning with the customer's own date.

## Quiz

### Q1. A sewing-machine shop records purchase date and model but nothing else. Which first trigger makes most sense?
- [ ] A monthly newsletter card to every customer
- [ ] A birthday card, once birthdays have been collected
- [x] A first-service reminder timed from the purchase date
- [ ] A warranty-expiry letter for every machine sold in the past ten years

**Why:** It uses data the shop already holds, is tied to the customer's own date, and carries one obvious next step.

### Q2. Mailed customers repeat at 30% and held-back customers at 28%, and the mail cost $4,000 for 2,000 mailed customers. What does this show?
- [ ] The mail produced 600 repeat customers at under $7 each
- [ ] The programme failed and customer mail should stop
- [ ] The held-back group was too large
- [x] The mail added about 40 repeat customers at roughly $100 each, so pieces and triggers need review

**Why:** Only the two-point difference is attributable to the mail: 0.02 x 2,000 = 40 customers. Judging by the full 30% would credit the mail with sales that happen anyway.

### Q3. A customer's purchase anniversary and service-due date fall in the same week. What should be sent?
- [x] One piece that opens with the anniversary and asks for the service booking
- [ ] Both pieces, since each trigger has its own job
- [ ] Neither, to avoid over-mailing
- [ ] The anniversary note now and the service reminder a week later

**Why:** The frequency cap says to merge triggers that fall within three weeks, keeping a single next step in one more relevant piece.
