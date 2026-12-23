---
id: "seo/answer-first-page-structure"
title: "Answer First: Structure Pages for Scanners and Featured Snippets"
track: "seo"
module: 3
order: 3
level: "intermediate"
summary: "Rebuild a page as a series of answer-first blocks so scanners get what they came for and each section can be lifted into a snippet-style placement."
objectives:
  - "Rewrite a section as a question-style heading, a short self-contained answer and supporting depth"
  - "Check a page against an eligibility checklist for featured snippets and People Also Ask"
  - "Measure the effect of restructuring using question-query clicks and impressions in Search Console"
builds_on:
  - "Jakob Nielsen — How Users Read on the Web: people scan web pages, so write in inverted-pyramid style with the conclusion first"
tags: ["page-structure", "featured-snippets", "inverted-pyramid", "people-also-ask", "on-page-seo"]
updated: "2026-12"
---

## The Core Idea

Most visitors arrive with one question and look for the fastest sign that your page answers it. Search engines do something similar when they pull a passage out of a page to show directly in the results. Both are served by the same structure: put the answer immediately under the heading that asks the question, and put the explanation after it.

## The Baseline

In the late 1990s Jakob Nielsen reported from usability studies that most people do not read a web page straight through. They scan it, stopping at headings, lists and highlighted phrases. His guidance followed from that: meaningful sub-headings, one idea per paragraph, lists, fewer words, and the **inverted pyramid** that news journalists use. In an inverted pyramid the conclusion comes first, the most important supporting detail next, and background last, so a reader who stops at any point still leaves with the most valuable part.

## The Upgrade

Nielsen's pyramid is usually applied once, to the page as a whole: summary at the top, detail below. That does not help the reader, or the search engine, that arrives with a narrower question which your page answers in section five.

The upgrade is to build **one pyramid per section**. This is established on-page SEO practice; the template and checklist are my own packaging of it.

### The answer-first block

```text
## [The question, phrased the way a searcher would ask it]

[The answer in 40-60 words. Complete on its own: it names its subject,
does not say "as mentioned above", and would make sense pasted elsewhere.]

[Depth: steps as a numbered list, options as a table, criteria as bullets,
then examples, exceptions and evidence.]
```

Three rules make the block work:

1. **The heading is the question.** "Pricing considerations" is a label. "How much does a loft conversion cost?" is a question a section can answer.
2. **The first sentence could be the only sentence.** Restate the subject in it. "A purchase order is..." works when lifted out; "It is..." does not.
3. **The shape of the depth matches the question.** How-to questions get numbered steps. Comparison questions get a table. "What is" questions get a definition paragraph. "Which" and "what types" questions get a list.

The 40-60 word range is a working guide, not a published limit.

### Snippet eligibility checklist

A **featured snippet** is a passage from a page shown above the ordinary results; **People Also Ask** is the expandable box of related questions, each answered by a passage from some page. Neither can be requested. You can only make a page easy to choose.

- [ ] The page already ranks on the first page for the question, or close to it. These placements are generally drawn from pages that rank well; structure does not replace relevance.
- [ ] The question appears as a heading in real text, not inside an image.
- [ ] The answer sits directly below the heading with nothing between them: no anecdote, image or advert.
- [ ] The answer is self-contained and commits to a fact or a clear recommendation.
- [ ] Lists use real list markup and tables use real table markup, not line breaks or screenshots.
- [ ] The answer is visible on load, not hidden behind a tab or a "read more" control.
- [ ] No snippet restriction, such as a nosnippet directive, has been applied to the page by mistake.

**One trade-off.** A complete answer shown in the results can satisfy the searcher without a click. Give the short answer honestly, then offer something the snippet cannot hold: a table, a calculator, a template. Never withhold the answer to force the click.

### The metric

