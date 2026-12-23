---
id: "seo/crawl-index-rank-triage"
title: "Crawl, Index, Rank: Find the Stage Where Your Page Is Getting Lost"
track: "seo"
module: 1
order: 1
level: "beginner"
summary: "Run a five-minute triage that shows whether a traffic-less page is failing at discovery, indexing, ranking or the click, then apply the one fix that matches."
objectives:
  - "Explain the stages a page passes through between being published and earning a search click"
  - "Read a site: search, URL Inspection and the performance report in a fixed order to locate the failing stage"
  - "Choose the fix that matches the failing stage instead of rewriting content by default"
builds_on:
  - "Google Search Central — How Search Works: crawling, indexing and serving search results"
tags: ["crawling", "indexing", "search-console", "seo-diagnosis", "technical-seo"]
updated: "2026-12"
---

## The Core Idea

A page earns search traffic only after it clears a series of gates, one after another: Google has to find it, store it, show it for a query, and then a person has to choose it. A page with no traffic is stuck at one of those gates, and work on any later gate is wasted until it opens. So the first job is to find out which one.

## The Baseline

Google's own documentation, *How Search Works*, describes three stages.

- **Crawling.** Automated programs called crawlers discover URLs, mostly by following links from known pages and by reading sitemaps (files listing the URLs you want found), then download them.
- **Indexing.** Google analyses the downloaded page and decides whether to store it in its index, the database that search results are drawn from. Google says plainly that it does not index every page it crawls.
- **Serving results.** When someone searches, Google picks pages from the index and orders them by how relevant and useful it judges them for that query.

The stages are sequential. A page that was never crawled cannot be indexed, and a page that is not in the index cannot rank for anything, however well it is written.

## The Upgrade

The model explains what happens. It does not tell you where your own page is stuck, and that gap is why beginners rewrite a page that Google has never seen. Two additions make it a diagnostic.

**First, add a fourth gate: the click.** A page can be shown on the first results page and still be passed over. That is a different failure from ranking poorly, with a different fix.

**Second, read three sources in a fixed order.** The order runs from quickest to most detailed.

