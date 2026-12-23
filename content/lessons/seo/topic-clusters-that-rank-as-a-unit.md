---
id: "seo/topic-clusters-that-rank-as-a-unit"
title: "Build a Topic Cluster That Ranks as a Unit"
track: "seo"
module: 4
order: 1
level: "intermediate"
summary: "Plan a pillar-and-spoke set of pages from the questions a buyer must resolve, finish it before starting another, and judge it with two cluster-level numbers."
objectives:
  - "Map a topic cluster from buyer questions so every spoke has a distinct intent"
  - "Apply a finish rule that stops you spreading thin across half-built clusters"
  - "Measure a cluster by total non-brand clicks and number of working pages instead of page by page"
builds_on:
  - "HubSpot — the topic cluster model: a pillar page linked to and from narrower cluster pages"
tags: ["topic-clusters", "topical-authority", "pillar-pages", "content-planning", "seo-measurement"]
updated: "2026-12"
---

## The Core Idea

A site earns recognition for a subject by covering it completely, not by publishing one strong page. A topic cluster is the smallest unit of "complete": one overview page plus a page for each distinct question a buyer has to settle. Plan it as one project, finish it, and score it as one asset.

## The Baseline

HubSpot popularized the topic cluster model. A **pillar page** covers a broad subject at overview depth. **Cluster pages** (often called spokes) each go deep on one narrower subtopic. The pillar links out to every spoke and every spoke links back to the pillar.

The reasoning is sound. The links tell search engines the pages belong together and which one is the overview, and a reader who lands on any page can reach the rest.

## The Upgrade

The model describes the shape of a cluster. It says little about what goes in it, and that is where most clusters fail. The usual method is to export every keyword containing a seed phrase and assign one page per keyword. The result is a dozen thin spokes that answer the same question in slightly different words and compete with each other. Four changes fix it.

### 1. Build the map from questions, not keywords

List what a buyer has to resolve between first interest and purchase: what it is, whether it suits them, what it costs, what could go wrong, how it compares with the alternative, how the process works, who to buy from. Each question that needs its own answer is a candidate spoke. Keywords come second, as the wording for a page you have already decided should exist.

### 2. Give every spoke a distinct intent

Before a spoke goes on the map, write one line: *a person searching this wants to ...*. If two spokes produce the same line, they are one page. If you are unsure, search both phrases: mostly the same top results means one page (the lesson "One Page, One Intent: Build a Keyword Map That Prevents Cannibalization" covers this test in full).

### 3. Finish before you start the next

Three half-built clusters signal depth on nothing. A cluster is finished when:

- every question on the map has a published page
- the pillar links to every spoke, and every spoke links to the pillar and to at least one sibling
- at least one page in the cluster leads naturally to the next commercial step (a quote, a demo, a product)

Start a second cluster only when the first passes all three.

### 4. Score the cluster, not the page

Judged alone, many spokes look like failures: a page answering a late-stage objection may earn a handful of clicks a month. Its job is to complete the set and reassure someone close to buying. Track two numbers monthly from Search Console, filtered to the cluster's URLs and excluding queries containing your brand name:

| Number | What it tells you |
| --- | --- |
| **Total non-brand clicks** across the cluster | Whether the set is earning more demand |
| **Working pages**: pages with at least 10 non-brand clicks in the last 28 days | Whether coverage is being recognized, or one page is carrying everything |

The 10-click line is my own working threshold, not a standard; keep it fixed once chosen.

Then read the pair:

| Clicks | Working pages | Likely cause | Response |
| --- | --- | --- | --- |
| Rising | Rising | The cluster is taking hold | Finish it, then start the next |
| Flat | Rising | Pages rank, but low on the page | Strengthen the weakest working pages; add internal links to them |
| Rising | Flat | One page carries the set | Check the other spokes for overlapping intent or thin answers |
| Flat | Flat after three months | Wrong questions, or the results pages are out of reach | Recheck intent and winnability before writing more |

