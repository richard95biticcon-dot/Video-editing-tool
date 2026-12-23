---
id: "seo/control-indexing-robots-noindex-canonical"
title: "Control What Gets Indexed: Robots.txt, Noindex and Canonicals Without the Mix-Ups"
track: "seo"
module: 5
order: 1
level: "intermediate"
summary: "Pick the right control for any crawling, indexing or duplicate-URL problem with one decision table, and review the result monthly in Search Console."
objectives:
  - "Match a crawling, indexing or duplication problem to the single control that solves it"
  - "Spot combinations of robots.txt, noindex and canonical tags that cancel each other out"
  - "Run a monthly page indexing review that separates normal exclusions from real problems"
builds_on:
  - "Google Search Central documentation: robots.txt controls crawling, noindex controls indexing, canonicals consolidate duplicates"
  - "Martijn Koster — the Robots Exclusion Protocol"
tags: ["technical-seo", "robots-txt", "noindex", "canonical-tags", "indexing"]
updated: "2026-12"
---

## The Core Idea

Three controls do three different jobs: robots.txt decides what a search engine may fetch, noindex decides what it may show, and a canonical tag says which of several duplicate URLs should stand for the group. Most indexing accidents come from using one control for another's job, or stacking two so that neither works. Choose by the outcome you want, one control per URL.

## The Baseline

Martijn Koster proposed the Robots Exclusion Protocol in the 1990s: a plain text file at the root of a site that tells well-behaved crawlers which paths they should not request. It is a request about **crawling**, not a lock.

Google Search Central's documentation builds the rest of the picture:

- **robots.txt** stops Google fetching a URL. A blocked URL can still appear in results, usually with no description, if other pages link to it, because Google knows the address exists without having read it.
- **noindex** (a robots meta tag in the page, or an X-Robots-Tag HTTP header) tells Google not to show the page. Google has to fetch the page to see the instruction.
- **rel=canonical** nominates the preferred URL among duplicates or near-duplicates. Google treats it as a strong hint, weighed alongside redirects, internal links and sitemaps, not as a command.

## The Upgrade

Replace three half-remembered rules with one table that starts from the outcome, plus a monthly review that tells you whether the outcome happened.

### The decision table

| What you want to happen | Use | Never combine it with |
| --- | --- | --- |
| Stop crawlers spending requests on endless low-value URLs (and you can live with a bare URL occasionally showing) | robots.txt disallow | noindex or canonical on the same URLs; neither can be read |
| Keep a page visitors can use out of search results | noindex | a robots.txt block (the tag is never seen) or a canonical pointing elsewhere (mixed message) |
| Several URLs show the same content and one should rank | canonical to the preferred URL, with internal links and the sitemap using that URL too | noindex on the duplicates, or blocking them in robots.txt |
| A page has moved or been replaced for good | permanent (301) redirect | leaving the old URL in the sitemap and internal links |
| A page is gone and has no replacement | a 404 or 410 response | a robots.txt block, which hides the fact that it is gone |
| Content must stay private | a login | robots.txt, which is a public file that advertises the path |
| Something must leave results today | Search Console's removals tool, which is temporary, plus one permanent method above | the tool alone |

Two rules sit behind every row. **Anything written on the page only works if the page can be crawled.** And **send one signal per URL**: noindex says drop this page, canonical says this page equals that one, and asking for both invites Google to pick for you.

### The monthly review

Search Console's page indexing report lists non-indexed URLs by reason. Most are housekeeping: redirects, alternates with a proper canonical, pages you noindexed on purpose. As a working test of my own, an exclusion is a real problem only if at least one of these is true:

1. **It contains a URL you want indexed.** Filter the report to your submitted sitemap. Any sitemap URL that is excluded is a fault by definition.
2. **The count moved sharply with no release to explain it.** I use a change of more than a fifth in a month as the trigger; adjust for your site's size.
3. **Google chose a different canonical than yours on a page that earns money.** Your signals disagree somewhere.
4. **A status describes a contradiction**, such as a page that is indexed although blocked by robots.txt.

## How to Apply It

