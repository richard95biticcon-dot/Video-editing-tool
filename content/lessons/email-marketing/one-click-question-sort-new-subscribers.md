---
id: "email-marketing/one-click-question-sort-new-subscribers"
title: "Ask One Question on Day One: Sort New Subscribers With a Single Click"
track: "email-marketing"
module: 2
order: 4
level: "beginner"
summary: "Add a one-click question to your welcome sequence that tags each subscriber into one of three buckets, each with its own next email and a default path."
objectives:
  - "Write a one-click question with no more than three answers drawn from real subscriber language"
  - "Set up a different next email for each bucket and a default path for people who never click"
  - "Check that each bucket is large enough to justify its own emails, and merge it if not"
builds_on:
  - "Established email practice: the welcome-email reply prompt asking new subscribers what they are struggling with"
  - "Ryan Levesque — Ask: sorting people into a small number of buckets based on their answers"
tags: ["segmentation", "welcome-sequence", "subscriber-tagging", "onboarding", "self-selection"]
updated: "2026-12"
---

## The Core Idea

New subscribers arrive for different reasons, and the cheapest moment to learn the reason is the first day. One question with clickable answers lets a person sort themselves in a second. It is only worth asking if the answer changes what they receive next.

## The Baseline

A common welcome-email practice is the reply prompt: ask what the person is struggling with right now and invite them to hit reply. It has real strengths. Replies give you subscribers' own words, they start conversations, and replies are widely regarded as a positive signal to mailbox providers, the services that run subscribers' inboxes.

Its limits show up quickly. Only a small share of people write back, because writing takes effort. The answers arrive as free text that someone must read and sort by hand. And in most setups the reply changes nothing about the emails that follow, so the person who answered gets the same sequence as everyone else.

## The Upgrade

Ryan Levesque's *Ask* supplies the missing piece. His approach uses open-ended answers to discover the few distinct situations in a market, then offers those as choices so each person lands in a bucket and receives messaging written for it. Put the two together: the reply prompt finds the buckets, and a one-click question fills them.

Most email platforms can add a tag (a label saved on the subscriber's record) or fill in a field when a specific link is clicked. Each answer is a link, and each link applies a tag.

### The email block

```text
One quick question so I send you the right things.

Which of these is closest to you right now?

→ [Answer A, in their words]
→ [Answer B, in their words]
→ [Answer C, in their words]

One click and you are done. None of them fit? Hit reply and tell me.
```

Each link should go to a short page that confirms the choice and offers one useful next step for that bucket.

### Five rules that make it usable

1. **Three buckets at most.** Every bucket is a set of emails you must write and maintain. Two is fine.
2. **A different next email for each.** If you cannot name what bucket A receives that bucket B does not, you do not have two buckets.
3. **A default path.** Many subscribers will never click. They get the general sequence, with the question repeated once, about three emails later, in different wording.
4. **A size check.** Before building, estimate each bucket:

```text
bucket size per month =
  new subscribers per month × share who click the question × share choosing this answer
```

Set a floor that suits your volume. A workable starting point: if a bucket would collect fewer than about 100 people in a quarter, merge it with its nearest neighbour, because you will not have enough readers to learn whether its emails work.

5. **Guard against false clicks.** Some corporate security filters open every link in an email automatically. Exclude anyone tagged with all the answers within moments of delivery, or let the confirmation page record the choice with a button.

Keep the reply invitation. The people who say none of the options fit are telling you what the next version of the question should offer.

## How to Apply It

1. **Gather raw answers.** Read 30 or more replies, survey answers or sales-call notes on why people signed up.
2. **Group them** into two or three situations that would need different advice. Name each in the subscriber's wording.
3. **Run the size check** using last quarter's signups, a cautious guess at click share, and each group's share of the raw answers. Merge any bucket that falls short.
4. **Write the next email for each bucket** before you add the question. This proves the split is real.
5. **Build it:** one link per answer, one tag per link, a confirmation page, and a rule that the tag selects the next email.
6. **Set the default path** and the single repeat of the question.
7. **Review monthly:** share who click, the split between answers, and clicks on each bucket's follow-up compared with the default path.

## Worked Example

*Hypothetical business; numbers are illustrative.* Aperture Lane teaches photography online to adult hobbyists and gains about 500 subscribers a month through a free camera-settings cheat sheet.

The founder reads 40 old replies to her welcome email and finds three recurring reasons: an upcoming trip, wanting better pictures of family, and hoping to earn from photography. The question goes into the second email of her sequence, sent later on the day of signup so the welcome itself stays focused on the cheat sheet:

- I have a trip coming up
- I want better photos of my family
- I want to earn money from my photos

Her cautious estimate is that 30 percent will click, or 150 people a month. In the first month the split is 78 for travel, 54 for family and 18 for earning. Earning would reach only 54 people in a quarter, below her floor of 100, so she does not write a sequence for it. The answer stays as an option, and those subscribers receive the general sequence plus one email about her portfolio review.

Travel clickers get an email with five shots to plan before leaving home and a link to the four-week travel course. Family clickers get an email on photographing children who will not sit still and a link to the portraits course. Everyone else stays on the default path and sees the question once more, reworded, in email five.

## Common Mistakes

- **Asking and then sending everyone the same thing.** Write the bucket emails first; if you will not, do not ask.
- **Seven answers.** Long lists slow people down and create buckets too small to serve. Cut to three and let reply handle the remainder.
- **Options written in your categories.** Product names and internal segments mean little to a new subscriber. Use the phrases from their own replies.
- **No plan for non-clickers.** Treating silence as a fourth bucket with nothing in it leaves most of the list without a sequence. Build the default path first.
- **Asking for personal details beyond what you need.** Collect only what changes the emails, and say why you are asking. Data-protection rules differ by country.

## Action Step

Pull up the last 20 replies, survey answers or enquiry messages from new subscribers. Sort them into two or three piles by situation, give each pile a label in the subscribers' wording, and write the subject line of the email each pile should get next. If two piles would get the same email, merge them.

## Quiz

### Q1. You draft a question with three answers, but two of them would lead to the same follow-up email. What should you do?
- [x] Merge those two answers into one bucket
- [ ] Keep all three, since more data is always useful
- [ ] Add a fourth answer to balance the list
- [ ] Remove the question from the sequence

**Why:** A bucket only exists if it changes what is sent; two answers with the same next email are one bucket with extra complexity.

### Q2. A list gains 200 subscribers a month, about a quarter click the question, and one answer attracts a tenth of clickers. What does the size check suggest for that answer?
- [ ] Write it a full five-email sequence right away, before the bucket grows
- [ ] Make it the default path, so that everyone receives those emails
- [ ] Double the number of answers so that the split between them is finer
- [x] Fold it into a neighbouring bucket or the general path for now

**Why:** 200 × 0.25 × 0.10 is five people a month, far too few to justify separate emails or to learn whether they work.

### Q3. Sixty percent of new subscribers never click any answer. What is the right way to treat them?
- [ ] Remove them from the list after a week, since they are not engaged
- [ ] Send the question in every email until each of them picks an answer
- [x] Send the general sequence and repeat the question once, reworded
- [ ] Assign them at random to one of the buckets so that nobody is left out

**Why:** Non-clickers are the largest group and need a complete default path; one reworded repeat catches the willing without nagging, and guessing a bucket would send people the wrong emails.
