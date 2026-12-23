---
id: "analytics-attribution/three-versions-of-cac"
title: "Three Versions of CAC: Calculate the One Your Decision Actually Needs"
track: "analytics-attribution"
module: 1
order: 2
level: "beginner"
summary: "Calculate media-only, paid-loaded and fully loaded CAC from the same month of records and know which of the three to use for the decision in front of you."
objectives:
  - "Calculate three tiers of customer acquisition cost from one set of spending records"
  - "Match each tier to campaign, channel and business-viability decisions"
  - "Apply two counting rules so the customer count and the spend describe the same thing"
builds_on:
  - "Established practice: customer acquisition cost as sales and marketing spend in a period divided by new customers won in that period"
tags: ["cac", "unit-economics", "acquisition-cost", "paid-media", "budgeting"]
updated: "2026-12"
---

## The Core Idea

"Our CAC is $100" is an unfinished sentence. Until you know which costs were counted and which customers were counted, the figure cannot be compared with anything, including last month's. Calculate CAC at three levels of completeness, label each one, and pick the level that fits the decision.

## The Baseline

Customer acquisition cost is a long-established measure in marketing, with no single originator. The standard definition is simple: add up what you spent on sales and marketing in a period, and divide by the number of new customers you won in that period.

The logic is sound. It tells you what a customer costs so you can compare that with what a customer is worth. It is the denominator in the ratios the rest of this module uses.

## The Upgrade

The definition has a blind spot: it does not say what "spent" includes. In practice an ad manager quotes the figure from the ad platform, a finance lead quotes one with salaries in it, and both call it CAC. They can differ by a factor of two or more, and arguments about whether acquisition is "working" are often two people using different numerators.

### Three tiers

| Tier | What it adds | Use it for |
| --- | --- | --- |
| **1. Media-only CAC** | Money paid to ad platforms and publishers | Comparing ads, audiences and campaigns **inside one channel**, where the other costs are the same for every option |
| **2. Paid-loaded CAC** | Tier 1 plus agency or freelancer fees, creative production, and tools used for acquisition | Comparing **channels with each other**, and deciding whether an agency or tool pays for itself |
| **3. Fully loaded CAC** | Tier 2 plus salaries and commissions for the time spent acquiring customers, and acquisition discounts or free trials | **Business-viability** decisions: pricing, payback, whether you can afford to grow, anything you compare with customer value |

The rule in one line: **the wider the decision, the more costs go in.** A tier 1 number must never be set against lifetime value (what a customer is worth over their whole time with you), because that comparison silently treats your team and your discounts as free.

One note on discounts. An introductory discount is money you gave up to win the customer. Count it in tier 3 **or** deduct it from that customer's first-period gross profit. Never both, and never neither.

### Two counting rules

**Rule 1: new customers only.** The denominator is people who had never bought before. Reactivated former customers, upgrades and repeat orders are excluded, even when an ad platform reports them as conversions. Including them makes acquisition look cheaper than it is.

**Rule 2: match spend to the customers it produced.** If buyers take three weeks to decide, March's new customers were mostly bought with February's money. Dividing March spend by March customers gives a wrong answer whenever spend is rising or falling. Instead, start from the leads or first visits generated in a period and count the customers they eventually became. If you cannot trace leads, shift the spend by your typical sales cycle. (The lesson "Conversion Lag: Stop Judging Campaigns Before Their Sales Have Arrived" builds this out properly.)

### The label

Write every CAC figure like this, so nobody has to guess:

```text
CAC (tier 2, paid-loaded) = $145
Period: leads generated 1-28 Feb, customers counted through 31 Mar
Customers: first-time members only
```

## How to Apply It

1. **Pick one closed period** old enough that its leads have had time to convert.
2. **Count new customers** from your order records or CRM (customer relationship management system) for leads from that period. Remove anyone with an earlier purchase.
3. **List costs in three blocks**: media; then agency, freelancer, creative and tools; then people time, commissions and acquisition discounts.
4. **Estimate people time honestly.** Multiply hours spent on acquisition by a loaded hourly cost (wage plus payroll taxes and benefits). An approximate figure is better than leaving the line out.
5. **Divide each running total** by the same customer count to get tiers 1, 2 and 3.
6. **Record all three with the label**, and write next to each recurring decision which tier it uses.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northbank Reformer is a Pilates studio that sells a three-class intro pack and then a monthly membership. The owner, Priya, wants February's CAC.

