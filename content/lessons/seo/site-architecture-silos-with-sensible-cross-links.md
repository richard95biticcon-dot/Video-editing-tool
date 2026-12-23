---
id: "seo/site-architecture-silos-with-sensible-cross-links"
title: "Design a Site Structure Search Engines and Buyers Can Both Follow"
track: "seo"
module: 4
order: 2
level: "intermediate"
summary: "Organize your site into themed sections, allow cross-links only when they pass a usefulness test, and audit that every important page sits within three clicks of home."
objectives:
  - "Lay out a themed section hierarchy with matching navigation and URLs for a site under a hundred pages"
  - "Decide whether a cross-section link belongs using a three-question usefulness test"
  - "Run a click-depth audit and fix pages buried more than three clicks from the home page"
builds_on:
  - "Bruce Clay — SEO siloing: themed site sections built through directory structure and linking"
tags: ["site-architecture", "siloing", "click-depth", "navigation", "url-structure"]
updated: "2026-12"
---

## The Core Idea

Structure decides which of your pages get found, by crawlers and by people. Group pages into clear themed sections so each section shows what it is about, then make sure no page that matters is buried. Theme gives relevance; shallow depth gives reach. You need both.

## The Baseline

Bruce Clay popularized **siloing** as an SEO method. A silo is a section of a site devoted to one theme. He describes two ways to build one: through the directory structure, so pages on a theme live together under one folder, and through linking, so pages on a theme link mainly to each other and to their section's main page.

The logic holds up. A section in which every page concerns one subject makes it easier for a search engine to work out what the section's main page should rank for, and easier for a visitor to know where they are. A site where every page links to every other page, in no pattern, sends neither signal.

## The Upgrade

Siloing is often taught in a strict form: pages in one section should not link to pages in another, or should do so only through the section's top page, so that theme is never diluted. That rule is the blind spot. Readers do not stay in sections. Someone reading a guide frequently needs the service that solves the problem, and that service lives elsewhere. A rule that withholds the link serves the diagram, not the buyer, and it also keeps authority away from the commercial pages that need it most.

Keep the hierarchy. Replace the prohibition with a test, and add an audit.

### The usefulness test for cross-section links

Add a link from one section to another only if all three answers are yes:

1. **Next step:** Would a reader at this exact sentence plausibly want that page next?
2. **Best target:** Is it the single best page on your site for that need?
3. **Honest anchor:** Can the link text say plainly what they will get?

A cross-link that passes sits inside the body copy, at the sentence where the need arises. A block of links to every service pasted under every article fails question one.

### The click-depth audit

**Click depth** is the fewest clicks needed to reach a page starting from the home page. Deeply buried pages tend to be crawled less often and receive less internal authority, and visitors rarely reach them. The working standard: **every page that matters is reachable within three clicks.** Three is a practical rule of thumb, not a search engine rule; the principle is that important pages should not be far from home.

### A starter structure for sites under a hundred pages

```text
Home                                  depth 0
  Section hub (4 to 7 of these)       depth 1   /section/
    Page                              depth 2   /section/page-name/
    Sub-hub, only if a section
    passes about 15 pages             depth 2   /section/topic/
      Page                            depth 3   /section/topic/page-name/
```

- Main navigation lists the section hubs and nothing else.
- Each hub links to every page beneath it, with a line saying what each is.
- URLs mirror the hierarchy; no dates, no category codes.
- Breadcrumbs appear on every page below a hub.

The arithmetic shows why small sites rarely need more levels: a home page linking to 6 hubs that each list 15 pages reaches 90 pages at depth two. With the hubs and the home page, that is 97 pages, none more than two clicks away.

## How to Apply It

1. **List every URL** from your sitemap or a crawl.
2. **Sort pages into 4 to 7 themes** based on how buyers think (what you do, who you help, guides, company), not your org chart.
3. **Create or fix a hub page** for each theme that links to all its pages.
4. **Measure click depth.** Run a site crawler, which reports depth per URL, or on a small site count by hand from the home page.
5. **Raise anything important at depth four or more** by linking it from its hub or adding a sub-hub.
6. **Review cross-section links** with the three questions. Add the ones readers need; remove boilerplate blocks.
7. **If you change URLs,** redirect each old address to its new one with a permanent redirect and update internal links to point at the new address directly.

## Worked Example

*Hypothetical business; numbers are illustrative.* Ledgerlight is an accounting practice for freelance creatives with a 60-page site: the home page, a services hub with 6 service pages, a who-we-help hub with 5 profession pages, a blog index with 41 guides, and 4 company pages.

The blog index shows 10 posts per page with only an "older posts" link. Posts on the first archive page sit at depth two, on the second at depth three, the third at depth four, and so on. The 41 posts fall 10, 10, 10, 10 and 1 across five archive pages, so 21 guides sit at depth four or deeper. One of them, a guide to choosing between sole trader and limited company status, is the question most new clients ask, and it is six clicks from home.

The fix: rename the blog Guides and add four sub-hubs (tax returns, expenses, business structure, getting paid), each listing its guides. That adds 4 pages, for 64 in total. Every guide is now home, Guides, sub-hub, guide: depth three. Old blog URLs redirect to the new ones.

Then cross-links. The guide on expenses an illustrator can claim gets one link to the page on accounting for illustrators and one to the tax return service, each at the sentence where the reader would wonder about help. Strict siloing would forbid both. A proposed block listing all six services under every guide is dropped: on most guides, most of those services are nobody's next step.

## Common Mistakes

- **Organizing by publish date.** Chronological archives bury your best pages over time. Organize by topic.
- **Treating silos as walls.** Use the three questions; link across sections where the reader needs it.
- **Putting everything in the main navigation.** A menu of forty links flattens depth but erases theme. Link hubs from the menu and pages from hubs.
- **Restructuring URLs without redirects.** Every changed address needs a permanent redirect, or you discard what the old page had earned.

## Action Step

Pick the five pages most important to your revenue. Starting at your home page, count the clicks needed to reach each using only links a visitor can see. Write the number beside each page. For any page at four or more, note the hub that should link to it and add that link today.

## Quiz

### Q1. A guide in your Guides section explains a problem that one of your services solves. A strict silo rule says not to link across sections. What should you do?
- [ ] Follow the rule so the section's theme is not diluted
- [x] Add a link at the relevant sentence, since it is the reader's likely next step
- [ ] Add a block of links to all services at the bottom of every guide instead, so none is missed
- [ ] Move the service page into the Guides section

**Why:** The link passes the usefulness test: a real next step, the best target, and an anchor that can describe it honestly. Boilerplate blocks fail the first question.

### Q2. Your crawl shows a high-value comparison page at click depth five, reachable only through paginated archive pages. What is the most appropriate fix?
- [ ] Add the page to the main navigation alongside thirty others
- [ ] Shorten its URL so it looks closer to the root
- [ ] Publish it again as a new post each quarter so it returns to the first archive page
- [x] Link it from the hub page of its section, or add a topic sub-hub that lists it

**Why:** Depth is set by links, not URL length. A hub or sub-hub link brings the page within three clicks while keeping the themed structure intact.

### Q3. A 70-page site is planning four levels of nested folders, with several folders holding two or three pages each. What is the best advice?
- [x] Flatten it: a home page, a handful of section hubs and pages directly beneath them is enough at this size
- [ ] Add a fifth level so each folder holds exactly one page
- [ ] Remove all folders and place every page at the root with no hubs
- [ ] Keep the plan, since more levels always signal more topical depth

**Why:** A few hubs each listing up to about fifteen pages covers a site this size within two clicks. Extra levels add depth without adding theme.
