---
id: "paid-search/sort-keywords-by-search-intent"
title: "Sort Every Keyword by Intent Before You Bid on It"
track: "paid-search"
module: 2
order: 1
level: "beginner"
summary: "Classify any keyword into one of four intent classes, confirm it against the live results page, and apply a bid, bid-low or skip rule before it costs you a click."
objectives:
  - "Classify a keyword as navigational, informational, commercial investigation or transactional"
  - "Check the live results page to confirm how most searchers mean a query"
  - "Apply a bid, bid-low or skip rule to each intent class"
builds_on:
  - "Andrei Broder — A Taxonomy of Web Search (2002): navigational, informational and transactional queries"
  - "Common search marketing practice: the commercial investigation class added between research and purchase"
tags: ["search-intent", "keyword-research", "keyword-strategy", "google-ads", "bidding"]
updated: "2026-12"
---

## The Core Idea

A keyword is not a topic. It is a task somebody is trying to finish, and you pay the same click price whether or not that task can end in a sale. Sorting keywords by the task behind them, before you bid, is the cheapest filter in paid search: it removes spend that no ad or landing page could ever have rescued.

## The Baseline

In a 2002 paper, *A Taxonomy of Web Search*, Andrei Broder argued that search queries should be understood by what the searcher wants to accomplish, not by the words alone. He described three classes:

- **Navigational** — the searcher wants to reach a specific site or page they already have in mind.
- **Informational** — the searcher wants to learn something and expects to read or watch it.
- **Transactional** — the searcher wants to do something online: buy, download, book, sign up.

The lasting insight is that two queries about the same subject can deserve completely different responses. Someone looking up how a product works and someone ready to order it share a topic and almost nothing else.

## The Upgrade

Broder's taxonomy was built to describe web search in general, not to tell an advertiser where to put money. Three additions make it a bidding tool.

### 1. Add the fourth class

Search marketers commonly insert **commercial investigation** between informational and transactional: the searcher has decided to buy something in the category and is choosing which one. These searches can carry a large share of the winnable revenue for a small advertiser, because the buyer is committed but not yet loyal.

### 2. Spot the class by its modifier words

| Class | Typical modifiers | Default rule |
| --- | --- | --- |
| Navigational (your brand) | your name, your name + login | Bid, in its own campaign |
| Navigational (someone else) | another brand's name, their login or support | Skip |
| Informational | how, why, what is, ideas, examples, DIY, free | Skip, or bid low to a guide with an email offer |
| Commercial investigation | best, top, review, vs, compare, alternatives, for [use case] | Bid, at a reduced bid, to a comparison or category page |
| Transactional | buy, price, quote, near me, order, hire, book, delivery, a model number | Bid at your full affordable bid |

### 3. Check the results page, because words lie

This is the blind spot. A bare query with no modifier can belong to any class, and your guess reflects what *you* would mean by it. The search engine has behavioural data on what millions of searchers meant, and its results page is a summary of that data. So before a keyword enters your account, search it and read what you see:

- **Shopping results, several ads, a local map pack:** the engine reads the query as transactional.
- **Review roundups and comparison articles at the top:** commercial investigation.
- **An answer box, videos, reference articles, few or no ads:** informational.
- **One official site with its sub-links filling the top:** navigational.

When the words and the page disagree, **trust the page**. A mixed page means mixed intent: treat it as the lower-intent class and bid accordingly.

One caution: results pages change with location, device and time, so check in a private window and re-check the keywords that take most of your spend every few months.

## How to Apply It

