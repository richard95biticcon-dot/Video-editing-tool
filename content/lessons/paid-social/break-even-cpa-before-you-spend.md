---
id: "paid-social/break-even-cpa-before-you-spend"
title: "Know Your Break-Even CPA Before You Spend a Dollar on Ads"
track: "paid-social"
module: 1
order: 1
level: "beginner"
summary: "Work out your break-even CPA, break-even ROAS and target CPA on one page, and use them as the pass or fail line for every campaign you run."
objectives:
  - "Calculate contribution margin per first order and turn it into a break-even CPA and break-even ROAS"
  - "Set a target CPA with a chosen profit buffer and tie each number to a launch, keep or cut decision"
  - "Check the platform's reported CPA against your own sales records and decide which number to act on"
builds_on:
  - "Claude Hopkins — Scientific Advertising: judge advertising by traced cost per customer and per dollar of sale"
tags: ["break-even-cpa", "unit-economics", "roas", "contribution-margin", "ad-budgeting"]
updated: "2026-12"
---

## The Core Idea

Cost per acquisition (CPA) is what you pay in ads to win one new customer. Before any campaign goes live, you need the CPA at which you make nothing and the lower CPA at which you make what you want. Without those two numbers, every result looks either fine or frightening depending on your mood, and you will cut ads that were working and keep ads that were not.

## The Baseline

In *Scientific Advertising*, Claude Hopkins argued that advertising should be treated as salesmanship that can be measured. His test was not whether an ad was admired or how busy the campaign looked, but what it cost to produce a customer and a dollar of sales, traced back to the specific ad. He used coded coupons to do that tracing, compared one ad against another on cost, and let the cheaper result win regardless of anyone's opinion.

The principle still holds: an ad is a purchase, and you should know what you are willing to pay before you buy.

## The Upgrade

Hopkins tells you to judge ads by cost per customer. He does not hand you the line that separates a good cost from a bad one, and a returned coupon was a physical reply that could be counted once. Your ad platform does not count that way. Two additions close those gaps.

### 1. A one-page worksheet with a decision attached to every number

```text
A. Average first-order value (after discounts)        $____
B. Variable costs of that order
   product + shipping + packaging + payment fees
   + refund allowance                                  $____
C. Contribution margin per first order  = A - B        $____

Break-even CPA   = C
Break-even ROAS  = A / C
Profit buffer    = the share of C you insist on keeping  ___ %
Target CPA       = C x (1 - buffer)
Target ROAS      = A / Target CPA
```

**Contribution margin** is what is left from one order after the costs that only exist because that order happened. Rent and salaries are not in it. **ROAS** (return on ad spend) is revenue divided by ad spend; break-even ROAS is the same line as break-even CPA, expressed the way most dashboards show it.

| Your measured CPA is | Decision |
| --- | --- |
| At or below target CPA | Keep, and it is a candidate for more budget |
| Between target and break-even | Keep running, but fix before adding budget |
| Above break-even after enough data | Cut or rebuild |
| Break-even CPA is lower than any realistic cost | Do not launch; fix price, order value or margin first |

"Enough data" means the campaign has spent several times your break-even CPA; one expensive day is not a verdict.

Use first-order margin unless you have real repeat-purchase data. Counting on lifetime value (what a customer is worth across every later purchase) that you have never observed is how accounts lose money politely.

### 2. The bank-account check

Platforms estimate conversions. They can claim a sale that another channel also claims, count a returning customer as a win, or miss sales that privacy settings hid. So run a second calculation from records you own:

```text
Blended new-customer CPA = total ad spend / new customers in your store or CRM
```

A CRM is the customer database where your sales are recorded. "Blended" means every new customer is counted, whichever channel claims them.

