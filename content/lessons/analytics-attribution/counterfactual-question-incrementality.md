---
id: "analytics-attribution/counterfactual-question-incrementality"
title: "The Counterfactual Question: Separate What Marketing Caused From What It Watched"
track: "analytics-attribution"
module: 7
order: 1
level: "intermediate"
summary: "Label every figure in your marketing report by the kind of evidence behind it, then calculate incremental conversions, incremental ROAS and cost per incremental customer."
objectives:
  - "Label each figure in a marketing report as association, intervention or counterfactual evidence"
  - "Calculate incremental conversions, incremental ROAS and cost per incremental customer from a comparison group"
  - "Apply a rule for which budget decisions need at least intervention-level evidence"
builds_on:
  - "Judea Pearl and Dana Mackenzie — The Book of Why: the ladder of causation (association, intervention, counterfactuals)"
tags: ["incrementality", "causation", "incremental-roas", "evidence-grading", "reporting"]
updated: "2026-12"
---

## The Core Idea

Every sentence that says marketing "drove" or "generated" sales is secretly a claim about a world you never saw: the one where you did not spend the money. Most reports make that claim using numbers that only show marketing was present when a sale happened. Sort your figures by the kind of evidence behind them and you will know which ones can carry a budget decision and which ones cannot.

## The Baseline

In *The Book of Why*, Judea Pearl and Dana Mackenzie describe a ladder of causation with three rungs.

- **Association (seeing).** You observe that two things occur together. People who saw the ad bought more often than people who did not.
- **Intervention (doing).** You deliberately change something and watch what follows. You show the ad to one randomly chosen group, withhold it from another, and compare.
- **Counterfactuals (imagining).** You reason about what would have happened to the same people under a different choice. Would these particular buyers have bought without the ad?

Their central argument is that no amount of rung-one data, however large or cleverly analyzed, answers a rung-two or rung-three question by itself. Climbing requires either an intervention or explicit causal assumptions you can defend.

## The Upgrade

The ladder is a way of thinking. Applied to a marketing report, it becomes a labeling system, three formulas and a decision rule.

### 1. Label every figure

| Label | What produced the number | Typical examples |
| --- | --- | --- |
| **A** — association | Marketing and the sale were observed together | Platform-attributed conversions, last-click revenue, promo-code redemptions, "subscribers spend more" |
| **I** — intervention | You changed exposure on purpose and had a comparison group | Randomized holdout, geo test, platform lift study |
| **I-weak** — intervention without a control | You changed something and compared before with after | Pausing a campaign for two weeks |
| **C** — counterfactual estimate | An estimate of what would have happened otherwise, built on I-level evidence plus stated assumptions | "Of 500 retargeted orders, about 440 would have occurred anyway" |

The trap this exposes: reports routinely print an A number under a C sentence. "Retargeting generated $40,000" is a counterfactual claim resting on association evidence.

### 2. Calculate the three incremental figures

Scale the comparison group to the size of the exposed group, then:

```text
Incremental conversions  = conversions in exposed group
                           - conversions expected without marketing
Incremental ROAS (iROAS) = incremental revenue / spend
Cost per incremental customer = spend / incremental customers
```

"Expected without marketing" comes from the control group's conversion rate applied to the exposed group. Judge iROAS against your break-even return, exactly as you would judge ordinary ROAS.

### 3. The evidence rule

A-level evidence is enough for choices that are small and easy to undo: ranking creatives inside one campaign, adjusting bids, shifting a small slice of budget for a week.

Require at least I-level evidence when any one of these is true:

- The move shifts more than about a fifth of a channel's monthly budget (set your own threshold and write it down).
- The commitment is hard to reverse: an annual contract, a new hire, a new channel launch.
- The campaign mostly reaches people who were already close to buying, such as past visitors, existing customers or people searching your brand name.

If the rule calls for I-level evidence and you have none, either run the test or make the call and state in writing that it rests on association.

## How to Apply It

1. **Open your latest report and add an Evidence column.** Mark each results figure A, I, I-weak or C.
2. **Underline every causal verb** — drove, generated, delivered, produced. Next to each, write the label of the number it leans on.
3. **For any figure with a comparison group, compute the three incremental numbers** using the formulas above.
4. **List the budget decisions planned for the next quarter** and run each through the evidence rule.
5. **For decisions that fail the rule, pick one to test first**: the largest spend sitting on A-level evidence.
6. **Rewrite the causal sentences** so the wording matches the label: "was attributed" for A, "caused, according to our holdout" for I.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brasswick Pens sells fountain pens and ink online. Its monthly report has four results lines.

