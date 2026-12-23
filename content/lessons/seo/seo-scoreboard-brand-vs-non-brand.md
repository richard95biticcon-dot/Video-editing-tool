---
id: "seo/seo-scoreboard-brand-vs-non-brand"
title: "Build an SEO Scoreboard: Separate Brand from Non-Brand and Track What Compounds"
track: "seo"
module: 1
order: 5
level: "beginner"
summary: "Set up a four-number monthly report that separates brand searches from SEO-earned traffic and tells you what to do when a number stalls."
objectives:
  - "Split Search Console query data into branded and non-branded segments"
  - "Track four monthly numbers that show whether organic search is compounding"
  - "Choose the next action from a stated response to whichever number has stalled"
builds_on:
  - "Established practice: reporting organic performance from Google Search Console's performance report (clicks, impressions, click-through rate, average position)"
tags: ["seo-reporting", "search-console", "branded-search", "seo-metrics", "measurement"]
updated: "2026-12"
---

## The Core Idea

Total organic clicks blend two different things: people who already knew your name and typed it, and strangers who found you because a page ranked. Only the second is SEO progress. A scoreboard that separates them, and adds three numbers that move before revenue does, shows whether your work is building up and where to push next.

## The Baseline

Google Search Console's performance report is the standard starting point for organic reporting, and it offers four measures.

- **Clicks:** visits to your site from Google's results.
- **Impressions:** how many times a result from your site was shown.
- **Click-through rate (CTR):** clicks divided by impressions.
- **Average position:** the typical placement of your result, averaged over every time it was shown.

Each can be broken down by query, page, country, device and date. The usual beginner report compares this month's four totals with last month's and calls an increase a win.

## The Upgrade

Those totals hide the question that matters. Searches containing your brand name rise when you run ads, appear on a podcast or get recommended by a customer. That is good news, but SEO did not cause it, and most businesses rank first for their own name with little or no SEO work. Mixed together, brand growth can mask a stalled content programme, and a brand dip can hide real gains.

**The split.** In the performance report, add a query filter that excludes every way people write your name. A regular expression (a pattern that matches text) covers the variants in one filter:

```text
Query -> Custom (regex) -> Doesn't match regex
yourbrand|your brand|yourbrnad|yourproductname
```

If your account offers a built-in branded filter, check its results against your own list before relying on it. One caveat: Search Console withholds some rare queries for privacy, so brand plus non-brand will not add up to the total. Compare each segment with its own history.

**The four numbers.** These thresholds are a proposal to start from. Set your own, then keep them fixed so months are comparable.

| Number | How to get it | What it tells you |
| --- | --- | --- |
| 1. Non-brand clicks | Clicks with the brand filter applied | Whether strangers are finding you |
| 2. Pages earning clicks | With the filter on, count pages above a small floor, such as 10 clicks a month | Whether success is spreading beyond a few pages |
| 3. Queries in positions 4 to 15 | With the filter on, count queries in that range above an impression floor | Your near-term pipeline: queries close to earning real clicks |
| 4. Organic conversions from non-brand pages | In your analytics tool: sign-ups, enquiries or sales from organic sessions that landed on pages other than the home page | Whether the traffic is worth having |

**The response when one stalls.** Stalled means flat or down for two months running.

| Stalled number | Likely cause | Response |
| --- | --- | --- |
| Non-brand clicks | A symptom, not a cause | Read the other three to find where the stall begins |
| Pages earning clicks | New pages are not getting indexed, or they target queries you cannot win yet | Check recent pages with the triage from "Crawl, Index, Rank: Find the Stage Where Your Page Is Getting Lost"; choose more specific topics |
| Queries in positions 4 to 15 rising while clicks stay flat | Pages are stuck just short | Stop publishing for a month; improve those pages, add internal links, rewrite titles |
| Queries in positions 4 to 15 falling while clicks stay flat | You are losing ground | List the queries that dropped out and compare your pages with what now outranks them |
| Conversions flat while non-brand clicks rise | Topics too far from a purchase, or pages with no next step | Shift new topics toward buying intent; add one clear, relevant offer to top pages |

