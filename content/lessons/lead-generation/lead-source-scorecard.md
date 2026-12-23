---
id: "lead-generation/lead-source-scorecard"
title: "The Lead Source Scorecard: Compare Channels on Customers, Not Cost Per Lead"
track: "lead-generation"
module: 5
order: 5
level: "intermediate"
summary: "Build a one-page scorecard that ranks each lead source by qualified leads, customers and gross profit, with your hours counted and attribution gaps handled honestly."
objectives:
  - "Build a scorecard row for each lead source that follows leads through to gross profit"
  - "Add a self-reported source question and reconcile it with platform reports using a fixed rule"
  - "Decide where to move hours and budget based on gross profit per lead after all costs"
builds_on:
  - "Established practice: tracking cost per lead by channel to decide where time and budget go"
tags: ["lead-scorecard", "attribution", "cost-per-lead", "lead-quality", "measurement"]
updated: "2026-12"
---

## The Core Idea

Cost per lead tells you what you paid for a name. It says nothing about whether that name ever became a customer. Rank your sources by it and you will steadily move money toward whichever channel produces the most people who never buy. Follow each source through to gross profit instead, and the ranking often reverses.

## The Baseline

The standard way to compare channels is cost per lead: divide what you spent on a source by the leads it produced, then favor the cheapest. It is popular for good reasons. The number is available within days, ad platforms report it as standard, and it does catch real problems such as a campaign whose costs have doubled.

It has two blind spots. It stops at the form, so a source of cheap, unqualified leads looks like a winner. And it counts only cash, so a channel that eats 30 of your hours a month appears to be free.

## The Upgrade

Replace the single number with one row per source that runs from lead to profit.

### The scorecard

| Column | How to get it |
| --- | --- |
| Leads | Count by source for one calendar month |
| Qualified leads | Those meeting your qualified-lead definition |
| Customers | Leads from that month who bought |
| Total cost | Cash spent + hours x your hourly rate |
| Cost per qualified lead | Total cost / qualified leads |
| Lead-to-customer rate | Customers / leads |
| Days to close | Median days from lead to purchase |
| Gross profit per lead | Gross profit from those customers / leads |

**Gross profit per lead** is the column to rank by. It folds volume, quality and customer value into one figure you can set directly against what a lead costs you.

Two rules keep it honest:

- **Score by cohort.** Judge the leads that arrived in a given month, and wait until at least your typical days to close have passed before reading the row. Otherwise slow-closing sources look worse than they are.
- **Price your hours.** Use what you would pay someone to do the work.

### Fixing the attribution gap

Platform reports now miss a lot. Privacy settings, cross-device journeys and private sharing can all break the trail, and a platform's default reporting tends to favor its own contribution. Add one required free-text question to your form or first call: **How did you hear about us?** Free text, because a dropdown makes it easy to click the first option without thinking.

Then reconcile with a fixed rule:

```text
1. Self-report names a source and the platform agrees     -> credit that source.
2. Self-report names a source and the platform disagrees  -> credit the self-reported source
                                                             as the origin; note the platform
                                                             as the capture point.
3. Self-report is blank or vague ("online", "a friend")   -> use platform data.
4. Neither is usable                                      -> put it in an Unknown row.
5. If Unknown exceeds 20 percent of leads, fix the question before trusting the scorecard.
```

Rule 2 reflects a common pattern: someone hears about you from a person, searches your name and clicks an ad. The ad captured the lead. It did not create it.

## How to Apply It

1. **Pick a closed month** far enough back that most of its leads have had time to buy.
2. **List every source**, including referrals and an Unknown row.
3. **Fill in leads, qualified leads and customers** for each from your CRM or spreadsheet.
4. **Add cash spent and hours worked** per source, and convert hours at your rate.
5. **Calculate the four derived columns.**
6. **Apply the reconciliation rule** to any lead where self-report and platform data conflict, and move it.
7. **Rank by gross profit per lead**, compare with cost per lead, and write one reallocation: hours or budget moved from the bottom row toward the top.

## Worked Example

