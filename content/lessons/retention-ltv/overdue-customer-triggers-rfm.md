---
id: "retention-ltv/overdue-customer-triggers-rfm"
title: "Catch Customers Before They Lapse: Personal Overdue Triggers Built on RFM"
track: "retention-ltv"
module: 7
order: 2
level: "intermediate"
summary: "Replace one lapsed date for everyone with an overdue ratio per customer, and use a five-segment table to decide who gets a nudge, a call or nothing."
objectives:
  - "Score customers on recency, frequency and spend from a simple order export"
  - "Calculate an overdue ratio that compares each customer with their own buying rhythm"
  - "Apply a five-segment action table and a rule that keeps discounts away from customers who are on schedule"
builds_on:
  - "Established direct-marketing practice: RFM segmentation by recency, frequency and monetary value"
tags: ["rfm", "segmentation", "lapsed-customers", "repeat-purchase", "discounting"]
updated: "2026-12"
---

## The Core Idea

"Late" means something different for every customer. Someone who buys every three weeks and has been silent for two months is nearly gone; someone who buys every three months and has been silent for two months is right on time. Measure each customer against their own rhythm and you reach the first one while there is still a habit to save, and you stop pestering or discounting the second.

## The Baseline

RFM is one of the oldest tools in direct marketing, developed by catalog and mail-order marketers long before email. It ranks customers on three facts from their purchase history:

- **Recency:** how long since they last bought.
- **Frequency:** how many times they have bought in a set period.
- **Monetary value:** how much they have spent in that period.

A common method gives each customer a score from 1 to 5 on each dimension and groups them by the combination. The logic is that past behavior predicts future behavior: people who bought recently, often and in quantity are the most likely to respond to the next offer, and recency is generally treated as the strongest of the three signals.

The weakness sits in the recency score. It is the same yardstick for everybody. A typical rule such as "no purchase in 90 days means lapsed" flags slow-but-steady customers who are fine and misses fast customers who went quiet weeks ago.

## The Upgrade

Keep frequency and spend as they are. Replace fixed recency with a personal measure.

### The overdue ratio

```text
overdue ratio = days since last purchase / that customer's usual gap
```

The **usual gap** is the median number of days between that customer's purchases. You need at least three purchases (two gaps) to trust it. For customers with fewer, borrow the median gap for all customers who bought the same category.

A ratio of 1.0 means they are due today. A ratio of 2.0 means they have waited twice as long as normal.

### The five-segment action table

The thresholds below are starting points. Tighten or loosen them after you see how many customers at each ratio do come back unprompted.

| Segment | Definition | Action |
| --- | --- | --- |
| First-timers | One purchase, no rhythm yet | Run the sequence from *Win the Second Purchase: Find Your Repeat Window and Build the Sequence for It* |
| On rhythm | Ratio under 1.2 | No offer. Good service and useful information only |
| Slipping | Ratio 1.2 to 2.0 | A plain reminder with a one-step way to buy or book. No discount |
| Overdue, high value | Ratio above 2.0, top third by 12-month spend | A personal message or call from a named person asking what changed |
| Overdue, others | Ratio above 2.0, remaining customers | Two automated check-ins, then move them to your win-back list |

### The discount rule

**No incentive goes to anyone with a ratio under 2.0, and none goes out before a no-incentive reminder has gone unanswered.** A customer who is on schedule was going to buy at full price. Discounting them does not create a sale; it lowers the price of one you already had and teaches them to wait for the next coupon.

### The check that it works

Each month, record what share of customers who entered "slipping" bought again before reaching 2.0. If that share rises after you add the reminder, the trigger is earning its keep. If it does not move, change the message before you change the threshold.

## How to Apply It

1. **Export orders** with customer ID, date and amount for the past 12 to 24 months.
2. **Compute three columns per customer:** number of purchases, total spend in the last 12 months, and days since the last purchase.
3. **Compute the usual gap:** the median of the gaps between that customer's purchases, or the category median for anyone with fewer than three.
4. **Divide** days since last purchase by the usual gap to get the overdue ratio.
5. **Mark the top third by spend** as high value.
6. **Assign each customer to one of the five segments** and count them. The count tells you how much personal outreach you can afford.
7. **Write one message per segment** and set the ratio to recalculate weekly, so customers move between segments without anyone remembering to check.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wagtail Dog Grooming has 400 dogs on its books. Its only retention tactic is an automatic "We miss you, 15% off" text to any owner who has not booked in 60 days.

