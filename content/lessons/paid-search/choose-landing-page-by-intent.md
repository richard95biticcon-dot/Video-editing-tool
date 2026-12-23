---
id: "paid-search/choose-landing-page-by-intent"
title: "Send Each Search to the Right Page: Home, Category, Product or Dedicated"
track: "paid-search"
module: 5
order: 2
level: "intermediate"
summary: "Use a destination table and a simple payback rule to pick the page type for every group of searches and to decide when a dedicated landing page earns its build cost."
objectives:
  - "Assign a destination page type to each group of searches based on what the searcher is trying to do"
  - "Calculate whether an ad group spends enough to justify building a dedicated landing page"
  - "Decide when to let the ad platform choose the destination and when to restrict it"
builds_on:
  - "Brad Geddes — Advanced Google AdWords: send the click to the page that best answers the search, which is rarely the home page"
tags: ["landing-pages", "destination-url", "search-intent", "conversion-rate", "small-budgets"]
updated: "2026-12"
---

## The Core Idea

Where a click lands is a decision you make once and pay for on every click afterwards. The right destination is the page on which the searcher can finish what they started with the fewest further decisions. Whether to use a page you have or build a new one is arithmetic, not taste.

## The Baseline

In *Advanced Google AdWords*, Brad Geddes teaches that the destination should be the page on your site that best answers the search. He notes that the home page is rarely the best choice; it is built to serve every kind of visitor, so it seldom answers any one search well. The practical instruction is to work backwards from the query: ask what this person wanted, then pick the page where that thing is already in front of them.

## The Upgrade

"The page that best answers the search" is correct and leaves three questions open: which page type suits which kind of search, when building a new page is worth it, and what to do now that platforms can pick the page for you.

### 1. The destination table

| Search type | Example | Send to | Why |
| --- | --- | --- | --- |
| **Brand** | your company name | A hub page: home, or a page with clear routes to the main tasks | Intent is unknown; they may be buying, logging in or looking for support |
| **Specific product** | a model name or exact item | That product's page | The decision is nearly made; show price, stock and the buy button |
| **Category** | "women's trail running shoes" | A category page pre-filtered to match | They want to compare options, not be handed one |
| **Problem** | "why does my knee hurt after running" | A dedicated page that teaches first, then offers | They are not yet shopping; a product grid answers a question they did not ask |
| **Comparison** | "X vs Y", "best X for Y" | A comparison page that is honest about trade-offs | They are choosing between named options and will distrust a page that pretends rivals do not exist |

A filtered category page counts only if the filter is applied in the link.

### 2. The build threshold

A dedicated page costs money and time. Estimate what it could return before you commit:

```
Monthly gain = monthly clicks x expected lift in conversion rate (in points) x gross profit per conversion
Payback in months = build cost / monthly gain
```

**Rule: build when a conservative lift pays the page back within three months. Otherwise reuse.** "Conservative" means a lift you would bet on, not hope for. With no evidence, take the gap between this group's conversion rate and your best group with similar intent, and halve it.

### 3. The reuse rule for small budgets

If no group passes the threshold, do not build five thin pages. Build one flexible template with three swappable parts: headline, first image and opening proof. Use it for your two highest-spend non-brand groups and send everything else to the best existing page from the table.

### 4. When the platform chooses the page

Automated campaign types can now replace your chosen destination with whichever page on your site the system predicts will perform best, and may rewrite ad text to suit. This helps with a large catalogue of well-built product pages and hurts when the site has pages that should never receive paid traffic.

Restrict or switch off automatic destination selection when any of these is true:

- The site has blog posts, careers, support or policy pages the system could pick.
- You have built a dedicated page for that traffic and want it tested fairly.
- Claims in your industry are regulated and every landing page must be reviewed. Rules differ by country; check your own.

Where the feature stays on, add page exclusions and review the landing page report monthly to see where clicks actually went.

## How to Apply It

