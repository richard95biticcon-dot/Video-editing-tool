---
id: "offline-direct-mail/key-every-piece-tracking-mechanisms"
title: "Key Every Piece: Choose the Tracking Mechanism That Fits the Medium"
track: "offline-direct-mail"
module: 1
order: 5
level: "beginner"
summary: "Give every offline placement two traceable response paths chosen for its medium, name them with one convention, and record results in a single log."
objectives:
  - "Select tracking mechanisms that suit how people actually respond to each offline medium"
  - "Apply the two-mechanisms-per-piece rule and a consistent naming convention for keys"
  - "Set up a one-sheet response log that compares placements on cost per response"
builds_on:
  - "Claude Hopkins — Scientific Advertising: keyed coupons and traced returns"
tags: ["offline-tracking", "keyed-response", "qr-codes", "call-tracking", "attribution"]
updated: "2026-12"
---

## The Core Idea

A key is any mark that lets you tell which placement produced a response. Without one, your postcard, your magazine ad and your poster pour into the same pool of calls and visits, and you renew all three on instinct. Keying is not a technology problem. It is a habit: nothing runs until it has a traceable way to answer.

## The Baseline

In *Scientific Advertising*, Claude Hopkins argued that advertising should be judged like salesmanship, by what it sells, and that this was possible because returns could be traced. The device of his day was the keyed coupon: each advertisement carried a reply coupon with a small variation, such as a different department number in the address, so that every coupon arriving in the post identified the ad it was cut from. Advertisers could then compare headlines, publications and offers by counted replies and cost per reply, and stop guessing.

The principle has not aged. The coupon has.

## The Upgrade

Almost nobody cuts out a coupon now. Someone who sees your poster may search your name that evening, phone the next week or simply walk in. Each of those routes drops the key unless you built one into it. Three additions bring Hopkins's method up to date.

### 1. Pick the mechanism by medium

| Mechanism | How it works | Suits | Weak spot |
| --- | --- | --- | --- |
| **Offer code** | A word quoted or entered to claim the offer | Mail, print, radio, inserts | Forgotten unless it unlocks something |
| **Dedicated short address** | A web address used on one placement only | Mail, print, signs, radio if easy to say | Many people search your name instead |
| **QR code** | A scannable square that opens a unique address | Mail, print, posters where people stand still | Useless at speed or at a distance |
| **Tracked phone number** | A number that forwards to your line and counts its calls | Any medium, strongest for services booked by phone | Costs a little per number; people save the wrong one |
| **Ask at point of sale** | Staff ask and record | Shops, clinics, phone bookings | Memory is unreliable; staff skip it when busy |

When you ask, ask something a customer can answer. "How did you hear about us?" gets "online" or "a friend". "Did you bring the card, or have a code from the radio?" gets a fact.

### 2. Two mechanisms per piece

Every single mechanism undercounts, because some responders will take a route it does not cover. So each placement carries **two that catch different behaviour**: one for people who go online and one for people who call or come in. A postcard with a QR code and a short address has two mechanisms for the same behaviour. A postcard with a QR code and a code to quote at the counter covers both.

Even two will miss people. Treat the count as a floor, and compare placements with each other using the same pair where you can. The lesson Matchback and Holdouts: Measure the Buyers Who Never Used Your Code covers what the keys miss.

### 3. One naming convention

Keys become useless when they are invented ad hoc. Use two layers.

```text
Internal key:   MEDIUM-PLACEMENT-YYMM-VERSION
                PC-NORTHSIDE-2703-A    postcard, Northside list, March 2027, version A
                MAG-COUNTYLIFE-2704-A  magazine, County Life, April 2027
                RAD-BREAKFAST-2704-B   radio, breakfast slot, script B

Public code:    one short, sayable word the customer uses, mapped to one internal key
                MAPLE -> PC-NORTHSIDE-2703-A
```

Public codes should be real words, spelled one way, with no discount figure in them unless every code carries the same figure. Never reuse a public code for a different placement.

## How to Apply It