Two dogs show the problem. Both were last in 58 days ago.

| Dog | Past gaps between visits (days) | Usual gap | Overdue ratio | Segment |
| --- | --- | --- | --- | --- |
| Biscuit, a poodle | 35, 33, 37 | 35 | 58 / 35 = 1.66 | Slipping |
| Moose, a labrador | 90, 84, 96 | 90 | 58 / 90 = 0.64 | On rhythm |

In two days both owners will get the same discount. Biscuit's owner should have heard from the salon about two weeks ago, when the ratio passed 1.2. Moose's owner is a month away from booking anyway, and will now do so at 15% off.

The owner runs the ratio across all customers. Last month the 60-day text went to 140 owners, and 85 of them had a ratio under 1.2. Most of the discount budget was going to people who were on schedule.

The new setup:

- **Slipping (ratio 1.2 to 2.0):** "Biscuit is usually in every five weeks or so and it has been a bit longer. Want Saturday morning or Tuesday after four?" with a reply-to-book option. No discount.
- **Overdue, high value:** the head groomer phones. The script is a single question: has anything changed with the dog or with how the last visit went?
- **Overdue, others:** two texts a week apart, the second offering a free nail trim with a full groom, then a move to the win-back list.
- **On rhythm:** nothing except the usual appointment reminders.

The salon tracks one number monthly: the share of slipping dogs that book before reaching 2.0.

## Common Mistakes

- **One lapsed date for all.** It is late for fast buyers and wrong for slow ones. Use the ratio.
- **Trusting a rhythm built on two purchases.** One gap is an anecdote. Use the category median until a customer has three purchases.
- **Discounting the on-rhythm segment.** Give those customers recognition, early access or a thank-you instead, which cost you no margin on a sale you would have made.
- **Ignoring seasonality.** A ski shop customer is not overdue in July. For seasonal products, count gaps in seasons, not calendar days.
- **Automating the high-value outreach.** A person who spends in your top third and goes quiet has usually had something change. Ask, and record the answer.

## Action Step

Pick ten customers who have each bought at least three times. For each, write down the gaps between purchases, take the middle value, and divide the days since their last purchase by it. Sort the ten by ratio, and send a short personal note today to anyone above 1.2.

## Quiz

### Q1. A customer usually buys every 20 days and last bought 50 days ago. Your system defines lapsed as 90 days of silence. How should you read this customer?
- [ ] Active, because 50 days is well inside the 90-day limit
- [ ] A first-timer, because the system has not flagged them
- [ ] On rhythm, because they buy more often than average
- [x] Overdue, at two and a half times their usual gap

**Why:** The ratio is 50 divided by 20, or 2.5. Measured against their own rhythm this customer is far overdue even though a fixed 90-day rule sees nothing wrong.

### Q2. A customer with a 60-day usual gap last bought 45 days ago. Marketing wants to include them in a 20% reactivation offer. What is the right call?
- [ ] Include them, since more recipients means more revenue
- [x] Exclude them, because they are on schedule and the discount would cut the price of a purchase that was coming anyway
- [ ] Include them, but with a smaller discount
- [ ] Exclude them permanently from all future messages

**Why:** Their ratio is 0.75. An incentive here changes nothing about whether they buy and only reduces margin, which is what the discount rule exists to prevent.

### Q3. A new customer has made exactly two purchases, 14 days apart. What usual gap should you use for them?
- [x] The median gap for customers who buy the same category, until they have a third purchase
- [ ] 14 days, since it is the only data you have
- [ ] The 90-day default used for everyone
- [ ] No gap at all; leave them out of every segment

**Why:** One gap is too little to define a rhythm. Borrowing the category median gives a sensible estimate until the customer's own history is long enough.
