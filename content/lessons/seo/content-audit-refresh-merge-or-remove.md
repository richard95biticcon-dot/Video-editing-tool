---
id: "seo/content-audit-refresh-merge-or-remove"
title: "Refresh, Merge or Remove: A Content Audit That Lifts the Whole Site"
track: "seo"
module: 4
order: 4
level: "intermediate"
summary: "Audit your existing pages with a five-row decision table built on twelve months of data, and set a decay alert that flags pages before their traffic is gone."
objectives:
  - "Assemble the per-page data an audit needs from Search Console and analytics"
  - "Assign every page to keep, refresh, merge or remove using a decision table"
  - "Carry out a substantive refresh and set a decay alert for pages losing clicks"
builds_on:
  - "Established practice: the content audit — review existing pages and keep, improve, consolidate or remove each one"
tags: ["content-audit", "content-refresh", "content-pruning", "content-decay", "redirects"]
updated: "2026-12"
---

## The Core Idea

Every page you have published is either helping your site or sitting on it. An audit turns that pile into four decisions, and it is usually faster than writing new content because the pages already exist.

## The Baseline

The content audit is long-established practice with no single originator. You list every page, gather performance data for each, and decide its fate: keep it, improve it, consolidate it with another, or remove it.

The practice is right about the main thing. Content is an asset that depreciates. Facts go stale, competitors publish something better, and a site that only ever adds pages ends up with several weak answers to the same question. Google's published guidance is consistent with this: it has said its ranking systems work mainly page by page but also take some site-wide signals into account.

## The Upgrade

Most audits stall at the spreadsheet. The data is collected, then every row gets debated by feel. What is missing is a rule that turns the data into a decision, a definition of what counts as a refresh, and a way to catch decline early.

### The data: one row per URL

- **Clicks, last 12 months** (Search Console)
- **Clicks in the last 3 months and in the same 3 months a year earlier.** Same months, so seasonality does not look like decay.
- **Top query** for the page
- **Conversions or assisted enquiries** (analytics)
- **External links** (Search Console Links report or a backlink tool)
- **Business purpose outside search:** used by sales, support, email, ads, or legally required. Yes or no.

### The decision table

Read from the top; the first row that matches wins.

| If the page... | Decision | What you do |
| --- | --- | --- |
| Shares its top query and intent with another page | **Merge** | Fold the best material into the stronger page; permanently redirect the weaker URL to it |
| Earned meaningful clicks a year ago and has lost 30% or more | **Refresh** | Substantive update at the same URL |
| Earns steady or growing clicks, or converts | **Keep** | Leave it; recheck next audit |
| Has no search clicks but has external links or a business purpose | **Keep or redirect** | Keep if people use it; otherwise redirect to the closest relevant page |
| Has no clicks in 12 months, no links and no purpose | **Remove** | Delete it and let the URL return a not-found or gone status; drop internal links to it |

Two cautions. Redirect only to a page that genuinely covers the same need; redirecting everything to the home page helps nobody. And removal is housekeeping, not a ranking trick: it tidies what you ask search engines to crawl and visitors to wade through, with no guaranteed lift.

### What a real refresh is

Changing the date, swapping a few words or adding a paragraph of filler is not a refresh. A refresh passes this check:

- At least one piece of **new information**: current figures, a new example, a first-hand result, a changed recommendation
- **Stale material removed**, not just added to
- **Intent rechecked** against the current results page, and structure adjusted if the format searchers want has changed
- The visible date updated **only because** the above happened

### The decay alert

Flag any page whose clicks over the last 3 months are **30% or more below the same 3 months a year earlier**, provided it earned at least 100 clicks in the earlier period. The floor stops tiny pages triggering on noise. Both numbers are working thresholds of mine; tighten or loosen them to fit your traffic, then hold them steady. Check quarterly. Before refreshing a flagged page, confirm the drop is the page's own and not a sitewide fall (the lesson Diagnose an Organic Traffic Drop Before You Change Anything covers that).

