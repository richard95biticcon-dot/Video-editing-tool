---
id: "email-marketing/revenue-per-subscriber-list-value"
title: "What a Subscriber Is Worth: Calculate Revenue per Subscriber and Use It to Decide"
track: "email-marketing"
module: 1
order: 3
level: "beginner"
summary: "Work out what each subscriber earns you per month, split the figure by signup month and source, and use three decision rules to tell a content, offer or list-quality problem apart."
objectives:
  - "Calculate revenue per subscriber for a list over a fixed period"
  - "Split the figure by signup month and by source to see whether list value is rising or falling"
  - "Diagnose a falling number as a content, offer or list-quality problem and choose the matching response"
builds_on:
  - "Established direct-marketing practice: valuing a list by the revenue each name produces over a period rather than by its size"
tags: ["revenue-per-subscriber", "email-metrics", "list-value", "cohorts", "list-growth"]
updated: "2026-12"
---

## The Core Idea

A list of 20,000 can be worth less than a list of 2,000. Size tells you how many addresses you hold; revenue per subscriber tells you what holding them produces. Once you know that figure, and how it differs between older and newer subscribers and between sources, questions like "how much should I spend to get a subscriber?" and "is the list getting better or worse?" have answers.

## The Baseline

Long before email, mail-order businesses judged a mailing list by what each name on it produced, not by how many names it held. Two lists of equal size could differ enormously in the orders they generated, so lists were compared on return per name.

The email version is simple:

```
Revenue per subscriber (RPS) = revenue attributed to email in a period
                               ÷ average number of subscribers in that period
```

If email brought in $9,000 last month and you averaged 6,000 subscribers, RPS is $1.50 a month. For the average, add the subscriber counts on the first and last day of the period and halve the total. "Attributed" means credited to email by a rule you choose, your attribution method. Use the same method every time. Whether you count sales from email clicks or sales from anyone on the list matters less than counting the same way each month.

## The Upgrade

One blended number hides the two things you most need to know: whether newer subscribers are as valuable as older ones, and which sources bring people who buy. Add two splits and three decision rules.

**Split 1: by signup month.** Group subscribers by the month they joined, called a cohort. For each cohort, calculate revenue per subscriber over its first 90 days. Comparing the first 90 days of every cohort is fair, because older cohorts have had longer to buy.

**Split 2: by source.** Tag each subscriber with how they joined: checkout, a lead magnet, a giveaway, a partner mention. Calculate the same 90-day figure for each source.

**The worksheet:**

| Column | What to enter |
| --- | --- |
| A | Cohort or source name |
| B | Subscribers who joined |
| C | Revenue from those subscribers in their first 90 days |
| D | C ÷ B = 90-day RPS |
| E | Share who clicked any email between day 60 and day 90 |

**The decision rules.** When overall RPS falls, read the splits before changing anything.

| Pattern | Diagnosis | Response |
| --- | --- | --- |
| Older cohorts still spend as before; recent cohorts start much lower; column E is low for recent cohorts or one source | List quality | Fix or drop the weak source; do not mail more |
| RPS falls across every cohort and source at once, and clicks are falling too | Content | People have stopped engaging; work on what you send |
| RPS falls across every cohort, but clicks hold steady | Offer | People still read and click but do not buy; change what you sell, the price or how often you ask |

**Using the number to decide.** A source's 90-day RPS is a ceiling on what a subscriber from that source has shown it can return in that window. Paying more than that to acquire one means betting on later revenue you have not yet seen. RPS is also revenue, not profit, so the safe limit is lower still: multiply it by the share of each sale you keep after product and delivery costs. And if email's total monthly revenue is small, list care deserves an hour a week, not a new hire.

A caution: attribution is imperfect. Some buyers read an email and purchase later on another device. Treat RPS as a consistent yardstick, not an exact truth.

## How to Apply It