1. **List every offline placement planned for the next quarter**, one line each.
2. **Assign each an internal key** using the convention.
3. **Choose two mechanisms per placement from the table**, one for online responders and one for phone or in-person.
4. **Create the assets before the artwork is approved**: the short address and its page, the QR code pointing to it, the public code, the phone number.
5. **Test each one as a customer would.** Scan the printed proof, type the address, ring the number, quote the code to a colleague at the till.
6. **Open one log** with these columns and update it weekly:

```text
Key | Medium | Date live | Cost | Mechanism 1 count | Mechanism 2 count |
Total responses | Sales | Cost per response | Cost per sale | Notes
```

7. **Brief everyone who answers the phone or serves customers** on the codes in play and where to record them.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Cookery School runs weekend classes. For spring it has three placements: 2,000 postcards to past attendees and neighbours, a quarter-page in a regional food magazine, and A3 posters in six delicatessens.

| Key | Mechanism 1 | Mechanism 2 |
| --- | --- | --- |
| PC-PAST-2703-A | QR code to a /spring page | Code MAPLE quoted by phone or at booking |
| MAG-FOODREGION-2704-A | Short address ending /table | Tracked phone number |
| POS-DELIS-2703-A | QR code to a /deli page | Code FENNEL, and the delis hand out a small card carrying it |

Posters get a QR code because people queueing at a counter stand still; the magazine gets a phone number because its readers skew toward booking by call.

After six weeks the log reads: postcard, cost $1,500, 31 scans leading to bookings plus 14 MAPLE bookings, 45 in total, $33 each. Magazine, cost $700, 6 page visits that booked plus 5 tracked calls that booked, 11 in total, $64 each. Posters, cost $180, 4 scans and 3 FENNEL bookings, 7 in total, $26 each.

Without the second mechanism the postcard would have shown 31, the magazine 6. The owner also notes 20 bookings with no key at all, and resists assigning them to a favourite.

## Common Mistakes

- **One code across every placement.** It proves offline works in general and nothing about which part. One key per placement.
- **Two mechanisms that catch the same people.** Pair an online route with a phone or in-person route.
- **A QR code where nobody can scan it.** Roadside signs and anything seen briefly need a sayable word or a memorable address instead.
- **Crediting unkeyed responses to the placement you like.** Log them as unattributed.
- **Launching before staff know the codes.** A code nobody records was never a key.

## Action Step

Write down your next three offline placements. Give each an internal key in the MEDIUM-PLACEMENT-YYMM-VERSION form, choose its two mechanisms from the table, and create the log with the columns above. The finished sheet, with three rows waiting for counts, is the output.

## Quiz

### Q1. A plumber plans a van-side sign and a letterbox flyer. Which pairing follows the lesson?
- [ ] A QR code on both, pointing to the homepage
- [ ] The same offer code on both, so results are easy to total
- [x] A tracked number and sayable address on the van; a QR code and quotable code on the flyer
- [ ] No keys on the van, since vehicle signs cannot be tracked

**Why:** Each placement needs its own keys, matched to how people meet it: nobody scans a moving van, while a flyer in the hand suits a QR code plus a phone-friendly code.

### Q2. Your magazine ad shows 4 visits to its dedicated address in a month, yet calls rose noticeably. What is the soundest conclusion?
- [ ] The ad failed and should be cancelled
- [x] The single mechanism probably undercounted, so add a second that captures phone responders
- [ ] The extra calls should all be credited to the ad
- [ ] Dedicated addresses do not work in print

**Why:** One mechanism only sees one route. You cannot credit the unkeyed calls to the ad, but you can fix the measurement before judging it.

### Q3. A colleague wants to reuse last autumn's public code for a different placement this spring because customers remember it. What is the problem?
- [x] The log can no longer separate the two placements
- [ ] Customers dislike seeing the same word twice
- [ ] Codes expire after a season
- [ ] Nothing, as long as both placements carry the same discount figure

**Why:** A public code maps to exactly one internal key. Reusing it merges two placements into one count and destroys the comparison keying exists to make.
