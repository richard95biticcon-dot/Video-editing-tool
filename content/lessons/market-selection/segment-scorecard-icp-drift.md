---
id: "market-selection/segment-scorecard-icp-drift"
title: "The Segment Scorecard: Measure Whether You Picked the Right Customers"
track: "market-selection"
module: 5
order: 5
level: "intermediate"
summary: "Track five numbers per segment every quarter, apply a gap rule before re-ranking, and check whether the customers you won match the ICP you wrote."
objectives:
  - "Calculate win rate, time to close, acquisition cost, retention and referral share for each segment"
  - "Apply a gap rule that stops you re-ranking segments on noise"
  - "Run an ICP-drift check and decide whether to fix the targeting or the profile"
builds_on:
  - "Established practice: segment and cohort comparison, measuring acquisition cost, conversion and retention separately for each customer group"
tags: ["icp", "segmentation", "scorecard", "metrics", "market-selection"]
updated: "2026-12"
---

## The Core Idea

An ICP is a bet about which customers are best for you, and a bet should be checked against results. Five numbers per segment, reviewed four times a year, show whether the customers you chose are easier to win, cheaper to reach and longer to stay than the ones you passed over. Without that check, the profile becomes a belief nobody is allowed to question.

## The Baseline

Analysts have long warned against running a business on blended averages. A single conversion rate or acquisition cost mixes together groups that behave very differently, so a strong group can hide a failing one. The established remedy is to split the numbers: by **segment** (a type of customer) and by **cohort** (customers who started in the same period). Compared side by side, the groups reveal where money is made and lost.

This is sound, standard practice in subscription and e-commerce analytics. It is also usually left in a dashboard, with no rule for what size of difference should change a decision.

## The Upgrade

Three additions turn the comparison into a routine for testing your market choice.

**1. A fixed scorecard of five numbers.** Each covers a different stage, so a segment cannot look good by excelling at only one.

| Number | How to calculate it | What it tells you |
| --- | --- | --- |
| Win rate | Deals won / (won + lost) among qualified prospects | How well the offer fits |
| Time to close | Median days from first conversation to payment | How urgent the need is |
| Acquisition cost | Sales and marketing spend on the segment / new customers | How reachable they are |
| Retention | Share of customers from a year ago still buying | Whether they get the result |
| Referral share | New customers who came through an existing one / all new customers | Whether the segment talks to itself |

Retention looks backwards by a year, so it lags. Read it as confirmation, not as an early signal.

**2. A gap rule.** Small segments produce jumpy numbers. Re-rank your segments only when all three conditions hold:

```text
- Sample: each segment has at least 10 decided deals (won + lost) in the period.
  If not, combine quarters until it does.
- Size:   the challenger beats your current ICP segment by a quarter or more
          on at least 3 of the 5 numbers.
- Repeat: the same thing happens two quarters running.
```

This is a working rule to slow down hasty decisions, not a statistical test. With very few deals, lengthen the period instead of loosening the rule.

**3. The ICP-drift check.** Once a quarter, list every new customer and mark whether they match the written ICP.

```text
ICP match rate = new customers matching the ICP / all new customers
```

If the rate falls below about six in ten, look at how the non-matching customers score:

| Off-ICP customers score... | Meaning | Action |
| --- | --- | --- |
| Worse than the ICP segment | Your targeting has wandered | Fix the channels and messages bringing them in |
| As well or better | The market is telling you something | Treat them as a challenger segment under the gap rule |

Tracking is patchier than it used to be, and ad platforms often cannot tell you which segment a buyer belongs to. Do not rely on them for this. Record the segment yourself at the moment of sale, in your customer database or a spreadsheet, and ask every new customer how they heard of you.

## How to Apply It

