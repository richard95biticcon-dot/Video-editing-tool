---
id: "money-models/commitment-incentives-discounts-and-waived-fees"
title: "Commitment Incentives: Trade a Longer Term for Savings Without Trapping Anyone"
track: "money-models"
module: 6
order: 3
level: "intermediate"
summary: "Use your own cancellation pattern to calculate the largest discount or waived fee you can afford for a commitment, and state the exit terms beside the price."
objectives:
  - "Calculate expected cash from a month-to-month member using a survival table"
  - "Find the break-even commitment incentive and set a safe cap below it"
  - "Write commitment terms that show the start-up fee, the saving and the early-exit cost in plain words"
builds_on:
  - "Alex Hormozi — $100M Money Models: continuity discount offers and waived fee offers"
tags: ["continuity", "commitment", "discounts", "retention", "pricing-terms", "subscriptions"]
updated: "2026-12"
---

## The Core Idea

A commitment incentive is a purchase: you pay the customer, in savings, for months they promise to stay. Like any purchase it has a maximum sensible price. That price comes from how long your month-to-month members stay already, and most businesses set the incentive without ever looking.

## The Baseline

Alex Hormozi describes two related structures in *$100M Money Models*.

A **continuity discount offer** gives the customer a lower rate or some free time in exchange for agreeing to a longer term. Someone who would have paid month to month agrees to 6 or 12 months and pays less per month for it.

A **waived fee offer** starts with a start-up fee charged to everyone who joins. Customers who commit to a term have the fee removed. Customers who want the freedom to leave at any time pay it. The fee makes commitment look attractive without touching the recurring price.

Both give the customer a real choice between flexibility and savings, and both raise the share of members who are still paying months later.

## The Upgrade

What the baseline does not supply is the arithmetic. Without it, sellers copy a round number, often "two months free", and never learn whether the committed plan collects more than the flexible one would have. The commitment calculator answers that in four steps.

### Step 1: build a survival table

Take a group of month-to-month members who joined at least 12 months ago. For each month, record how many of every 100 joiners made that payment. Add the column and divide by 100. That is the **expected number of payments** from one month-to-month joiner.

### Step 2: estimate payments on the committed plan

Committed members do not all finish. Some stop paying or use the exit clause. Start with a cautious estimate, then replace it with your real completion data.

### Step 3: find the break-even incentive

```text
flexible cash   = monthly price x expected payments + start-up fee
break-even rate = flexible cash / expected payments on the committed plan
```

Any committed rate above break-even collects more cash than month-to-month. If delivering each member-month costs you something meaningful, run the same sum on gross profit instead of price.

### Step 4: apply the half rule

Do not give away the whole gap. The people who choose a commitment are mostly the ones who would have stayed longest anyway, so the average survival table flatters the deal. **Cap the total incentive (discount plus waived fee) at half of the break-even incentive.** Loosen the cap only after your own data shows committed members really are staying longer than comparable flexible ones.

### Two honesty rules

- **The start-up fee must pay for real work.** Access setup, onboarding, an assessment, equipment. A fee invented only so it can be waived is a fake anchor.
- **Exit terms sit beside the price.** State the term, the saving and what leaving early costs in the same place and the same size of type. A fair exit cost is repaying the savings received; it should never exceed that.

This is educational, not legal advice. Rules on contract terms, renewals and cancellation fees differ by country.

## How to Apply It

1. **Build the survival table** from your earliest suitable group of joiners and total the expected payments.
2. **Price your onboarding.** List what you actually do for a new member and what it costs. Set the start-up fee near that figure.
3. **Calculate flexible cash and the break-even rate** with the formulas above.
4. **Halve the break-even incentive** to get your cap, then design a discount, a waived fee or both inside it.
5. **Write the terms block** and place it next to the price on the page and in the sales conversation.
6. **Track two numbers:** the share of joiners choosing commitment, and the share who complete the term.
7. **Review after one full term.** If completion is below your estimate, shrink the incentive or shorten the term.

Terms block template:

