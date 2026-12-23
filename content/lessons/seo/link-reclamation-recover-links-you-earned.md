---
id: "seo/link-reclamation-recover-links-you-earned"
title: "Reclaim Links You Already Earned: Broken Pages, Lost Links and Unlinked Mentions"
track: "seo"
module: 6
order: 5
level: "intermediate"
summary: "Run a quarterly reclamation routine in order of yield per hour: redirect your own dead URLs first, then chase recently lost links, then ask for links on unlinked mentions."
objectives:
  - "Find and redirect dead URLs on your own site that still have backlinks"
  - "Triage lost links and unlinked mentions so you only request the ones worth asking for"
  - "Run a quarterly reclamation routine and track yield per hour for each of its three tiers"
builds_on:
  - "Established SEO practice: link reclamation — recover value from links to broken pages, removed links and brand mentions without a link"
tags: ["link-reclamation", "redirects", "broken-links", "unlinked-mentions", "link-building"]
updated: "2026-12"
---

## The Core Idea

Before you try to earn a new link, collect on the ones you have already earned. Sites change, pages move and writers forget to link, so every established site is quietly losing link value. Recovering it is cheaper than any outreach campaign, provided you do the cheapest part first.

## The Baseline

Link reclamation is established practice with no single originator. It covers three situations:

- **Links to broken pages.** Another site links to a URL of yours that now returns an error, usually after a redesign, a migration or a deleted page.
- **Lost links.** A site that used to link to you no longer does, because the page was edited, rewritten or removed.
- **Unlinked mentions.** Someone names your brand, product or research without linking to you.

In each case the hard part of link earning, getting someone to think you are worth referring to, has already happened. You are only repairing the connection.

Most guides present the three as a flat checklist, and many teams start with unlinked mentions because the idea is appealing. That is the slowest of the three.

## The Upgrade

Order the work by **yield per hour**, and make it a routine instead of a one-off cleanup. The ordering and templates below are this lesson's own arrangement of standard practice.

### Tier 1: redirect your own dead URLs (no outreach)

This is entirely in your hands. In a backlink tool, open the report of your pages receiving links and filter for those returning a not-found error. Search Console's page indexing report also lists not-found URLs.

For each dead URL with links, choose:

| Situation | Action |
| --- | --- |
| The content moved to a new URL | Permanent (301) redirect to that URL |
| The content is gone but a close equivalent exists | Permanent redirect to the equivalent |
| The content was valuable and nothing replaces it | Restore the page at the old URL |
| Nothing relevant exists | Leave the error in place |

Do not redirect everything to the homepage. Google has said that redirecting to an irrelevant page can be treated like a not-found error, and it sends human visitors somewhere unhelpful.

### Tier 2: recently lost links (one email each)

Use the lost-links report for the past 90 days. Open each linking page and sort by cause:

- **The page was deleted or the whole site is gone:** nothing to recover. Skip.
- **The link was swapped for a competitor or a newer source:** skip, unless your page has since been updated and is now clearly the better reference.
- **The page was rewritten or redesigned and the link fell out:** worth one email.
- **The link pointed at a URL of yours that broke:** you fixed that in Tier 1.

```text
Subject: Link dropped from [article title]

Hi [name],

Your article [title] used to reference our [page] for [what it supported].
It looks like the link was lost when the page was updated. If the reference
is still useful, the current URL is [URL]. If you removed it on purpose,
no problem at all.

[Name]
```

### Tier 3: unlinked mentions (one email each, after triage)

Search for your brand name, product names and the title of any research you published, excluding your own site, or use a mention-monitoring tool. Ask only where a link would help the reader, as when an article cites your data or recommends your product. Skip passing mentions, critical coverage, and outlets with a stated no-links policy.

```text
Subject: Thanks for mentioning [brand] in [article title]

Hi [name],

Thank you for including [specific thing] in [article title]. If it would
help readers find it, the source page is [URL]. Entirely your call.

[Name]
```

### The measure

After each session, log hours spent and referring domains recovered per tier:

```text
yield per hour = referring domains recovered / hours spent
```

