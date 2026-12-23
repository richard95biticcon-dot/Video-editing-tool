---
id: "seo/faceted-navigation-and-crawl-budget"
title: "Faceted Navigation: Stop Filters from Flooding Google with Duplicate URLs"
track: "seo"
module: 7
order: 3
level: "advanced"
summary: "Apply a demand-and-stock rule to decide which filter combinations become indexable pages, keep the rest out by a stated method, and prove it with your target-crawl share."
objectives:
  - "Explain how filter combinations multiply URLs and why that wastes crawling on a large catalogue"
  - "Decide which filter combinations get an indexable page and which method keeps the others out"
  - "Measure the share of Googlebot requests reaching pages you want indexed, before and after a change"
builds_on:
  - "Google Search Central — crawl budget (crawl capacity and crawl demand) and guidance on managing faceted navigation URLs"
tags: ["faceted-navigation", "crawl-budget", "ecommerce-seo", "technical-seo", "log-analysis"]
updated: "2026-12"
---

## The Core Idea

Filters are good for shoppers and dangerous for crawling. Each filter that changes the URL multiplies the number of addresses a crawler can find, and nearly all of them show the same products in a different order. The job is to choose the few combinations that deserve to be search landing pages, shut the door on the rest, and then check the door actually closed.

## The Baseline

Google Search Central describes **crawl budget** as the set of URLs Googlebot can and wants to crawl on a site. It has two parts. **Crawl capacity** is how much fetching your server can take without slowing down. **Crawl demand** is how much Google wants to fetch, based on how popular and how fresh it judges your URLs to be.

Google is clear that most small and medium sites do not need to manage this. It becomes a real constraint on large sites, and on sites of any size that generate URLs without limit.

**Faceted navigation** (filtering a listing by attributes such as colour, size, brand or price) is the classic generator. Google's guidance warns that filter combinations can produce a near-endless URL space, which leads to two problems: crawling spent on useless URLs, and slower discovery of the pages you care about. Its suggested remedies include stopping crawlers from fetching filter URLs with robots.txt when you do not need them in search and, when you do, keeping those URLs clean and consistent.

## The Upgrade

The guidance tells you the risk and the available tools. It leaves the hard question open: *which* combinations should be indexable? Most stores answer by accident. Here is a rule, a method for each outcome, and a number that proves it worked.

### 1. The facet decision rule

A filter combination gets an indexable, internally linked page only when **both** are true:

- **Demand:** people search for the combination. Evidence is a keyword tool, Search Console queries, or your own site-search log.
- **Distinct stock:** the page shows a meaningfully different set of products from its parent, and enough of them to be worth landing on. Set a floor that fits your catalogue. Eight is a starting point, not a standard.

Everything else is kept out. That includes sort orders, view settings and almost every combination of three or more filters.

### 2. A stated method for each outcome

| Combination type | Method | Why |
| --- | --- | --- |
| Passes the rule | Clean static URL, self-referencing canonical, in the sitemap, linked from the parent category, own title and intro | It is now a real landing page |
| Fails the rule, crawling is a problem | Disallow the parameter patterns in robots.txt | The only option here that stops the fetch itself |
| Fails the rule, crawling is not a problem | Canonical to the parent category | Consolidates signals, but the URL is still fetched and the canonical is a hint |
| Returns zero products | Serve a "not found" status | Empty pages should not look like real ones |

Two supporting rules. Keep parameters in one fixed order, so colour-then-size and size-then-colour are never two URLs. And never stack a robots.txt block on a URL carrying a noindex, because a blocked page is never fetched and the tag is never seen.

### 3. The proof: target-crawl share

```text
Target-crawl share = Googlebot requests to URLs you want indexed / all Googlebot page requests
```

The best source is your server logs, filtered to verified Googlebot requests for pages (not images or scripts). If you cannot get logs, the Crawl Stats report in Search Console shows request totals and example URLs. It is a sample, so treat it as directional. Measure for 30 days before the change and again six to eight weeks after.

## How to Apply It