The ad platform reports 41 conversions (the actions it counts as results) for February. Priya instead traces February's trial bookings through to the end of March: 38 became members. Six of those had been members before. **New customers: 32.**

| Cost block | Items | Amount | Running total | CAC |
| --- | --- | --- | --- | --- |
| Tier 1 | Ad spend | $3,200 | $3,200 | **$100.00** |
| Tier 2 | Freelance ad manager $800, video shoot $400, booking and landing page tools $240 | $1,440 | $4,640 | **$145.00** |
| Tier 3 | Front-desk time on trials, 40 hours at $22 = $880; instructor sign-up bonus, 32 at $25 = $800; intro pack discount, 48 packs at $40 off = $1,920 | $3,600 | $8,240 | **$257.50** |

Three decisions, three tiers:

- **Which of two ad sets to keep?** Tier 1. Both share the same freelancer, tools and front desk.
- **Is paid social better than the local flyer drop?** Tier 2. The flyer has printing and distribution costs but no freelancer fee, so media-only would mislead.
- **Can the studio afford to open a second room on this acquisition engine?** Tier 3. A member's first two months of gross profit must be set against $257.50, not $100.

Had Priya divided by the platform's 41 conversions, tier 1 would have read $78. That figure is flattering and wrong twice: it includes returning members and conversions that never became members.

## Common Mistakes

- **Quoting the platform's cost per conversion as CAC.** It is at best a tier 1 figure with an unverified denominator. Recount customers from your own records.
- **Comparing channels on media-only cost.** A channel that needs heavy creative or an agency looks cheaper than it is. Use tier 2.
- **Leaving out the discount.** A half-price first month is an acquisition cost. Put it in tier 3 or in first-period profit.
- **Dividing this month's spend by this month's customers** when the sales cycle is longer than a few days. Match spend to the cohort it produced.
- **Changing what is counted between months.** A CAC trend only means something if the tier and the rules stay fixed. Keep the label on every figure.

## Action Step

Take last full month's records and build the three-row table above: media, then agency, creative and tools, then people time, commissions and discounts. Divide each running total by your count of first-time customers and write down all three figures with the label. Circle the one you have been calling "CAC" until now.

## Quiz

### Q1. You are deciding whether your subscription price leaves enough room to keep acquiring customers profitably. Which CAC should you use?
- [ ] Media-only, because it is the most precise number and comes straight from the platform
- [ ] Paid-loaded, because salaries are a fixed cost
- [ ] Whichever is lowest, to give the plan the best chance
- [x] Fully loaded, because viability needs every acquisition cost

**Why:** Viability decisions compare what a customer costs with what a customer is worth, so team time, commissions and acquisition discounts all belong in the figure.

### Q2. An ad platform reports 120 conversions last month. Your order records show 30 of them were existing customers buying again. Spend was $6,000. What is media-only CAC?
- [ ] $50, because the platform recorded 120 conversions
- [x] About $67, because only the 90 first-time customers count
- [ ] $200, because only the repeat buyers were caused by the ads
- [ ] It cannot be calculated without salary data

**Why:** CAC counts new customers only. $6,000 divided by 90 is $66.67; salaries are not part of the media-only tier.

### Q3. Your buyers typically take about a month from first inquiry to purchase, and you doubled ad spend in April. If you divide April spend by April's new customers, what happens?
- [x] CAC looks worse than it is, because April's customers came mostly from March's spend
- [ ] CAC looks better than it is, because more ads always mean more same-month customers
- [ ] Nothing changes, because the two errors cancel out
- [ ] CAC becomes fully loaded automatically

**Why:** The doubled spend has not yet produced its customers, so the numerator jumps before the denominator does. Matching spend to the cohort it generated removes the distortion.