In Search Console's performance report, filter queries to those containing question words (who, what, when, why, how, can, does, is) and filter to the page you changed. Record clicks, impressions and average position for the 28 days before the change. Compare with a 28-day period that starts once the page has been recrawled. Rising impressions with flat clicks suggest answers are being shown without a visit, which tells you which sections need a stronger reason to click.

## How to Apply It

1. **Pick one page** that already earns impressions for several question queries.
2. **List those queries** from Search Console and group them into five to eight distinct questions.
3. **Rewrite each heading** as the question in the searcher's words.
4. **Write the 40-60 word answer** for each and place it directly under the heading.
5. **Reformat the depth** to match the question type: steps, table, list or definition.
6. **Move stories and background** below the answer, or cut them.
7. **Run the checklist**, publish, and request recrawling through URL Inspection.
8. **Compare the two periods.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallybird makes invoicing software for small wholesalers. Its guide to purchase orders opens with 300 words on the history of procurement, and its headings read "Overview", "Key Details" and "Process".

In the 28 days before the change, question queries for that page earned 6,200 impressions and 93 clicks, a click-through rate of 1.5 percent, at an average position of 7.8.

The marketer groups the queries into six questions and rebuilds the page. The first block becomes:

```text
## What is a purchase order?

A purchase order is a document a buyer sends to a supplier to confirm an
order. It lists the items, quantities, agreed prices and delivery terms,
and it carries a reference number. Once the supplier accepts it, both
sides have a record of what was ordered that they can check the invoice
against.
```

That answer is 53 words. Below it sits a labelled sample. "What is the difference between a purchase order and an invoice?" gets a four-row table. "How do you create a purchase order?" gets six numbered steps and a link to Tallybird's free template. The history section is cut.

Six weeks later, the comparable 28-day figures are 9,100 impressions and 164 clicks, a click-through rate of 1.8 percent, at an average position of 6.1. The versus-invoice section gained impressions but few clicks, so the team adds a downloadable comparison sheet there.

## Common Mistakes

- **Clever headings.** "The Paper Trail" tells a scanner nothing. Use the question.
- **Warming up before the answer.** Any sentence between heading and answer weakens the block. Move it below.
- **Answers that depend on earlier text.** "This" and "it" with no named subject break when lifted out. Restate the subject.
- **Inventing questions.** Use blocks only for questions with real search demand.

## Action Step

Open your highest-impression informational page and its question queries in Search Console. Choose the one question with the most impressions, rewrite its heading as that question, and write a self-contained 40-60 word answer directly beneath it. Publish that single block today.

## Quiz

### Q1. A section is headed "Things to Consider" and begins with a customer story before explaining, four paragraphs down, how long a roof inspection takes. What is the best restructure?
- [ ] Keep the heading and bold the sentence with the answer
- [ ] Move the whole section to the top of the page
- [x] Make the heading the question and put a short self-contained answer first
- [ ] Add an FAQ at the bottom of the page that repeats the answer in question-and-answer form

**Why:** The block needs a question heading with the answer directly beneath it; bolding or duplicating leaves the structure unchanged.

### Q2. After restructuring, a page's question-query impressions rise sharply while clicks stay flat. What is the most reasonable reading and response?
- [x] Answers are likely being shown without a visit, so give those sections something worth clicking for, such as a table or template
- [ ] The restructure failed and should be reversed
- [ ] The page has been penalised
- [ ] Remove the short answers so searchers must click

**Why:** More impressions with flat clicks points to visibility without visits; the honest fix is to add value beyond the short answer, not to withhold it.

### Q3. Your page ranks around position 40 for "what is a retainer agreement". You rewrite it into perfect answer-first blocks. What should you expect?
- [ ] A featured snippet within days, because the structure now matches the checklist exactly
- [ ] No benefit at all to readers
- [ ] A guaranteed People Also Ask placement
- [x] Better usability, but little chance of a snippet until it ranks much higher

**Why:** Snippet-style placements are generally drawn from pages already ranking well; structure makes a relevant page easy to choose, and does not replace relevance.
