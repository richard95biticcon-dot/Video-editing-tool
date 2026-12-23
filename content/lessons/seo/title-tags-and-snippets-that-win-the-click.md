---
id: "seo/title-tags-and-snippets-that-win-the-click"
title: "Title Tags and Snippets: Win More Clicks from Rankings You Already Have"
track: "seo"
module: 3
order: 4
level: "intermediate"
summary: "Find the pages whose click-through rate is weak for where they rank, rewrite their titles and descriptions with a four-part formula, and test the change fairly."
objectives:
  - "Use Search Console to identify pages that earn fewer clicks than your other pages at a similar position"
  - "Rewrite a title with the keyword, benefit, differentiator and brand formula and align it with the main heading"
  - "Compare click-through rate before and after at the same position over matching periods"
builds_on:
  - "Established practice, as set out in Google's SEO Starter Guide: give each page a unique, accurate title and meta description"
tags: ["title-tags", "meta-descriptions", "click-through-rate", "search-console", "on-page-seo"]
updated: "2026-12"
---

## The Core Idea

A ranking is only an invitation to be chosen. Two pages in the same position can earn very different numbers of visits depending on what their listing says. Improving that listing is among the cheapest work in SEO: no new content, no new links, only a better promise on pages already being seen.

## The Baseline

Google's SEO Starter Guide sets out the fundamentals. The **title element** is the page title in your HTML; it is the main source for the clickable headline of your result, which Google calls the title link. The **meta description** is a short summary in the HTML that Google may use for the text beneath the headline, called the snippet. The guidance: give every page a unique, clear, accurate title and a description that summarises it in a sentence or two.

Two caveats come from Google's own documentation. Google may build the title link from other sources, such as the main heading, when it judges the title element a poor description of the page. And it often builds the snippet from text on the page that matches the query instead of from your description. You influence the listing; you do not control it.

## The Upgrade

"Unique and accurate" tells you how to avoid a bad title. It does not tell you which pages have a title problem, how to write a stronger one, or whether the rewrite helped. Four additions cover that.

### 1. The diagnostic: low click-through rate for the position

**Click-through rate (CTR)** is clicks divided by impressions. It falls steeply as position falls, so a raw CTR means little alone. Compare each page with *your own* pages at a similar position, not with a published industry curve.

Export three months of page data from Search Console's performance report with all four metrics switched on. Then:

- Group pages into position bands: 1-3, 4-6, 7-10.
- Work out the median CTR for each band.
- Flag any page with meaningful impressions whose CTR is below half its band's median.

Check the flagged page's results page before blaming the title. If ads, an AI answer or a map pushes organic results far down, low CTR is a layout problem, and a rewrite will not fix it.

### 2. The four-part title formula

```text
[Keyword phrase]: [Specific benefit] [Differentiator] | [Brand]
```

- **Keyword** first, in the searcher's wording, so the result is recognised as relevant at a glance.
- **Specific benefit**: what the reader gets, with a number or outcome where it is true.
- **Differentiator**: the thing the neighbouring results do not offer, such as tested, with photos, by a named specialist, includes a template.
- **Brand** last. Drop it before you drop the benefit if space is short.

Long titles get cut off in the results, and the cut-off point varies by device and changes over time. Put the most important words first and treat roughly 50-60 characters as a working guide, not a rule.

Every word must be true of the page. A title that promises what the page does not deliver is clickbait: it wins a click and loses the visitor.

### 3. Lower the chance of a rewrite

Keep the title element and the page's main heading consistent: the same subject and the same promise, in close wording. Avoid boilerplate repeated across many pages, keyword stuffing, and titles that no longer describe the content. Write the meta description as a two-sentence pitch that finishes the title's thought: who the page is for, what is on it, and one concrete detail.

### 4. The test loop

Change one page at a time and record the date. Compare CTR for matching periods (same length, same days of the week) **only if average position is roughly unchanged**. If position moved by more than about one place, the CTR change is mostly a ranking change and the test is inconclusive. Also confirm on the live results page that Google is showing your new title.

