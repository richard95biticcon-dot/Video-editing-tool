---
id: "seo/programmatic-seo-pages-that-deserve-to-exist"
title: "Programmatic SEO: Scale Pages That Each Deserve to Exist"
track: "seo"
module: 7
order: 5
level: "advanced"
summary: "Test a programmatic page idea for per-page value and pattern demand, release it in gated batches, and know exactly where it would cross into doorway or scaled content abuse."
objectives:
  - "Apply a page-level value test that separates a programmatic asset from templated filler"
  - "Check demand for a query pattern before any pages are built"
  - "Release pages in batches with indexation and engagement thresholds that gate the next batch"
builds_on:
  - "Eli Schwartz — Product-Led SEO: build a scalable, product-like asset that meets search demand instead of writing articles keyword by keyword"
  - "Google Search Central — spam policies on doorway abuse and scaled content abuse"
tags: ["programmatic-seo", "product-led-seo", "scaled-content", "spam-policies", "indexation"]
updated: "2026-12"
---

## The Core Idea

Programmatic SEO means generating many pages from a template and a dataset. Done well, it produces thousands of pages each useful to a different searcher. Done badly, it produces one page copied thousands of times with a word changed, which is what search engines' spam policies are written to catch. What separates them is whether every single page would deserve to exist on its own.

## The Baseline

In *Product-Led SEO*, Eli Schwartz argues that the strongest organic growth rarely comes from producing articles one keyword at a time. It comes from treating SEO like a product: find a need many searchers share, then build an asset that meets it at scale, usually from data or functionality the company already has. The searcher's need comes first. Keywords describe that need; they are not the reason for the page.

The appeal is obvious. One template, one dataset and a set of variables can cover demand no editorial team could reach by hand.

## The Upgrade

The template is the easy part, and generation is now close to free. That is why the same approach produces most of the low-value pages on the web. Google's spam policies name two patterns: **doorway abuse**, meaning many similar pages built to rank for variations of a query while leading people to the same place, and **scaled content abuse**, meaning many pages produced mainly to manipulate rankings and not to help people, however they were made. Four guardrails keep a programmatic project on the right side.

### 1. The page-level value test

Run this on one generated page at a time.

```text
1. Swap test: replace the variable (city, product, role) with another one.
   Does anything change besides the name? If not, fail.
2. Data test: does this page show data or a function specific to its variable
   that a searcher could not get from the sibling pages?
3. Floor test: does the page meet a minimum amount of real content
   (for example, at least N matching records)? Below the floor, it is not generated.
4. Destination test: does the page satisfy the search itself, or only pass people
   to another page? If it only passes them on, fail.
```

A page must pass all four. A combination that fails the floor is not published at all, and that is how the dataset decides the page count instead of the keyword list.

### 2. The pattern-demand check

Before building, sample 20 combinations from your pattern. For each, look for evidence people search it: keyword tool data, autocomplete, or impressions you already earn. Then look at the results page. If listing or data pages like yours rank, the pattern suits the format. If articles rank, it does not. Go ahead when at least half the sample shows both demand and a matching results page. That bar is a working rule of mine, not an industry standard.

### 3. Batch release with a gate

Do not publish everything at once. Release a first batch of 25 to 50 pages, internally linked and in the sitemap, then wait six weeks and measure:

| Measure | Pass threshold (starting point) | Source |
| --- | --- | --- |
| Indexation | At least 70% of the batch indexed | Search Console page indexing |
| Search visibility | At least half of indexed pages earning impressions | Search Console performance |
| Engagement | Key action rate at least half that of your hand-built pages | Analytics |

All three pass: ship a larger batch. Any one fails: stop, find out why, and fix the template or raise the floor. A high count of pages crawled but left unindexed is a search engine telling you the pages look alike.

### 4. The line, stated plainly

You are building an asset when each page holds something specific to its variable and would be worth visiting if search engines did not exist. You are building doorways when the pages differ only by a keyword and exist to capture variations of one query. The method of production, whether templates, AI or people, does not move that line.

