---
id: "local-business/overdue-customer-list-visit-cycle"
title: "Find Your Overdue Customers: Rank Past Buyers by Visit Cycle Before You Contact Anyone"
track: "local-business"
module: 8
order: 2
level: "advanced"
summary: "Work out each customer's normal gap between visits, flag anyone past one and a half times that gap, and sort them into call, personal-message and broadcast tiers you can measure."
objectives:
  - "Calculate a personal visit interval and an overdue ratio for each customer in your file"
  - "Sort overdue customers into three tiers by value and by how far past their cycle they are"
  - "Track reactivation rate per tier and move effort toward the tier that earns it"
builds_on:
  - "Established direct-marketing practice: recency, frequency and monetary value (RFM) segmentation of a customer file"
tags: ["local-business", "reactivation", "rfm", "segmentation", "retention"]
updated: "2026-12"
---

## The Core Idea

"Has not been in for 90 days" means nothing until you know how often that person used to come. A weekly regular who has been gone 90 days has almost certainly left; a twice-a-year customer at 90 days is right on schedule. Measure lateness against each customer's own rhythm and you get a short list of people who are overdue, ranked by how much it matters.

## The Baseline

RFM is a long-standing way for direct marketers to rank a customer file. Each customer is scored on three things: **recency** (how long since the last purchase), **frequency** (how many purchases in a period) and **monetary value** (how much they spent). The working assumption is that people who bought recently, often and for more money are the most likely to respond to the next offer, so mailings go to the top-scoring groups first.

It is a ranking method, not a law. It came out of catalog and mail-order selling, where the cost of each mailing made it worth knowing whom to skip.

## The Upgrade

RFM's recency score uses one clock for everyone. That suits a catalog. It misleads a local business, where visit rhythms range from weekly to yearly inside the same file. Three changes fix it.

**1. Give each customer a personal interval.** Take the dates of their recent visits and average the gaps:

```text
Personal interval = days between first and last visit in the window / (number of visits - 1)
```

You need at least three visits for the figure to mean much. For customers with only one or two, use the typical interval for the service they bought.

**2. Flag by ratio, not by days.**

```text
Overdue ratio = days since last visit / personal interval
Overdue when the ratio reaches 1.5
```

One and a half is a starting threshold: late enough that it is not ordinary drift, early enough that the habit may still be alive. Above roughly 3, treat the customer as lost rather than late; they need a different, lighter approach.

**3. Tier the overdue list by value and choose the contact to match.** Frequency and money still matter; they now decide how much effort each person deserves.

| Tier | Who | Contact |
| --- | --- | --- |
| A | Top fifth of overdue customers by 12-month spend, ratio 1.5 to 3 | Phone call from someone they know |
| B | Next two fifths, ratio 1.5 to 3 | Individually sent message with their name and a detail |
| C | Everyone else overdue, and anyone past ratio 3 | One broadcast, where consent allows |

Then measure each tier separately:

```text
Reactivation rate = customers who book or visit within 30 days / customers contacted
```

If Tier A calls bring back several times the share that Tier C broadcasts do, widen Tier A. If the two are close, the calls are not worth the hours and the tier can shrink.

## How to Apply It

1. **Export visits** from your booking or till system: customer, date and amount, going back 18 to 24 months.
2. **Compute the personal interval** for everyone with three or more visits. Assign a service default to the rest.
3. **Compute the overdue ratio** as of today and filter to 1.5 and above.
4. **Remove people who should not be contacted:** those who opted out, moved away, or left over a complaint that was never resolved (resolve it first).
5. **Sort by 12-month spend** and cut the tiers: top fifth, next two fifths, the rest.
6. **Check consent per channel.** A call or message is only for people who gave you that channel for that purpose; rules differ by country.
7. **Log every contact** with date, tier and outcome, and calculate the reactivation rate per tier after 30 days.
8. **Re-run monthly.** The overdue list is a moving queue, not a one-off campaign.

