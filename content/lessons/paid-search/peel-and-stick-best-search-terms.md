---
id: "paid-search/peel-and-stick-best-search-terms"
title: "Peel and Stick: Promote Your Best Search Terms Into Their Own Ad Groups"
track: "paid-search"
module: 3
order: 2
level: "intermediate"
summary: "Use a numeric trigger to decide which search terms earn their own ad group, move them without leaks, and prove the move helped with an equal-period comparison."
objectives:
  - "Spot search terms that qualify for peeling using share of volume and click-rate gap"
  - "Move a term into its own ad group so traffic actually routes to the new ad"
  - "Verify the move with a before-and-after comparison on click rate, conversion rate and cost per conversion"
builds_on:
  - "Perry Marshall — Ultimate Guide to Google Ads: peel and stick"
tags: ["peel-and-stick", "search-terms", "ad-groups", "account-structure", "google-ads"]
updated: "2026-12"
---

## The Core Idea

A handful of search terms usually carry a large share of an ad group's traffic. When one of them is being answered by an ad written for the whole group, giving it a dedicated ad group and a purpose-built ad can lift results. But the move only pays when the term is big enough and the current ad is actually underserving it.

## The Baseline

Perry Marshall popularized the technique he calls peel and stick in the *Ultimate Guide to Google Ads*, written with Bryan Todd and Mike Rhodes and titled *Ultimate Guide to Google AdWords* in its earlier editions. You find a keyword that draws heavy traffic inside a mixed ad group, peel it out, and stick it into a new ad group of its own. There you write an ad that mirrors that keyword closely. The searcher sees their own words reflected back, click rate tends to rise, and the platform rewards the improved relevance.

The original group keeps the remaining keywords, and you repeat the process as new heavy hitters emerge. It is a method for improving an account gradually from evidence rather than rebuilding it from guesses.

## The Upgrade

The baseline leaves three questions open: which terms qualify, when the technique backfires, and how you know it worked. Modern accounts make all three matter more. Responsive search ads already assemble headlines per query, close variants blur keyword boundaries, and automated bidding suffers when data is sliced thin.

### 1. The peel trigger

Work from the **search terms report**, not the keyword list, because one keyword can match many different searches. Peel a term only when all three hold. The thresholds are starting points to adjust, not platform rules.

| Check | Threshold |
| --- | --- |
| **Share** | The term drives 20% or more of the ad group's clicks or conversions |
| **Volume** | At least 100 clicks in the review period, so its rates mean something |
| **Gap** | Its click rate is at least 25% below the group's (relative), or it needs a promise or page the group's ad cannot give |

A big term with a click rate at or above the group's is already well served. Leave it.

### 2. The do-not-peel rule

Skip the peel when any of these is true:

- The group's responsive ad already contains the term's key words in a headline and the ad reads naturally for it.
- The new ad would say the same thing and go to the same page. No new promise, no reason to split.
- The source ad group would be left with too little traffic to test anything, or the campaign is already short of conversions for its bid strategy.

### 3. The routing step

A peel that skips this step leaks. Add the term as an **exact match negative** in the source ad group. Otherwise the old group's broader keywords keep catching the search and your new ad rarely shows.

### 4. The proof

Compare equal periods, for example 28 days before and 28 days after, so each contains the same mix of weekdays. Record three numbers for the term: click rate, conversion rate and cost per conversion. Then check the source group to confirm it did not get worse. Keep the peel if cost per conversion improved or held while volume grew; reverse it if not. Note any promotion, price change or seasonal swing in either period, because a before-and-after reading cannot separate those from your change.

## How to Apply It

1. **Pull the search terms report** for one ad group over the last 60 to 90 days, sorted by clicks.
2. **Calculate share** for the top ten terms: term clicks divided by ad group clicks.
3. **Calculate the gap:** (group click rate minus term click rate) divided by group click rate.
4. **Run the do-not-peel rule** on every term that passes the trigger.
5. **Build the new ad group:** the term in exact and phrase match, one responsive ad with the term's language in several headlines, and the most specific landing page you have.
6. **Add the exact negative** to the source group.
7. **Log the date and the before numbers.** Set a reminder for the end of the after period.
8. **Compare and decide:** keep, adjust the ad, or reverse.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rosterly sells staff scheduling software to restaurants. Its "Scheduling Software" ad group runs on a few phrase and broad match keywords. Over 60 days the group had 1,400 clicks at a 6.0% click rate.

Two terms stand out.

**"restaurant staff scheduling app"**: 350 clicks (25% share), click rate 7.1%. Share and volume pass, but the term beats the group average and the ad's first headline already says "Restaurant Staff Scheduling." Do not peel.

**"shift swap app for employees"**: 310 clicks (22% share), click rate 3.9%. The gap is (6.0 − 3.9) ÷ 6.0 = 35%. The ad talks about building rosters; this searcher wants staff to trade shifts without calling a manager. Rosterly has a feature page for exactly that. All three checks pass and the promise is different. Peel.

The marketer creates a "Shift Swap" ad group with the term in exact and phrase match, an ad led by "Let Staff Swap Shifts in the App," and the feature page as the destination. The term goes into the source group as an exact negative.

Twenty-eight days before versus twenty-eight after, for that term:

| Metric | Before | After |
| --- | --- | --- |
| Click rate | 3.9% | 6.4% |
| Trial sign-up rate | 2.1% | 3.3% |
| Cost per trial | $118 | $81 |

The source group's cost per trial moved from $96 to $94, so nothing was damaged. The peel stays.

## Common Mistakes

- **Peeling from the keyword list.** A keyword hides many searches. Use the search terms report to see what people typed.
- **Forgetting the negative.** Without it, traffic keeps flowing to the old ad. Add the exact negative the same day.
- **Peeling every decent term.** You end up with dozens of thin groups. Require share, volume and gap together.
- **Changing only the ad.** If the landing page still talks about the general theme, the gain stops at the click. Match the page to the term.
- **Judging after a week.** Short windows are noise. Wait for the full equal period before deciding.

## Action Step

Open the search terms report for your busiest ad group. For the top five terms, write down clicks, share of group clicks and click-rate gap. Circle any term that passes all three checks and survives the do-not-peel rule, and draft three headlines for it.

## Quiz

### Q1. A term has 30% of an ad group's clicks, 400 clicks in the period, and a click rate slightly above the group average. The ad already uses its wording. What should you do?
- [x] Leave it in place, because the current ad already serves it well
- [ ] Peel it, because share above 20% always qualifies
- [ ] Peel it and skip the negative so both groups can compete
- [ ] Pause the term until more data arrives

**Why:** Share and volume alone are not enough. With no click-rate gap and no different promise to make, a peel only divides the data.

### Q2. You peeled a term two weeks ago, but the new ad group has almost no impressions while the old group still shows the term in its report. What most likely went wrong?
- [ ] The new ad needs more headlines before the system will serve it
- [ ] The landing page is too slow
- [ ] The comparison period is too short
- [x] The exact negative was never added to the source group

**Why:** Without the negative, the source group's broader keywords continue to match the search, so traffic never routes to the new group.

### Q3. After a peel, the term's cost per conversion fell sharply, but the after period included a site-wide discount week. How should you read the result?
- [ ] As proof the peel worked, since the number improved after the change
- [ ] As proof the peel failed, since the data is contaminated
- [x] As inconclusive; repeat the comparison without the promotion
- [ ] As a reason to peel more terms immediately

**Why:** A before-and-after comparison cannot separate the peel from the promotion. You need comparable periods before keeping or reversing the change on evidence.