If a tier's yield falls below what your new-link outreach achieves per hour, shorten that tier next quarter.

## How to Apply It

1. **Book a recurring session** each quarter, and an extra one right after any migration or redesign.
2. **Run Tier 1 completely** before anything else: export dead URLs with links, map each to an action, implement the redirects, and test that each resolves in a single hop.
3. **Run Tier 2** on links lost in the past 90 days. Sort by cause and email only the recoverable ones.
4. **Run Tier 3** with a fixed time box. Triage first, then send.
5. **Send one request per site** and no follow-up chain.
6. **Log hours and recovered domains** per tier and adjust next quarter's time split.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lingua Harbour is an online language school that moved to a new site platform six months ago. Its marketer runs the first reclamation session.

**Tier 1.** The backlink report shows 18 dead URLs, mostly old lesson guides, with links from 47 referring domains. Fourteen have a moved equivalent and get redirects. Three have no equivalent but a close one. One, a popular verb chart linked by 11 domains, is restored at its old URL. Time: 2 hours. Domains reconnected: 47.

**Tier 2.** Twelve links were lost in the past 90 days. Four linking pages were deleted, three swapped to a newer source, and five were rewritten with the link dropped. Five emails go out; two links return. Time: 1.5 hours.

**Tier 3.** A brand search finds 20 mentions without links. Nine pass triage. Nine emails earn three links. Time: 3 hours.

| Tier | Domains recovered | Hours | Yield per hour |
| --- | --- | --- | --- |
| 1. Own dead URLs | 47 | 2 | 23.5 |
| 2. Lost links | 2 | 1.5 | 1.3 |
| 3. Unlinked mentions | 3 | 3 | 1.0 |

Total: 52 domains in 6.5 hours, with 47 of them from work that needed nobody's permission. Next quarter the marketer keeps Tier 1 first and caps Tier 3 at one hour.

## Common Mistakes

- **Starting with unlinked mentions.** It is the lowest-yield tier. Clear your own dead URLs first.
- **Redirecting every dead URL to the homepage.** It can be treated as a not-found page and frustrates visitors. Redirect to the closest equivalent or restore the page.
- **Chasing links lost because the page was deleted.** There is nothing to restore. Sort by cause before emailing.
- **Demanding a link.** Writers owe you nothing. Thank them, give the URL, and leave the decision to them.
- **Doing it once.** Links break continuously. A redirect map kept current each quarter prevents the next big loss.

## Action Step

Open your backlink tool or Search Console and export the URLs on your site that return a not-found error. Pick the five with the most linking sites, write the correct destination or "restore" next to each, and send that five-line redirect map to whoever manages your site today.

## Quiz

### Q1. You have three hours for reclamation this quarter. Your reports show 10 dead URLs with links from 30 domains, 6 recently lost links and 25 unlinked mentions. Where do you start?
- [ ] The unlinked mentions, because there are more of them
- [ ] The lost links, because they are the most recent
- [x] The dead URLs, because redirecting them needs no one else's agreement
- [ ] Split the time equally between all three

**Why:** Fixing your own dead URLs recovers the most link value per hour and depends on nobody replying. Outreach tiers come after it.

### Q2. An old guide with 15 linking domains was deleted, and no page on your site covers that topic now. What is the best action?
- [ ] Redirect it to the homepage so the links count for something
- [x] Restore the guide at its original URL, updating it if needed
- [ ] Redirect it to your pricing page
- [ ] Email all 15 sites asking them to link to a different page

**Why:** The content clearly had value and nothing equivalent exists, so restoring it keeps the links relevant. Redirecting to an unrelated page can be treated like a not-found error.

### Q3. A lost-links report shows that a magazine replaced its link to your 2022 study with a link to a competitor's 2026 study. You have not updated yours. What should you do?
- [ ] Email the editor asking them to switch the link back
- [ ] Email the editor every two weeks until they reply
- [ ] Offer the magazine a fee to restore your link
- [x] Skip the request, and consider updating the study before asking anyone to cite it

**Why:** The link was replaced on purpose by a more current source, so there is no error to repair. The honest fix is a better page, not a request.
