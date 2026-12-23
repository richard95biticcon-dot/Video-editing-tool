---
id: "retention-ltv/feedback-signals-silence-is-risk"
title: "Use Feedback as a Churn Signal: Close the Loop and Treat Silence as Risk"
track: "retention-ltv"
module: 5
order: 5
level: "intermediate"
summary: "Set up a feedback routine with a two-day follow-up rule, a near-exit question and a score-against-usage grid that catches quiet customers too."
objectives:
  - "Follow up every low score within two working days using a script that asks before it fixes"
  - "Add one question that surfaces customers who have already thought about leaving"
  - "Sort customers by stated score and actual usage, with non-responders treated as their own group"
builds_on:
  - "Fred Reichheld — The Ultimate Question: the Net Promoter question"
  - "Fred Reichheld and Rob Markey — The Ultimate Question 2.0: closing the loop with customers who give low scores"
tags: ["customer-feedback", "net-promoter", "closing-the-loop", "churn-signals", "non-response"]
updated: "2026-12"
---

## The Core Idea

A feedback survey has two outputs, and most businesses look at only one. The answers tell you who is unhappy
enough to say so. The gaps tell you who has stopped caring enough to reply. A routine that follows up fast on
the first group and checks the behavior of the second will catch far more at-risk customers than a score on a
dashboard.

## The Baseline

In *The Ultimate Question*, Fred Reichheld set out the case for asking customers a single question: how likely
are you to recommend us to a friend or colleague, on a scale from 0 to 10. Those answering 9 or 10 are
**promoters**, 7 or 8 are **passives**, and 0 to 6 are **detractors**. Subtract the percentage of detractors from
the percentage of promoters and you have the Net Promoter Score.

The number was never meant to stand alone. The revised edition, *The Ultimate Question 2.0*, written with Rob
Markey, puts the weight on **closing the loop**: someone contacts customers who gave low scores, learns what went
wrong and puts it right, and the organization learns from the pattern. A score that is collected and reported but
never acted on has done nothing for anyone.

## The Upgrade

Used as a churn signal, the practice has two blind spots.

**Blind spot one: a score describes a crowd better than a person.** An overall score can tell you whether
sentiment is rising or falling. It says much less about what one named customer will do next. Some people who
answer 9 cancel a month later because their circumstances changed or they answered politely. Some who answer 5
stay for years because they depend on you. Treat an individual score as a reason to look, not a forecast.

**Blind spot two: the people who do not answer.** A customer who ignores your survey has not told you they are
fine. Not replying can itself be a sign that they have disengaged. Nobody can tell you how strong that sign is
in your business except your own records, so check it instead of assuming either way.

Three additions close both gaps.

### 1. The two-day rule

Every score of 0 to 6 gets a personal reply from a named human within two working days. The reply asks before it
fixes:

```text
Hi [name], thank you for the honest score. I read every one of these myself.
You gave us a [score]. I would like to understand what is behind it. Would you
tell me the one thing that most let you down? Reply here, or call me on [number].
I will come back to you with what we can do about it by [day].
```

No discount, no defense, no survey link. Log what they say and what you did.

### 2. The near-exit question

Add one question after the score:

```text
In the last three months, was there a moment you thought about leaving us?
If yes, what was happening?
```

Any yes is followed up under the two-day rule, whatever score came with it. This catches the polite 8 who nearly
left in March.

### 3. The score-against-usage grid

Pair each response with what the customer actually did in the same period.

| | Usage steady or rising | Usage falling |
| --- | --- | --- |
| **Score 9-10** | Healthy. Ask for a referral or review. | Polite drifter. Find out what changed. |
| **Score 7-8** | Watch. Ask what would make it a 9. | At risk. Personal check-in. |
| **Score 0-6** | Unhappy but dependent. Fix the issue fast. | Likely leaving. Call within two days. |
| **No response** | Probably fine. One light personal touch. | Silent risk. Treat like a low score. |