1. **List every facet** and whether selecting it changes the URL. Multiply the options to see the theoretical URL count for one category.
2. **Get the baseline.** Pull 30 days of Googlebot page requests and sort them into three buckets: URLs you want indexed, filter and parameter URLs, and everything else.
3. **Run the decision rule** over single filters and two-filter combinations for your main categories. Expect a short list of winners.
4. **Build the winners as real pages** with static URLs, and link to them from the parent category.
5. **Apply the keep-out method** to the rest, test the robots.txt patterns against real URLs before release, and confirm no winner is caught by a pattern.
6. **Re-measure** target-crawl share, and watch how quickly new products get indexed.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Living sells furniture online, with 1,900 products. Its sofas category has six facets: colour (12 options), material (6), seats (5), price band (5), brand (20) and sort order (4). Counting "not selected" as a choice for the first five, that is 13 x 7 x 6 x 6 x 21 x 4 = 275,184 possible URLs for one category.

**Baseline.** Thirty days of logs show 60,000 Googlebot page requests: 43,800 to parameter URLs, 9,600 to categories and products, and 6,600 to everything else. Target-crawl share is 9,600 / 60,000 = 16%. New products are taking three weeks to appear in search.

**Decision rule.** The team checks demand and stock:

| Combination | Demand | Products | Decision |
| --- | --- | --- | --- |
| Leather + corner | Yes | 34 | Page |
| Grey | Yes | 140 | Page |
| Velvet + 2 seats | Yes | 19 | Page |
| One niche brand | Yes | 3 | Keep out (below the floor) |
| Blue + velvet + 3 seats + price band | No | 2 | Keep out |
| Any sort order | No | Same set | Keep out |

Eleven combinations pass across the category. Each gets a static URL and a link from the sofas page. Parameter patterns are disallowed in robots.txt.

**Result.** Eight weeks later, a 30-day log shows 52,000 page requests, of which 37,440 reach target URLs. Target-crawl share is 37,440 / 52,000 = 72%. Total crawling fell, which is fine: the waste is what went.

## Common Mistakes

- **Using canonical tags to fix a crawling problem.** A canonical does not stop the fetch. Block the patterns if crawl waste is the issue.
- **Blocking everything, including combinations people search for.** Run the rule first and build the winners as static pages outside the blocked patterns.
- **Judging success by total crawl volume.** Fewer requests can be a better outcome. Track the share.
- **Treating this as urgent on a 200-product store.** If filter URLs are a small slice of crawling, spend the time elsewhere.

## Action Step

Open the Crawl Stats report in Search Console and look through the example URLs for successful page requests. Count how many of the first 50 contain a filter or sort parameter. Write that count down with today's date. As a rough personal threshold, more than 15 is a cue to pull server logs and run the full baseline.

## Quiz

### Q1. Your "oak + extendable" dining table filter has clear search demand and shows 22 products that differ from the parent listing. What should it become?
- [ ] A parameter URL with a canonical to the parent category
- [ ] A URL disallowed in robots.txt
- [x] A static, indexable page linked from the parent category
- [ ] A noindexed page listed in the sitemap

**Why:** It passes both tests, demand and distinct stock, so it earns a real landing page with a clean URL and internal links.

### Q2. Logs show most Googlebot requests going to sort-order URLs that already carry a canonical to the category. What does this tell you?
- [ ] The canonical tags are broken and need rewriting
- [x] Canonicals consolidate signals but do not prevent fetching, so the patterns need blocking
- [ ] Google has too little crawl capacity for the site
- [ ] The sort-order pages should be added to the sitemap

**Why:** A canonical is read only after the page is fetched. To stop the wasted requests themselves you need a crawl block on those patterns.

### Q3. After blocking filter parameters, total Googlebot requests drop by a fifth while target-crawl share rises from 20% to 70%. How should you read this?
- [ ] As a failure, because Google is crawling the site less
- [ ] As inconclusive until total requests return to the old level
- [ ] As a sign the robots.txt rules are blocking product pages
- [x] As a success, since crawling is now concentrated on pages you want ranked

**Why:** The goal is where crawling goes, not how much there is. A higher share on target pages with less waste is the intended outcome.
