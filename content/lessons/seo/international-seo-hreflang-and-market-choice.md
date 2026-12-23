---
id: "seo/international-seo-hreflang-and-market-choice"
title: "International SEO: Choose Markets and Get Hreflang Right the First Time"
track: "seo"
module: 7
order: 4
level: "advanced"
summary: "Pick expansion markets from the impressions and conversions you already earn by country, then implement hreflang with a checklist of the errors that break it most often."
objectives:
  - "Rank candidate markets using existing search impressions, click-through and conversions by country"
  - "Choose between language and country targeting and select a URL structure to match"
  - "Implement and verify hreflang using a checklist and Search Console country filters"
builds_on:
  - "Aleyda Solis — international SEO practice: assess international potential, decide language versus country targeting, choose a URL structure, and connect versions with hreflang"
  - "Google Search Central — documentation on localized versions and hreflang annotations"
tags: ["international-seo", "hreflang", "market-selection", "localization", "search-console"]
updated: "2026-12"
---

## The Core Idea

Most international SEO projects fail before a single tag is written, because the market was chosen by whoever offered a cheap translation. Your own search data already shows where foreign demand exists and where your current pages are letting it down. Choose markets from that evidence, then connect the versions correctly so the right one shows to the right searcher.

## The Baseline

Aleyda Solis is one of the best-known practitioners in international SEO. The process she teaches begins by assessing your international search potential, including the visibility you already have abroad. Three decisions then follow in order.

**First, decide what you are targeting.** Language targeting serves everyone who speaks a language, wherever they are. Country targeting serves a specific country, and makes sense when price, currency, product range, law or delivery differ there.

**Second, choose a URL structure.** The trade-offs below are the commonly cited ones.

| Structure | Example | Trade-off |
| --- | --- | --- |
| Country-code domain | example.de | Strongest country signal; each domain builds authority from scratch |
| Subdirectory | example.com/de/ | Shares the main domain's authority; simplest to run |
| Subdomain | de.example.com | Separate hosting possible; often behaves more like a separate site |

**Third, connect the versions with hreflang.** Hreflang is an annotation that tells search engines which URL is the equivalent page for which language or region. It does not raise rankings. It swaps in the correct version for the searcher, and it helps search engines read near-identical versions in one language as alternates for different regions, not as plain duplicates.

## The Upgrade

In practice the assessment is the step teams skip, and the tags are where launches break. The four tools below are this lesson's own working versions of the process, not Solis's: a scored rule for choosing the market, a checklist for the tags, a research rule and a proof step.

### 1. The market-selection check

In Search Console, open the performance report for the last three to six months and view by country. Join it to conversions by country from your analytics. Score each candidate on four questions:

1. **Demand:** does this country already produce meaningful impressions without any effort from you?
2. **Mismatch:** is click-through or conversion rate clearly below your home market? A gap suggests your current page is the wrong language, currency or offer, which localisation can fix.
3. **Serviceability:** can you actually sell there, with payment, delivery, legal requirements and support in that language?
4. **Upkeep:** can you maintain every page you launch? An abandoned version is worse than none.

**Decision rule:** enter a market only when questions 1 and 3 are both yes. Question 2 sets the order. Question 4 sets how many you take on at once.

### 2. The hreflang checklist

These are the points that fail most often.

```text
[ ] Return links: if page A lists page B, page B lists page A. One-way annotations are ignored.
[ ] Self-reference: every page lists itself among the alternates.
[ ] Codes: language first (ISO 639-1), region optional (ISO 3166-1 alpha-2).
    "en-gb" is valid. "en-uk" is not. A region alone, such as "gb", is not.
[ ] Default: an x-default entry names the fallback for everyone unmatched.
[ ] Targets: every URL is absolute, returns a normal page, and is its own canonical.
    Never canonicalise one language version to another.
[ ] One method: HTML head, XML sitemap or HTTP headers. Pick one and keep it complete.
```

Also avoid forcing visitors to a version by IP address. Crawlers may never see the other versions. Suggest the local version in a banner and let people choose.

### 3. Localise, do not translate

Run keyword research again in each market, with a native speaker. The translated term is often not the searched term, and regional variants of one language differ in vocabulary, spelling, units and regulation. The target keyword for each localised page comes from that research, not from a dictionary.

