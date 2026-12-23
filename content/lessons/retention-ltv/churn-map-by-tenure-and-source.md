---
id: "retention-ltv/churn-map-by-tenure-and-source"
title: "Map Where Churn Clusters: Break It Down by Tenure, Source and Offer"
track: "retention-ltv"
module: 5
order: 3
level: "intermediate"
summary: "Build a churn map of tenure bucket by acquisition source and entry offer, then use a reading guide to match each cluster to its likely cause."
objectives:
  - "Build a churn map that shows the share of customers lost in each tenure bucket for each source and entry offer"
  - "Read early, mid-life and late clusters as different problems that need different fixes"
  - "Report discount-led and incentive-led cohorts separately so they do not distort the overall churn figure"
builds_on:
  - "Established subscription practice: churn concentrates at predictable checkpoints in the customer's life"
  - "Alex Hormozi — retention teaching: get new customers to an early activation point"
tags: ["churn-map", "cohorts", "acquisition-source", "churn-diagnosis", "discounting"]
updated: "2026-12"
---

## The Core Idea

"Our churn is 7 percent a month" describes no real customer. Behind that figure are groups that leave at very
different rates, at different points, for different reasons. A churn map splits the number by how long customers
had been with you and how they arrived, so you can see which leak you are looking at before you try to plug it.

## The Baseline

People who run subscriptions and memberships have long observed that cancellations are not spread evenly over
time. They bunch around certain moments: the end of a trial or first billing, the end of an initial commitment,
a renewal date, the point where the novelty has worn off. The usual advice follows: find the checkpoints where
customers tend to drop, and put your effort just before each one instead of spreading it thinly across the whole
customer life. Alex Hormozi makes a related point in his retention teaching: find the activation point, the early
action or result that customers who stay tend to reach, and concentrate on getting new customers there.

It is good advice, and the checkpoint view leaves two gaps. It is easy to assume the checkpoints are the same for
everyone, and it tells you when people leave without telling you why.

## The Upgrade

Add a second dimension. The moment a customer leaves depends heavily on how they came in: which channel found
them and what offer they said yes to. Put tenure on one axis and entry route on the other, and the checkpoints
stop being a general rule and become a picture of your own business.

### The churn map

