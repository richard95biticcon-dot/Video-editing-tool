---
id: "retention-ltv/cohort-ltv-not-averages"
title: "Model Lifetime Value by Cohort: Why the Average Customer Does Not Exist"
track: "retention-ltv"
module: 8
order: 1
level: "advanced"
summary: "Replace one blended lifetime value figure with a cohort table built from observed retention, then use value by source to cap acquisition spend and pick retention priorities."
objectives:
  - "Explain why a cohort's churn rate falls over time and why one average churn figure misstates lifetime value"
  - "Build a cohort value table by acquisition source and first purchase with a stated cut-off"
  - "Set an acquisition limit and a retention priority for each cohort from the table"
builds_on:
  - "Peter Fader — Customer Centricity: customers differ enormously in value, so organize around the best ones"
  - "Peter Fader and Bruce Hardie — How to Project Customer Retention: differences between customers make a cohort's retention rate rise over time"
tags: ["lifetime-value", "cohort-analysis", "churn", "acquisition-limits", "unit-economics"]
updated: "2026-12"
---

## The Core Idea

A single lifetime value figure describes a customer who does not exist. Your customers arrive through different doors, buy different first products and leave at very different speeds, so one blended number is wrong for almost every decision it gets used for. Build the figure cohort by cohort, from what each group has actually done, and it starts telling you where to spend and where to stop.

## The Baseline

In *Customer Centricity*, Peter Fader argues that customers are not remotely equal in value. A minority account for a large share of future profit, and a business does better when it identifies those customers and organizes its acquisition, service and product choices around them instead of around an imagined average buyer. He is careful to say this does not mean neglecting everyone else. It means knowing who is who before you decide how much to invest in each.

The practical demand that follows is measurement at the level of customer groups, not the whole base. If value differs that much, any number that blends everyone together hides the thing you most need to see.

## The Upgrade

Fader's point has a modeling consequence that most lifetime value spreadsheets ignore. He and Bruce Hardie set it out in their work on projecting retention.

**Why churn falls as a cohort ages.** A cohort is a group of customers who started in the same period. Inside it are people with very different chances of leaving. The weakest-fit customers go first. Those who remain are, on average, the stickier ones, so the cohort's churn rate drops month after month even if no individual customer has become more loyal. The group has simply been sorted.

**Why one average churn rate fails in both directions.** The simple formula, lifetime equals one divided by churn, assumes a constant rate.

- Use the churn rate of your **whole customer base** and you overstate the value of a new customer, because the base is mostly survivors who already passed the sorting.
- Use the churn rate of a cohort's **first months** and you understate it, because the survivors will stay far longer than that rate implies.

**The tool: an observed cohort value table.** It uses no forecast, only what has already happened.

| Column | What goes in it |
| --- | --- |
| Cohort | Start period, acquisition source and first purchase or entry offer |
| Customers acquired | Everyone who started, including those who left in week one |
| Still active at each period | A count per month or quarter |
| Cumulative gross profit per acquired customer | Total gross profit from the cohort so far, divided by customers acquired |
| Acquisition cost per customer | For that source only |

Three rules keep it honest:

1. **State a cut-off.** Pick a horizon you have actually observed, such as 12 months, and write it in the heading: "12-month value". Do not add an estimated tail unless you label it as an estimate.
2. **Divide by everyone acquired**, not by survivors.
3. **Use gross profit**, after discounts on the first order, not revenue.

**Two decision rules.**

- **Acquisition limit:** the most you will pay to acquire a customer from a source is a fixed share of that cohort's cut-off value. Half is a workable house rule; pick your own and apply it to every source.
- **Retention priority:** find the cohort and period with the steepest drop. If one source loses most of its customers before the second payment, the fix belongs in the acquisition offer, not in a loyalty campaign.

## How to Apply It