## Worked Example

*Hypothetical business; numbers are illustrative.* Corner Chair Barbers is a three-chair barbershop with 620 customers who have visited in the past two years. The owner used to send a "we miss you" email to anyone absent for 12 weeks.

Two customers show why that rule fails. Mr. Okafor had a cut every 5 weeks for a year, and it has been 9 weeks: a ratio of 1.8, overdue, yet the 12-week rule has not noticed him. Mr. Bell comes about every 20 weeks, once his hair has fully grown out, and it has been 14 weeks: a ratio of 0.7, on schedule, yet he has already received a "we miss you" email that made no sense to him.

Running the ratio across the file flags 96 customers at 1.5 or above. Eleven are removed (opted out or moved). Of the remaining 85, 71 sit between 1.5 and 3 and 14 are past 3. Sorted by 12-month spend:

- **Tier A, 14 customers:** the barber who usually cuts their hair phones them over three quiet afternoons.
- **Tier B, 28 customers:** a personally sent message naming their barber and usual cut.
- **Tier C, 43 customers** (29 lower-spend plus the 14 past ratio 3): one email to those who agreed to email.

After 30 days: Tier A, 8 of 14 rebooked (57%). Tier B, 9 of 28 (32%). Tier C, 4 of 43 (9%). The calls also turn up two customers who now have their hair cut at home for health reasons and one unhappy about a rushed cut, none of which an email would have revealed. The owner widens Tier A to the top quarter next month and adds "can no longer visit" as a reason to remove someone from every future list.

## Common Mistakes

- **One cutoff for everyone.** A fixed number of days is late for some and early for most. Use the ratio.
- **Trusting an interval built on two visits.** One gap is not a rhythm. Fall back to the service default until there are three.
- **Contacting the whole file at once.** You cannot tell which tier worked, and you may not have the slots. Work the tiers in order.
- **Calling people who left unhappy as if nothing happened.** Check notes and complaints first, and lead with the fix.
- **Counting replies as reactivations.** Only a booking or visit counts. A friendly reply with no appointment is a conversation, not a result.

## Action Step

Pick the 20 customers who spent the most with you in the past year. For each, write the dates of their last four visits, calculate the personal interval and today's overdue ratio, and circle anyone at 1.5 or above. Those circled names are your first Tier A call list.

## Quiz

### Q1. A customer visited every 4 weeks for a year and was last in 7 weeks ago. Another visits about every 26 weeks and was last in 20 weeks ago. Who is overdue under the 1.5 rule?
- [ ] Both of them
- [ ] Only the second, because 20 weeks is a longer absence
- [x] Only the first, whose ratio is 1.75 against the second's 0.77
- [ ] Neither, because both visited this year

**Why:** Lateness is measured against each person's own interval. Seven weeks on a four-week rhythm is well past 1.5; twenty weeks on a 26-week rhythm is on schedule.

### Q2. After a month, Tier A calls reactivated 50% and Tier C broadcasts 8%, and the calls used four staff hours. What should you do next cycle?
- [x] Move more of the higher-value overdue customers into the call tier
- [ ] Stop calling, because broadcasts cost less time
- [ ] Send the broadcast to Tier A as well, before calling
- [ ] Raise the overdue threshold to a ratio of 3 for everyone

**Why:** A gap that large shows the personal contact is earning its hours, so the rule is to widen the tier that works.

### Q3. A new customer has visited twice, eleven weeks apart, and was last in nine weeks ago. How should you treat them?
- [ ] Mark them overdue, because nine weeks is a long time
- [ ] Use eleven weeks as a reliable personal interval and flag them once they pass sixteen and a half weeks
- [ ] Leave them out of the file until they visit again
- [x] Apply the typical interval for the service they bought until a third visit gives a real pattern

**Why:** A single gap can be an accident. The service default is a safer reference until the customer's own rhythm is visible.