## How to Apply It

1. **Write the pattern** as a sentence with variables, such as "[service] for [audience] in [place]".
2. **Name the per-page data.** List the fields that change with each variable. If you cannot name three, stop here.
3. **Run the pattern-demand check** on 20 sampled combinations.
4. **Set the floor** and count how many combinations clear it. That is your real page count.
5. **Build the template and run the value test** on ten generated pages, including the weakest ones.
6. **Ship batch one**, wait six weeks, and apply the gate.
7. **Prune on a schedule.** Every quarter, unpublish pages that have fallen below the floor.

## Worked Example

*Hypothetical business; numbers are illustrative.* Roomwright is a marketplace for hiring event venues. It lists venues in 40 cities across 12 event types, so the pattern "[event type] venues in [city]" has 40 x 12 = 480 possible pages.

**Per-page data:** matching venues, the median hire price for that event type in that city, capacity range, and the share of venues with weekend availability this month.

**Demand check:** of 20 sampled combinations, 14 show search evidence and listing-style results. That is 70%, above the bar.

**Floor:** at least six matching venues. Only 212 of the 480 combinations clear it. The other 268 are never generated.

**Batch one:** 40 pages. After six weeks:

- Indexed: 33 of 40, or 82.5%. Pass.
- Earning impressions: 24 of the 33 indexed, or 73%. Pass.
- Enquiry rate: 3.1% against 4.4% on hand-built venue pages, a ratio of 70%. Pass.

Batch two ships with 80 pages, leaving 92 for a third batch. The seven unindexed pages turn out to be the ones with exactly six venues, so the team raises the floor to eight before going further.

## Common Mistakes

- **Starting from the keyword list.** Start from the dataset and let the floor decide which pages exist.
- **Adding AI-written paragraphs to make pages "unique".** Reworded filler fails the swap test. Add data specific to the variable.
- **Publishing all pages on day one.** Use batches so a template flaw costs 40 pages, not 4,000.
- **Counting published pages as progress.** Count indexed pages that earn impressions and actions.
- **Never pruning.** Data changes. Remove pages that drop below the floor.

## Action Step

Write your programmatic pattern as one sentence with its variables. Under it, list the data fields that would differ on every page. Then pick the weakest combination you can think of and run the four-part value test on it on paper. If it fails, write the floor that would exclude it.

## Quiz

### Q1. A cleaning company plans 300 pages, one per suburb, each with identical text except the suburb name, all leading to the same booking form. How should this be judged?
- [ ] A sound programmatic asset, because each page targets a different keyword
- [ ] Acceptable if the text is rewritten by AI for each suburb
- [x] A doorway pattern, since nothing on the page is specific to its suburb
- [ ] Acceptable if the pages are released in batches

**Why:** The pages fail the swap and data tests and exist to capture variations of one query. Rewording or batching does not add page-level value.

### Q2. Your first batch of 50 pages shows 18 indexed after six weeks, with many reported as crawled but not indexed. What is the right response?
- [ ] Ship the next batch to give Google more pages to choose from
- [ ] Resubmit the sitemap daily until the pages are indexed
- [ ] Add more internal links and release the remaining pages
- [x] Stop, strengthen the per-page data or raise the floor, and retest before releasing more

**Why:** 36% indexation is well under the gate, and crawled-but-unindexed pages signal low distinctiveness. Releasing more of the same template multiplies the problem.

### Q3. Your pattern has 2,000 possible combinations, but only 350 have enough records to clear your content floor. How many pages should you plan to build?
- [ ] 2,000, with a note on thin pages that listings are coming soon
- [x] 350, because the dataset sets the page count
- [ ] 2,000, with AI-written text filling the empty ones
- [ ] 1,000, as a compromise between coverage and quality

**Why:** Pages below the floor have nothing specific to offer and fail the value test. Only combinations backed by real data are generated.
