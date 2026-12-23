---
id: "retention-ltv/target-persuadables-not-highest-risk"
title: "Target the Persuadable, Not the Highest-Risk: Stop Wasting Retention Spend"
track: "retention-ltv"
module: 8
order: 3
level: "advanced"
summary: "Run a retention campaign with a random holdout, read the retention gap by segment, and move spend to the customers your intervention actually changes."
objectives:
  - "Explain why churn risk and responsiveness to a retention effort are different things"
  - "Run a holdout test and calculate the retention gap and cost per saved customer by segment"
  - "Use an AI or rule-based churn prediction as a list to test before spending on it"
builds_on:
  - "Eva Ascarza — Retention Futility: Targeting High-Risk Customers Might Be Ineffective (Journal of Marketing Research)"
  - "Eva Ascarza, Raghuram Iyengar and Martin Schleicher — The Perils of Proactive Churn Prevention Using Plan Recommendations (Journal of Marketing Research)"
tags: ["holdout-testing", "incrementality", "churn-prevention", "retention-campaigns", "ai-predictions"]
updated: "2026-12"
---

## The Core Idea

A retention campaign only earns its cost on customers who stay because of it. The customers most likely to leave are often not those customers: many have already decided, and no offer will move them. Aim at the people your action changes, and prove who they are with a control group.

## The Baseline

The standard playbook is to score every customer for churn risk, rank them, and send the retention offer to the top of the list. Eva Ascarza tested that logic in *Retention Futility*, using field experiments in which some customers were randomly left out of a retention campaign. She found that the customers at highest risk of leaving were not necessarily the ones whose behavior the campaign changed. Choosing targets by how much they responded to the intervention did better than choosing them by how likely they were to churn.

The underlying distinction is between two questions. Risk asks: will this person leave? Responsiveness asks: will this person behave differently if I act? A churn score answers only the first.

## The Upgrade

You can use the finding without a data science team. You need a random holdout, a few segments and a subtraction.

**Four kinds of customer.** Relative to any one retention action, every customer is one of these:

| Type | Without the action | With the action | Spend is |
| --- | --- | --- | --- |
| Persuadable | Leaves | Stays | Earning its keep |
| Sure thing | Stays | Stays | Wasted |
| Lost cause | Leaves | Leaves | Wasted |
| Sleeping dog | Stays | Leaves | Harmful |

The last row is real. In a separate field experiment at a telecom company, Ascarza and her co-authors found that proactively encouraging customers to move to a better-suited plan raised churn among those contacted. Contact can remind a passive customer that they are paying, and prompt them to reconsider.

You cannot tell which type an individual is. You can measure which segments contain more persuadables.

**The procedure.**

1. Define the action and the outcome, for example "still a paying customer 60 days later".
2. Before sending anything, randomly hold back a share of every segment, typically 10% to 20%. Random means a random number, not "the ones we did not get to".
3. Run the action on the rest.
4. For each segment, calculate:

```text
Retention gap = retention rate of treated - retention rate of holdout

Cost per saved customer = cost per treated customer / retention gap
```

5. Move spend to segments with the largest positive gap, stop spending where the gap is near zero, and stop contacting segments where it is negative.

**Guard against noise.** Small groups produce gaps by chance. Use a handful of large segments, and treat a surprising result as a reason to rerun the test, not as a finding.

**Checklist for AI churn predictions.** Many tools now produce a churn-risk list automatically. Before acting on one:

- [ ] Is the output a risk score? Then it does not say who will respond.
- [ ] Have I held out a random part of the list from the action?
- [ ] Am I comparing gaps across risk bands, including medium and low?
- [ ] Is the action something other than a discount? A discount sent to sure things is margin given away.
- [ ] Have I checked for a negative gap in any band?
- [ ] Will I rerun the test after the model or the offer changes?

## How to Apply It

