---
id: "paid-search/brand-search-incrementality-test"
title: "Find Out Whether Your Brand Search Ads Are Actually Incremental"
track: "paid-search"
module: 8
order: 3
level: "advanced"
summary: "Score the conditions that make brand ads worth paying for, run a holdout sized for a small account, and calculate what each truly added customer costs."
objectives:
  - "Assess with a five-point checklist how likely your brand ads are to add sales"
  - "Design a geographic or time-based holdout and measure it on paid plus organic totals"
  - "Calculate cost per incremental conversion and choose between cutting, keeping and a defensive setup"
builds_on:
  - "Thomas Blake, Chris Nosko and Steven Tadelis — Consumer Heterogeneity and Paid Search Effectiveness: the eBay brand keyword experiment"
tags: ["paid-search", "brand-search", "incrementality", "holdout-test", "measurement"]
updated: "2026-12"
---

## The Core Idea

Someone who types your company name was already on the way to you. The brand campaign reports that visit as a cheap conversion, but the honest question is how many of those people would have clicked your free listing one line lower. The only way to know is to switch the ads off somewhere and count what goes missing.

## The Baseline

Economists Thomas Blake, Chris Nosko and Steven Tadelis ran a large field experiment with eBay and published it as *Consumer Heterogeneity and Paid Search Effectiveness*. When eBay stopped advertising on searches for its own name, almost all of the lost paid clicks reappeared as clicks on the organic listing. The ads had been paying for visits that were coming anyway. The same study found that non-brand ads did help with people who were new to eBay or shopped there rarely, and did little for frequent customers.

The lesson usually drawn is that brand search ads are wasted money. That is a fair reading for a company in eBay's position: a household name with the top organic result for its own name.

## The Upgrade

The blind spot is transferring a result from one of the best-known names on the internet to a business whose search results page looks nothing like eBay's. Replace the borrowed conclusion with your own evidence, in three parts.

### 1. The incrementality conditions

Search your brand name on a phone and a desktop, then answer:

| Condition | Yes if... |
| --- | --- |
| Competitors on your name | Auction insights for the brand campaign shows other advertisers appearing on your brand searches |
| Weak organic coverage | Your own site is not the first organic result, or your name is a common word or shared with something else |
| Third parties in between | Resellers, marketplaces, review sites or affiliates rank for your name and would collect the click |
| Message control | You need the top result to carry something specific: a current offer, a price change, a particular page |
| Wrong organic page | For brand-plus-product searches, the organic result sends people to a poor page |

**Reading it:** zero or one yes means the ads are probably paying for existing traffic; test expecting to cut. Two or more means some real contribution is likely; test to find its size. Either way, test. The checklist sets your expectation, not your decision.

### 2. A holdout a small account can run

- **Geographic holdout** (preferred when you sell in several regions): pause brand ads in some regions, keep them in comparable others, for four weeks.
- **Time-based holdout** (single region): alternate one week on and one week off for at least six weeks, so weekly quirks even out.

Close the leaks first. Automated campaign types can pick up brand searches when the brand campaign pauses, so add brand exclusions there for the holdout.

### 3. Measure totals, not the campaign

The brand campaign's own numbers will fall to zero by definition. Measure what the business received:

```text
expected total   = control total during test x (holdout total before test / control total before test)
incremental      = expected total - actual holdout total
incremental share = incremental / paid brand conversions the holdout would have reported
cost per incremental conversion = brand spend saved in holdout / incremental
```

"Total" means all orders or leads in the region from every source, with paid and organic brand clicks from your search performance tools as a cross-check.

**Decision rule:** if cost per incremental conversion is at or below what you pay for a non-brand customer, keep the ads. If it is far above, cut them. In between, use the defensive setup: exact match on the brand name only, modest bids, and ads running only in the places or hours where a competitor appears on your name.

## How to Apply It

1. **Score the five conditions** and write down what you expect the test to show.
2. **Choose the design.** Group regions so the holdout and control had similar totals over the prior four weeks.
3. **Record the pre-period** totals for both groups.
4. **Add brand exclusions** to automated campaigns in the holdout, then pause brand ads there.
5. **Run it for the full period** without other changes to offers, prices or major campaigns.
6. **Calculate** incremental conversions, incremental share and cost per incremental conversion.
7. **Apply the decision rule**, and repeat the test once before making a large permanent cut.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pantry North delivers meal kits in six metro areas. Its brand campaign costs $4,200 a month and reports 600 signups, a cost of $7 each, against roughly $40 for a non-brand signup.

Checklist: one competitor appears on the name in two metros (yes); organic coverage is strong (no); no third parties (no); no special message (no); organic pages are fine (no). One yes, so the expectation is low incrementality.

The marketer pauses brand ads in three metros for four weeks. Before the test, the holdout metros produced 505 total signups and the control metros 500. During the test, control produces 510, of which 300 are credited to brand ads. The holdout produces 470.

- Expected holdout total: 510 x 505 / 500 = 515
- Incremental: 515 - 470 = 45
- Incremental share: 45 / 300 = 15%
- Brand spend saved in the holdout: $2,100
- Cost per incremental signup: $2,100 / 45, about $47

The $7 figure was really $47, a little worse than non-brand. That lands in the middle band, so Pantry North moves to the defensive setup: exact match brand ads at lower bids, only in the two metros where the competitor shows. A difference of 45 signups in a group of about 500 is small enough to be partly chance, so the test is scheduled again next quarter with the groups swapped.

## Common Mistakes

- **Judging by the brand campaign's own report.** It cannot show what would have happened without it. Use regional or weekly totals.
- **Leaving automated campaigns unrestricted.** They take over the brand searches and the holdout measures nothing. Add brand exclusions first.
- **Testing during a promotion or a press spike.** Unusual brand demand distorts both groups. Pick ordinary weeks.
- **Treating one short test as final.** Small accounts have noisy totals. Repeat it, ideally with groups swapped.
- **Cutting everything when a competitor sits on your name.** Keep a narrow defence where the threat is real.

## Action Step

Search your brand name on your phone and take a screenshot of the results. Score the five conditions, open auction insights for your brand campaign to confirm the first one, and write one sentence predicting your incremental share. Keep it to compare with the test result.

## Quiz

### Q1. Your brand campaign reports conversions at a tenth of the cost of non-brand. What does that figure tell you about its incrementality?
- [ ] It proves brand is your most profitable campaign
- [ ] It shows brand ads should receive more budget
- [x] Nothing by itself, since it counts people who may have arrived through the organic listing anyway
- [ ] It shows the tracking is double counting

**Why:** A low reported cost reflects how easy brand searchers are to convert, not whether the ad caused the visit. Only a holdout separates the two.

### Q2. You pause brand ads in two regions, and the Performance Max campaign there immediately starts spending more. What went wrong?
- [ ] The holdout regions were too small
- [x] The automated campaign picked up brand searches because brand exclusions were not added
- [ ] Organic rankings dropped during the test
- [ ] The test should have used a time-based design

**Why:** Without exclusions, another campaign serves ads on the same brand searches, so the holdout regions are not really without brand ads.

### Q3. A test shows a cost per incremental conversion well below your non-brand cost, and two competitors bid on your name. What is the sensible decision?
- [x] Keep the brand ads running, since they are adding customers at a good price
- [ ] Cut the brand ads, since the eBay study showed they do not work
- [ ] Double brand bids to push the competitors out
- [ ] Move the brand budget into broad match non-brand keywords

**Why:** The decision rule compares incremental cost with what you pay elsewhere. Here the brand ads pass, and your own test outranks a result from a very different company.