1. List your ad groups with monthly clicks, conversion rate and current destination.
2. Label each group's dominant search type: brand, specific product, category, problem or comparison.
3. Compare the current destination with the table. Mark every mismatch.
4. For mismatches where a suitable page already exists, change the destination today. This is free.
5. For mismatches where no suitable page exists, run the payback formula. Build only what passes.
6. For everything that fails the threshold, apply the reuse rule.
7. In each automated campaign, check whether the system may choose destinations, then exclude or restrict using the three conditions.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kestrel Paddle Co. sells inflatable paddleboards and kayaks online, with a gross profit of about $400 per order. Every ad group currently points to the home page.

| Ad group | Clicks / month | Type | Now | Should be |
| --- | --- | --- | --- | --- |
| "kestrel paddle co" | 900 | Brand | Home | Home (correct) |
| "kestrel ridge 11 paddleboard" | 350 | Specific product | Home | Ridge 11 product page |
| "inflatable fishing kayak" | 1,200 | Category | Home | Category page filtered to fishing kayaks |
| "are inflatable kayaks safe on lakes" | 800 | Problem | Home | No suitable page exists |
| "inflatable kayak vs hardshell" | 150 | Comparison | Home | No suitable page exists |

The product and category changes take ten minutes and cost nothing, so they go live first.

For the safety group, a freelancer quotes $1,500 for a dedicated page: how the hulls are built, a section on what to wear and carry on flat water, then two beginner models. The group converts at 0.3 percent; the owner's conservative estimate is a lift of 0.4 points.

```
Monthly gain = 800 x 0.004 x $400 = $1,280
Payback = $1,500 / $1,280 = about 1.2 months
```

It passes. The comparison group at 150 clicks would need a far larger lift to pay back the same cost, so it fails and gets the reuse rule: the safety page template with a swapped headline and a side-by-side table against hardshell kayaks.

Finally, the owner checks the automated shopping campaign and finds clicks landing on the warranty policy page. That page and the blog folder are excluded.

## Common Mistakes

- **Sending category searches to one product.** You have made the choice for them, and it is probably the wrong one. Show the filtered range.
- **Sending problem searches to a product grid.** Answer the question first. The offer comes after they believe you understand the problem.
- **Building a page for every ad group.** Most will never repay it. Run the payback formula.
- **Leaving automatic destination selection unreviewed.** Check the landing page report and exclude pages that were never meant to sell.

## Action Step

Fill in the five-column table from the worked example for your own top five ad groups by clicks. Change every destination where a better page already exists. For the largest remaining mismatch, run the payback formula with a lift you would bet on, and write "build" or "reuse" beside it.

## Quiz

### Q1. An ad group for "best standing desk for small apartments" gets 2,000 clicks a month and lands on your best-selling desk's product page. What does the destination table suggest?
- [ ] Keep it, because the best seller has the highest site-wide conversion rate
- [x] Send it to a comparison page of compact desks with honest trade-offs
- [ ] Send it to the home page so visitors can browse freely
- [ ] Send it to a blog post on the history of standing desks

**Why:** "Best X for Y" is a comparison search. The searcher wants to weigh options suited to their constraint, not be handed a single product.

### Q2. A dedicated page would cost $2,000. The ad group gets 200 clicks a month, you would bet on a 0.5 point lift, and gross profit per conversion is $150. What do you do?
- [ ] Build it, because dedicated pages always convert better
- [ ] Build it, but only if the designer can finish within a week
- [ ] Pause the ad group until the page exists
- [x] Reuse a template or existing page, because payback is over a year

**Why:** 200 x 0.005 x $150 is $150 a month, so $2,000 takes more than thirteen months to recover, well outside the three-month rule.

### Q3. Your site has 40 product pages, an active blog and a careers section. An automated campaign is allowed to choose destinations. What is the sensible setting?
- [x] Keep it on with the blog and careers sections excluded, and review the landing page report monthly
- [ ] Leave it fully open, because the system performs best when it has every page on the site to choose from
- [ ] Turn off all automation in the account
- [ ] Delete the blog so it cannot be chosen

**Why:** Strong product pages are where automatic selection helps; the risk is the non-selling pages, which exclusions and a regular report check handle.