## How to Apply It

1. **Pick one subject** tied to something you sell.
2. **List the buyer's questions.** Use sales calls, support emails and the People Also Ask box. Aim for 6 to 12.
3. **Write the intent line** for each and merge any duplicates.
4. **Assign a page type** to each: guide, comparison, cost page, service page.
5. **Draft the pillar last**, as a summary of each spoke with a link to it.
6. **Wire the links** to the finish rule above.
7. **Record the two baseline numbers** before publishing, then again every month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Heat Pumps installs air source heat pumps in a cold northern region. Its keyword export has 64 phrases. Four of them — heat pump cost, heat pump prices, how much is a heat pump, air source heat pump price — were about to become four articles.

The owner builds the map from questions instead:

| Buyer question | Intent line: the searcher wants to... | Page |
| --- | --- | --- |
| What is it and is it for me? | get the overview | Pillar guide |
| What will it cost installed? | budget for the purchase | Cost page (absorbs all four phrases) |
| Will it cost more to run than my gas boiler? | compare running costs | Comparison |
| Does it work in a hard winter? | check it copes with real cold | Objection guide |
| Is it noisy? | check it will not disturb them or the neighbours | Objection guide |
| Do I need new radiators? | check their house is suitable | Suitability guide |
| What help with the cost is available? | check eligibility | Grants guide |
| What happens on install day? | understand the process | Process guide |
| Who installs near me? | hire someone | Service page |

Nine pages, nine different intent lines. Before the work, three existing pages earned 140 non-brand clicks a month, and two of them were working pages. Four months after the last page went live, the cluster earns 610 non-brand clicks with seven working pages.

The noise guide brings in only 6 clicks a month and is not a working page. Viewed alone it would be cut. As part of the unit it stays: the service page links to it for hesitant visitors.

## Common Mistakes

- **One spoke per keyword.** Group phrases by intent first; a spoke answers a question, not a string.
- **A pillar that tries to rank for everything.** Keep it at overview depth and let spokes own the detail, or the pillar competes with its own cluster.
- **Starting cluster two at 60 percent of cluster one.** Apply the finish rule; partial coverage is the thing you are trying to avoid.
- **Cutting a spoke for low traffic.** Ask what the cluster loses without it before judging its clicks.

## Action Step

Choose one subject you sell around. In 15 minutes, list every question a buyer must settle before purchasing, write the intent line beside each, and strike out any that duplicate another. Mark which questions already have a page on your site. The unmarked rows are your build list.

## Quiz

### Q1. Your planned cluster has spokes for "CRM pricing", "how much does a CRM cost" and "CRM cost for small business". The top results for all three are nearly identical. What should you do?
- [ ] Publish all three so the cluster looks deeper
- [ ] Publish all three but link them heavily to each other
- [x] Build one cost page that targets all three phrases
- [ ] Drop the cost topic because it is too competitive

**Why:** Identical results mean one intent, and one intent gets one page. Three spokes would be thin, overlapping and would compete with each other.

### Q2. After three months, a cluster's non-brand clicks are climbing but it still has only one working page out of eight. What does this pattern suggest?
- [x] One page is carrying the set, so the other spokes need checking for overlap or thin answers
- [ ] The cluster is finished and it is time to start another
- [ ] The pillar page should be deleted
- [ ] Search Console data cannot be trusted at cluster level

**Why:** Rising clicks with flat working pages means coverage is not being recognized across the set; the weak spokes are the place to look.

### Q3. A spoke answering a late-stage objection earns very few clicks, but your sales team sends it to hesitant prospects and the service page links to it. What is the best decision?
- [ ] Remove it to raise the site's average traffic per page
- [ ] Merge it into the pillar so the pillar gets longer
- [ ] Rewrite it to target a higher-volume keyword
- [x] Keep it, because its job is to complete the cluster and support the buying decision

**Why:** The cluster is scored as a unit. A spoke that resolves a real buyer question earns its place even when its own click count is small.
