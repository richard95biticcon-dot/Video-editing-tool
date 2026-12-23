---
id: "analytics-attribution/self-reported-attribution-survey"
title: "Ask Buyers Directly: Self-Reported Attribution for Channels Software Cannot See"
track: "analytics-attribution"
module: 4
order: 4
level: "intermediate"
summary: "Add one free-text question to your forms, code the answers into channels, and set them beside click-based attribution to find the sources your software misses or over-credits."
objectives:
  - "Write and place a how-did-you-hear-about-us question that produces usable answers"
  - "Code free-text answers into a consistent set of channel groups"
  - "Compare self-reported and click-based attribution per channel and interpret the gaps with the known biases in mind"
builds_on:
  - "Established practice: asking new customers how they heard about you"
  - "Alexis Madrigal — Dark Social (The Atlantic, 2012): much sharing happens in private channels that analytics records as direct traffic"
tags: ["self-reported-attribution", "dark-social", "surveys", "attribution", "word-of-mouth"]
updated: "2026-12"
---

## The Core Idea

Software records clicks. It cannot record a neighbor's recommendation, a podcast heard on a drive, or a link pasted into a group chat. The cheapest way to see those sources is to ask buyers and write down what they say. Their answers are biased in ways you can name, and click data is biased in the opposite direction. Read together, the two show you things neither shows alone.

## The Baseline

Asking "how did you hear about us?" is as old as shopkeeping. It became newly important once analytics started to feel complete. In a 2012 article for The Atlantic, Alexis Madrigal gave the gap a name, **dark social**: links shared through private channels such as email and messaging arrive with no referrer, so analytics files those visits as direct traffic. A meaningful share of what reports call "direct" is really a link someone passed along in private.

Most businesses that ask the question do it badly. They use a dropdown with six options, bury it in a long form, and never look at the results.

## The Upgrade

Four design choices make the answers worth reading.

### 1. Free text, not a dropdown

A dropdown can only return channels you already thought of, and people in a hurry often pick the first option. A text box returns "my sister-in-law used you" and "saw your sign on Alder Street." Use this wording:

```text
How did you first hear about us?
(Be specific: a person, a podcast, a search, a sign, anything.)
```

"First" steers people away from naming the last thing they saw. The hint in brackets shows them that detailed answers are welcome.

### 2. Placement at the moment of commitment

Put the question on the order confirmation page straight after purchase, or on high-intent forms such as a quote or consultation request. Motivation is highest there and the answer attaches to a real buyer or lead. Avoid newsletter sign-ups and pop-ups; they collect answers from people who may never buy.

### 3. A coding scheme

Free text must be grouped before it can be counted. Start with these codes and add your own:

| Code | Typical answers |
| --- | --- |
| Personal referral | "a friend", "my accountant", a named customer |
| Community | a named group, forum or chat |
| Audio and video | a podcast, a video channel, a named creator |
| Social feed | "Instagram", "saw an ad on my phone" |
| Search, unspecified | "Google", "looked online" |
| AI assistant | "asked a chatbot for recommendations" |
| Offline | sign, vehicle, event, print, mailer |
| Unusable | blank, "don't remember", nonsense |

Three rules. Code the first source named and add a flag when someone names more than one. Keep "Search, unspecified" as its own code: "Google" usually describes how someone got to you, not how they learned you exist. And store the raw text beside the code so you can recode later.

### 4. The side-by-side table

Join each answer to that lead's click-based source in your CRM or order export. Then build a table with one row per channel and two columns: self-reported share and click-attributed share.

| Pattern | Likely meaning |
| --- | --- |
| Self-reported far above click-based | The channel creates demand that software cannot track |
| Click-based far above self-reported | The channel captures demand created somewhere else |
| The two roughly agree | More confidence in that channel's number |

### Known biases

Treat the answers as a second lens, never as the truth.

- **Recency.** People name the latest touch they recall, even when asked for the first.
- **Faulty memory.** Buyers with a long consideration period often cannot say where it began.
- **Famous-name bias.** Large platforms get named for things they did not do.
- **Flattering answers.** "A friend told me" sounds better than "an ad followed me around."
- **Buyers only.** The survey says nothing about people a channel reached who never bought.

