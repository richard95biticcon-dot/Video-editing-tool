---
id: "analytics-attribution/conversion-lag-maturity-rule"
title: "Conversion Lag: Stop Judging Campaigns Before Their Sales Have Arrived"
track: "analytics-attribution"
module: 3
order: 5
level: "intermediate"
summary: "Build a lag curve from your own orders and use it to decide when campaign data is mature enough to act on and how to read it before then."
objectives:
  - "Build a conversion lag curve showing what share of eventual orders has arrived by each day after the click"
  - "Apply a three-zone maturity rule before pausing or scaling a campaign"
  - "Correct immature data with a lag factor and match revenue to the date of the spend that produced it"
builds_on:
  - "Established practice: time-to-conversion (time lag) reports showing the days between a first visit or click and the purchase"
tags: ["conversion-lag", "campaign-evaluation", "cohorts", "roas", "decision-rules"]
updated: "2026-12"
---

## The Core Idea

Spend is recorded the day it happens. The sales it produces trickle in for days or weeks afterwards. Any report covering recent spend is therefore comparing a complete cost with an incomplete result, and it will always make new campaigns look worse than they are. Measure how long your sales take to arrive, and you can tell an unfinished campaign from a failing one.

## The Baseline

Many analytics and ad tools offer a time-to-conversion report. It groups purchases by how many days passed between a person's first recorded visit or ad click and their order: same day, one day, two to seven days, and so on.

Marketers typically look at it once, note that a share of buyers take more than a week, and draw a general conclusion that patience is needed. The report is treated as a description of customers. It rarely changes what anyone does on a Monday morning when last week's campaign shows a poor return.

## The Upgrade

Turn the description into four working parts.

### 1. The lag curve

Rearrange the same data cumulatively. For each day after the click, what share of the orders that will eventually arrive has already arrived?

| Days since click | Share of eventual orders arrived |
| --- | --- |
| 0 | 30% |
| 3 | 50% |
| 7 | 68% |
| 14 | 85% |
| 30 | 100% |

(Illustrative shape; yours will differ.) Choose a window that ends the curve, such as 30 or 60 days, and treat orders inside it as the full count. Build separate curves where behavior clearly differs: by price band, or prospecting versus retargeting.

### 2. The maturity rule

Decide in advance what you are allowed to do at each stage:

| Zone | Share arrived for the cohort | Permitted action |
| --- | --- | --- |
| Too early | Under 40% | No verdict on results. Check delivery only: is it spending, are clicks landing, is tracking firing. |
| Directional | 40% to 80% | Read with the correction factor. Budget changes of 20% or less. No pausing, no doubling. |
| Mature | Over 80% | Pause, scale or restructure on the numbers. |

The thresholds are starting settings; tighten or loosen them to suit your volume. A campaign that is broken, as opposed to underperforming, can be fixed at any time.

### 3. The correction factor

**Expected final orders** = orders observed so far ÷ share arrived at the cohort's average age

A cohort averaging seven days old with 17 orders, on the curve above, projects to 17 ÷ 0.68 = 25. Treat this as an estimate with wide error, especially below about 20 observed orders. It is there to stop a premature pause, not to justify a large bet.

### 4. Match revenue to spend date

Group results by the date of the click or spend, not the date of the order. Order-date reporting misleads in both directions. While a campaign is ramping up, this week's large spend is set against sales from last week's smaller spend, so return looks poor. When you cut spend, late orders from earlier clicks land against a tiny cost, so return looks superb just as you turn it off.

One honest limit: tracking loses some long-delay buyers when cookies expire or people switch devices, so any measured curve is somewhat shorter than the truth. Treat your maturity day as a minimum.

## How to Apply It

1. **Export orders with two dates:** the order date and the first tracked click or visit date. For lead generation, use lead date and sale date from the CRM.
2. **Calculate days between** for each order and count orders at each lag.
3. **Convert to cumulative shares** of all orders inside your chosen window. Aim for a couple of hundred orders; with fewer, use wider buckets such as weeks.
4. **Mark two days on the curve:** where the share passes 40% and where it passes 80%.
5. **Write the maturity rule** using those two days and share it with everyone who can change a budget.
6. **Rebuild campaign reports by click-date cohort,** usually weekly, with a column for average cohort age and one for corrected orders.
7. **Refresh the curve twice a year** and after any large change in price, offer or channel mix.

