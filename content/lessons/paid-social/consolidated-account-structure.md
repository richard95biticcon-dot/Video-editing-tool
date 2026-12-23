---
id: "paid-social/consolidated-account-structure"
title: "Fewer Campaigns, More Signal: When to Consolidate and When to Split"
track: "paid-social"
module: 2
order: 2
level: "beginner"
summary: "Use a four-reason split test and a conversion-volume merge rule to cut your account down to a structure you can defend line by line."
objectives:
  - "Explain why spreading budget across many small campaigns and ad sets slows down delivery learning"
  - "Apply a four-reason split test to decide whether a separation in the account is justified"
  - "Use a merge rule based on weekly conversion volume to consolidate ad sets that cannot learn alone"
builds_on:
  - "Meta — Power5 guidance: account simplification as one of five recommended automation practices"
  - "Perry Marshall — 80/20 Sales and Marketing: a small share of inputs produces most of the results"
tags: ["account-structure", "consolidation", "learning-phase", "eighty-twenty", "budget-allocation"]
updated: "2026-12"
---

## The Core Idea

Delivery systems learn from conversions (the sales, leads or other results your ads produce), and the boundary around a campaign or ad set walls one pool of conversions off from the next. Each side learns only from its own. So the default should be one pool, and every split should have to earn its place with a reason the algorithm cannot work out for itself.

## The Baseline

Two sources point the same way.

**Meta's Power5 guidance** grouped five automation practices the company recommended to advertisers. One of them was account simplification: run fewer campaigns and fewer ad sets so that each one collects enough conversion events to leave the learning phase (the early period when delivery is still unstable because the system has little evidence about who responds).

**Perry Marshall**, in *80/20 Sales and Marketing*, applies the Pareto principle to marketing: results are distributed unevenly, so a small share of your ads, audiences and customers will produce most of the outcome. Dividing money and attention evenly across everything guarantees that most of it goes to the inputs that matter least.

Put together: a fragmented account both starves the algorithm and forces an even spread that the 80/20 pattern says is wasteful. A consolidated account lets the system pour budget into the few combinations that work.

## The Upgrade

"Simplify" is good advice that stops too early. Taken literally it leads people to merge things that must stay apart, such as two countries with different prices. Taken loosely it changes nothing, because every existing split feels justified to the person who made it. You need a test with a fixed list of passes.

### The split test: four legitimate reasons

Keep two things separate only if at least one of these is true.

| Reason to split | Why the algorithm cannot handle it alone | Example |
| --- | --- | --- |
| **1. Different objective or conversion event** | A campaign or ad set optimizes toward one action; it cannot chase two | Purchases versus quote requests |
| **2. Different unit economics** | The system sees a conversion, not your margin; a CPA (cost per acquisition, the ad spend behind one sale) that is profitable for one product can lose money on another | A $40 item and a $900 item |
| **3. Different country or language** | Prices, shipping, legal rules and ad copy differ, and auction costs vary by market | English ads for Ireland, German ads for Austria |
| **4. A budget you must protect** | Left alone, delivery drifts toward the easiest conversions, often existing customers or the best-selling product | A fixed amount reserved for new customers or a launch |