```text
Flexible: $[rate]/month + $[fee] start-up fee. Cancel any time with [notice].
[N]-month plan: $[lower rate]/month, start-up fee waived. You save $[total].
Leaving the plan early: you repay the savings you have received so far
($[difference] for each month used, plus the $[fee] start-up fee).
After [N] months: [what happens, and how we remind you first].
```

## Worked Example

*Hypothetical business; numbers are illustrative.* Lantern Works is a coworking space charging $300 a month. A new member gets door access, a mail address and a one-hour orientation, which costs about $120 in hardware and staff time. That becomes the start-up fee.

**Survival table.** Of 100 past month-to-month joiners, the number paying in months 1 to 12 was 100, 88, 78, 70, 64, 59, 55, 51, 48, 45, 43 and 41. The total is 742, so one joiner makes 7.42 payments on average.

**Flexible cash:** $300 x 7.42 + $120 = $2,346.

**Committed plan.** The manager assumes committed members average 11 of 12 payments.

**Break-even rate:** $2,346 / 11 = about $213 a month. Against the full flexible cost of $3,720 for a year ($3,600 plus the fee), a $213 rate would be an incentive of about 31%.

**Half rule:** cap the incentive near 15.5%, or about $575.

**The offer:** a 12-month plan at $270 a month with the fee waived. The saving is $360 on the rate plus $120 on the fee, $480 in total, or 12.9%. Expected cash is $270 x 11 = $2,970, about $624 more per joiner than the flexible path if the estimate holds.

**The terms on the pricing page:** "Leave the plan early by repaying the savings you have received: $30 for each month used plus the $120 start-up fee."

After the first year the manager will check whether completion really averages 11 payments. If it comes in at 9.5, expected cash drops to $2,565, still ahead, but the margin for a larger incentive is gone.

## Common Mistakes

- **Copying "two months free" from someone else.** Their cancellation pattern is not yours. Run the calculator.
- **Comparing against the list price.** The alternative to a committed member is a flexible member who leaves at your usual rate, so compare against expected flexible cash.
- **Assuming every committed member finishes.** Estimate completion cautiously and replace the estimate with data.
- **Hiding the exit cost in a contract.** Put it beside the price. Surprise fees produce disputes and bad reviews.
- **Using commitment to hold on to unhappy members.** A term keeps people paying, not satisfied. Watch usage among committed members as closely as among flexible ones.

## Action Step

Pick a group of customers who joined month to month at least a year ago. In a spreadsheet, write how many of them paid in each of the 12 months, convert to a per-100 figure and add the column. Divide by 100. You now have your expected payments per flexible joiner, the single input every commitment decision depends on.

## Quiz

### Q1. A studio charges $100 a month. Flexible joiners average 6 payments, and there is no start-up fee. Committed 12-month members are expected to average 10 payments. What is the break-even committed rate?
- [ ] $50 a month
- [x] $60 a month
- [ ] $83 a month
- [ ] $100 a month

**Why:** Flexible cash is $100 x 6 = $600. Divided by 10 expected committed payments, break-even is $60. The half rule would then set the real offer well above that.

### Q2. Why does the lesson cap the incentive at half of break-even instead of going right up to it?
- [ ] Because customers distrust large discounts
- [ ] Because payment processors charge more on discounted plans
- [x] Because people who choose commitment tend to be the ones who would have stayed longest anyway
- [ ] Because start-up fees cannot legally be waived in full

**Why:** The average survival table includes early leavers, but committers skew toward natural stayers. Paying them the full break-even incentive would buy months you were mostly going to collect regardless.

### Q3. A software company adds a $500 "activation fee" that involves no setup work, purely so sales reps can waive it for annual contracts. What is wrong?
- [ ] Nothing, since waived fees are a standard structure
- [ ] The fee is too small to motivate anyone
- [ ] Annual contracts should never carry incentives
- [x] The fee reflects no real onboarding cost, so waiving it is a fake anchor and not a genuine saving

**Why:** The honesty rule requires the start-up fee to pay for real work. A fee that exists only to be removed misleads buyers about what they are saving.