| Line | Reported | Label |
| --- | --- | --- |
| Retargeting ads | $5,000 spend, 500 orders, $40,000 revenue, ROAS 8.0 | A |
| Podcast sponsorship | 85 orders using the show's code | A |
| Brand search | Paused 2 weeks; total orders barely changed | I-weak |
| Email promotions | Not yet tested | A |

The owner wants to double retargeting. That move exceeds a fifth of the channel's budget and the audience is past visitors, so the rule demands I-level evidence. Brasswick runs a four-week test: of 11,000 eligible visitors, 1,000 chosen at random see no retargeting ads.

- Exposed group: 10,000 visitors, 500 orders, a 5.0% purchase rate.
- Holdout group: 1,000 visitors, 44 orders, a 4.4% purchase rate.

Expected orders without ads in the exposed group: 10,000 × 4.4% = 440. Incremental orders: 500 − 440 = 60. At an $80 average order, incremental revenue is $4,800.

- **iROAS:** $4,800 / $5,000 = 0.96, against a platform ROAS of 8.0.
- **Cost per incremental order:** $5,000 / 60 = about $83, on an $80 order.

Brasswick keeps roughly half of each order after product, shipping and fees, so its break-even return is about 2.0. At 0.96 the campaign loses money on every incremental sale. The report line becomes: "Retargeting: 60 incremental orders (C, from a randomized holdout), iROAS 0.96." Doubling is off the table; the next test is a much smaller budget aimed only at cart abandoners.

With 44 holdout orders, the estimate is rough. But the gap between 0.96 and a break-even of 2.0 is wide enough that Brasswick acts on it, and plans a longer repeat.

## Common Mistakes

- **Treating a huge sample as a higher rung.** A million attributed conversions are still association. Change the method, not the volume.
- **Calling a pause a proof.** Before-and-after comparisons absorb seasonality, promotions and weather. Label them I-weak and follow up with a control group.
- **Comparing iROAS with platform ROAS targets.** Compare it with break-even return from your margins instead.
- **Demanding experiments for everything.** Creative rankings and small reversible tweaks do not need them. Spend test effort where the rule points.
- **Dropping the label when the number travels.** A figure copied into a slide loses its caveat. Keep the letter attached wherever the number goes.

## Action Step

Take your most recent monthly or weekly marketing report. Add one column headed Evidence and label every results figure A, I, I-weak or C. Then circle the single largest spend line that carries only an A, and write one sentence naming the decision you would not make on it without a test.

## Quiz

### Q1. A report states that brand search ads drove 300 sales, based on last-click data. What is the accurate description?
- [ ] An intervention-level finding, because the ads were deliberately bought
- [x] A counterfactual claim supported only by association evidence
- [ ] A counterfactual estimate, because last-click data is precise
- [ ] An I-weak finding, because search intent is measurable

**Why:** "Drove" asserts the sales would not have happened otherwise, yet last-click data only shows the ad was present. Buying an ad is not an intervention unless exposure was varied against a comparison group.

### Q2. A holdout shows a 3.0% purchase rate among 20,000 people who received a campaign and 2.5% among the randomly withheld group. Spend was $6,000 and the average order is $90. What is the incremental ROAS?
- [ ] 9.0
- [ ] 7.5
- [ ] 0.5
- [x] 1.5

**Why:** Expected orders without the campaign are 20,000 × 2.5% = 500, against 600 actual, so 100 are incremental. That is $9,000 of incremental revenue on $6,000 of spend, or 1.5.

### Q3. Which decision can reasonably rest on association-level evidence alone?
- [x] Pausing the two weakest of six ad creatives inside one campaign for a week
- [ ] Signing a twelve-month sponsorship because code redemptions looked strong
- [ ] Tripling the retargeting budget because its platform ROAS is highest
- [ ] Cutting email promotions entirely because attributed revenue fell

**Why:** The creative swap is small and instantly reversible. The other three are large, hard to undo, or concern audiences already close to buying, which is where association misleads most.