The bottom-right cell is the one a score-only system never sees.

## How to Apply It

1. **Choose the moment.** Survey at a natural point such as 30 days after joining and every six months after
   that, not on a random blast.
2. **Send two questions only:** the 0 to 10 question and the near-exit question, each with a text box.
3. **Assign a loop owner** who checks responses daily and sends the two-day reply to every low score and every
   near-exit yes.
4. **Ten days after sending, pull usage** for every customer surveyed and place each in the grid.
5. **Work the right-hand column first,** starting with the silent-risk cell.
6. **Track three numbers:** the share of low scores answered within two working days, how many of those
   customers are still with you 90 days on, and the 90-day churn of non-responders against responders. The last
   one tells you how much silence means in your business.

## Worked Example

*Hypothetical business; numbers are illustrative.* Loomyard is a co-working space with 140 members paying around
$260 a month. Its twice-yearly survey returns a score of 46, which the owner reads as healthy, yet nine members
gave notice in the following two months.

She re-runs the survey with the near-exit question and matches every member to their door-access record. Of 140
members, 62 reply. Five give a low score, and all five get a personal reply within two days. Four more scored 7
or above but answered yes to the near-exit question. Three of those four mention the same thing: meeting rooms
that are always booked by the same two teams.

Then the silent group. Of 78 non-responders, 51 are coming in as often as before and get a short note from the
community manager. The other 27 have cut their visits by more than half over the previous eight weeks. She
checks the nine who gave notice last time: seven had not answered that survey, and all seven had falling visits.

The community manager messages each of the 27 personally, mentioning the survey only in passing and asking how
their work pattern has changed. Eleven say they now come in two days a week and feel they are overpaying. Loomyard
offers them its existing part-time plan at a lower fee, and introduces a booking cap on meeting rooms. Ninety days
later she compares how many of the 27 are still members with what the earlier pattern would have predicted.

## Common Mistakes

- **Reporting the score and stopping.** The average is the least useful output. Work the individual responses.
- **Replying to a low score with a voucher.** It answers a question they did not ask. Ask what went wrong first.
- **Assuming a high score means safe.** Check usage. A falling pattern outranks a kind answer.
- **Chasing non-responders to fill in the survey.** Look at their behavior, and contact the ones whose usage has
  dropped about that, not about the form.
- **Surveying more often to get more data.** Frequent surveys lower response and goodwill. Ask less and follow
  up better.

## Action Step

Draft your two-question survey and the two-day reply in your own voice. Then pull the list of customers who did
not answer your last survey or feedback request, and mark the ones whose usage or purchasing has fallen since.
Those marked names are your first calls.

## Quiz

### Q1. A long-standing customer scores you 9 but their usage has halved over two months. What should you do?
- [ ] Nothing; a 9 is a promoter
- [ ] Ask them for a referral while they are happy
- [x] Contact them personally to find out what has changed
- [ ] Send the survey again to confirm the score

**Why:** Stated happiness is checked against behavior. A high score with falling usage is the polite-drifter cell, and the behavior is the stronger signal.

### Q2. Forty percent of your customers answered the survey. Which group deserves attention first?
- [ ] Promoters, to collect testimonials
- [ ] Passives, because they are easiest to move
- [ ] All non-responders, with a reminder to complete the survey
- [x] Non-responders whose usage is falling, alongside low scorers

**Why:** Silence combined with declining use is a risk a score-only process never sees. Reminders about the form do not address it; a personal check-in about their situation does.

### Q3. A customer gives a 4 and writes that support took a week to answer. What is the best first response?
- [x] A personal reply within two working days asking what happened and saying when you will come back with an answer
- [ ] An automatic apology with a discount code
- [ ] A link to a longer survey about support
- [ ] An explanation of why support was busy that week

**Why:** Closing the loop starts with a human asking and listening, with a committed next step. Discounts and defenses skip the part where you learn what to fix.
