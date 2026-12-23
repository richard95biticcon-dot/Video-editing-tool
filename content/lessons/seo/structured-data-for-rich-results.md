---
id: "seo/structured-data-for-rich-results"
title: "Structured Data That Earns Rich Results, Not Just a Passing Validator"
track: "seo"
module: 5
order: 4
level: "intermediate"
summary: "Choose structured data by page type and current rich-result support, keep it honest, and prove its effect with appearance and click-through data."
objectives:
  - "Select markup for each page type based on which rich results are currently supported"
  - "Check that every marked-up value matches what a visitor can see on the page"
  - "Evaluate structured data by rich-result appearances and click-through rate at similar positions"
builds_on:
  - "Schema.org — the shared vocabulary founded by Google, Microsoft, Yahoo and Yandex"
  - "Google Search Central — structured data guidelines and rich result eligibility"
tags: ["technical-seo", "structured-data", "schema-markup", "rich-results", "click-through-rate"]
updated: "2026-12"
---

## The Core Idea

Structured data is a label, not a lever. It tells a search engine, in a format it can parse without guessing, that this number is a price, this is a cooking time, this is an event date. The payoff comes when that label qualifies a page for a richer listing that more people click. Markup with no supported listing behind it, or markup that passes a validator while misdescribing the page, earns nothing.

## The Baseline

Schema.org was launched in 2011 by Google, Microsoft and Yahoo, with Yandex joining soon after, as a common vocabulary: a large set of types (Product, Recipe, Event, Organization and many more) and properties for describing what is on a page. You usually add it as a block of JSON-LD, a script-like snippet that visitors do not see.

Google's structured data guidelines add the rules for its own results. A defined list of features, which Google calls **rich results**, can appear when a page carries valid markup of a supported type with the required properties: star ratings and prices on products, images and cooking times on recipes, dates on events, breadcrumb trails. The guidelines also say markup must describe content visible on the page, must not be misleading, and that valid markup makes a page eligible without guaranteeing anything.

## The Upgrade

The usual workflow is: install a plugin, switch on every schema type, run the validator, see green ticks, finish. That leaves three gaps. Much of the markup has no visible effect, some of it breaks the guidelines, and nobody checks whether anything changed. Close them with a selection rule, a match test and a proof step.

### 1. The selection rule

Add a type to a template only when you can answer yes to all three:

1. **Does the page type have a matching schema type?** One main thing per page: a product page is a Product, not also an FAQ and an Article.
2. **Does Google currently list a rich result for that type that your site is eligible for?** Check Google's own gallery of supported features, because the list changes. In 2023, for example, Google restricted FAQ rich results to a narrow group of authoritative government and health sites and withdrew how-to rich results. Sites that had built a strategy on those lost the listing with little warning.
3. **Can you supply the required properties from real, visible page content?**

Two types are worth adding for clarity even without a showy listing: Organization on your about or home page, and BreadcrumbList sitewide. Beyond those, unsupported markup is low priority. It is rarely harmful, but it is maintenance with no measurable return.

### 2. The match test

For each marked-up property, point to the same value on the rendered page. Price in markup equals price on screen. A rating in markup has a visible rating and real, collected reviews behind it. If you cannot point to it, remove it. Google's guidelines also exclude self-serving review stars, meaning a business marking up reviews of itself on its own site under a local business or organization type. Breaking these rules can bring a manual action that removes rich results from the site.

### 3. The proof step

A validator proves syntax. Search Console proves results:

- The **enhancement reports** show valid and invalid items per type.
- The **performance report's search appearance filter** shows impressions and clicks earned by each rich-result type.
- Compare **click-through rate before and after, at a similar average position**, for the marked-up pages. If position moved a lot, the comparison is not clean.

State the limit plainly to whoever funds the work: markup clarifies and qualifies. It does not by itself move a page up the rankings.

## How to Apply It