## How to Apply It

1. **List your brand terms:** company name, product names, spaced versions and common misspellings.
2. **Build the exclusion filter** and save the pattern in your report notes.
3. **Fix your floors** for numbers 2 and 3, sized to your traffic. A small site might use 10 clicks and 100 impressions.
4. **Define number 4 in analytics.** Choose one conversion that matters and segment it to organic search sessions by landing page.
5. **Record the four numbers** for the last full calendar month and the month before, in a sheet with one row per month.
6. **Write one sentence under each month:** which number stalled, and the response you will carry out.
7. **Repeat in the first week of each month.** Compare the same month a year earlier once you have the history, since many businesses are seasonal.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kilnside Studio runs pottery courses for adults and takes bookings online. The founder's report says organic clicks grew from 2,600 to 3,200 in a month, a rise of 23 percent, and credits the blog.

She applies the brand filter.

| | Previous month | Last month |
| --- | --- | --- |
| Brand clicks | 1,700 | 2,350 |
| Non-brand clicks | 640 | 610 |
| Withheld queries (remainder) | 260 | 240 |
| Total | 2,600 | 3,200 |

Brand clicks rose by 650, which lines up with the studio's sponsorship of a local arts festival that month. Non-brand clicks fell by 30, about 5 percent. The growth was real, but it was not SEO.

The other numbers: pages earning at least 10 non-brand clicks stayed at 14. Queries in positions 4 to 15 with at least 100 impressions rose from 22 to 31. Course bookings that began on non-brand landing pages went from 9 to 8.

Reading the response table: pages flat, near-miss queries rising, clicks flat. Pages are stuck just short. She pauses new posts for a month, takes the five near-miss queries with the most impressions, and improves the pages behind them, starting with a guide to choosing a first wheel-throwing course, which sits at position 9.

## Common Mistakes

- **Reporting the total and stopping.** Always show brand and non-brand side by side.
- **Forgetting misspellings and product names.** Brand clicks leak into non-brand and flatter the result. Review the filtered query list and extend the pattern.
- **Reading site-wide average position as a grade.** It shifts when you start ranking for new, lower queries, which is good news that looks bad. Count queries in a position range instead.
- **Changing floors or definitions mid-year.** The trend becomes meaningless. Fix them and note any change.
- **Treating analytics conversions as exact.** Consent settings and blocked tracking hide some of them. Watch the direction, not the precise count.

## Action Step

Open the performance report, build the brand exclusion filter, and write down last month's brand clicks and non-brand clicks beside the same figures for the month before. Add one sentence stating which segment drove the change. That is the first row of your scoreboard.

## Quiz

### Q1. Organic clicks rose 30 percent in the month a television feature aired. Non-brand clicks were flat. What is the accurate summary?
- [ ] The SEO programme is working and should be scaled
- [ ] Search Console data is unreliable this month
- [ ] SEO caused the television feature to perform well
- [x] Awareness from the feature drove brand searches; SEO-earned traffic did not grow

**Why:** The increase sits entirely in searches for the brand name, which publicity creates. Flat non-brand clicks show the content programme itself did not advance.

### Q2. For three months your count of queries in positions 4 to 15 has climbed while non-brand clicks have not moved. What is the best next step?
- [ ] Publish twice as many new articles to widen the pool of ranking queries
- [x] Pause new publishing and improve the near-miss pages
- [ ] Remove the pages ranking below position 10
- [ ] Add your brand name to every title

**Why:** A growing pool of near-miss queries with flat clicks means pages are stuck just short. Strengthening those pages is the closest route to more clicks.

### Q3. Non-brand clicks have doubled in six months, but enquiries from organic landing pages have not changed. Which response fits?
- [ ] Conclude that SEO does not work for this business
- [ ] Stop measuring conversions, since growing clicks are the real goal of an SEO programme
- [x] Shift new topics toward buying intent and add a clear next step to top pages
- [ ] Widen the brand filter until the numbers match

**Why:** Traffic is growing but is not the kind that converts, or the pages offer no path forward. The fix is closer-to-purchase topics and a clear offer, not more of the same traffic.
