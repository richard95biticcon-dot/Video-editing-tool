---
id: "pricing/live-price-tests-without-burning-trust"
title: "Test Prices in the Real Market Without Burning Customer Trust"
track: "pricing"
module: 8
order: 1
level: "advanced"
summary: "Pick a price-test design buyers would call fair if they found out, commit to honouring the lowest price shown, and judge the winner on profit per visitor instead of conversion rate."
objectives:
  - "Choose between four price-test designs that avoid showing different prices for the same thing at the same time"
  - "Write the fairness commitments for a test before it starts, including a lowest-price-shown rule"
  - "Calculate profit per visitor with refunds and early churn included and use it to pick the winning price"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: the discipline of controlled experiments with a metric chosen in advance"
  - "Established practice: the controlled price experiment, in which comparable groups see different prices"
tags: ["price-testing", "experiments", "trust", "profit-per-visitor", "pricing"]
updated: "2026-12"
---

## The Core Idea

A price is the one thing you cannot test like a button colour. Two visitors who see different headlines never compare notes; two buyers who paid different prices for the identical product on the same afternoon do, and the cheaper one is not the angry one. So a live price test needs two things an ordinary experiment does not: a design that would still look fair in a screenshot, and a success metric that counts money kept, not orders taken.

## The Baseline

The controlled experiment is the standard way to learn what a change really does. In *Trustworthy Online Controlled Experiments*, Ron Kohavi, Diane Tang and Ya Xu lay out the discipline: split comparable people at random between a control and a variant, decide the success metric before you start, collect enough observations that chance is an unlikely explanation, and watch guardrail metrics so a win on one number is not a loss on another.

Applied to price, the textbook version is simple. Half of visitors see one price, half see another, and you compare the results. Statistically that is the cleanest design available, because the two groups differ in nothing but the number.

## The Upgrade

The textbook design fails for a reason that is not statistical. Buyers treat a price as a promise made to everyone. When they learn that a stranger was offered less for the same item at the same moment, for no reason they can see, they read it as being cheated, and the story travels with a screenshot attached. You lose a little statistical purity by avoiding that design, and it is worth it.

### Four safer designs

| Design | What changes | Main weakness | Best when |
| --- | --- | --- | --- |
| Sequential periods | Everyone sees price A for a set period, then everyone sees price B | Time itself differs: season, ad mix, news | Traffic is steady and you can avoid holidays and launches |
| New-customer cohorts | New buyers get the new price from a stated date; existing ones keep theirs | Cohorts may differ in source or intent | Subscriptions and repeat services |
| Different packages | Two genuinely different packages at different prices, visible to all | You learn about the package and the price together | You can vary size, term or inclusions |
| Separate markets | One region, channel or location gets a different price | Markets differ in more than price | You sell in places that rarely overlap |

### The side-by-side test

Before launch, write the reply you would post if a customer put both prices side by side in public. If your reply is a plain sentence (the price changed on the first of the month; that is the larger box; that is the price at our other location), the design passes. If it needs the word "algorithm", redesign.

### Three commitments, written down first

1. **Honour the lowest price shown.** Anyone who saw a lower price during the test and asks for it gets it, without an argument.
2. **Refund the difference if you roll back.** If the higher price loses and you return to the lower one, credit the gap to the people who paid more.
3. **Never vary price by who the person is.** No pricing by device, browsing history or guessed income. Rules on personalised pricing also differ by country, so check yours; this lesson is not legal advice.

### The right scoreboard

A higher price almost always lowers conversion rate, so conversion alone will always tell you to charge less. Judge on **profit per visitor**:

```text
Profit per visitor =
  (contribution margin from test-period buyers over the measurement window
   - refunds and chargebacks)
  / visitors in the test period
```

Contribution margin is revenue minus the costs that rise with each sale. For one-off purchases the window can be the refund period. For subscriptions use a fixed window, such as the first 90 days, so early cancellations count against the price that caused them.

## How to Apply It

