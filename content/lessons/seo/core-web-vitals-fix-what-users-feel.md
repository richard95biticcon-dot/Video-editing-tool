---
id: "seo/core-web-vitals-fix-what-users-feel"
title: "Core Web Vitals: Fix the Speed Problems Users Actually Feel"
track: "seo"
module: 5
order: 3
level: "intermediate"
summary: "Triage Core Web Vitals by page template using real-user data, brief the fixes that matter, and apply a stop rule so speed work does not become a hobby."
objectives:
  - "Read field data for the three Core Web Vitals by page template instead of by lab score"
  - "Trace a failing metric to its usual causes and write a brief a developer can act on"
  - "Apply a stop rule that requires conversion evidence for speed work beyond passing"
builds_on:
  - "Google — Core Web Vitals: Largest Contentful Paint, Interaction to Next Paint and Cumulative Layout Shift"
tags: ["technical-seo", "core-web-vitals", "page-speed", "page-experience"]
updated: "2026-12"
---

## The Core Idea

Speed work pays when it removes a delay or a jolt that real visitors experience on pages that earn money. It wastes weeks when it chases a perfect score in a testing tool. Measure what users get, fix by template, and stop when the pages that matter pass.

## The Baseline

Google's Core Web Vitals are three measurements of how a page feels to use:

- **Largest Contentful Paint (LCP)**: how long until the biggest visible element, often a hero image or headline, appears. It stands for loading.
- **Interaction to Next Paint (INP)**: how long the page takes to respond visibly after a tap, click or key press. It stands for responsiveness, and replaced an earlier metric, First Input Delay.
- **Cumulative Layout Shift (CLS)**: how much the content jumps around unexpectedly. It stands for visual stability.

Two details matter. First, Google assesses these with **field data**: measurements from real Chrome users, collected over a rolling window of about four weeks and judged at the 75th percentile, meaning three in four visits must be at least that good. At the time of writing the "good" thresholds are an LCP of 2.5 seconds or less, an INP of 200 milliseconds or less and a CLS of 0.1 or less; check the current documentation, since Google has changed the set before. Second, Google's own guidance says page experience is one consideration among many and that relevant content can outrank a faster page.

## The Upgrade

The common habit is to run a lab test (a single simulated load, as in Lighthouse) on the home page, see a score of 60, and open a project to reach 100. Three things are wrong with that: a lab score is not what Google assesses, the home page is rarely where the money is, and nothing says when to stop. Here is the replacement.

### 1. Triage by template, with field data

A site has a handful of **templates** (product page, category page, article, home), and every page on a template shares the same code and the same faults. One fix repairs hundreds of URLs. Search Console's Core Web Vitals report already groups similar URLs; PageSpeed Insights shows field data for a single URL when enough exists. Build a grid: templates down the side, the three metrics for mobile across the top, and a column for whether the template is revenue-critical.

### 2. Go to the usual causes first

These lists are common practice, not an exhaustive diagnosis:

| Failing metric | Check these first |
| --- | --- |
| LCP | An oversized or uncompressed hero image; the main image set to lazy-load; a slow server response; stylesheets and scripts that block the first paint; main content built by JavaScript in the browser |
| INP | Heavy scripts tying up the browser; third-party tags such as chat, heatmaps and ad code; handlers that redraw large parts of the page on each interaction |
| CLS | Images and embeds without reserved dimensions; banners, consent bars or widgets inserted above content after load; late-swapping web fonts |

### 3. The stop rule

> Once every revenue-critical template passes all three thresholds in field data, speed work stops being an SEO task. Any further work needs its own case from conversion data: a test or before-and-after comparison showing that faster pages produce more sign-ups or sales.

This rule is my extension of Google's position that relevance outweighs page experience. Moving from failing to passing removes a disadvantage. Moving from passing to superb has no dependable ranking reward, so it must earn its place commercially.

## How to Apply It