1. **Name two to four segments** in words anyone on the team would apply the same way.
2. **Add a segment field** to every deal, won or lost, and fill it in for last quarter.
3. **Calculate the five numbers per segment.** Estimate spend by segment from the channels that mainly serve each.
4. **Check the sample condition** and combine quarters where needed.
5. **Compute the ICP match rate** for last quarter's new customers.
6. **Apply the gap rule and the drift table.** Write one sentence: confirm, watch or re-rank.
7. **Put the review in the calendar** for the first week of each quarter and keep past scorecards together.

## Worked Example

*Hypothetical business; numbers are illustrative.* Signal Safety Training sells on-site first-aid courses to workplaces. Its written ICP is care homes, chosen two years ago because staff turnover means constant retraining. Nurseries and construction subcontractors also buy.

Third-quarter scorecard:

| | Care homes (ICP) | Nurseries | Construction |
| --- | --- | --- | --- |
| Decided deals | 30 | 21 | 8 |
| Win rate | 30% | 48% | 38% |
| Time to close | 41 days | 12 days | 25 days |
| Acquisition cost | $420 | $180 | $300 |
| Retention | 62% | 68% | 40% |
| Referral share | 11% | 40% | 0% |

Construction has only eight decided deals, so it is set aside and will be combined with next quarter.

Nurseries meet the sample condition. They beat care homes by more than a quarter on win rate, time to close, acquisition cost and referral share: four of five. Retention is higher too, but by less than a quarter, so it does not count. The second-quarter scorecard showed the same pattern on three numbers. All three conditions hold.

The drift check agrees. Of 22 new customers last quarter, 9 were care homes, a match rate of 41 percent, and the 10 nurseries score better. This is not wandering targeting. It is a stronger segment arriving by referral, largely because nursery managers know one another through local networks.

The decision: nurseries become the primary segment, the ICP page is rewritten for them, and care homes move to second place with no new ad spend. The owner notes one thing to watch next quarter, whether nursery acquisition cost stays low once referrals are supplemented with paid outreach.

## Common Mistakes

- **Reading the blended average.** A healthy overall win rate can hide a segment you lose almost every time. Always split.
- **Re-ranking after one good month.** Apply all three conditions. One large deal can swing a small segment.
- **Recording segments only for wins.** Without lost deals you cannot calculate a win rate at all.
- **Defending the ICP when drift says otherwise.** If off-profile customers keep outperforming, the page is wrong, not the customers.
- **Judging on retention alone.** It arrives a year late. Use the four faster numbers to act and retention to confirm.

## Action Step

Take every deal you won or lost last quarter and add one column: segment. Count won and lost per segment, work out each win rate, and then calculate your ICP match rate for the new customers. Write down the one number that surprised you most.

## Quiz

### Q1. A new segment shows a far higher win rate than your ICP segment this quarter, based on six decided deals. What should you do?
- [ ] Re-rank immediately; the difference is large
- [x] Combine it with further quarters until there are at least ten decided deals, then compare again
- [ ] Ignore the segment permanently because it is small
- [ ] Rewrite the ICP to include both segments equally, since the new one has shown it can win deals at a far higher rate

**Why:** Six deals fails the sample condition. The rule says to lengthen the period, not to act on a jumpy number or dismiss it.

### Q2. Your ICP match rate drops to 40 percent, and the off-ICP customers close slower, cost more to win and rarely refer. What is the right reading?
- [ ] The ICP is out of date and should be rewritten around the new customers, since they are now the majority
- [ ] The scorecard is unreliable and should be abandoned
- [ ] Nothing needs to change while revenue is growing
- [x] Targeting has wandered, so fix the channels and messages attracting them

**Why:** Low match plus worse scores means you are pulling in the wrong people. The profile is fine; the targeting needs correcting.

### Q3. Why does the scorecard use five numbers instead of win rate alone?
- [x] Each number covers a different stage, so a segment that is easy to win but costly to reach or quick to leave is exposed
- [ ] More numbers always make a decision more accurate
- [ ] Win rate cannot be calculated for small businesses
- [ ] Ad platforms report the other four numbers automatically

**Why:** A segment can excel at one stage and fail at another. Covering fit, urgency, reach, retention and word of mouth shows the whole relationship.
