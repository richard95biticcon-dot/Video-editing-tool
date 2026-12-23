---
id: "seo/ecommerce-category-vs-product-page-targeting"
title: "Product SEO: Decide Which Queries Belong to Category, Product and Guide Pages"
track: "seo"
module: 7
order: 2
level: "intermediate"
summary: "Use the results page to assign each store keyword to a category, product or guide page, and keep rankings alive when products sell out, go seasonal or are discontinued."
objectives:
  - "Assign a store keyword to a category, product or guide page by reading what currently ranks"
  - "Build a category page that serves shoppers and search engines without padding"
  - "Apply lifecycle rules to out-of-stock, seasonal and discontinued product URLs"
builds_on:
  - "Established practice in ecommerce SEO: category pages target broad product-type searches and product pages target specific model and attribute searches"
tags: ["ecommerce-seo", "category-pages", "product-pages", "keyword-mapping", "out-of-stock"]
updated: "2026-12"
---

## The Core Idea

In a store, most ranking failures are not weak pages. They are the wrong type of page aimed at the query. A product page cannot rank where searchers want a range to choose from, and a category page cannot rank where they want one exact item. Get the assignment right first, then make sure a stock change never deletes the page that earned the ranking.

## The Baseline

Established ecommerce SEO practice divides the work by page type:

- **Category pages** (a listing of many products) target broad product-type searches, such as "pour over kettle".
- **Product pages** target specific searches: a brand and model, a part number, or a tight attribute set.

The logic is sound. Someone typing a product type wants to compare options. Someone typing a model name has already chosen.

## The Upgrade

The rule breaks at the edges, and stores have many edges. Is "gooseneck kettle with temperature control" a category, a filter or a product? Is "best kettle for pour over" a category or an article? Guessing produces pages that never rank. Three additions remove the guesswork.

### 1. The results-page test

Search the query and count the page types among the top ten organic results. The majority type wins.

| What mostly ranks | Assign the query to | Notes |
| --- | --- | --- |
| Listings showing many products | Category, or a filter promoted to a page | Check whether you stock enough to fill it |
| Single product pages, often with one brand dominant | Product page | Put the model name and key attribute in the title |
| Articles, comparisons, "best" lists, videos | Guide page | Link from the guide to the category and to named products |
| An even mix | The type you can serve best, linked to the other | Re-check in three months |

Record the outcome in your keyword map so no two URLs chase one query.

### 2. A category page template

A grid of thumbnails with a title is the weakest version of a category. Build each one with five parts:

```text
1. H1: the product type as shoppers say it
2. Intro: 40-80 words that help someone choose (what varies, what to check). No history lessons.
3. Subcategory links: visible text links to the narrower ranges
4. Product grid with filters
5. Buyer questions: 3-5 real questions answered briefly, below the grid
```

**Promote a filter to its own page only when it deserves one**: people search for that combination, and you carry enough products to make the page worth landing on. Everything else stays a filter. Controlling the URLs that filters generate is the subject of the lesson Faceted Navigation: Stop Filters from Flooding Google with Duplicate URLs.

### 3. Lifecycle rules

A product URL can hold rankings and links long after stock runs out. Deleting it throws both away.

| Situation | Do this | Avoid |
| --- | --- | --- |
| Temporarily out of stock | Keep the page live, state availability honestly, offer a restock alert and close alternatives | Removing the page or redirecting it |
| Seasonal product or range | Keep one permanent URL all year and update it each season | A new URL each year |
| Discontinued, direct successor exists | Permanent (301) redirect to the successor | Redirecting to the homepage |
| Discontinued, no successor, page has links or traffic | Keep it live, marked discontinued, pointing to the nearest alternatives or category | Pretending it is still for sale |
| Discontinued, no links, no traffic | Let it return a "gone" or "not found" status and remove internal links to it | Keeping thousands of dead pages indexed |

