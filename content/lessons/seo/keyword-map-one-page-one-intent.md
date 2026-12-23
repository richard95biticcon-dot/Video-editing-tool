---
id: "seo/keyword-map-one-page-one-intent"
title: "One Page, One Intent: Build a Keyword Map That Prevents Cannibalization"
track: "seo"
module: 2
order: 5
level: "intermediate"
summary: "Use a results-overlap rule to decide which keywords share a page, record them in a five-column map, and catch cannibalization in Search Console."
objectives:
  - "Decide whether two keywords belong on one page or two by comparing their top results"
  - "Build and maintain a keyword map with URL, primary keyword, secondary keywords, intent and status"
  - "Detect existing cannibalization in Search Console and choose the right fix"
builds_on:
  - "Established SEO practice: keyword mapping, assigning each target keyword to exactly one URL"
  - "Established SEO practice: grouping keywords by the similarity of their search results"
tags: ["keyword-mapping", "keyword-cannibalization", "serp-overlap", "search-console", "content-planning"]
updated: "2026-12"
---

## The Core Idea

A search engine ranks pages, not keywords, and it decides for itself which queries mean the same thing. If you publish two pages for what it considers one question, they split the links, the relevance and the ranking between them. If you cram two different questions into one page, it satisfies neither. A keyword map gets this grouping right before you write, using the search engine's own judgment as the guide.

## The Baseline

Keyword mapping is long-standing SEO practice with no single originator. You keep a document listing every important page on the site and the keyword it targets, with one rule: **each target keyword is assigned to exactly one URL.**

The rule exists to prevent keyword cannibalization, the situation where two or more of your own pages compete for the same query. The symptoms: the search engine alternates between the pages, neither holds a strong position, and internal links and outside links that could have built up one page are divided between several.

Before commissioning an article you check whether the keyword already has a home. If it does, you improve that page instead of creating a rival.

## The Upgrade

The baseline says "one keyword, one URL" but leaves the hard question open: which keywords belong together? Most people answer by instinct, which fails regularly, because similar-looking phrases can carry different intents and very different wording can mean the same thing.

### The results-overlap rule

Let the results pages decide. Search both keywords in a private window and count how many of the top ten ordinary results are the same URL in both.

| Shared URLs in the top ten | Decision |
| --- | --- |
| **4 or more** | One intent. Same page: one primary keyword, the other secondary |
| **3** | Grey zone. Decide by format: if the top results are different kinds of page, split |
| **0 to 2** | Different intents. Two pages |

Comparing search results to group keywords is established practice, and some tools automate it. The exact cut-offs here are a working threshold, not a law; what matters is that you apply the same one every time.

### The map template

```text
URL | Primary keyword | Secondary keywords | Intent | Status
```

- **Primary keyword:** the one the page is built around. It may appear as primary in only one row.
- **Secondary keywords:** everything that passed the overlap test with the primary.
- **Intent:** informational, commercial investigation, transactional or navigational (see "Search Intent: Read the Results Page Before You Write a Word").
- **Status:** planned, live, needs refresh, or merge into [URL].

### The cannibalization check

A map prevents future conflicts. Search Console exposes the ones you already have.

1. Open the performance report and set the date range to the last three months.
2. Filter by one exact query you care about.
3. Switch to the pages view.

If two or more of your URLs show meaningful impressions for that query, compare their positions over time. **Several URLs trading places, none of them stable near the top, is cannibalization.** Two URLs both ranking well for a query is not a problem, and neither is your home page appearing alongside others for your brand name.

The fix follows the overlap rule. If the conflicting pages serve one intent, pick the stronger as the owner, move anything useful into it, redirect the other, and point internal links at the owner. If the intents differ, keep both and sharpen each page's title, headings and opening so the difference is unmistakable.

## How to Apply It

1. **List your keywords** in one column, including questions from earlier lessons in this module.
2. **Start with the pairs you are unsure about** and run the overlap count on each.
3. **Group** every keyword under a primary using the rule.
4. **Assign each group a URL**, an existing page if one fits, otherwise a planned one.
5. **Fill in intent and status** for every row.
6. **Scan the primary column for duplicates.** Any keyword appearing twice needs a decision now.
7. **Run the Search Console check** on your ten most important queries and record conflicts in the status column.
8. **Consult the map before every new brief**, and update it on publish.