1. **List your page templates** and the one main thing each describes.
2. **Run the three-question selection rule** for each and write down the chosen type, or "none".
3. **Audit what is already there.** Plugins and themes often emit markup you did not choose. Test one URL per template in Google's Rich Results Test.
4. **Run the match test** on every property and delete what fails.
5. **Roll out on a subset first**, and note the date and the URLs.
6. **After about four weeks**, read the enhancement report and the search appearance filter, and compare click-through rate at similar positions.
7. **Recheck supported features twice a year**, and whenever a rich result disappears.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Kitchen publishes 320 recipes, runs 12 in-person cooking classes and sells one cookbook. A plugin has added FAQ markup to every page and an Organization rating of 4.9 sitewide.

The selection rule gives:

| Template | Main thing | Supported rich result | Decision |
| --- | --- | --- | --- |
| Recipe | Recipe | Yes | Add Recipe markup |
| Class page | Event | Yes | Add Event markup |
| Cookbook page | Product | Yes | Add Product markup |
| All pages | Breadcrumb trail | Yes | Add BreadcrumbList |
| All pages | FAQ | Not for this kind of site | Remove |

The match test removes the sitewide 4.9 rating: no page shows it, and it is the business rating itself. Recipe ratings stay only on recipes where readers have left visible ratings.

Recipe markup goes onto 40 recipes first. In the four weeks before, those pages had 52,000 impressions and 1,560 clicks: a click-through rate of 3.0%. In the four weeks after, 54,000 impressions and 2,106 clicks: 3.9%. Average position went from 7.2 to 7.0, close enough to compare. The search appearance filter shows recipe rich results accounting for most of the added clicks. Rankings did not change; the listing did. That is enough to justify the remaining 280 recipes.

## Common Mistakes

- **Marking up everything the plugin offers.** Choose by the selection rule; remove the rest.
- **Treating a green validator as the finish line.** Valid means eligible. Check appearances and clicks.
- **Marking up content visitors cannot see**, such as invented ratings or hidden questions. Mark up only what is on the page.
- **Selling it as a ranking boost.** Promise a clearer, possibly richer listing, and measure click-through rate.
- **Never revisiting.** Supported features are added and withdrawn. A listing that vanishes is usually a policy change, not a bug.

## Action Step

Put your most valuable URL into Google's Rich Results Test. Write down each type it detects, whether a rich result is supported for it, and whether each property has a matching value on the visible page. Strike through anything that fails the selection rule or the match test. That list is your clean-up brief.

## Quiz

### Q1. A consultant recommends adding FAQ markup to all 200 of your software blog posts "to boost rankings". What is the best reply?
- [x] Decline: check current eligibility first, and note that markup qualifies pages for listings without raising rankings by itself
- [ ] Agree, since more markup always helps
- [ ] Agree, but hide the questions from visitors to keep pages short
- [ ] Decline, because structured data is ignored by search engines

**Why:** The selection rule asks whether a rich result is currently supported for your kind of site, and markup does not lift rankings on its own. Hiding marked-up content breaks the guidelines.

### Q2. After adding Product markup, the validator shows no errors. Four weeks later, how do you judge whether it worked?
- [ ] By the validator still showing no errors
- [ ] By the number of schema types on the page
- [ ] By total organic traffic to the whole site compared with the same weeks last year
- [x] By rich-result appearances and click-through rate at a similar position

**Why:** Validation confirms syntax only. The proof is whether the richer listing appeared and whether more searchers clicked at a comparable ranking.

### Q3. Your product template outputs an aggregate rating of 4.8 in its markup, but the page displays no reviews. What should you do?
- [ ] Leave it in place, because the validator accepts it and reports no error
- [ ] Raise it to 5.0 for a stronger listing
- [x] Remove the rating until real reviews are shown on the page
- [ ] Move the rating into the page footer in small text

**Why:** Markup must match visible, genuine content. A rating with nothing behind it fails the match test and risks losing rich results across the site.