1. **Write the indexable list.** Your XML sitemap should contain only URLs you want in results, each returning a normal page and naming itself as canonical.
2. **Inventory the URL patterns you do not want**: internal search results, tracking and sort parameters, cart and account pages, print versions, staging hosts.
3. **Assign one row of the table to each pattern** and record it in a sheet: pattern, wanted outcome, control, date applied.
4. **Check for conflicts.** For each pattern, open one example in Search Console's URL Inspection and confirm whether crawling is allowed, whether indexing is allowed, and which canonical Google selected.
5. **Sequence changes.** To clear unwanted indexed pages, apply noindex first, wait until they drop out, and only then consider a robots.txt block.
6. **Review monthly** using the four triggers, logging each count.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brackenmoor Stables sells riding lessons and day courses online. Its sitemap lists 340 pages: courses, horse-care guides and articles. The page indexing report shows 610 indexed URLs.

Filtering to the sitemap, 322 of the 340 are indexed, so 288 indexed URLs are ones nobody chose (322 + 288 = 610) and 18 wanted pages are missing.

**The 288 extras.** 240 are course pages with a `?date=` parameter added by the booking calendar. Same content, many addresses: a duplication problem. Each variant gets a canonical pointing to the clean course URL, and the calendar's internal links stop appending the parameter. The other 48 are internal search pages reported as indexed though blocked by robots.txt. A past developer had added noindex to them and also disallowed `/search` in robots.txt, so Google never read the tag. The disallow comes out, the noindex stays, and the block is reconsidered once the pages have left the index.

**The 18 missing.** Eleven are excluded by a noindex tag: seasonal courses where a template setting survived a relaunch. That is trigger 1, and it is fixed the same day. Seven are crawled but not indexed, which is a content and internal linking question, not a controls question.

Next month's check: have the 240 parameter URLs moved into the alternate-with-canonical line, and the 11 courses into indexed?

## Common Mistakes

- **Blocking a page in robots.txt to get it out of results.** That freezes it in place. Allow crawling and use noindex, or remove the page.
- **Putting noindex and a canonical to another URL on the same page.** Decide whether the page is a duplicate (canonical) or unwanted (noindex).
- **Writing noindex rules inside robots.txt.** Google does not support it. Use the meta tag or HTTP header.
- **Treating every excluded URL as an error.** Read the reason first; apply the four triggers.

## Action Step

Open the page indexing report, filter it to your submitted sitemap, and write down every reason that still lists URLs. For each, name the row of the decision table that applies and the one change required.

## Quiz

### Q1. Your thank-you pages appear in Google. A colleague suggests disallowing /thank-you/ in robots.txt today. What is the better plan?
- [ ] Disallow the folder and also add a canonical tag to the home page
- [x] Add noindex, keep the folder crawlable until the pages drop out, then decide whether a block is still needed
- [ ] Disallow the folder and submit the sitemap again
- [ ] Add noindex and disallow the folder at the same time to be safe

**Why:** Noindex only works if Google can fetch the page and read it. Blocking first, or at the same time, hides the instruction and can leave the URLs in results.

### Q2. A shop's colour filter creates ten URLs showing the same jacket page. Which control fits?
- [x] A canonical on each variant pointing to the main jacket URL
- [ ] Noindex on every variant plus a canonical to the main URL
- [ ] A robots.txt disallow for the variants so Google sees only the main page
- [ ] A 410 response on the variants

**Why:** This is duplication, so the job is consolidation. Noindex adds a conflicting signal, a block hides the canonical, and a 410 breaks pages shoppers use.

### Q3. Your monthly review shows 900 URLs listed as alternate pages with a proper canonical, about the same as last month, and 6 sitemap URLs excluded by noindex. Where do you act?
- [ ] On the 900, because it is the largest number in the report and so the biggest risk
- [ ] On both, since any exclusion costs rankings
- [ ] On neither, because exclusions are normal housekeeping
- [x] On the 6, because wanted pages are being kept out

**Why:** Stable, intended exclusions are housekeeping. A sitemap URL carrying noindex meets the first trigger: a wanted page is excluded.