## How to Apply It

1. **Export all URLs** with 12 months of Search Console data and add the analytics and link columns.
2. **Sort by top query** to surface pages chasing the same search; mark merge groups.
3. **Calculate year-on-year change** for the 3-month window and apply the decay alert.
4. **Work down the decision table** for every remaining row and write the decision in a column.
5. **Act in this order:** merges, then refreshes of the highest-click decaying pages, then removals.
6. **Record the date of each change** so you can compare the page 8 to 12 weeks later.
7. **Total the site's non-brand clicks** before and after, since the aim is the whole site, not any one page.

## Worked Example

*Hypothetical business; numbers are illustrative.* Greenlane is a garden design studio with 120 blog posts written over seven years.

The audit sheet produces:

| Decision | Posts | Detail |
| --- | --- | --- |
| Keep | 46 | Steady clicks or regular enquiries |
| Refresh | 18 | Tripped the decay alert |
| Merge | 22 | Eight groups; 8 survivors, 14 URLs redirected |
| Remove | 34 | 6 have external links and are redirected to relevant guides; 28 deleted |

That is 46 + 18 + 22 + 34 = 120. After the work, 120 minus 14 merged away minus 34 removed leaves 72 live posts.

One refresh in detail: a guide to design ideas for small gardens earned 1,900 clicks from March to May last year and 1,140 in the same months this year. The loss is 760 clicks, which is 40 percent, over the alert line and well above the 100-click floor. The current results page now favours photo-led examples with rough budgets. The studio replaces six stock ideas with four of its own completed projects, adds what each cost in broad bands, removes a section on a product no longer sold, and restructures around garden size. Then it updates the date.

One merge: three posts on choosing paving, written in different years, all show the same top query. The strongest keeps its URL, takes the best material from the other two, and receives both redirects.

## Common Mistakes

- **Comparing this month with last month.** Seasonal businesses will see false decay. Compare the same months a year apart.
- **Deleting on traffic alone.** Check links and business purpose first; a page sales sends to every prospect is not dead weight.
- **Date-only updates.** If nothing a reader would notice has changed, leave the date alone.
- **Merging pages with different intents.** A cost page and a how-to page on the same subject are two pages. Merge only on shared query and intent.

## Action Step

In Search Console, open the performance report, compare the last 3 months with the same period last year, and switch to the pages view. Sort by click difference and write down the five pages that lost the most. Beside each, note whether it clears the 30 percent and 100-click thresholds and which row of the decision table it falls under.

## Quiz

### Q1. A page had 800 clicks in September to November last year and 500 in the same months this year. The rest of the site is stable, and no other page targets its query. What does the table say?
- [ ] Keep, because 500 clicks is still healthy
- [x] Refresh, because it has lost more than 30 percent from a meaningful base
- [ ] Remove, because it is declining
- [ ] Merge it into the home page

**Why:** The loss is 300 of 800, or 37.5 percent, above the alert line and the 100-click floor. A page with a good history and a page-specific decline gets a substantive refresh.

### Q2. A page has had no search clicks in 12 months and no external links, but your support team links customers to it weekly. What should you do?
- [ ] Delete it to prune low-quality content
- [ ] Redirect it to the home page
- [ ] Rewrite it to target a high-volume keyword so that it starts earning clicks
- [x] Keep it, because it has a business purpose outside search

**Why:** Removal is for pages with no traffic, no links and no purpose. A page customers rely on fails the third condition regardless of its search performance.

### Q3. A colleague proposes "refreshing" forty old posts this week by updating each publish date and rewording the introduction. What is the best response?
- [x] Decline, and properly refresh the few pages the decay alert flags
- [ ] Agree, since a recent date is the main freshness signal
- [ ] Agree, but only change the dates and leave the introductions exactly as they are
- [ ] Decline, and delete all forty posts instead

**Why:** A changed date with no real change misleads readers and gives them nothing new. The refresh check requires substantive updates, applied first to the pages the decay alert flags.