1. **Pick your attribution method** and write it down. For example: orders placed within five days of an email click.
2. **Calculate blended monthly RPS** for each of the last six months.
3. **Export subscribers with signup date and source.** If source is missing, start recording it today, using a hidden field or a tag on each signup form.
4. **Fill in the worksheet** for the last six cohorts old enough to have 90 days of history, then for each source.
5. **Match the pattern** to the decision table and name one diagnosis.
6. **Make one decision:** a spending limit per source, a source to pause, or a content or offer change to test.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Roasters sells coffee beans online. The list has grown from 8,000 to 14,000 in a year, yet monthly email revenue has barely moved from about $16,000. Blended RPS has dropped from $2.00 to roughly $1.15. Owner Dev assumes the emails have gone stale and plans a redesign.

First he fills in the worksheet by source for subscribers who joined in the first nine months of that year, the cohorts with 90 days of history.

| Source | Joined | 90-day revenue | 90-day RPS | Clicking at day 90 |
| --- | --- | --- | --- | --- |
| Checkout opt-in | 900 | $9,900 | $11.00 | 46% |
| Brew guide download | 1,400 | $4,900 | $3.50 | 31% |
| Espresso machine giveaway | 3,200 | $1,280 | $0.40 | 4% |

Then by cohort: subscribers from a year ago still spend at their usual rate. Only cohorts since the giveaway began start low.

This is the list-quality pattern, not content. The giveaway drew people who wanted a machine, not coffee. A redesign would have fixed nothing.

Dev's decisions: end the giveaway; move its non-clickers to a short check-in and stop mailing those who stay silent; and cap paid promotion of the brew guide at $1.40 per subscriber, which is its demonstrated $3.50 of 90-day revenue multiplied by the 40% of each sale he keeps after beans and postage. He also starts reporting RPS excluding the giveaway cohort so he can see the real trend.

## Common Mistakes

- **Celebrating list growth alone.** Track RPS beside subscriber count. Growth that lowers RPS may be adding cost, not value.
- **Comparing cohorts of different ages.** A two-year-old cohort has had two years to buy. Compare everyone's first 90 days.
- **Changing the attribution method midstream.** The trend becomes meaningless. Pick one method and keep it.
- **Not recording source.** Without it you cannot tell good growth from bad. Tag every form.
- **Reacting to a falling blended number with more sends.** If the cause is list quality, extra volume to uninterested people raises complaints. Diagnose first.

## Action Step

Take last month's email-attributed revenue and divide it by your average subscriber count for the month. Do the same for the month six months earlier. Write both numbers down with the attribution method you used, then check whether your signup forms record a source. If they do not, add a source tag to your busiest form today.

## Quiz

### Q1. Your blended RPS has fallen for four months. Cohorts from last year spend as they always did, but recent cohorts, mostly from a signup form shared with another company, barely click. What is the right diagnosis?
- [ ] Content, because the emails have become less interesting to everyone
- [ ] Offer, because the product is now priced too high for this list
- [x] List quality, because the drop sits in new names from one source
- [ ] Deliverability, because the list has grown too large to reach inboxes

**Why:** When older cohorts hold steady and the drop sits in recent cohorts from a specific source, the new names are the problem, not the emails or the offer.

### Q2. Subscribers from your quiz show a 90-day RPS of $6. An ad platform offers quiz signups at $9 each. What does the lesson suggest?
- [ ] Buy as many as you can, because a bigger list always pays back in the end
- [x] Treat $9 as above demonstrated return: negotiate, or wait for longer data
- [ ] Refuse outright, because subscribers you pay for never go on to buy
- [ ] Switch to a more generous attribution method until the $9 looks covered

**Why:** The 90-day RPS is what that source has shown it returns in that window, before costs. Paying more is a bet on later revenue you have not yet measured.

### Q3. RPS falls evenly across every cohort and source, while click rates stay the same as before. Where should you look?
- [x] The offer: what you sell, its price and how often you ask
- [ ] The signup sources, since a weak one must be diluting the whole list
- [ ] The content, since readers have plainly lost interest in the emails
- [ ] The sending time, since people are seeing the emails too late to buy

**Why:** Steady clicks mean people still engage with the emails. If they click but buy less across the board, the offer is the likely constraint.
