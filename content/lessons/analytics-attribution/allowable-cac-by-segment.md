---
id: "analytics-attribution/allowable-cac-by-segment"
title: "Allowable CAC: Set a Spending Ceiling for Every Segment Before the Auction Does"
track: "analytics-attribution"
module: 3
order: 4
level: "intermediate"
summary: "Calculate the most you can pay for a customer in each segment from payback-window gross profit, a reinvestment share and an uncertainty haircut, then keep it current."
objectives:
  - "Calculate allowable CAC per segment from gross profit earned inside the payback window"
  - "Set a reinvestment share and an attribution-uncertainty haircut with stated reasoning"
  - "Compare actual CAC with the ceiling per segment and refresh the ceilings quarterly"
builds_on:
  - "Direct-response maxim widely credited to Dan Kennedy: the business that can spend the most to acquire a customer wins"
  - "Established direct-marketing practice: setting an allowable acquisition cost"
tags: ["allowable-cac", "segmentation", "unit-economics", "payback", "bidding"]
updated: "2026-12"
---

## The Core Idea

If you have not decided what a customer is worth paying for, the ad auction decides for you, and it has no reason to decide in your favor. One company-wide CAC target does not solve this. It overpays for your weakest customers and underbids for your best. Set a ceiling per segment, from your own numbers, before the money goes out.

## The Baseline

A maxim widely credited to Dan Kennedy holds that the business able to spend the most to acquire a customer wins. The reasoning is sound: if a customer is worth more to you than to a competitor, you can outbid them for attention, accept channels they cannot make work, and keep growing where they stall.

Direct marketers have long worked with a number that expresses the same idea, the allowable acquisition cost: the most you will pay to win one customer, fixed in advance and used to judge every list, mailing and campaign.

The maxim has two gaps. "Able to spend" is easy to confuse with "willing to spend", and a business that outbids rivals with money it will not earn back for three years can win the auction and run out of cash. And most businesses apply a single allowable figure across customers whose value differs several times over.

## The Upgrade

### The formula

**Allowable CAC** = gross profit per customer inside your payback window × reinvestment share × (1 − uncertainty haircut)

Each term closes a specific gap.

**Gross profit inside the payback window.** Not lifetime value. Count only the gross profit an average customer in the segment produces within the period you can afford to wait, taken from observed cohorts. If your cash allows six months, profit arriving in month fourteen cannot fund this purchase.

**Reinvestment share.** Gross profit also has to cover fixed overhead and leave something over. A simple way to set it:

Reinvestment share = 1 − (fixed overhead as a share of gross profit + profit you intend to keep as a share of gross profit)

If overhead takes 30% of gross profit and you want to keep 10%, the most you can reinvest is 60%.

**Uncertainty haircut.** Your CAC figure for a segment is only as good as the tracking behind it. If some customers credited to paid marketing would have arrived anyway, true cost per incremental customer is higher than reported. Reduce the ceiling in proportion to how weak the evidence is:

| Evidence behind the segment's CAC | Suggested haircut |
| --- | --- |
| Checked with a holdout or lift test | 0-10% |
| Reconciled to backend records, source captured directly (CRM, sales call, survey) | 10-20% |
| Platform-reported attribution only | 25-40% |

These ranges are judgment calls to start from, not benchmarks. What matters is that the discount exists and that better measurement earns a higher ceiling.

### Why per segment

Calculate a separate ceiling wherever gross profit per customer differs meaningfully: by product line, by customer type, by plan. Three to six segments is usually enough; beyond that, each has too few customers for a stable figure.

### Keeping it current

Refresh quarterly from the latest cohort data. Change a ceiling only when the recalculated figure has moved by more than about 10%, so bids are not chasing noise.

## How to Apply It

1. **State your payback window** in months, based on your cash position.
2. **Choose segments** you can both identify in your records and target separately in campaigns.
3. **Pull cohort data per segment:** average gross profit per customer earned inside the window, using customers old enough to have completed it.
4. **Set the reinvestment share** from overhead and intended profit.
5. **Assign a haircut per segment** from the evidence table and write the reason beside it.
6. **Calculate allowable CAC** for each segment and place actual CAC next to it.
7. **Act on the gaps.** Above the ceiling: lower bids, narrow targeting or fix the offer. Well below the ceiling with volume constrained: raise bids or budget in steps.
8. **Put a quarterly refresh in the calendar** with a named owner.

