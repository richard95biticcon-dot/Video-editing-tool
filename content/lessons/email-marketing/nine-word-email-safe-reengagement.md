---
id: "email-marketing/nine-word-email-safe-reengagement"
title: "Wake Up a Quiet List Safely: The 9-Word Email, Sent in Batches"
track: "email-marketing"
module: 6
order: 4
level: "intermediate"
summary: "Adapt the one-question re-engagement email to your business, send it in small batches with stop rules, and handle every reply with a prepared script."
objectives:
  - "Write a one-question re-engagement email suited to a service, a product or a newsletter"
  - "Plan a batched send that starts with the most recently active and pauses on bounce or complaint triggers"
  - "Prepare reply scripts and a last-notice email so every dormant subscriber ends up re-engaged or removed"
builds_on:
  - "Dean Jackson — the 9-word email: a one-line question that revives unconverted leads"
tags: ["re-engagement", "nine-word-email", "deliverability", "dormant-subscribers", "reply-emails"]
updated: "2026-12"
---

## The Core Idea

The shortest email you will ever send can restart more conversations than a polished campaign, because it asks one easy question and looks like a note from a person. The risk is in the sending, not the wording. A list that has been silent for a year contains dead addresses and people who have forgotten you, and mailing all of them in one go can undo the reputation the rest of your program depends on.

## The Baseline

Dean Jackson, a marketer known for his work with estate agents and as co-host of the I Love Marketing podcast, popularised what he calls the 9-word email. It is sent to people who enquired once and never bought. The whole message is a single question asking if they are still looking for the thing they originally asked about, and in the versions most often shared the subject line is just their first name. There is no greeting paragraph, no offer, no design and no link.

It works for three reasons. It reads like personal mail. It can be answered in a word. And it starts a conversation instead of making a pitch, so the people with live interest identify themselves and the sale happens in the replies.

## The Upgrade

The original was designed for a list of leads and a salesperson ready to answer. Used on a large dormant email list, it breaks in four places.

### 1. The question does not fit every business

The original asks about an open enquiry. Products and newsletters need a question that is just as easy to answer.

| Situation | Question pattern |
| --- | --- |
| Service enquiry | Are you still looking for [the thing they asked about]? |
| Product, lapsed buyer | Are you still [doing the activity the product serves]? |
| Product, never bought | Are you still trying to [solve the problem]? |
| Newsletter | Do you still want [the specific thing the newsletter delivers]? |

Keep it to one line, answerable with yes or no, about their situation and not about your company.

### 2. Sending to everyone at once is dangerous

Old addresses bounce, and some abandoned ones have been turned into spam traps. People who do not remember signing up press the spam button. A sudden burst of both is what filters are built to catch. So:

- **Order by recency.** Sort the dormant segment by last real action and begin with the most recent.
- **Send small daily batches** alongside your normal mail, so the dormant addresses are a minority of the day's volume. A workable starting point is a batch no larger than a tenth of what you normally send in a day.
- **Set stop rules before you start.**

```text
After each batch, wait 24 hours, then check:
  Hard bounces or complaints above your amber trigger
     -> pause; do not send the next batch until you know why.
  Above red -> stop the campaign; the remaining, older
     addresses are suppressed without being mailed.
  Both normal -> send the next batch.
```

- **Draw a line on age.** Addresses unmailed for years are the riskiest and least likely to answer. Pick a cutoff, and beyond it either run the addresses through a verification service first or suppress them unsent.

### 3. Replies arrive and nobody is ready

An unanswered reply is worse than no campaign. Write the scripts first.

| Reply | Response |
| --- | --- |
| Yes | Thank them, ask one narrowing question, then recommend one next step |
| Not now | Ask when it would be useful and offer the low-frequency option |
| No | Thank them, confirm removal, remove the same day |
| Annoyed | Apologise briefly, remove, do not argue |

### 4. Silence is left unresolved

Seven days after the question, non-responders get one **last notice**: a plain statement that you will stop emailing them on a named date unless they click a single link to stay. Then keep the promise.