## Worked Example

*Hypothetical business; all numbers are illustrative.* Ostler Mill sells stone-ground flour and baking kits online and has a blog of about 60 posts. The marketer is planning sourdough-starter content and checks four keywords against "how to make a sourdough starter":

| Keyword | Shared URLs with "how to make a sourdough starter" | Decision |
| --- | --- | --- |
| sourdough starter recipe | 8 of 10 | Same page, secondary keyword |
| sourdough starter feeding ratio | 3 of 10 | Grey zone: the ratio results are calculators and short dedicated feeding pages, so split |
| sourdough starter vs yeast | 1 of 10 | Separate page |
| best flour for sourdough starter | 0 of 10 | Separate page, commercial investigation |

The instinctive plan had been one giant guide covering all five. The map now reads:

| URL | Primary keyword | Secondary keywords | Intent | Status |
| --- | --- | --- | --- | --- |
| /blog/sourdough-starter | how to make a sourdough starter | sourdough starter recipe | Informational | Live, needs refresh |
| /blog/starter-feeding-ratio | sourdough starter feeding ratio | — | Informational | Planned |
| /blog/starter-vs-yeast | sourdough starter vs yeast | — | Informational | Planned |
| /collections/starter-flours | best flour for sourdough starter | — | Commercial investigation | Live |

Then the Search Console check. For the exact query "sourdough starter feeding ratio" over three months, two URLs appear: the main guide with 610 impressions at an average position of 14, and an older post on starter mistakes with 540 impressions at position 17. That is 1,150 impressions split between two pages, neither on the first page. Since the ratio query deserves its own page, the marketer builds it, trims the ratio sections in both older posts to a short summary, and links each to the new page with descriptive anchor text.

## Common Mistakes

- **Grouping by wording.** Similar-looking phrases can be different intents. Count the overlap instead.
- **One page per keyword variation.** Plurals, reorderings and synonyms nearly always share results. Make them secondary keywords.
- **Treating every multi-URL query as cannibalization.** Check whether the pages are unstable and under-ranking before merging anything.
- **Deleting the losing page without a redirect.** You throw away its links and send visitors to an error. Redirect to the owner.
- **Letting the map go stale.** A map nobody updates stops preventing anything. Make "update the map" part of publishing.

## Action Step

Choose one topic where you have, or plan, more than one page. Write down its four most important keywords, run the overlap count for each against the first, and fill in map rows for the resulting pages. Then run the Search Console check on the main query and note in the status column whether more than one URL is showing.

## Quiz

### Q1. Two keywords are worded very differently, but seven of the top ten results are the same URLs for both. How should you map them?
- [ ] Two pages, because the wording differs
- [x] One page, with one as the primary keyword and the other as secondary
- [ ] Two pages now, merged later if they compete
- [ ] Neither, because overlapping keywords are too competitive

**Why:** Heavy overlap shows the search engine treats them as one intent, so two pages would compete with each other for the same results.

### Q2. In Search Console, a query shows two of your URLs: one steady at position 2 and one steady at position 5. What should you do?
- [ ] Merge them into one page immediately to avoid cannibalization
- [ ] Add a noindex tag to the lower page
- [ ] Rewrite both pages to target different keywords
- [x] Leave them alone, since both rank well and are stable

**Why:** Cannibalization means pages undermining each other, shown by instability and weak positions; two stable, strong listings for one query are an advantage.

### Q3. Two older posts trade places around positions 12 to 18 for one query, and an overlap check confirms they serve the same intent. Which fix fits?
- [x] Make the stronger page the owner, move useful content into it and redirect the other
- [ ] Publish a third, longer page on the same keyword
- [ ] Delete the weaker post, leave its URL returning an error and wait for the other page to settle
- [ ] Keep both and repeat the keyword more often on each

**Why:** With one intent and two unstable pages, consolidating onto a single owner with a redirect combines their signals instead of dividing them.