## Worked Example

*Hypothetical business; numbers are illustrative.* Alder & Ash sells made-to-order standing desks at an average of $900. Buyers measure their space, compare options and often ask a partner or employer before ordering. Break-even ROAS is 2.2.

The marketing manager exports 400 recent orders and builds the curve: 30% arrive the day of the click, 50% by day 3, 68% by day 7, 77% by day 10, 85% by day 14 and 100% by day 30. The 40% mark falls on day 2 and the 80% mark on day 12.

A new prospecting campaign has run for two weeks. On Monday morning she reads it by click-week cohort:

| Click week | Spend | Average age | Orders so far | Raw ROAS | Share arrived | Corrected orders | Corrected ROAS |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Week 1 | $4,000 | 10 days | 9 | 2.03 | 77% | 11.7 | 2.63 |
| Week 2 | $4,000 | 3 days | 5 | 1.13 | 50% | 10.0 | 2.25 |

Read raw, the campaign is at 1.58 overall, far under the 2.2 break-even, and her manager wants it paused. Read with the rule, both cohorts sit in the directional zone, where pausing is not permitted. Corrected, week 1 clears break-even and week 2 is roughly on it, on small counts.

Her decision: hold the budget, and review week 1 on Thursday when it passes day 12 and becomes mature. On Thursday week 1 stands at 11 orders, a ROAS of 2.48 with more still to come. The campaign stays on. Had week 1 matured at 8 orders, the same rule would have supported pausing it without argument.

## Common Mistakes

- **Pausing on three days of data for a product people take two weeks to buy.** Look up the cohort's zone before acting.
- **Using a lag curve from a generic source.** Lag depends on price, product and audience. Build it from your own orders.
- **Treating the corrected figure as a forecast to bank.** It is a rough estimate on a small count. Use it to defer a decision, then confirm at maturity.
- **Reporting by order date while changing budgets.** Ramp-ups look bad and cuts look brilliant. Report by click or spend date.
- **Letting the rule protect a campaign that is plainly broken.** A dead link or zero delivery needs fixing now; maturity applies to judging results only.

## Action Step

Export your last 200 or so orders with first-click date and order date. Count how many arrived within 0, 3, 7, 14 and 30 days, convert the counts to cumulative percentages, and write down two numbers: the day your curve passes 40% and the day it passes 80%.

## Quiz

### Q1. Your curve shows 60% of eventual orders arrive by day 5. A cohort with an average age of five days has 12 orders. What is the sound reading?
- [ ] The campaign will finish with exactly 20 orders, so scale it now
- [ ] It has 12 orders and should be judged on 12
- [x] It projects to about 20 orders; treat that as directional and limit any budget change until the cohort matures
- [ ] The data is too early to look at for any purpose

**Why:** 12 ÷ 0.60 = 20, but at 60% arrived the cohort is in the directional zone, where the corrected figure guides small moves and no large ones.

### Q2. You cut a campaign's budget by 70% and the following week its order-date ROAS jumps sharply. What most likely happened?
- [x] Late orders from earlier, larger spend landed against the new small spend
- [ ] The smaller budget reached only the best audience, proving the cut was right
- [ ] The platform rewarded the account for lower spend
- [ ] Conversion lag shortened because of the budget change

**Why:** With order-date reporting, delayed sales from last week's clicks are divided by this week's reduced cost, flattering the ratio. Cohorting by click date removes the illusion.

### Q3. A campaign launched yesterday shows spend but no clicks reaching the landing page. Under the maturity rule, what should you do?
- [ ] Wait until the cohort passes 80% arrived before touching anything
- [ ] Apply the correction factor to estimate final orders
- [ ] Raise the budget by 20% to gather data faster
- [x] Investigate and fix it immediately, because the rule delays verdicts on results, not repairs to delivery

**Why:** The too-early zone forbids judging performance, but it explicitly calls for checking that the campaign is delivering and tracking correctly.