1. **Choose one retention action** you already run or plan to run.
2. **Split customers into three or four segments** you can describe in a sentence: by risk band, tenure or recent usage pattern.
3. **Assign the holdout** with a random-number column in a spreadsheet, sorted within each segment.
4. **Record cost per treated customer**, including staff time and any incentive.
5. **Wait the full outcome window**, then compute the gap and the cost per saved customer for each segment.
6. **Compare that cost with what a saved customer is worth** in gross profit, and reallocate.
7. **Keep a small permanent holdout** so you can see if the effect fades.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tidewater Climbing runs two climbing gyms with 2,400 members paying $79 a month, about $60 of it gross profit. Its membership software flags "high-risk" members, and the manager has been emailing them an offer of a free coaching session. Each session costs about $12 in coach time per member contacted, averaged across those who do and do not book.

This time she holds out a random 20% of each band and measures who is still a member 60 days later.

| Segment | Members | Treated retention | Holdout retention | Gap |
| --- | --- | --- | --- | --- |
| High risk: no visit in 30 days | 400 | 62% | 64% | -2 points |
| Medium risk: visits halved | 600 | 86% | 77% | +9 points |
| Low risk: steady visits | 1,400 | 96% | 96% | 0 |

The high-risk band, where all the money had been going, shows no benefit and possibly a small harm, though with 80 members in that holdout a two-point difference is within the range of chance. What she can say is that there is no evidence the campaign helps there.

The medium band shows a nine-point gap. Cost per saved member is $12 divided by 0.09, about $133. A saved member needs to stay a little over two extra months at $60 gross profit to cover that, which looks plausible for someone who has re-engaged.

Her changes: the coaching offer moves to members whose visits are dropping, triggered while they are still coming in. Members with no visit in 30 days get a different test next quarter, a plain option to pause, again with a holdout. Low-risk members get nothing.

## Common Mistakes

- **Judging a campaign by the retention of people who received it.** Without a holdout, sure things make every campaign look effective.
- **Letting staff pick who is skipped.** That is not random, and it biases the comparison. Use a random number.
- **Spending the whole budget on the top risk band.** Test at least one band below it, where minds are less made up.
- **Reading meaning into a small cell.** Merge segments until each holdout is large enough to rerun with a similar result.
- **Treating the holdout as unfair.** You are withholding an unproven action for a short period to find out whether it helps anyone.

## Action Step

Open your next planned retention send. Add a column of random numbers to the recipient list, sort by it within each segment, and mark the first 15% as holdout. Write the outcome you will measure and the date you will measure it at the top of the sheet before anything goes out.

## Quiz

### Q1. A retention email goes to your 500 highest-risk customers and 70% of them are still customers two months later. What can you conclude?
- [ ] The email saved 350 customers
- [ ] High-risk customers respond well to email
- [ ] The churn model was wrong about the risk
- [x] Nothing about the email's effect, because there is no comparison group

**Why:** Without a randomly held-out group you cannot know how many would have stayed anyway. The effect is the gap between treated and holdout, not the raw retention rate.

### Q2. Your holdout test shows gaps of 0 points for high-risk customers, +8 for medium-risk and -3 for long-tenured customers on autopay. What should you do?
- [x] Move the action to medium-risk customers and stop contacting the autopay group with it
- [ ] Increase the offer for high-risk customers until they respond
- [ ] Send the action to everyone, since the average gap is positive
- [ ] Drop the campaign, because the highest-risk group did not respond

**Why:** Spend follows the largest positive gap. A negative gap suggests the contact may be prompting quiet customers to reconsider, so that group should be left alone and the result rechecked.

### Q3. An AI tool hands you a ranked list of customers likely to cancel. What is the best first use of it?
- [ ] Send the top 10% your largest discount immediately
- [x] Treat it as segments to test: hold out a random share of each risk band and compare gaps
- [ ] Ignore it, because predictions are never useful
- [ ] Contact only the bottom of the list, since they are safest

**Why:** A risk score says who may leave, not who will respond. Testing across bands with a holdout shows where the action changes behavior before you commit budget or margin.
