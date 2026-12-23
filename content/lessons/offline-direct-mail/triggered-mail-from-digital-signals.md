---
id: "offline-direct-mail/triggered-mail-from-digital-signals"
title: "Triggered Mail: Send the Postcard When Digital Behaviour Says the Buyer Is Ready"
track: "offline-direct-mail"
module: 8
order: 4
level: "advanced"
summary: "Choose a digital signal worth a stamp, apply four gates to decide who gets a printed-on-demand piece, and judge the trigger on incremental sales."
objectives:
  - "Identify behavioural signals that justify an automatically mailed piece"
  - "Apply a four-gate rule covering value, consent and address, suppression and contact caps"
  - "Run a permanent holdout so the trigger is judged on sales it caused"
builds_on:
  - "Lester Wunderman — Being Direct: knowing when a customer is ready to buy, not only who and where they are"
  - "Established email practice: behaviour-triggered messages such as cart and quote reminders"
tags: ["triggered-mail", "automation", "direct-mail", "holdout", "suppression"]
updated: "2026-12"
---

## The Core Idea

Most mail goes out on the sender's calendar. Triggered mail goes out on the buyer's: one piece, printed and posted because one person did something that signals intent. Volumes are small and timing is the whole advantage, so the skill lies in the rules that decide who qualifies and who must be left out.

## The Baseline

Lester Wunderman, who gave direct marketing its name, argued in *Being Direct* that knowing who your customer is and where to reach them is only part of the task. The piece most marketing plans lack, he argued, is when that person is ready to buy. The same message that is ignored in one month is welcome in another. Direct marketers have long leaned on recorded customer behaviour for this reason: what people have actually done is a better guide to their next purchase than a demographic description.

In his era, "when" was read from past purchases and reply cards, and acted on in batches weeks later.

## The Upgrade

Two things have changed. Websites, apps and billing systems now record readiness as it happens, and digital presses can print a single personalised piece and hand it to the post within days. That makes Wunderman's principle practical for a small sender, usually through a mail automation service connected to a store platform or customer database. Features vary and change, so the rules below describe the logic you need whatever tool applies it.

### Signals worth considering

| Signal | Why it suggests readiness |
| --- | --- |
| Quote or basket saved but not completed | Stated need, price already seen |
| Subscription cancelled or payment lapsed | A decision point you can still influence |
| Service or renewal date approaching | Need recurs on a known date |
| Trial or sample finished | Experience fresh, next step open |

### The four-gate rule

A person receives the piece only if they pass all four.

```text
Gate 1  VALUE        Expected margin from this action is at least 10x the cost of the piece.
Gate 2  ADDRESS      They gave you this postal address themselves, and your privacy notice
                     and local law allow you to mail them. Opt-outs are honoured.
Gate 3  SUPPRESSION  Checked at the moment of printing: they have not bought, booked,
                     complained or unsubscribed since the signal fired.
Gate 4  CAP          No more than one triggered piece per person in 60 days, across all triggers.
```

The 10x and 60-day figures are starting points to adjust from your own results, not laws.

Gate 2 is also where the ethical line sits. Trigger only on actions the person knowingly took with you, and refer only to what they told you. "Your quote is saved" is service. A card that reveals you watched them browse feels like surveillance. Services that claim to match anonymous visitors to postal addresses raise legal questions that differ by country and are best avoided unless you have clear advice.

### Wait, then mail

Let the cheaper channel go first. Send the email reminder at once and release the mail piece only if a set number of days pass without the action. Mail then reaches the people email did not move.

### A holdout, permanently

People who trigger are the likeliest buyers on your file, so a triggered piece will always appear to work. Randomly withhold a fixed share of qualifiers, 10 to 20 percent, and compare:

```text
Incremental orders = (mailed order rate - holdout order rate) x pieces mailed
Trigger profit = incremental orders x average margin per order - total piece cost
```

Read it only when the holdout has produced enough orders to trust; with a small programme that can take months.

## How to Apply It

1. **List your signals** and count how many people fire each one in a month.
2. **Pick one** with high value per action and a postal address you already hold legitimately.
3. **Write the four gates** for it, with your own numbers.
4. **Set the wait** between the email reminder and the mail release.
5. **Design one piece** that restates what they did, removes one obstacle and gives one action.
6. **Switch on the random holdout** from the first day.
7. **Review monthly:** qualifiers, mailed, suppressed at print, and the incremental result once it can be read.

## Worked Example

*Hypothetical business; numbers are illustrative.* Sillwood Blinds sells made-to-measure blinds online. Many visitors enter window measurements, save a quote and never order. Customers who requested free fabric samples have already supplied a postal address and agreed to postal contact.

The owner sets the trigger:

- **Signal:** saved quote, no order after 4 days, two email reminders already sent.
- **Gate 1:** quote of $400 or more. Margin on that is $180 or more against a $1.40 oversized postcard.
- **Gate 2:** address from a sample request, postal opt-in present.
- **Gate 3:** order and unsubscribe check on the morning of printing.
- **Gate 4:** one piece per person per 60 days.
- **Holdout:** 20 percent of qualifiers, chosen at random.

The card shows the fabric they sampled, says "Your quote for 3 blinds is saved until the 28th", and offers a free call with a fitter to check the measurements, which is the worry that most often stalls orders.

After ten weeks the gap between groups is too noisy to read, so the programme runs on. After six months: 4,800 mailed with 528 orders in 30 days (11 percent); 1,200 held out with 96 orders (8 percent). The three-point gap exceeds the combined uncertainty of the two rates.

- Incremental orders: 3 percent of 4,800 = 144.
- At an average margin of $234 per order: $33,696, against $6,720 of cards.

Without the holdout, all 528 orders would have been credited to the card. Gate 3 also removed 310 people who had ordered between the signal and the print run.

## Common Mistakes

- **Triggering on every abandoned basket.** Low-value actions cannot carry a stamp. Apply the value gate.
- **Suppressing only when the signal fires.** People buy in the days between. Check again at print.
- **Stacking triggers.** One person can fire three signals in a month. Use a single cap across all of them.
- **Crediting the trigger with every order that follows it.** Keep the holdout and report the difference.
- **Over-personalising.** Mention the quote they saved, not the pages they viewed.

## Action Step

Choose one signal from your own business. Write its four gates on a single page with real numbers: the minimum value, the source of the address and consent, the suppression checks, and the cap. Add the wait period and the holdout percentage. That page is the brief for whoever sets it up.

## Quiz

### Q1. A trigger shows that 12 percent of people mailed went on to order. What do you need before calling it a success?
- [ ] The open rate of the email sent before the card
- [ ] The response rate of your last untargeted mailing
- [x] The order rate of a random group of qualifiers who were not mailed
- [ ] The number of pieces returned as undeliverable

**Why:** People who trigger are already likely buyers, so only an unmailed comparison group shows what the piece added.

### Q2. A visitor browses your site without logging in. A vendor offers to identify their home address and mail them. How does this fit the four gates?
- [ ] It passes, because the browsing shows intent
- [ ] It passes if the product value is high enough
- [ ] It passes as long as the card does not mention the visit
- [x] It fails Gate 2, because the person did not give you the address and the legal position varies by country

**Why:** The rule limits triggers to addresses and actions the person knowingly shared with you.

### Q3. A customer saves a $900 quote on Monday, orders on Wednesday, and receives a "you forgot your quote" card on Friday. Which gate was missing or misapplied?
- [ ] The value gate
- [x] The suppression check at the moment of printing
- [ ] The contact cap
- [ ] The holdout

**Why:** Suppression has to be rechecked when the piece is released, since people often complete the action after the signal fires.