Notice what is not on the list: age bands, interests, devices, placements, time of day, and "I wanted to see it separately." You can see those in breakdown reports (views that split one campaign's results by age, placement, device and so on) without building walls. (Reading those breakdowns has its own trap, covered in the lesson The Breakdown Effect: Why Pausing Your Worst-Looking Ad Set Can Raise Your Costs.)

### The merge rule

Passing the split test is necessary, not sufficient. A separation also has to be able to learn.

1. Find the number of conversions per week your platform currently recommends for an ad set to stabilize. Check its documentation; the figure changes.
2. For each ad set, estimate weekly conversions: weekly budget divided by your realistic CPA.
3. **If an ad set fails the split test, merge it.**
4. **If it passes the split test but falls well short of the recommended volume**, either fund it properly, optimize it toward an earlier and more frequent event, or pause it until you can. Do not leave it running underfed.

### The defense sheet

For each line that survives, write one sentence.

```text
[Campaign or ad set name] exists separately because of reason #__:
______________________________________________.
Expected weekly conversions: ____  (budget ____ / CPA ____)
```

A line you cannot complete is a line to merge.

## How to Apply It

1. **Export the list** of every active campaign and ad set with last 30 days of spend and conversions.
2. **Mark each ad set with a split-test number** (1 to 4) or a dash if no reason applies.
3. **Merge the dashes** into the nearest ad set that shares their objective, country and economics. Move the best ads across rather than all of them.
4. **Calculate expected weekly conversions** for what remains and apply step 4 of the merge rule.
5. **Fill in the defense sheet** and keep it with your reports.
6. **Make the change once, then leave it.** Restructuring restarts learning, so batch the merges into a single session and judge the new structure after a few weeks, not a few days.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernway sells houseplant subscriptions and one-off large plants online in the United Kingdom, spending £1,500 a week. The account has 4 campaigns and 14 ad sets: splits by age band, by interest ("gardening", "interior design", "new home"), by device, plus a small campaign for large statement plants and a retargeting ad set (retargeting shows ads to people who have already visited or bought).

The account records about 54 conversions a week. Across 14 ad sets that averages fewer than four each. Nothing ever settles, and results swing weekly.

Running the split test:

- Age, interest and device ad sets: no reason applies. **Merge** into one broad ad set.
- Statement plants campaign: reason 2. A £140 plant with a higher margin can afford a much higher CPA than an £18-a-month subscription. **Keep separate.**
- Retargeting ad set: the owner checks reason 4. She does want subscription spend kept for people who have never ordered, but that takes an exclusion, not a wall. **Merge** it into the broad ad set and exclude past buyers there.

The result is two campaigns and two ad sets. The subscription ad set, at £1,200 a week and a £25 CPA, now expects 48 conversions a week. The statement-plant campaign, at £300 a week and a £50 CPA, expects only six, so the owner switches its optimization event to add-to-cart for now and notes a date to revisit.

## Common Mistakes

- **Splitting to get a report.** Use breakdowns to view results by age, placement or device. Build a wall only when you need different *treatment*.
- **Merging across different economics.** One combined ad set for a low-margin and a high-margin product will chase whichever converts cheapest. Keep reason 2 splits.
- **Consolidating in small daily edits.** Each change can reset learning. Plan the new structure on paper, then make the changes together.
- **Keeping a favorite ad set alive on a tiny budget.** Sentiment is not a split reason. Fund it, change its event, or pause it.
- **Treating consolidation as permanent.** As spend grows, a split that could not learn last quarter may now be viable. Rerun the test each quarter.

## Action Step

List your active ad sets on one sheet. Next to each, write the split-test reason number or a dash, then its expected weekly conversions (weekly budget divided by CPA). Draw a line through every dash and write the name of the ad set it will merge into.

## Quiz

### Q1. An advertiser has separate ad sets for ages 25-34, 35-44 and 45-54, all with the same product, country and conversion event. Each gets about five purchases a week. What should they do?
- [ ] Keep them, because each age group responds to different messages
- [x] Merge them and read age from a breakdown report
- [ ] Add more age bands so that each one can be controlled more finely
- [ ] Give each ad set its own campaign

**Why:** Age is not one of the four split reasons and none of the ad sets can gather enough conversions alone. A breakdown gives the same view without dividing the data.

### Q2. A store sells a $25 accessory at thin margin and a $600 device at healthy margin. Why keep their ad spend separate?
- [ ] Because more campaigns always give more control
- [ ] Because the platform cannot show two products in one ad set
- [ ] Because separate campaigns leave the learning phase faster
- [x] Because the affordable CPA differs sharply and the system cannot see margin

**Why:** Different unit economics is split reason 2. Combined, delivery would favor the cheapest conversions regardless of what each one is worth to the business.

### Q3. An ad set passes the split test (different country) but expects only three conversions a week. What is the sound response?
- [ ] Leave it running exactly as it is, since the split itself is justified
- [ ] Merge it with the other country anyway and accept the mixed prices
- [x] Fund it properly, move it to an earlier event, or pause it
- [ ] Duplicate it so that two ad sets can gather data in parallel

**Why:** A justified split still has to learn. The options are to give it enough volume, pick a more frequent event, or stop underfeeding it; duplicating it divides the data further.
