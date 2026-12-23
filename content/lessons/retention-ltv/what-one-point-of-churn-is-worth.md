---
id: "retention-ltv/what-one-point-of-churn-is-worth"
title: "What One Point of Churn Is Worth: Put a Price on Keeping Customers"
track: "retention-ltv"
module: 1
order: 1
level: "beginner"
summary: "Price one point of churn in your own numbers with a one-page calculator, then use a payback rule to decide whether retention or acquisition gets your next dollar."
objectives:
  - "Convert a churn rate into average customer lifetime and lifetime gross profit"
  - "Calculate what a one-point change in churn is worth per customer and per year of new customers"
  - "Decide whether retention or acquisition is your current constraint by comparing payback time with early survival"
builds_on:
  - "Fred Reichheld — The Loyalty Effect: customer profit tends to grow with tenure, so small retention gains compound"
tags: ["churn", "lifetime-value", "unit-economics", "retention", "payback-period"]
updated: "2026-12"
---

## The Core Idea

Churn is the share of customers you lose in a period, and it sets how long the average customer stays. Because lifetime is one divided by the churn rate, a single point of churn moves lifetime by far more than one percent. Until you have priced that point in your own numbers, you cannot say whether your next dollar belongs in ads or in keeping the customers you already paid for.

## The Baseline

In *The Loyalty Effect*, Fred Reichheld argues that a customer becomes more valuable the longer they stay. The first period often runs at a loss because of what it cost to win them. After that, the base profit repeats, and several things tend to stack on top: customers buy more, cost less to serve because they know how things work, and send referrals.

His conclusion is that retention is an economic engine, not a courtesy. A small improvement in the rate at which customers stay extends the whole stream of profit behind each one, so the gain compounds in a way a one-off sale never does.

## The Upgrade

The principle is persuasive and hard to act on, because it does not tell you what retention is worth to *you*. This calculator does, on one page.

```text
THE CHURN PRICE CALCULATOR
A. Churn rate per period (as a decimal)           ____
B. Gross profit per customer per period           ____
   (revenue minus the direct cost of serving them)
C. Average lifetime in periods      = 1 / A       ____
D. Lifetime gross profit            = C x B       ____
E. Repeat C and D with churn one point lower      ____
F. Value of one point per customer  = E - D       ____
G. Value per year of new customers  = F x customers added per year
H. Payback period                   = acquisition cost per customer / B
```

Use gross profit, not revenue, in line B. Revenue flatters every answer.

**The decision rule.** Take line H and look at your recent new customers. If fewer than half of them are still active at the payback point, retention is your constraint: each extra customer you buy is more likely to lose money than to repay it. Fix that before buying more traffic. If most are still active well past payback, acquisition is the constraint and the leak can wait.

**Where the formula misleads.** Treat the result as a planning estimate, not a forecast.

| Simplification | What it hides | What to do |
| --- | --- | --- |
| One constant churn rate | New customers usually leave faster than long-standing ones | Run the payback check on new customers only, never on the blended rate (all customers, old and new, averaged together) |
| One average customer | Sources and plans differ widely | Rerun the page per source once you can |
| Flat profit per period | Reichheld's own point: profit may grow with tenure | Read line D as conservative on that count |
| Very low churn | At 1% the formula claims 100 periods, longer than you have existed | Cap lifetime at a horizon you can defend, such as three years |

## How to Apply It

1. **Pick your period.** Monthly for subscriptions, quarterly or yearly for contracts. Keep every line in the same period.
2. **Count churn for the last six periods.** Customers lost in the period divided by customers at its start. Average the six.
3. **Work out gross profit per customer per period.** Price minus payment fees, materials, delivery and the labor that rises with each customer.
4. **Fill lines C to G** at your current churn, then at one point lower.
5. **Calculate payback (line H)** using what you spent on marketing and sales divided by customers won in the same months.
6. **Check early survival.** Take customers who joined long enough ago to have passed the payback point. What share were still active when they reached it?
7. **Apply the rule** and write the decision down with the numbers beside it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Gritstone is an indoor climbing gym with 600 members paying $75 a month. After chalk, rental-gear wear, payment fees and the extra staff hours members create, gross profit is $50 per member per month. Average monthly churn is 8%. The gym adds about 48 members a month and spends $240 to win each one.

- Lifetime at 8%: 1 / 0.08 = 12.5 months. Lifetime gross profit: $625.
- Lifetime at 7%: 1 / 0.07 = 14.3 months. Lifetime gross profit: about $714.
- One point is worth about $89 per member. Across a year of joiners (576), that is roughly $51,000 of gross profit over those members' lifetimes.
- Payback: $240 / $50 = 4.8 months.

Then the survival check. Of the members who joined between six and nine months ago, 46% were still paying when they reached month five. Fewer than half got to payback. The blended 8% hid this, because loyal long-term climbers pull the average down while newcomers leave much faster.

The owner had planned to double the ad budget. The rule says no: retention is the constraint. The budget increase is parked, and the first project becomes the first eight weeks of membership.

## Common Mistakes

- **Using revenue instead of gross profit.** It overstates the value of every customer. Subtract what it costs to serve them first.
- **Mixing periods.** Annual churn with monthly profit gives nonsense. One period, every line.
- **Reading the estimate as a promise.** The formula assumes churn stays constant. Use it to compare options, and keep a capped lifetime for any figure you show a lender or partner.
- **Running the payback check on the blended rate.** The blended rate is dominated by old customers. The check is about new ones.
- **Pricing the point and then doing nothing.** The number is only useful attached to a decision about next quarter's budget.

## Action Step

Fill in the calculator for your business now, using rough numbers if exact ones are not to hand. Write three figures on a single page: the value of one point of churn per customer, your payback period, and the share of recent new customers who were still active at payback. Under them, write one sentence: "Our current constraint is ___ because ___."

## Quiz

### Q1. A subscription business has 5% monthly churn and $40 gross profit per customer per month. What does the simple formula give for lifetime gross profit, and how should it be treated?
- [ ] $200, as a reliable forecast
- [x] $800, as a planning estimate that assumes churn stays constant
- [ ] $800, as a guaranteed minimum because profit grows with tenure
- [ ] $2,000, as a planning estimate

**Why:** Lifetime is 1 / 0.05 = 20 months, and 20 x $40 = $800. The formula assumes one constant churn rate, so the figure is for comparing options, not for predicting cash.

### Q2. Payback on a new customer takes six months. Of recent new customers, 38% were still active at month six. Blended churn across all customers looks healthy. What should you do first?
- [ ] Increase ad spend, since blended churn is healthy
- [ ] Raise prices to shorten payback and leave retention alone
- [ ] Wait another year for more data before deciding
- [x] Work on early retention before buying more traffic

**Why:** Fewer than half of new customers reach payback, so each added customer is more likely to lose money than repay it. The blended rate is hiding fast early losses.

### Q3. Your calculator shows an average lifetime of 100 months because monthly churn is 1%, but the business is three years old. What is the sensible adjustment?
- [x] Cap the lifetime at a horizon you can defend, and state the cap
- [ ] Use the 100 months, since the formula is mathematically correct at any churn rate
- [ ] Switch to revenue instead of gross profit to keep the number conservative
- [ ] Ignore lifetime value until churn rises

**Why:** At very low churn the formula projects far beyond anything you have observed. A stated cap keeps the estimate honest and usable.