1. **Export every customer** with a start date, source, first purchase, and gross profit by month.
2. **Group them** into cohorts by start quarter, then split by source and entry offer. Keep only groups large enough to trust; merge small ones.
3. **Count who is still active** at each month up to your cut-off.
4. **Compute the period churn** for each cohort (customers lost in the month divided by customers active at its start) and confirm it falls.
5. **Add up gross profit per acquired customer** to the cut-off.
6. **Apply the acquisition limit** and compare it with what each source costs today.
7. **Mark the steepest drop** in each row and assign one fix to it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kettle and Leaf sells a monthly loose-tea box for $30, with a gross profit of $14 per box. The founder's dashboard shows 6% monthly churn across all subscribers. She divides one by 0.06, gets about 17 months, multiplies by $14 and concludes a customer is worth roughly $233. On that basis, paying $70 per customer on paid social looks comfortable.

She then builds the table for last year's first-quarter cohorts, with a 12-month cut-off. Customers still active per 100 acquired:

| Cohort | M1 | M2 | M3 | M6 | M12 | Boxes per customer in 12 months |
| --- | --- | --- | --- | --- | --- | --- |
| Paid social, half-price first box | 100 | 58 | 44 | 30 | 23 | 4.55 |
| Referral, full-price first box | 100 | 85 | 76 | 63 | 55 | 8.06 |

The social cohort's churn is 42% in the first month, 24% in the second and about 4% by the end of the year. It falls exactly as the theory says, which is also why the base-wide 6% looked so flattering.

Twelve-month value: the half-price first box loses $1, so the social cohort earns 3.55 further boxes at $14 minus $1, about $49 per acquired customer. The referral cohort earns 8.06 times $14, about $113.

With a limit of half the 12-month value, she can pay up to $24 for a social customer and $56 for a referred one. Social currently costs $70, nearly three times its limit. Referral costs her a $15 free box for the referrer.

Her decisions: pause the half-price social offer and test a full-price offer with a small free sample instead; raise the referral reward; and treat the first-to-second box drop in the social cohort as an expectation problem created by the discount.

## Common Mistakes

- **Dividing by survivors.** Value per remaining customer always looks good. Divide by everyone who started.
- **Extrapolating a young cohort.** Three months of data cannot support a three-year figure. Report the observed value and let the cut-off extend as cohorts age.
- **Slicing too thin.** Twenty tiny cohorts produce noise. Start with two or three sources and one entry-offer split.
- **Crediting retention work for sorting.** Falling churn in an older cohort is expected. Compare the same month of life across newer and older cohorts to see real improvement.
- **Applying one acquisition limit to every channel.** The whole point of the table is that sources differ.

## Action Step

Pick your two largest acquisition sources from the same quarter a year ago. For each, write down customers acquired, customers still active today, and total gross profit since they started. Divide profit by customers acquired, halve it, and write the result beside what you currently pay per customer from that source.

## Quiz

### Q1. Your whole customer base churns at 4% a month, and you use that to value new customers from a channel you launched last quarter. What is the most likely error?
- [ ] You will understate their value, because new customers are more enthusiastic
- [x] You will overstate their value, because the base is mostly survivors and new cohorts lose their weakest-fit customers first
- [ ] There is no error, as long as the 4% figure is measured accurately
- [ ] You will understate their value, because churn always rises as customers age

**Why:** Base-wide churn is dominated by customers who already survived the early sorting. A new cohort will churn much faster in its first months, so its value is lower than the blended rate implies.

### Q2. A cohort acquired through a steep first-order discount loses 45% of its customers before the second payment, then churns slowly. Where should the first fix go?
- [ ] A loyalty program for customers in their second year
- [ ] A win-back campaign six months after cancellation
- [ ] A higher acquisition budget, since the survivors are loyal
- [x] The acquisition offer and the expectations it sets, because the drop happens before the product has had a chance

**Why:** The steepest drop marks the priority. A loss that large before the second payment points to who the offer attracts and what they expected, not to later-stage loyalty.

### Q3. You have nine months of data on a new channel. Which figure belongs in your cohort table?
- [x] Nine-month gross profit per acquired customer, labelled with that cut-off
- [ ] A five-year lifetime value based on the ninth month's churn rate
- [ ] Average revenue per customer still active
- [ ] The company-wide lifetime value, since the channel is too new to judge

**Why:** The table reports what was observed, per customer acquired, in gross profit, with the horizon stated. Projections beyond the data and survivor-only averages both flatter the number.
