---
id: "referrals-wom/how-did-you-hear-about-us-baseline"
title: "Measure Word of Mouth from Day One with a 'How Did You Hear About Us?' Baseline"
track: "referrals-wom"
module: 1
order: 4
level: "beginner"
summary: "Add an open-text source question, tag the answers with six codes, and calculate a monthly word-of-mouth share you can track before you build any referral program."
objectives:
  - "Set up an open-text source question and a thank-you follow-up at signup or checkout"
  - "Tag free-text answers consistently using a six-code scheme"
  - "Calculate and report a monthly word-of-mouth share alongside its response rate"
builds_on:
  - "Alexis Madrigal — Dark Social (The Atlantic, 2012): sharing in private channels shows up in analytics as direct or unknown traffic"
tags: ["word-of-mouth", "attribution", "measurement", "dark-social", "customer-surveys"]
updated: "2026-12"
---

## The Core Idea

The recommendation that sent you a customer leaves almost no trace in your analytics. The only reliable witness is the customer, so ask them, in their own words, at the moment they buy. One question and a simple tagging habit give you a number most businesses never have: the share of new customers who came through other people.

## The Baseline

In a 2012 article for *The Atlantic*, Alexis Madrigal gave a name to a gap in web measurement. When someone copies a link into an email, a chat or a text message and a friend opens it, the visit usually arrives with no referrer information. Analytics tools file it under direct traffic, as though the visitor had typed the address. Madrigal called this **dark social** and argued that it was a large part of how things are really shared, not a rounding error.

The lesson for marketers: a tidy channel report overstates what can be tracked. Much of what looks like "direct" or "unknown" is people telling people.

## The Upgrade

Knowing the gap exists does not fill it. Tracking has also become patchier since 2012, with more privacy controls and more talk in closed apps, and a spoken recommendation never had a link to track in the first place. So measure from the other end: self-reported source.

### The question

Place one optional open-text field immediately after purchase or signup (the confirmation page works well, because the sale is already made, so the question cannot cost you one):

```text
How did you hear about us?
[ free text ]
```

Use open text, not a dropdown. A dropdown gives you your own guesses back; "word of mouth" as a menu option tells you nothing about who or where. Free text gives you names, communities and phrases you did not know to list.

### The six codes

Tag each answer with exactly one code. When an answer mentions two sources, code the one involving a person; without their nudge the purchase is least likely to have happened.

| Code | Use when the answer... | Example |
| --- | --- | --- |
| **P** Named person | Mentions a friend, relative or colleague you cannot match to a customer | "my sister" |
| **C** Existing customer | Names or describes someone you can match to your customer list | "Dan Okafor, he bought one last year" |
| **G** Community | Names a group, forum, club, chat or event | "the home barista subreddit" |
| **S** Search | Describes looking for the category | "googled refurbished machines" |
| **A** Advert | Mentions paid promotion or a sponsored post | "saw your ad" |
| **O** Other | Everything else, including blanks you cannot read | "can't remember" |

### The follow-up

When the answer points to a person, show a second optional field:

```text
Who should we thank?
[ name ]
```

This turns many P answers into C answers, tells you who your active recommenders are, and gives you a reason to send a note. Store only the name, use it only to say thanks, and check the privacy rules where you operate, since they differ by country.

### The number

```text
Word-of-mouth share = (P + C + G) / answers tagged this month
Response rate       = answers tagged / new customers this month
```

Always report the two together. A share based on a low response rate describes the people who answered, not your customers. It is also self-reported: people misremember, and some who say "search" searched because a friend mentioned you. Treat the figure as a consistent floor that you compare month to month, not a precise truth.

## How to Apply It

1. **Add the open-text question** to your confirmation page, onboarding form or intake call script. One field, optional.
2. **Add the conditional thank-you field** if your form tool allows it; if not, ask by reply email when an answer names a person.
3. **Tag last month's answers** once a month in a spreadsheet: date, raw answer, code, thanked name.
4. **Write down coding decisions** the first time an odd case appears (is a podcast mention G or O?) so the same answer gets the same code next month.
5. **Calculate share and response rate** and enter both on one line of a running log.
6. **Read the raw text, not just the codes.** List every community and every name that appears twice.
7. **Thank the named people** personally. Do not attach a reward yet; you are measuring the baseline, not changing it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Second Shot sells refurbished home espresso machines online. Its analytics dashboard says 46 percent of orders come from direct traffic, which the owner had read as "people already know us."

She adds the question to the order confirmation page. In the first full month there are 140 orders and 112 answers, a response rate of 80 percent. Tagged:

| Code | Answers |
| --- | --- |
| P Named person | 21 |
| C Existing customer | 14 |
| G Community | 12 |
| S Search | 34 |
| A Advert | 22 |
| O Other | 9 |
| **Total** | **112** |

Word-of-mouth share = (21 + 14 + 12) / 112 = 47 / 112 = **42 percent**.

The raw text is more useful than the total. Nine of the twelve community answers name the same home-barista forum, which she had never visited. Of the 14 existing-customer answers, three thank the same person, a café owner who bought two machines. And "direct" now has an explanation: a lot of it was a friend saying the shop's name.

She changes nothing yet. She writes 42 percent at 80 percent response in the log, sends three thank-you notes, and joins the forum to listen. Next month's figure will show whether this one was typical.

## Common Mistakes

- **Using a dropdown.** You only learn what you already suspected. Use open text and code it yourself.
- **Making the field required.** Forced answers tend to be junk answers, and an extra required field before payment can cost sales. Keep it optional and after the purchase.
- **Reporting the share without the response rate.** Show both, every time.
- **Recoding from month to month.** Keep a short written rulebook so the trend means something.
- **Using the answers to cut advertising immediately.** Self-reported source undercounts adverts people do not remember seeing. Use it to see word of mouth, not to settle the whole budget.

## Action Step

Open your checkout, signup or intake form now and add the single open-text question. Then create a spreadsheet with four columns (date, answer, code, thanked name) and type the six codes with their definitions across the top, ready for the first answer.

## Quiz

### Q1. A new customer writes: "My colleague Marta showed me hers, then I searched for you." Marta is on your customer list. Which code applies?
- [ ] S, because the last step before buying was a search, and the last step is the one to code
- [ ] P, because a person was named
- [x] C, because a matched existing customer prompted the purchase
- [ ] O, because two sources were mentioned

**Why:** When two sources appear, code the person, and a person you can match to your customer list is an existing customer.

### Q2. Month one shows a 55 percent word-of-mouth share from 11 answers out of 90 new customers. What is the right reading?
- [ ] Word of mouth is your main channel, so you can safely shift budget towards it
- [x] The response rate is too low to trust the share, so fix collection first
- [ ] Advertising is not working
- [ ] The coding scheme needs more categories

**Why:** Eleven of ninety is about 12 percent response; the share describes a small, possibly unusual group.

### Q3. Why does the lesson tell you not to attach a reward to the thank-you yet?
- [ ] Rewards are not permitted for referrals
- [ ] Customers dislike receiving gifts
- [ ] It would make the form too long
- [x] You want a clean baseline of what happens without a program before you change anything

**Why:** A baseline measured before any incentive lets you see later what a program really added.