## Worked Example

*Hypothetical business; numbers are illustrative.* Cogwheel Cycle Works repairs and services bicycles from one workshop and has run all advertising to a single target of $120 per new customer. Blended CAC is $118, so the owner believes acquisition is on plan. Cash allows a six-month payback window. Overhead takes about 30% of gross profit and he wants to keep 10%, so the reinvestment share is 60%.

Individual riders come from ads and are counted from platform reports, so they take a 25% haircut. Fleet accounts, for courier and delivery firms, come through a sales call where the source is asked and logged, so they take 10%.

| Segment | Gross profit in 6 months | Reinvest | Haircut | Allowable CAC | Actual CAC |
| --- | --- | --- | --- | --- | --- |
| One-off repair | $90 | 60% | 25% | $40.50 | $95 |
| Rider service plan | $180 | 60% | 25% | $81.00 | $105 |
| Fleet contract | $900 | 60% | 10% | $486.00 | $310 |

The single $120 target was wrong in both directions.

**One-off repairs** cost $95 to win and can support $40.50. Every one loses money inside the window. He stops bidding on urgent repair search terms as a standalone offer and reworks the landing page so the repair is presented as the first visit of a service plan.

**Service plans** are over the ceiling by $24. That is close enough to work on: he narrows ad targeting to riders near the workshop to cut wasted clicks and tests a first-visit offer that requires plan sign-up.

**Fleet contracts** cost $310 against a ceiling of $486. The campaign had been capped because its CAC looked alarming next to $120. He raises the budget in steps, watching whether CAC stays under the ceiling as volume grows.

In the next quarter's refresh, fleet gross profit comes in at $870, a 3% change, so the ceiling stays where it is.

## Common Mistakes

- **Using lifetime value in the formula.** Profit that arrives after your payback window cannot pay for acquisition today. Use in-window gross profit.
- **Setting the reinvestment share at 100%.** That funds growth with money owed to rent and payroll. Derive the share from overhead and intended profit.
- **Skipping the haircut because the platform number looks precise.** Decimal places are not evidence. Discount by how the figure was measured.
- **Segmenting by something you cannot target.** A ceiling is only useful if a campaign can be pointed at that segment. Choose segments that exist in both your records and your ad accounts.
- **Calculating once and leaving it for years.** Prices, costs and retention shift. Refresh each quarter.

## Action Step

Pick your two most different customer segments. For each, write down gross profit per customer inside your payback window, your reinvestment share, and a haircut from the evidence table with one line of reasoning. Calculate both allowable CACs and write the actual CAC beside each.

## Quiz

### Q1. A segment earns $400 of gross profit per customer inside your payback window. You reinvest 50% and its CAC is known only from platform reports, so you apply a 30% haircut. What is the allowable CAC?
- [ ] $200
- [x] $140
- [ ] $280
- [ ] $80

**Why:** $400 × 0.50 × (1 − 0.30) = $140. The $200 answer forgets the haircut for weak evidence.

### Q2. Your blended CAC is exactly on the company-wide target. What does that tell you about each segment?
- [ ] Every segment is being acquired profitably
- [ ] The target should be raised so the business wins more auctions against rivals
- [ ] Segment analysis is unnecessary this quarter
- [x] Very little; the average can hide segments far over or under

**Why:** Segments differ in gross profit per customer, so one average can hide overpaying for low-value customers and underinvesting in high-value ones.

### Q3. A competitor is clearly outbidding you for the same customers. Following the maxim, a colleague proposes matching their bids. What should you check first?
- [x] Whether the higher bid is still under your allowable CAC for that segment, and if not, what would raise in-window gross profit
- [ ] Whether the competitor has a larger total budget
- [ ] Whether your average ROAS is above the industry norm
- [ ] Nothing, because whoever spends the most wins

**Why:** The maxim rewards being able to afford more, not simply bidding more. The ceiling comes from your own in-window gross profit, so the route to outbidding is raising that figure, not ignoring it.
