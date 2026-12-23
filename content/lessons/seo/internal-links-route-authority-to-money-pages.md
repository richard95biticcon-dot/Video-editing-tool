---
id: "seo/internal-links-route-authority-to-money-pages"
title: "Internal Links: Route Authority and Context to the Pages That Matter Most"
track: "seo"
module: 4
order: 3
level: "intermediate"
summary: "Run a monthly internal linking routine that sends authority from your most-linked pages to your priority pages, clears orphan pages and tracks the effect."
objectives:
  - "Identify which of your pages hold the most external links and which priority pages are under-linked"
  - "Add contextual internal links with descriptive, varied anchor text"
  - "Find orphan pages and track internal links against ranking movement for each priority page"
builds_on:
  - "Larry Page and Sergey Brin — PageRank: links pass authority from one page to another"
tags: ["internal-linking", "pagerank", "anchor-text", "orphan-pages", "seo-routine"]
updated: "2026-12"
---

## The Core Idea

The pages that attract links from other sites are rarely the pages that make you money. Internal links are how you move what the first group has earned to the second group, and they are the only links whose placement and wording you fully control. Most sites leave this to chance.

## The Baseline

Larry Page and Sergey Brin developed PageRank at Stanford in the late 1990s, and it became the foundation of Google. The core idea: a link works like a vote, and a vote from a page that itself has many votes counts for more. Each page shares its authority among the pages it links to.

Nothing in that idea distinguishes links between sites from links inside one site. A page on your site that has earned external links passes some of that authority along its internal links too. Google today uses many signals and no longer publishes PageRank scores, but links, including internal ones, remain a way it discovers pages and judges their relative importance. The link text, called **anchor text**, also gives it context about what the destination page covers.

## The Upgrade

The principle explains why internal links matter. It does not tell you where to add them, how many, or how to know whether they helped. The routine below does, in about an hour a month.

### Step 1: Find your donors

A **donor** is a page with more external links than its commercial value needs: a calculator, a study, a popular guide. Open Search Console's Links report, which lists your pages by external links, or use any backlink tool. Take the top ten, leaving out the home page.

### Step 2: Name your priority pages

Choose three to five pages that earn revenue and rank just short of where they would get clicks, roughly positions 4 to 15.

### Step 3: Connect them in context

On each donor, look for a sentence where a priority page is a natural next step and link from there. Body-copy links carry surrounding context and readers actually click them. If no sentence fits, add one that is true and useful, or skip that donor. Never force it.

### Step 4: Hold the anchor-text line

**Descriptive and varied, never one exact phrase repeated sitewide.**

- Descriptive: the link text says what the destination covers. "Click here" and "learn more" waste the signal.
- Varied: write each anchor for the sentence it sits in.
- Not repeated: the same commercial phrase in every link reads as manipulation to people and risks reading that way to search engines. As my own rule of thumb, no single phrase should make up more than about half of the contextual links to a page.

### Step 5: Find and fix orphans

An **orphan page** has no internal links pointing to it, so crawlers and visitors can reach it only through the sitemap or from outside. Compare the URLs in your sitemap with the URLs a site crawler reaches by following links. Any URL in the first list and not the second is an orphan. Link each one from a relevant page, redirect it, or remove it.

### Step 6: Track it

Search Console's internal links count includes menus and footers, so every page in your navigation looks equally well linked. Count **contextual** links separately, with a crawler or by searching your own site for mentions.

```text
Priority page | Contextual links in | Distinct anchors | Avg position | Non-brand clicks (28 days)
```

Log it monthly. If links rose and nothing moved after two to three months, internal authority was not the constraint: look at the page's content, its intent match, or its external links.

## How to Apply It

1. **Export your ten most externally linked pages** and remove the home page.
2. **List three to five priority pages** and record the tracker row for each.
3. **Read each donor** and add at most one or two contextual links to priority pages where they fit.
4. **Check every new anchor** against the line: descriptive, written for its sentence, not a repeat.
5. **Run the orphan comparison** and resolve each orphan.
6. **Repeat monthly**, adding new content to the donor and orphan checks.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rota Pilot sells staff scheduling software to care homes. Its donors are a staffing ratio calculator with 38 linking sites and an annual care worker pay survey with 21. Its main priority page, the care home rota software page, sits in the navigation but has only 3 contextual links, all with the anchor "rota software". It averages position 14 for its main non-brand queries.

The marketer adds links where they belong:

| Donor page | Sentence context | Anchor used |
| --- | --- | --- |
| Staffing ratio calculator | After the result: what to do with the number | "build a rota that meets this ratio" |
| Pay survey | Section on overtime costs | "scheduling software for care homes" |
| Guide to night shift cover | Paragraph on last-minute gaps | "fill open shifts from one rota" |
| Agency cost comparison | Closing section | "care home rota software" |

Four more links follow from newer articles over the next two months, taking the page from 3 contextual links to 11, with 8 distinct anchors. The original phrase "rota software" now appears in 3 of 11, about 27 percent, well under the half mark.

The orphan check compares 212 sitemap URLs with 208 crawled URLs and finds 4 orphans: two old webinar pages (redirected to the current events page), a case study (linked from the customers page), and a duplicate pricing draft (removed).

Three months on, the tracker shows the page at an average position of 9. That is consistent with the linking work, not proof: a content update went out in the same period.

## Common Mistakes

- **Counting menu links as the job done.** Navigation gives every page the same link. Add contextual links from pages with authority of their own.
- **One anchor everywhere.** Write the anchor for the sentence. Check the distinct-anchor count in your tracker.
- **Stuffing a donor with links.** A page's authority is divided among its links, and readers ignore a wall of them. One or two well-placed links per donor.
- **Leaving orphans because they are in the sitemap.** A sitemap helps discovery; it does not pass authority or context. Link it, redirect it or remove it.

## Action Step

Open your most externally linked page that is not the home page. Read it top to bottom and find one sentence where a priority page is the reader's natural next step. Add the link with anchor text that describes the destination, then write down the priority page's current count of contextual links and its average position as your starting row.

## Quiz

### Q1. Your most-linked page is a free template with many external links. Your product page ranks at position 11. Which action best applies the routine?
- [ ] Add the product page to the footer of every page on the site, using the same keyword anchor each time
- [ ] Publish five new blog posts that each link to the product page
- [ ] Redirect the template to the product page to transfer all its links
- [x] Add a contextual link from the template to the product page where it is a natural next step

**Why:** The template is a donor with authority to pass, and a contextual link with a descriptive anchor routes it. Redirecting destroys a page people value; footer repetition breaks the anchor-text line.

### Q2. A priority page has 14 contextual internal links, and 13 use the identical commercial phrase. What should you do?
- [x] Rewrite most of the anchors so each fits its sentence and describes the destination in different words
- [ ] Leave them, since consistency helps search engines understand the page
- [ ] Change them all to "click here" to be safe
- [ ] Delete the links and rely on navigation instead

**Why:** Anchors should be descriptive and varied. One exact phrase repeated across the site looks manipulative; generic anchors throw away the context the link could carry.

### Q3. You raised contextual links to a priority page from 2 to 12 and, three months later, its position and clicks are unchanged. What is the sound conclusion?
- [ ] Internal links do not affect rankings
- [ ] Add another 30 links using the exact target keyword, since 12 was clearly too few to register
- [x] Internal authority was probably not the constraint; look at content and intent
- [ ] Remove the page from the site

**Why:** The tracker exists to tell you when linking is not the limiting factor. When more links change nothing, the bottleneck is elsewhere.