```text
Subject: Should I keep writing to you?

I have not heard from you in a while, so I will stop emailing
you on [date]. If you would like to stay, click here: [link].
If not, you do not need to do anything.

[Your name]
```

Two limits apply. Send only to people who opted in to hear from you, and keep the unsubscribe link and sender details that marketing emails must legally carry; the rules differ by country. And send from an address a person reads, since the email implies someone is listening.

## How to Apply It

1. **Define the dormant segment** using your sunset policy, and sort it by last real action.
2. **Choose the question pattern** and write your one-line version. Read it aloud; if it sounds like marketing, shorten it.
3. **Write the four reply scripts** and the last-notice email.
4. **Set batch size and stop rules**, using the triggers from your weekly dashboard. If you have none yet, the lesson "Why Emails Land in Spam: Read Sender Reputation With a Four-Signal Weekly Dashboard" sets amber at 1.5 times and red at 2 times your own median rate.
5. **Send batch one** on a day when you can answer replies within a few hours.
6. **Check at 24 hours**, apply the stop rules, continue.
7. **Send the last notice** on day seven of each batch, and suppress on the stated date.

## Worked Example

*Hypothetical business; numbers are illustrative.* Trellis Paper sells dated paper planners and refills. It has 6,400 subscribers with no click or purchase in more than ten months. The normal weekday send goes to about 9,000 active readers.

The owner, Marguerite, picks the lapsed-buyer pattern. Subject: the first name. Body: "Are you still planning your week on paper?" followed by her name and the required footer.

She sets the age cutoff at three years, which removes 1,100 addresses unsent, and sorts the remaining 5,300. Batches are 800 a day. Batches one to four run clean and bring 212 replies. Many say yes and ask about the new undated format, which the first script anticipated; 61 orders follow from those conversations. Batch five, reaching people silent for over two years, produces hard bounces above her red trigger. The stop rule applies: she ends the campaign, sees that the bounces cluster in addresses from an old checkout form, and suppresses the last 1,300 unsent.

The last notice goes to non-responders in batches one to five. Another 380 click to stay. Everyone else is suppressed on the stated date.

## Common Mistakes

- **Asking about yourself.** "Do you still want our emails?" is weaker than a question about their situation. Ask about what they are trying to do.
- **Sending from a no-reply address.** The whole method depends on replies. Use a monitored inbox.
- **Mailing the oldest addresses first or all together.** Start recent, batch, and obey the stop rules.
- **Skipping the removal.** If silence has no consequence, the list is exactly as heavy as before. Honour the date in the last notice.

## Action Step

Write three things on one page: your one-line question using the pattern that fits your business, the four reply scripts in your own voice, and the last-notice email with a blank for the removal date. Then note the size of your normal daily send and calculate a tenth of it; that is your first batch size.

## Quiz

### Q1. You have 12,000 dormant subscribers and usually mail 5,000 active ones a day. Which plan fits the lesson?
- [ ] Send to all 12,000 on one quiet day, so the replies arrive together and can be answered in a single sitting by the team
- [x] Send about 500 a day, most recently active first, checking bounces and complaints after each batch
- [ ] Send to the oldest addresses first to clear them out
- [ ] Send 6,000 on each of two days

**Why:** Small batches ordered by recency keep risky addresses a minority of daily volume and let the stop rules catch trouble early.

### Q2. A newsletter about home energy savings wants to re-engage quiet readers. Which question is best?
- [ ] Have you seen our redesigned website yet?
- [ ] Would you like 20 percent off our premium tier?
- [ ] We noticed you have stopped reading our emails. Could you tell us why?
- [x] Do you still want a weekly idea for cutting your energy bill?

**Why:** It is one line, answerable with yes or no, and about what the reader wants, not about the publisher.

### Q3. Batch three returns hard bounces above your amber trigger but below red. What should you do?
- [x] Pause, find which addresses caused it, and resume only if the cause is contained
- [ ] Continue with the next batch, since one amber reading is not red and the campaign is already nearly halfway done
- [ ] Double the next batch to finish faster
- [ ] Switch to a designed template to look more legitimate

**Why:** The stop rule exists so that a problem found in a few hundred addresses is not repeated across thousands.