1. **State the decision.** Write the two prices and what you will do if each one wins.
2. **Pick the design** from the table and run the side-by-side test on it.
3. **Fix the sample in advance.** Set the duration and the number of visitors per arm before you start, in whole weeks so weekdays balance out. Do not stop early because one arm looks ahead.
4. **Hold everything else still.** Same ad budget, channels, page and offer. Log anything that changes anyway.
5. **Write the three commitments** and brief whoever answers customer messages.
6. **Run it, then wait out the window** before you calculate profit per visitor.
7. **Check the guardrails:** refund rate, early cancellations, support complaints that mention price.
8. **Decide and record** the result, the caveats and the date you will revisit it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle & Leaf sells a monthly loose-leaf tea box for $24. Each box costs $11 to source, pack and ship. The founder wants to know whether $29 is better.

She chooses sequential periods: four weeks at $24, then four weeks at $29, with identical ad spend, avoiding the pre-holiday rush. Her side-by-side reply would be "the price went up on the 3rd," which passes. Each period brings about 6,000 visitors, the sample she fixed beforehand.

| | $24 period | $29 period |
| --- | --- | --- |
| New subscribers | 180 (3.0%) | 150 (2.5%) |
| Margin per box | $13 | $18 |
| Average boxes in first 90 days | 2.6 | 2.5 |
| Contribution | $6,084 | $6,750 |
| Refunds | $96 | $261 |
| Profit per visitor | $1.00 | $1.08 |

Conversion fell by a sixth, and a dashboard showing only sign-ups would have ended the test there. Profit per visitor rose about 8 percent, even after more refunds and slightly faster cancellations.

Because the periods were not simultaneous, she treats the result as a strong hint, not proof: she keeps $29 and watches the same number for another four weeks. Two shoppers who had abandoned a cart at $24 write in, and both get $24 on their first box.

## Common Mistakes

- **Running a hidden simultaneous split on the identical product.** Use one of the four designs, where the difference has a reason you can say out loud.
- **Declaring a winner on conversion rate.** Calculate profit per visitor after the refund or churn window closes.
- **Stopping the moment one arm leads.** Early leads reverse often. Keep to the sample you fixed.
- **Changing the page, the ads and the price together.** Then you cannot say which one moved the result. Change the price only.
- **Treating a sequential result as certain.** Time is a confound. Repeat the period or extend it before making a large commitment.

## Action Step

Write a one-page test brief for one price you are unsure about: the two prices, the design you chose and your side-by-side reply, the duration and visitors per arm, the three commitments in your own words, and the profit-per-visitor formula filled in with your current margin, refund rate and measurement window.

## Quiz

### Q1. A test raises your price by 15 percent. Conversion drops from 4.0 to 3.6 percent, refunds are unchanged and unit margin rises by 30 percent. What is the sound reading?
- [ ] The higher price lost, because fewer visitors bought
- [ ] The result is a tie, because the two changes cancel out
- [x] The higher price is ahead on profit per visitor, pending the churn or refund window
- [ ] Nothing can be concluded until conversion returns to 4.0 percent

**Why:** A tenth fewer buyers at a 30 percent higher margin produces more profit per visitor; conversion alone hides that, and the window confirms it holds.

### Q2. You sell one software plan and want the cleanest data. Which design passes the side-by-side test?
- [ ] Randomly showing half of today's visitors a price 20 percent higher
- [x] Moving all new sign-ups to the new price from a stated date and comparing cohorts
- [ ] Showing a higher price to visitors on newer phones
- [ ] Showing returning visitors a higher price than first-time visitors

**Why:** A dated change for new customers has a reason you can state publicly; the other three charge different people different amounts for the same thing with no explainable basis.

### Q3. Your higher test price loses and you revert. What does the lesson require next?
- [ ] Keep the extra revenue, since those buyers agreed to the price
- [ ] Offer those buyers a discount code for a future purchase only if they complain
- [ ] Leave the higher price in place for them and lower it for new buyers only
- [x] Credit the difference to buyers who paid the higher price during the test

**Why:** Refunding the gap on a rollback is one of the three commitments made before the test, and it is what keeps the experiment fair in hindsight.