Then apply this rule: **the platform's CPA ranks ads against each other; the blended CPA decides whether the whole effort passes.** If platform CPA says pass and blended CPA says fail, believe your records and treat the account as failing. If the reverse, the platform is under-counting, and you should not cut on its number alone. The lesson "Steer by Blended Efficiency: A Three-Layer Scoreboard Beyond Platform ROAS" builds this out further.

## How to Apply It

1. **Pull the last 90 days of first orders** and compute the average value after discounts. No history yet? Use your planned price and mark the sheet as an estimate.
2. **List every variable cost** of one order and total it. Include a refund allowance based on your real refund rate.
3. **Subtract to get contribution margin.** That figure is your break-even CPA.
4. **Divide order value by margin** for break-even ROAS.
5. **Choose a buffer.** Ask how much of the margin must survive to cover overheads and profit. Write the percentage down and calculate target CPA and target ROAS.
6. **Write the decision table** with your own numbers and put it where you review campaigns.
7. **Each week, compute blended new-customer CPA** from your own sales records and compare it with the platform's figure before deciding anything.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fennel Row Soap Co. sells handmade soap gift sets online.

- Average first order: $60
- Variable costs: product $18, shipping and packaging $9, payment fees $2, refund allowance $1, total $30
- Contribution margin: $30

So break-even CPA is $30 and break-even ROAS is 60 / 30 = 2.0. The owner decides 30% of the margin must be kept, which gives a target CPA of $21 and a target ROAS of about 2.9.

In the first full month the platform reports $3,000 spent and 140 purchases, a CPA of about $21. On paper, a pass at target.

The store's records show 110 first-time customers that month from all sources. Blended new-customer CPA is $3,000 / 110, about $27. The gap comes from existing customers who saw an ad and reordered, which the platform counted as wins.

By the decision table, $27 sits between target and break-even: keep running, do not add budget yet. The owner excludes past buyers from the campaign's audience and uses the platform's numbers only to see which of the four ads is weakest.

## Common Mistakes

- **Using revenue instead of margin.** A $60 sale is not $60 to spend. Start from contribution margin every time.
- **Setting only a break-even line.** Hitting break-even forever pays for nothing else in the business. Set the target as well.
- **Assuming repeat purchases you have not seen.** Use first-order numbers until your own data shows what customers buy later.
- **Trusting one dashboard.** Reconcile against your store or CRM weekly, and act on your own records when they disagree.
- **Leaving the sheet untouched for a year.** Recalculate when prices, shipping rates or discounts change.

## Action Step

Fill in the worksheet for your main offer now, using estimates where you lack data. Write the four numbers (break-even CPA, break-even ROAS, target CPA, target ROAS) at the top of the document or sheet where you review your ads, with the decision table underneath.

## Quiz

### Q1. Your order value is $80 and variable costs per order are $48. What is your break-even ROAS?
- [ ] 1.7
- [ ] 2.0
- [x] 2.5
- [ ] 3.2

**Why:** Contribution margin is $32, so break-even CPA is $32 and break-even ROAS is 80 / 32 = 2.5.

### Q2. The platform reports a CPA of $18 against a target of $20, but ad spend divided by new customers in your store gives $31, above your $28 break-even. What do you do?
- [x] Treat the account as failing and use the platform's figure only to rank ads
- [ ] Increase the budget, because the platform shows you are comfortably under target
- [ ] Average the two figures and act on the result
- [ ] Set your store records aside, because the platform sees more data than you do

**Why:** Your own records decide pass or fail for the whole effort; the platform's figure is still useful for ranking one ad against another.

### Q3. A new store with no repeat-purchase history wants to set its target CPA above first-order margin because customers will surely buy again. What is the sound response?
- [ ] Agree, since lifetime value is always higher than first-order value
- [ ] Agree, as long as the ads keep earning a high click-through rate
- [ ] Refuse to advertise at all until three years of data exist
- [x] Use first-order margin until real repeat data supports more

**Why:** Unobserved lifetime value is a guess; paying more than the first order earns is only safe once your own data shows the later purchases happen.