Availability shown on the page, and in any product structured data, must match reality. Redirect only to a genuine equivalent.

## How to Apply It

1. **Export your top 30 non-brand queries** from Search Console, plus the keywords you want but do not have.
2. **Run the results-page test** on each and write C, P or G beside it.
3. **Compare with the URL currently ranking** for that query. Flag every mismatch, such as a product page showing for a category query.
4. **Fix mismatches at the source.** Create or strengthen the right page type, link internally to it with descriptive anchor text, and stop optimising the wrong page for that term.
5. **Rebuild your five highest-revenue categories** with the template.
6. **Write the lifecycle table into your operations checklist** so whoever unpublishes products follows it. Before any deletion, check the URL for external links and organic clicks in the past twelve months.

## Worked Example

*Hypothetical business; numbers are illustrative.* Copper Spout sells manual coffee brewing equipment online: 340 products across 14 categories.

The owner runs the test on four queries.

- **"pour over kettle"**: 8 of 10 results are listings. Category. Copper Spout's ranking URL is a single best-selling kettle, sitting on page two. The kettles category has no intro and no subcategory links.
- **"gooseneck kettle with temperature control"**: 6 listings, 3 products, 1 article. Category-type, and the store stocks 11 matching kettles, so the "temperature control" filter is promoted to a page with its own intro.
- **A specific grinder's model name**: 9 of 10 are product pages. Product. The existing page stays the target.
- **"best pour over kettle for beginners"**: 7 articles, 2 videos, 1 listing. Guide. A new guide links to the category and to three named kettles.

Then the lifecycle check. Last year the store deleted 22 discontinued product URLs. A backlink report shows 6 of them had external links. Four have direct successors and get 301 redirects. Two have no successor, so they are restored as discontinued pages pointing to the closest current items. The other 16 had no links or clicks and stay removed.

Eight weeks later the kettles category, not the single product, is the URL Search Console reports for "pour over kettle". That is the first sign the assignment took.

## Common Mistakes

- **Optimising a product page for a product-type query.** If listings rank, build the category.
- **Padding categories with long keyword text.** Write a short intro that helps a choice, and put longer answers below the grid.
- **Promoting every filter.** A page with two products disappoints shoppers and search engines. Require demand and stock.
- **Bulk-redirecting dead products to the homepage.** Redirect to a true successor, or keep the page with alternatives.

## Action Step

Take your five best-selling product types. Search each one, count listings versus product pages versus articles in the top ten, and note which of your URLs ranks in Search Console. Write down every case where the ranking URL is the wrong page type. That list is your next month of product SEO.

## Quiz

### Q1. You search a keyword you want and find seven "best of" articles, two videos and one store listing in the top ten. Where does the keyword belong?
- [ ] On your category page, with more text added
- [x] On a guide that links to your category and named products
- [ ] On your best-selling product page
- [ ] On the homepage

**Why:** The majority page type shows what searchers want, and here it is editorial comparison. A guide matches that and passes readers to the pages that sell.

### Q2. A popular product is out of stock for six weeks. Its page ranks well and has several external links. What should you do?
- [ ] Redirect it to the category until stock returns
- [ ] Unpublish it and republish when stock arrives
- [ ] Leave it showing as available so the ranking holds
- [x] Keep it live, show the true availability, and offer a restock alert and alternatives

**Why:** A temporary gap is no reason to remove a ranking page. Honest availability with alternatives keeps the ranking and serves the shopper; showing false stock is deceptive.

### Q3. Your "waterproof" filter matches three jackets and nobody appears to search for that combination with your product type. How should you treat it?
- [x] Leave it as a filter and do not create an indexable page for it
- [ ] Promote it to a category page with a long introduction
- [ ] Create a guide article targeting the phrase
- [ ] Give each of the three jackets the phrase as its title

**Why:** Promotion needs both search demand and enough stock to make the page worth landing on. With neither, it stays a filter.