## How to Apply It

1. **Export** the last three months of page data from Search Console.
2. **Band the pages** by average position and calculate the median CTR per band.
3. **Flag pages** under half the band median, with enough impressions to matter. Start with the three largest.
4. **Search the main query** for each and read the competing titles. Note what none of them says.
5. **Rewrite the title** with the formula, align the main heading, and write a new description.
6. **Log** the old title, new title, date, CTR and position.
7. **After four weeks**, compare matching periods and keep, revise or revert.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Roasters sells coffee by subscription. Its pages in positions 4-6 have a median CTR of 5.4 percent. One guide stands out: over 28 days it earned 9,000 impressions and 180 clicks at an average position of 4.2. That is 180 divided by 9,000, a CTR of 2.0 percent, well under half the band median of 2.7 percent.

The results page for "french press grind size" has no ads and no map, so layout is not the cause. The current title is "Grinding Guide - Saltmarsh Roasters Blog". Competing titles all promise a "complete guide"; none mentions a visual reference.

The page includes a photographed grind chart and brew times the team tested, so the rewrite is honest:

```text
Title: French Press Grind Size: Photo Chart and Tested Brew Times | Saltmarsh
H1:    French Press Grind Size: A Photo Chart and Tested Brew Times
Description: See exactly how coarse to grind for a French press, with
close-up photos of five grind settings and the brew time we measured
for each. Includes fixes for bitter or weak coffee.
```

The title is 70 characters, so the brand may be cut off on some screens; the keyword, benefit and differentiator all sit inside the first 58.

Four weeks later the matching 28-day period shows 9,400 impressions and 451 clicks at an average position of 4.0. That is a CTR of 4.8 percent. Position moved by 0.2, inside the tolerance, so the team credits the listing, keeps the change and moves to the next flagged page.

## Common Mistakes

- **Rewriting titles on pages that already perform.** Changing a title that works risks losing clicks. Work only from the flagged list.
- **Comparing against an industry CTR chart.** Your queries and results pages differ. Use your own band medians.
- **Reading a ranking gain as a title win.** If position improved, CTR would have risen anyway. Call the test inconclusive.
- **Promising more than the page holds.** Fix the page first, then the title.

## Action Step

Export your Search Console page data for the last three months, sort by impressions, and find the one page in positions 4-10 with the lowest CTR relative to its neighbours. Write a new title with the four-part formula and a matching main heading, and record today's CTR and position beside it.

## Quiz

### Q1. A page sits at average position 5.1 with a CTR well below your other pages in positions 4-6. Before rewriting the title, what should you check?
- [ ] Whether the page has enough backlinks
- [x] Whether ads, an AI answer or other features push organic results far down that results page
- [ ] Whether the page is longer than competitors' pages
- [ ] Whether the title contains the brand name twice

**Why:** If the layout hides organic results, low CTR is not a title problem and a rewrite will not fix it.

### Q2. You rewrote a title. In the next matching period CTR rose from 3 percent to 6 percent and average position moved from 6.3 to 3.1. What can you conclude?
- [ ] The new title doubled CTR
- [ ] The new title caused the ranking improvement
- [ ] The test failed and the title should be reverted
- [x] The result is inconclusive, because the position change alone would raise CTR

**Why:** CTR rises with position, so a fair comparison needs roughly the same position in both periods.

### Q3. Which title best applies the four-part formula for a page that genuinely contains a downloadable checklist reviewed by a chartered surveyor?
- [ ] Home | Harrow Surveys | Surveys, Surveyors, Survey Costs, Survey Checklist
- [ ] You Won't Believe What Surveyors Find in Old Houses
- [x] House Survey Checklist: 42 Points Reviewed by a Chartered Surveyor | Harrow
- [ ] Our Guide to Everything You Need to Know About Surveys

**Why:** It leads with the keyword, states a specific benefit and a true differentiator, and ends with the brand, without stuffing or baiting.