1. **List your templates** and mark the ones on the path to revenue.
2. **Fill the grid** with mobile field data at the 75th percentile. If a template has too little traffic for field data, note that and use lab tests only as a guide.
3. **Rank the fails**: revenue-critical templates first, then by how far each metric is from the threshold.
4. **Open one example page per failing template** in PageSpeed Insights and read the diagnostics against the table of usual causes.
5. **Write one brief per cause**: template, metric, current value, suspected cause, target value, how it will be verified.
6. **Wait about four weeks** for the field window to roll over before judging.
7. **Apply the stop rule** and record the decision.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wickfield Candles sells scented candles online. Its Lighthouse score on the home page is 58, and the owner wants "a 95". The marketer builds the grid instead.

| Template | URLs | LCP | INP | CLS | Revenue-critical |
| --- | --- | --- | --- | --- | --- |
| Product | 1,400 | 3.9 s | 180 ms | 0.24 | Yes |
| Category | 60 | 2.3 s | 310 ms | 0.05 | Yes |
| Scent guide | 220 | 2.1 s | 120 ms | 0.02 | No |

Scent guides pass everything and are left alone. Three cells fail, all on revenue templates.

- **Product LCP, 3.9 s.** The main candle photo is a 2.1 MB file and is set to lazy-load. Brief: serve a compressed, correctly sized image, load it with priority, target 2.5 s or under.
- **Product CLS, 0.24.** A free-shipping banner and the reviews widget push the page down after it loads. Brief: reserve their space in the layout, target 0.1 or under.
- **Category INP, 310 ms.** Ticking a filter redraws the whole product grid while a chat widget competes for the browser. Brief: update only changed items and delay the chat script until the page is idle, target 200 ms or under.

Five weeks after release, field data shows product LCP at 2.2 s and CLS at 0.06, and category INP at 170 ms. Every revenue template passes.

The developer then proposes a three-week rebuild of the theme to lift the lab score into the 90s. The stop rule applies: there is no SEO case, so the proposal needs a conversion case. The marketer offers a smaller test on the 50 top-selling product pages, measured by add-to-cart rate. Until that shows a difference, the three weeks go to category page content.

## Common Mistakes

- **Optimising the lab score.** Use lab tools to find causes; use field data to decide whether there is a problem.
- **Fixing page by page.** Fix the template and every URL on it improves.
- **Declaring victory the day after release.** The field window takes about four weeks to reflect a change.
- **Expecting rankings to jump.** Passing removes a handicap. If the page is the wrong answer to the query, speed will not rescue it.

## Action Step

Draw the grid for your site: one row per template, columns for mobile LCP, INP and CLS, and a revenue-critical column. Fill it from Search Console's Core Web Vitals report and one PageSpeed Insights check per template. Circle the failing cells on revenue templates. If there are none, write "stop rule applies" and the date at the bottom.

## Quiz

### Q1. Your product template passes all three thresholds in field data, but a lab test scores it 64. An agency quotes a month of work to reach 95 "for SEO". What is the sound response?
- [ ] Approve it, since Google ranks pages by lab score
- [ ] Approve it only for the home page
- [ ] Reject all future speed work permanently
- [x] Decline on SEO grounds and ask for a conversion test that would justify the work

**Why:** Google assesses field data, and the template already passes. Beyond that point the stop rule requires a commercial case, not ranking hopes.

### Q2. Field data shows a blog template with a CLS of 0.31 and a checkout template with an LCP of 2.9 seconds. You can brief one fix this sprint. Which?
- [ ] The blog, because its number is much further from the good threshold
- [x] The checkout, because it is on the revenue path and failing
- [ ] Neither, until the lab score is checked
- [ ] Both halfway, to be fair to each template

**Why:** Triage puts revenue-critical templates first. Distance from the threshold only ranks fails within the same priority tier.

### Q3. A category page responds slowly when shoppers tap filters, and INP is failing. Which cause should you check first?
- [x] Heavy scripts and third-party tags keeping the browser busy during interactions
- [ ] Images missing width and height attributes
- [ ] An uncompressed hero image
- [ ] A slow initial server response

**Why:** INP measures responsiveness to interactions, which usually traces to script work in the browser. The other options are typical causes of CLS and LCP.