### 4. The proof

Six to eight weeks after launch, filter the performance report by the new country and open the pages view. The local URLs should be collecting that country's impressions and clicks, and click-through should be rising toward your home-market rate. If the old-language URLs still dominate for that country, the hreflang set is broken. Go back to the checklist.

## How to Apply It

1. **Export impressions, clicks and click-through by country** from Search Console, and conversions by country from analytics.
2. **Score the top five foreign countries** on the four questions and apply the decision rule.
3. **Choose targeting and structure.** If only language differs, target language. If price, law or delivery differ, target country. For a small team, subdirectories on the existing domain are usually the practical choice.
4. **Commission local keyword research** before any page is written.
5. **Launch the pages that already earn impressions first**, not the whole site.
6. **Implement hreflang, run the checklist on a sample of five page sets**, and check Search Console for the proof.

## Worked Example

*Hypothetical business; numbers are illustrative.* Billhaven sells invoicing software to freelancers. It is based in the UK with an English-only site. The founder plans a Spanish version because a friend will translate it cheaply.

Three months of data say otherwise:

| Country | Impressions | Clicks | Click-through | Trials | Trials per click |
| --- | --- | --- | --- | --- | --- |
| United Kingdom | 410,000 | 12,300 | 3.0% | 369 | 3.0% |
| Germany | 96,000 | 480 | 0.5% | 5 | 1.0% |
| Australia | 38,000 | 1,140 | 3.0% | 23 | 2.0% |
| Spain | 4,000 | 40 | 1.0% | 0 | 0% |

Germany has real demand and a severe mismatch: a sixth of the UK click-through. Serviceability needs work, because invoices there have their own required fields, so the product team confirms a compliant template before SEO begins. Australia has demand and no mismatch in clicks, but fewer trials per click than the UK, which points at pound pricing and UK tax wording. The product already works there. Spain fails question 1.

The plan: Australia first, because it can be served today, as a light country version at /en-au/, with dollar pricing and local tax wording. Germany second at /de/, with keywords from a German researcher, who finds that freelancers there search a different everyday term from the literal translation of "invoicing software". Spain is dropped.

Each page set carries four annotations: en-gb, en-au, de and x-default pointing to the UK page. The first check finds the German pages missing their self-reference, and it is fixed before launch.

Eight weeks on, filtering Search Console to Germany shows /de/ URLs taking most German impressions and click-through at 2.1%.

## Common Mistakes

- **Choosing markets by translation cost.** Use the four-question check.
- **Translating keywords.** Research them again locally.
- **One-way hreflang.** Generate annotations from a single source list so every version carries the full set.
- **Using flags or country codes for languages.** Use language codes, with a region only when you truly target a country.
- **Launching a version nobody maintains.** Launch fewer pages and keep them current.

## Action Step

Open the Search Console performance report, set the date range to three months, and switch to the countries view. Write down the top five countries outside your home market with their impressions and click-through. Mark any whose click-through is under half your home rate. Those are your localisation candidates, pending the serviceability question.

## Quiz

### Q1. A country sends you large impression counts but a click-through far below your home market, and you can deliver and support customers there. What does the check say?
- [ ] Skip it, because low click-through shows there is no interest
- [ ] Add hreflang pointing that country to your existing pages
- [ ] Buy a country-code domain before doing anything else
- [x] It is a strong candidate: demand exists and the mismatch is what localisation can fix

**Why:** Demand and serviceability are both yes, and the click-through gap points to a wrong language, currency or offer on the current page.

### Q2. Your French pages list the English pages as alternates, but the English pages carry no hreflang at all. What happens?
- [ ] Google applies the French annotations to both versions
- [x] The annotations are likely ignored, because return links are missing
- [ ] The English pages are removed from the index
- [ ] The French pages rank higher in France

**Why:** Hreflang must be confirmed from both sides. Without return links the relationship is not trusted.

### Q3. You sell the same product at the same price worldwide, in English and Portuguese, and ship everywhere. Which targeting fits?
- [x] Language targeting, with one version per language
- [ ] Country targeting, with a version for every country served
- [ ] A separate country-code domain for each Portuguese-speaking country
- [ ] No hreflang, since the product is identical

**Why:** Nothing differs by country, only by language, so one version per language serves everyone and is far easier to maintain.