Wait until you have about 100 coded answers before comparing shares. That figure is a working rule, not a statistical law; any code with only a handful of answers is an anecdote.

## How to Apply It

1. Add the free-text question to your confirmation page or your highest-intent form.
2. Make sure each answer is stored on the order or lead record, next to the tracked source.
3. Once a month, code new answers with the scheme. The same person should code each time, or two people should agree the rules in writing.
4. At roughly 100 answers, build the side-by-side table.
5. Cross-tabulate the largest click-based channel against what those same people said.
6. For any channel with a large gap, design a test before moving budget.

## Worked Example

*Hypothetical business; numbers are illustrative.* Stillwater Kitchens remodels kitchens in one metro area. In a quarter, 120 people fill in its consultation form and 104 leave a usable answer.

| Self-reported (104 answers) | Count | Share |
| --- | --- | --- |
| Personal referral | 34 | 33% |
| Search, unspecified | 22 | 21% |
| Offline: yard sign or a job seen nearby | 14 | 13% |
| Community: local neighborhood group | 12 | 12% |
| Social feed | 10 | 10% |
| Offline: home show | 8 | 8% |
| Other | 4 | 4% |

Click-based attribution for the same 120 leads tells a different story: paid search 46 (30 of them on the company's own name), direct 30, organic search 28, paid social 10, referral sites 6.

Software gives paid search 38 percent of leads. Referrals, signs and the neighborhood group, which account for 58 percent of what people say, do not appear in the click report at all.

The cross-tab sharpens it. Of the 30 leads who clicked a brand search ad, 19 said they heard of Stillwater from a person or a yard sign. Those ads were the door people walked through, not the reason they came.

Stillwater does not cut brand search on this evidence alone. It schedules a pause test on brand terms, starts a referral thank-you programme, and begins ordering a yard sign for every job.

## Common Mistakes

- **Using a dropdown for convenience.** You save coding time and lose the answers you did not expect. Use free text.
- **Treating "Google" as a discovery channel.** Code it separately, and consider a follow-up asking what prompted the search.
- **Collecting answers nobody reads.** Put a monthly coding session in the calendar.
- **Replacing click data with survey data.** Each is biased; the comparison is the product.
- **Acting on a dozen responses.** Wait for volume before reading shares.

## Action Step

Add the question, worded as above, to your order confirmation page or main enquiry form today. Then create a sheet with four columns: date, raw answer, code, tracked source. Paste in the eight starter codes so the first batch can be coded the day it arrives.

## Quiz

### Q1. Podcast sponsorships get 2 percent of click-based credit and are named by 18 percent of buyers in your survey. What is the best reading?
- [ ] The survey is wrong, because clicks are objective
- [x] The podcast is probably creating demand that software cannot track, and deserves a proper test before any budget cut
- [ ] The podcast causes exactly 18 percent of sales
- [ ] Listeners are lying to seem interesting

**Why:** Audio produces few clicks, so software under-credits it. The survey flags the gap, but its own biases mean the share is a signal to test, not a precise measurement.

### Q2. Why keep "Google" or "looked online" as a separate code instead of adding it to paid or organic search?
- [ ] Because search engines never influence buyers
- [ ] Because it keeps the table shorter
- [ ] Because those answers should be deleted as unusable
- [x] Because it usually describes how the person reached you, not what made them aware of you

**Why:** Many people search for a business after hearing about it elsewhere. Folding those answers into search would credit the route instead of the origin.

### Q3. You have 23 coded answers and 6 mention a local radio spot. What should you do?
- [x] Keep collecting until you have enough answers to compare shares, and note radio as something to watch
- [ ] Triple the radio budget immediately
- [ ] Switch the question to a dropdown to speed up collection
- [ ] Remove the question, since the sample is too small to be useful

**Why:** Six answers is an anecdote. The pattern may be real, but shares from a sample this small swing widely, so the right move is more data before a budget decision.