Rows are **entry routes**, meaning acquisition source combined with entry offer (for example "paid social,
half-price first month" or "referral, full price"). Columns are **tenure buckets** suited to your billing cycle.
Each cell shows the share of that row's starting customers who left in that bucket.

Use cohorts old enough to have lived through every column. A customer who joined two months ago cannot tell you
anything about month seven.

### The reading guide

| Where the row is heaviest | Most likely cause | Where to look |
| --- | --- | --- |
| Early (first one or two billing cycles) | The promise and the reality did not match, or the customer never got started | The ad and offer for that row, then onboarding |
| Mid-life | The habit never formed, or the customer cannot see what they are getting | Usage patterns and how you show results |
| Late | Their needs changed, or a better alternative arrived | Product range, pricing against rivals, exit interviews |

Then read down each column. If every row is heavy in the same bucket, the cause is in your product or delivery.
If only one row is heavy there, the cause is in how that group was acquired.

### The incentive distortion

Customers who join for a steep discount, a free gift or a prize have a second reason to sign up besides wanting
the product. A share of them were only ever buying the deal, and they leave when it ends. Blend them into one
number and two things go wrong: your overall churn looks worse than your core business is, and the discount
looks better than it is because it is judged on signups.

The rule: **report incentive-led rows separately, always.** Show three figures side by side: churn for
full-price entrants, churn for incentive-led entrants, and the blend. Judge an entry offer by the share of its
customers still paying full price after the incentive has ended, not by how many it brought in.

## How to Apply It

1. **Export every customer who started in a fixed window** that ended long enough ago to fill your last column.
   Include start date, end date if any, source and entry offer.
2. **Define four or five tenure buckets** around your billing moments, such as month 1, months 2-3, months 4-6,
   months 7-12 and still active.
3. **Group customers into entry routes.** Merge any route with fewer than about 30 starting customers into a
   neighbor, or mark it as too small to read.
4. **Fill each cell** with customers lost in that bucket divided by that row's starting count.
5. **Mark the heaviest cell in each row** and write the likely cause beside it from the reading guide.
6. **Add the three-figure summary** of full-price, incentive-led and blended churn, and choose the one cluster
   that costs the most customers to investigate first.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle & Crop sells a coffee subscription at $28 a box,
shipped monthly. The founder sees that 48 percent of subscribers are gone within six months and is planning a
loyalty gift at month three. Before spending on it, she maps the 1,200 customers who started in the first half
of last year.

| Entry route | Started | Month 1 | Months 2-3 | Months 4-6 | Active after 6 |
| --- | --- | --- | --- | --- | --- |
| Paid social, 50% off first box | 520 | 41% | 18% | 9% | 32% |
| Podcast code, free grinder | 180 | 6% | 37% | 10% | 47% |
| Organic search, full price | 310 | 9% | 12% | 11% | 68% |
| Referral, full price | 190 | 5% | 8% | 9% | 78% |

Three different problems appear. The half-price row loses most of its people after one box: they bought a cheap
bag of coffee, not a subscription. The grinder row holds in month one and collapses in months two and three,
which is exactly when the grinder offer's two-box minimum ends. The full-price rows lose customers slowly and
evenly, and that pattern points to variety and changing tastes.

Full-price entrants lose 27 percent in six months. Incentive-led entrants lose 64 percent. The blended 48
percent describes neither group, and a month-three gift would have been aimed at a problem that mostly does not
exist. Instead she rewrites the paid social ad to sell the subscription with a smaller first-box discount, and
judges the next cohort from that channel by its share still active at month three.

## Common Mistakes

- **Including cohorts that are too young.** They make late buckets look healthy. Only map customers who have had
  time to reach the last column.
- **Reading small cells as findings.** Two cancellations out of twelve is not a pattern. Merge small routes or
  wait for more customers.
- **Dividing by the wrong base.** Each cell uses the row's starting count, so the row adds up to 100 percent.
- **Blaming onboarding for an acquisition problem.** If only one entry route is heavy in month one, fix the offer
  that brought those people in.
- **Cancelling every discount.** An incentive is fine when enough of its customers stay at full price to repay
  it. The map tells you which ones do.

## Action Step

List your entry routes: every combination of source and entry offer you have used in the past year. Beside each,
write the number of customers who started and mark it full-price or incentive-led. Circle the routes with enough
customers to read. That list is the left-hand column of your map.

## Quiz

### Q1. Your map shows every entry route losing a large share of customers in months 4-6, with similar numbers in each row. What does that suggest?
- [ ] One acquisition channel is bringing in poor-fit customers
- [ ] The entry discounts are too generous
- [ ] The cohorts are too young to read
- [x] Something in the product or delivery at that stage is failing regardless of how customers arrived

**Why:** A cluster that appears in every row cannot be explained by acquisition. Shared timing points to a shared cause in the experience itself.

### Q2. A free-gift campaign produced your highest signup month ever. How should you judge whether to repeat it?
- [x] By the share of those customers still paying full price after the incentive period ended
- [ ] By the number of signups, since acquisition was the goal
- [ ] By the blended churn rate for that quarter
- [ ] By how the gift was rated in a survey

**Why:** Signups measure the pull of the incentive. Whether the offer was worth it depends on how many customers stay once the deal is over.

### Q3. A route with 14 starting customers shows 50 percent churn in month one. What should you do?
- [ ] Stop using that route immediately
- [ ] Rebuild onboarding for those customers
- [x] Mark it as too small to read, or merge it with a similar route
- [ ] Report it as your worst-performing channel

**Why:** Seven customers is too few to separate a pattern from chance. Small rows should be combined or set aside until there is enough data.