1. **Export your candidate keywords** into a sheet with four new columns: word-based class, results-page class, final class, action.
2. **Fill the word-based class** using the modifier table. Mark any keyword with no modifier as "unclear".
3. **Search every keyword that is unclear or that you expect to spend heavily on.** Record what dominates the page above the fold.
4. **Set the final class.** If the two columns disagree, the results page wins.
5. **Apply the action:** full bid, reduced bid, low bid to a guide, or skip. Use your break-even cost per click from the lesson Know Your Break-Even Cost Per Click Before You Spend a Dollar as the ceiling for the full bid.
6. **Move the skipped informational terms** to a list for your content or email team. They are not worthless; they are just not worth a click price.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kiln & Clay sells pottery wheels and starter kits online, with an average order of $640. The owner has 40 candidate keywords and a budget of $1,500 a month.

Sorting by words is quick. "Buy pottery wheel" and "tabletop pottery wheel price" are transactional. "Best pottery wheel for beginners" is commercial investigation. "How to center clay" is informational.

Then come the unclear ones. The owner expected "pottery wheel" to be the prize keyword. The results page shows shopping results at the top and several retailers advertising, so it is transactional and stays. But "pottery classes" looked promising too, on the theory that students buy wheels. The page is a map of local studios. Those searchers want a room and a teacher this weekend, not a delivery. Skip.

"Pottery wheel for kids" surprised in the other direction. The page is filled with toy-grade products at a fraction of Kiln & Clay's price. The intent is transactional, but for a product the store does not sell. Skip, and note it as a negative keyword: a word you tell the platform never to show your ads for.

Final plan: 11 transactional keywords at full bid, 6 investigation keywords at roughly 60 percent of that bid pointing to a "which wheel for which potter" comparison page, and 23 keywords left out. The budget now concentrates on 17 searches instead of thinning across 40.

## Common Mistakes

- **Classifying from your desk.** You know your product, so every query looks like a buying query. Search it and read the page instead.
- **Treating informational as worthless.** It is poor paid traffic at full bids. It may be good material for a guide, a video or a low-bid campaign with an email offer.
- **Bidding on other brands' navigational searches by accident.** Someone looking for a competitor's login page is not shopping. Skip unless you are deliberately running a competitor campaign with its own budget and expectations.
- **Giving investigation keywords a product page.** A person comparing options who lands on one product with a buy button has to go back to compare. Give them the comparison.
- **Sorting once and never again.** Intent shifts as products and results pages change. Re-check your top spenders.

## Action Step

Take your ten highest-spend keywords, or your ten best candidates if you have not launched. Search each one in a private window and write one line per keyword: what fills the top of the page, the class that implies, and bid, bid low or skip. Circle any keyword where the page contradicted your assumption.

## Quiz

### Q1. You sell accounting software. The keyword "invoice template" has high volume, and the results page shows free downloadable templates, an answer box and almost no ads. What is the sound decision?
- [ ] Bid at full price, because people who invoice need accounting software
- [x] Skip it, or bid low to a free template with an email offer
- [ ] Bid on it with exact match so only serious buyers see the ad
- [ ] Classify it as transactional because "template" implies a download

**Why:** The results page shows searchers want a free document, not software. A low bid to a matching free resource can work; a full bid to a sales page pays for the wrong task.

### Q2. The words of a keyword suggest a buyer, but the results page is dominated by how-to videos and reference articles. Which signal should set your bid?
- [x] The results page, since it shows how most searchers mean the query
- [ ] The words, because the advertiser knows the product better than the engine does
- [ ] Neither; bid the average of the two classes
- [ ] The keyword tool's suggested bid

**Why:** The engine arranges the page around observed searcher behaviour, which is better evidence than an advertiser's reading of the wording.

### Q3. A furniture store bids on "best standing desk for small spaces" and sends the click to a single desk's product page. Conversion is poor. What is the most likely fix?
- [ ] Raise the bid to appear higher on the page
- [ ] Pause the keyword because investigation searches never convert
- [ ] Add more transactional modifiers to the ad headline
- [x] Send the click to a page that compares suitable desks, at a bid below the transactional keywords

**Why:** The searcher is choosing between options. A comparison page finishes that task, and a reduced bid reflects that they are one step earlier than a ready buyer.
