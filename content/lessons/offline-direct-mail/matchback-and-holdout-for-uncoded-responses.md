---
id: "offline-direct-mail/matchback-and-holdout-for-uncoded-responses"
title: "Matchback and Holdouts: Measure the Buyers Who Never Used Your Code"
track: "offline-direct-mail"
module: 8
order: 2
level: "advanced"
summary: "Match every order back to your mail file, subtract what a held-back group bought anyway, and report the mailing's incremental sales per thousand."
objectives:
  - "Run a matchback that credits orders from every channel to the names that were mailed"
  - "Set up a random holdout group and a matching window before the mailing goes out"
  - "Report incremental sales per thousand mailed and use it to decide who to keep mailing"
builds_on:
  - "Established catalog practice: matchback analysis of orders against the mail file"
  - "Established experimental practice: the randomly assigned control group"
tags: ["matchback", "holdout", "attribution", "incrementality", "direct-mail"]
updated: "2026-12"
---

## The Core Idea

Your code undercounts the mailing and your matchback overcounts it. The honest figure sits between them, and only one method finds it: leave a random slice of the list unmailed and compare. What the mailed group bought beyond what the unmailed group bought is what the mailing caused.

## The Baseline

Catalog companies faced this problem as soon as customers could order by phone or online without quoting anything. A catalog arrives, the customer browses it on the sofa, then types the company name into a search engine a week later. The coded count misses that sale completely.

Their answer was **matchback**. After the campaign, take every order from every channel over a set period and match the buyer's name and address against the file that was mailed. An order from a mailed household counts for the mailing, whether or not a code was used. Matchback is still the standard way to see the response the key never recorded, and it normally finds more orders than the codes do.

## The Upgrade

Matchback has a flaw built into it. It credits the mailing with every mailed household that bought, including the ones who would have bought with no mail at all. The flaw is worst exactly where your list is best: loyal recent customers match at a high rate because they buy often, not because of the catalog. Trust matchback alone and you will keep increasing mail to the people who need it least.

The correction is a **holdout**: a randomly chosen group from the same list that receives nothing. Add four rules.

### Rule 1: The holdout must be random

Assign a random number to every record and take the holdout from the sorted file. Never hold out a region, the end of the alphabet or the names you "would not have mailed anyway". Any pattern in who is held out becomes a false result.

### Rule 2: Size the holdout by the orders it will produce

A holdout is read in orders, like any test cell. Aim for at least 100 expected orders in the holdout during the window:

```text
Holdout size = 100 / expected order rate with no mail
Uncertainty of a group's order rate = about 2 x square root of (orders) / group size
```

If the gap between the mailed rate and the holdout rate is smaller than the two uncertainties combined, you do not have an answer yet.

### Rule 3: Fix the matching window before you mail

Choose the window from the offer deadline and your normal buying cycle, write it down, and apply the same start and end dates to both groups. Deciding the window after seeing the orders lets you pick whichever length flatters the result.

### Rule 4: Report three numbers, decide on the third

| Measure | What it tells you |
| --- | --- |
| Coded orders per thousand mailed | The floor: what the key caught |
| Matched orders per thousand mailed | The ceiling: everything mailed households bought |
| **Incremental orders per thousand mailed** | Matched rate minus holdout rate: what the mail caused |

```text
Incremental orders per 1,000 = (mailed order rate - holdout order rate) x 1,000
Incremental profit per 1,000 = incremental orders x average order x gross margin - cost per 1,000 mailed
```

Split the calculation by segment when the groups are large enough. Incremental response often differs far more between segments than matched response does.

## How to Apply It

1. **Pull the mail file** and add a random number to each record.
2. **Set aside the holdout** at the size Rule 2 gives you, and suppress it from the mailing.
3. **Write down the window** and the segments you will report.
4. **Mail.** Keep the holdout out of any other mail for the window; leave your email and other marketing identical for both groups.
5. **After the window, match all orders** from web, phone and store to both groups by name and address.
6. **Calculate the three numbers** and the uncertainty check.
7. **Act on incremental profit per thousand:** mail more where it is clearly positive, less where it is not.

## Worked Example

*Hypothetical business; numbers are illustrative.* Calder & Roe sells cookware online and mails an autumn catalog to 48,000 past customers. The owner holds out 8,000 at random, mails 40,000 and sets a 45-day window. Cost is $650 per thousand, average order $95, gross margin 50 percent.

| Group | Size | Orders in window | Rate |
| --- | --- | --- | --- |
| Mailed, used catalog code | 40,000 | 380 | 0.95% |
| Mailed, all matched orders | 40,000 | 1,400 | 3.5% |
| Holdout, not mailed | 8,000 | 176 | 2.2% |

Uncertainty: holdout about 0.33 points, mailed about 0.19. The gap of 1.3 points is well clear of both.

- Coded: 9.5 orders per thousand. Matched: 35. **Incremental: 13.**
- Incremental profit per thousand: 13 x $95 x 0.5 = $618, against a $650 cost. The catalog roughly breaks even on first orders. The code said it lost badly and the matchback said it was a triumph. Both were wrong.

Splitting by segment changes the plan. Customers who bought in the last six months matched at 6 percent, but their holdout bought at 5.2 percent, so the mail added little. Customers 13 to 24 months lapsed matched at only 2.1 percent, but their holdout bought at 0.6 percent. Next season the owner mails recent buyers a cheaper postcard and keeps the full catalog for the lapsed group, with a holdout in each.

## Common Mistakes

- **Reporting matched sales as the mailing's sales.** Always subtract the holdout rate first.
- **A holdout of a few hundred names.** Forty orders cannot settle anything. Size it by orders, or combine several mailings before you read it.
- **Letting the sales team "rescue" the holdout** with a late mailing or a call. Protect it for the full window.
- **Dropping the holdout after one good result.** Incremental response drifts as the list and the market change. Keep a smaller holdout running.
- **Careless matching.** Standardise addresses in both files first, and handle customer data within the privacy rules of your country.

## Action Step

Open the file for your next mailing. Estimate the order rate these names would show with no mail, using a comparable unmailed period. Divide 100 by that rate to get the holdout size, add the random-number column, mark the holdout records and write the matching window dates at the top of the sheet.

## Quiz

### Q1. A mailing to 20,000 customers shows 600 matched orders. A random holdout of 5,000 shows 140 orders in the same window. What did the mailing add?
- [ ] 30 orders per thousand mailed
- [x] 2 orders per thousand mailed
- [ ] 28 orders per thousand mailed
- [ ] Nothing can be said without the coded count

**Why:** The mailed rate is 3.0 percent and the holdout rate is 2.8 percent, so the incremental effect is 0.2 points, or 2 orders per thousand. A gap that small is also inside the holdout's uncertainty, so it is not yet proof the mail added anything.

### Q2. Your best customers show the highest matched response of any segment. What should you check before mailing them more often?
- [ ] Whether they used the code more than other segments
- [ ] Whether their average order is above the file average
- [ ] Whether the window was long enough to catch late orders
- [x] How much their holdout group bought without any mail

**Why:** Frequent buyers match at a high rate regardless of the mailing, so only the holdout shows whether the mail changed their behaviour.

### Q3. A colleague proposes holding out the 3,000 customers in the most remote postcodes because postage there is slowest. What is the problem?
- [x] The holdout would differ from the mailed group in ways other than the mail, so the comparison would be biased
- [ ] 3,000 names is always too many to hold out
- [ ] Holdouts are only valid for catalogs, not other mail
- [ ] Remote customers never respond to mail

**Why:** A holdout only isolates the effect of the mailing when it is chosen at random from the same list as the mailed group.