1. **A site: search.** Type `site:` followed by the full page address into Google. If the page appears, it is indexed, so skip to read 3. If not, treat that as a hint only, because this search is not a complete listing of the index.
2. **URL Inspection in Google Search Console** (Google's free tool for site owners). Paste in the address. The tool states whether the URL is on Google and, if not, why.
3. **The performance report, filtered to that one page**, for the last three months. Look at impressions (how often the page was shown), average position and clicks.

Then match what you found to this table. Status labels are paraphrased, because Google changes its wording from time to time.

| What you find | Stuck at | Matching fix | Do not bother with |
| --- | --- | --- | --- |
| Google does not know the URL | Discovery | Link to it from pages that are already indexed, add it to the sitemap, request indexing | Rewriting the text |
| Known but not yet crawled | Crawl | Add internal links from your strongest pages, check the server responds quickly and reliably, then wait | Title changes |
| Blocked by an instruction on your own site (see below) | Index (self-inflicted) | Remove or correct the instruction | Any content work |
| Crawled but not indexed | Index | Make the page clearly different from and more substantial than its neighbours, or merge it into a stronger page | Repeated indexing requests |
| Indexed, but few impressions or a position past the second results page | Rank | Check the page matches what searchers want, improve it, earn internal and external links | Resubmitting the sitemap |
| Shown on the first results page but rarely clicked | Click | Rewrite the title and description (the headline and summary shown in the search result) so they state a specific benefit | Building links |

Three instructions cause the self-inflicted row. A **robots.txt rule** is a line in a text file on your site telling crawlers not to fetch certain addresses. A **noindex tag** is a line in a page's code asking not to be stored. A **canonical tag** names the preferred version of a page, and if it points at a different address, that other address is the one stored.

The table tells you where to work, not that the work will succeed. And "crawled but not indexed" is a judgement about the page, so pressing the request button again does not change the answer.

## How to Apply It

1. **List the pages that matter and get no organic traffic.** Start with pages that could bring revenue.
2. **Run the site: search for each.** Note "appears" or "does not appear".
3. **Inspect every page that did not appear.** Copy the stated reason into your list word for word.
4. **Open the performance report for every indexed page.** Record impressions, average position and clicks for three months.
5. **Write the stuck stage beside each page** using the table, and do only that row's fix.
6. **Re-run the triage after two to four weeks.** A page that has moved to the next gate gets the next row's fix.

## Worked Example

*Hypothetical business; numbers are illustrative.* Quarry Lane Climbing is an indoor climbing centre in a former quarry workshop. The owner plans to spend a weekend rewriting three pages that bring in nothing.

**Page 1, a guide to a first visit, published five weeks ago.** The site: search shows nothing. URL Inspection says Google does not know the address. The guide was announced in the email newsletter but no page on the site links to it and it is missing from the sitemap. Stage: discovery. Fix: link to it from the home page and the bookings page, add it to the sitemap, request indexing. Twenty minutes, no rewriting.

**Page 2, children's birthday parties.** Not in the site: search. Inspection reports it was crawled but not indexed. The page has about 60 words and repeats the group bookings page almost exactly. Stage: index. Fix: add what only this page can say, such as age limits, group sizes, what the instructors cover, photos of the party room and the pricing.

**Page 3, a climbing shoe size guide.** It appears in the site: search. Over three months it had 2,400 impressions at an average position of 6.8 and earned 19 clicks, a click-through rate of 0.8 percent. Stage: click. The title reads "Size Guide | Quarry Lane Climbing", which never says what is being sized. Fix: a title such as "What Size Climbing Shoes Do I Need? Fit Chart by Street Shoe Size".

Only one of the three pages needed new content.

## Common Mistakes

- **Rewriting first.** New words cannot help a page Google has not stored. Run the triage before you open the editor.
- **Treating a missing site: result as proof.** It is a quick hint. Confirm with URL Inspection before acting.
- **Requesting indexing again and again.** One request is enough. If the page is still excluded, fix the cause in the table.
- **Judging a week-old page.** Discovery and crawling can take days or weeks. Give a page a few weeks first.

## Action Step

Pick the one page you most want traffic for. Run the three reads in order and write a single line: the page address, what each read showed, the stage it is stuck at, and the matching fix from the table. Put that fix on your calendar for this week.

## Quiz

### Q1. A service page published two months ago has no impressions. URL Inspection reports it was crawled but is not indexed. What should you do first?
- [ ] Rewrite the title tag to be more enticing
- [ ] Ask other sites to link to the page
- [x] Make the page clearly more substantial and distinct from similar pages on the site, or merge it into one
- [ ] Request indexing once a day until it is accepted

**Why:** Google has already seen the page and declined to store it, so the cause is the page's value or duplication. Titles and links act on later gates, and repeated requests do not change the verdict.

### Q2. A page shows 3,000 impressions over three months at an average position of 5 and 15 clicks. Which stage is failing?
- [ ] Crawling, because Google is visiting too rarely
- [x] The click, because the page is shown on page one but rarely chosen
- [ ] Indexing, because the page is only partly stored
- [ ] Ranking, because position 5 is too low on the results page for searchers to see it at all

**Why:** Impressions at position 5 prove the page is crawled, indexed and ranking. A click-through rate of 0.5 percent at that position points to the title and description.

### Q3. Your new guide does not appear in a site: search. What is the right next move?
- [x] Check the page in URL Inspection for its actual status and reason
- [ ] Conclude that the page is not indexed and start rewriting it before the week is out
- [ ] Add more keywords to the first paragraph
- [ ] Wait three months before looking again

**Why:** A missing site: result is only a hint. URL Inspection gives the actual status and reason, which decides which row of the table applies.