*Hypothetical business; numbers are illustrative.* Summit Prep offers exam tutoring packages for secondary school students. Gross profit per enrolled student is $900. The owner values her time at $50 an hour. Here is September, read at the end of October, after reconciliation.

| Source | Leads | Qualified | Customers | Cash | Hours | Total cost |
| --- | --- | --- | --- | --- | --- | --- |
| Search ads | 120 | 30 | 6 | $2,400 | 6 | $2,700 |
| Posts in parent groups | 40 | 22 | 8 | $0 | 30 | $1,500 |
| School counselor referrals | 14 | 12 | 7 | $150 | 8 | $550 |

| Source | Cost per lead | Cost per qualified lead | Lead-to-customer | Days to close | Gross profit per lead |
| --- | --- | --- | --- | --- | --- |
| Search ads | $22.50 | $90 | 5% | 9 | $45 |
| Posts in parent groups | $37.50 | $68 | 20% | 21 | $180 |
| School counselor referrals | $39 | $46 | 50% | 6 | $450 |

On cost per lead, search ads win. On cost per qualified lead, lead-to-customer rate and gross profit per lead, they come last. Net of total cost, ads leave $2,700 of gross profit on $2,700 spent, while counselor referrals leave $5,750 on $550.

The reconciliation mattered too. The ad platform reported 8 enrollments. Two of those parents wrote that a school counselor had recommended Summit Prep and they then searched for it, so under rule 2 both moved to the counselor row.

Her reallocation: cut the ad budget by a third, keeping only the searches that include her business name or exam-specific terms, and spend four more hours a month visiting counselors at three additional schools. The content posts stay as they are. She will not cancel ads outright, because they close fast and the counselor channel has a limited number of schools.

## Common Mistakes

- **Reading the scorecard too early.** A source with a 21-day close looks dead at day 10. Wait out the cohort.
- **Leaving your hours at zero.** Free channels are paid for in time. Price it, or you cannot compare them with paid ones.
- **Trusting platform conversions as the full story.** Add the self-reported question and apply the rule every month.
- **Killing a source on one month of small numbers.** With 14 leads, two customers either way swings the rate. Look at three months before making a large cut.
- **Hiding the Unknown row.** If a fifth of your leads have no source, the rest of the table is a guess.

## Action Step

Add a required free-text field, "How did you hear about us?", to your main lead form or to the first line of your call notes. Then create a spreadsheet with the eight scorecard columns and one row per source, and fill in last month's leads and customers from memory or records. The gaps you cannot fill are your tracking to-do list.

## Quiz

### Q1. Source A has a $12 cost per lead and a 2 percent lead-to-customer rate. Source B has a $45 cost per lead and a 20 percent rate. Gross profit per customer is $1,000 for both. Which deserves more budget?
- [ ] Source A, because its leads cost about a quarter as much, so the same budget buys nearly four times as many
- [ ] Neither can be compared without knowing click costs
- [ ] Source A, because volume matters more than rate
- [x] Source B, because each of its leads earns $200 in gross profit against $20 for A

**Why:** Gross profit per lead minus cost per lead is $155 for B and $8 for A. The cheaper lead is the worse purchase.

### Q2. A new customer writes that a friend recommended you. Your ad platform shows the same person clicked an ad before filling in the form. How should the lead be credited?
- [x] To referral as the origin, with the ad noted as the capture point
- [ ] To the ad, because platform data is objective
- [ ] Split evenly between the two
- [ ] To Unknown, because the two records conflict

**Why:** The reconciliation rule credits a specific self-reported source as the origin when it conflicts with the platform. The ad caught demand that the referral created.

### Q3. It is the 8th of the month. Last month's content leads show a 3 percent lead-to-customer rate, and your content leads normally take about 25 days to buy. What should you conclude?
- [ ] Content has stopped working, and its hours should move to a faster-closing source
- [ ] The rate is final because the month has closed
- [x] Nothing yet; the cohort has not had its normal time to close
- [ ] Content leads should be scored on cost per lead only

**Why:** Scoring by cohort means waiting at least the typical days to close. Many of last month's leads are still inside their normal buying window.
