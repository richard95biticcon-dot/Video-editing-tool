---
id: "seo/entity-home-make-your-brand-recognizable"
title: "Things, Not Strings: Make Your Brand an Entity Search Engines Recognize"
track: "seo"
module: 4
order: 5
level: "intermediate"
summary: "Give search engines and AI assistants one consistent, machine-readable set of facts about your brand, then test whether they describe you correctly."
objectives:
  - "Set up one page as the authoritative source of facts about your brand"
  - "Add Organization structured data with sameAs links and align your name, description and category across profiles"
  - "Test how search engines and AI assistants identify your brand and trace errors to their source"
builds_on:
  - "Google — the Knowledge Graph and its things, not strings principle"
  - "Jason Barnard (Kalicube) — the entity home: one page as the authoritative source of facts about a brand"
tags: ["entity-seo", "knowledge-graph", "structured-data", "brand-search", "ai-search"]
updated: "2026-12"
---

## The Core Idea

Search engines and AI assistants hold a working picture of who you are, assembled from every place your brand is described. If those places disagree, the picture is blurred or wrong, and you get described as something you are not or confused with someone else. You cannot write the picture directly, but you can make the facts so consistent that there is only one reasonable way to assemble them.

## The Baseline

In 2012 Google introduced the Knowledge Graph and summed up the shift as **things, not strings**. Before, search largely matched the text of a query against the text of pages. The Knowledge Graph added a database of **entities**: people, places, organizations and concepts, each with attributes and relationships to other entities. A search for a company name could now be understood as a question about a particular organization, with a founder, a location and a line of business, and not merely as a set of letters.

The knowledge panel that sometimes appears beside brand results is the visible sign of this. Google generates it automatically; no markup guarantees one.

## The Upgrade

For a small brand the concept converts into a checklist with three parts and a test. The goal: when a system gathers facts about you, every source says the same thing.

### 1. One entity home

Choose a single page as the authoritative statement of who you are; Jason Barnard of Kalicube named this the entity home, and the term has spread among practitioners. For most small brands the About page is the right choice. It should state in plain sentences, near the top:

- the exact brand name, and the legal name if different
- what the business is, in one sentence that starts with a category noun
- where it operates and when it was founded
- who runs it
- links to its official profiles

### 2. Organization structured data

Structured data is a labelled, machine-readable version of facts that are already visible on the page. Add Organization markup to the entity home, with **sameAs** properties listing your official profiles. sameAs tells a system that the profile at that address is the same entity as this one.

```text
{
  "@context": "schema.org",
  "@type": "Organization",
  "name": "[Exact brand name]",
  "legalName": "[Registered name, if different]",
  "url": "[Your home page address]",
  "logo": "[Address of your logo file]",
  "description": "[The same one-sentence description as on the page]",
  "foundingDate": "[Year]",
  "sameAs": [
    "[Official profile 1]",
    "[Official profile 2]",
    "[Directory or review listing]"
  ]
}
```

Use full web addresses wherever the template shows a bracket or the schema.org context, pick a more specific type if one fits (a local business, for instance), and validate the result with a structured data testing tool. Mark up only what the page visibly says.

### 3. The same three facts everywhere

Write down your **name**, **one-sentence description** and **category** once, then make every profile and directory match: social profiles, business listings, review sites, marketplaces, your email footer, press boilerplate. A trading name on one site, an abbreviation on another and an old tagline on a third can look like three different entities to a machine.

### The test

Run both halves quarterly.

**Search test.** Search your exact brand name. Check: is the first result yours, do the visible descriptions match your sentence, does any other organization with a similar name appear, and if a knowledge panel shows, are its facts right?

**Assistant test.** In two or three AI assistants, ask:

```text
What is [brand name]?
What does [brand name] do, and who is it for?
Is [brand name] the same as [similar-sounding name]?
```

Score each answer: correct, vague, wrong, or confused with another entity.

### Why this now reaches further than search

Assistants compose descriptions from what they learned in training and from pages they retrieve when asked. How a given answer was assembled cannot be seen from outside, but the practical implication is clear: where sources about you conflict, an assistant has to pick or blend, and it may pick the outdated one. Consistent facts leave it nothing to blend. This lowers the odds of error; it does not give you control of the answer.

## How to Apply It

1. **Write your three facts:** name, one-sentence description, category.
2. **Rewrite the top of your About page** to state them plainly, with the other entity-home details.
3. **List every profile and listing** you control or can edit.
4. **Correct each one** to match, and note any you cannot access.
5. **Add the Organization markup** with sameAs links to that list, and validate it.
6. **Run both tests,** record the answers, and repeat in three months.
7. **For any wrong answer,** search the wrong phrase in quotes with your brand name to find the source, and fix it there.

## Worked Example

*Hypothetical business; details are illustrative.* Harbour Loop rents e-bikes to commuters on a monthly subscription in one coastal city. Asked what Harbour Loop is, one assistant calls it a bicycle shop; another says it may be a ferry route.

The founder lists 9 places the brand is described and compares them:

| Fact | Variations found |
| --- | --- |
| Name | Harbour Loop (5), Harbor Loop Cycles (2), Harbour Loop Ltd (2) |
| Category | Bicycle shop (4), bike rental (3), transport service (2) |
| Description | Four different taglines; two mention bike sales, dropped two years ago |

Only 5 of 9 use the right name. The bicycle shop answer traces to four directory listings created at launch, when the company sold bikes.

The fixes: the three facts are set as "Harbour Loop", "Harbour Loop is an e-bike subscription service for commuters in [city]", and the closest available category to bike rental on each platform. The About page is rewritten to open with that sentence, plus a line stating that it is not connected to the harbour ferry service. Organization markup goes on the About page with sameAs links to all 9.

Three months later the founder reruns the test. The answers now describe a subscription service, though one assistant still mentions sales. That traces to an old news piece the founder cannot change.

## Common Mistakes

- **Expecting markup to produce a knowledge panel.** Structured data clarifies facts; it does not earn recognition. Corroboration from independent sources does.
- **Listing profiles in sameAs that you have abandoned.** Update or close them first. A stale profile is a conflicting source you just endorsed.
- **Testing an assistant once.** Answers vary between runs. Ask more than once and record the pattern.

## Action Step

Write your brand's name, one-sentence description and category on one line each. Then open your five most visible profiles or listings and copy what each says for the same three facts into a table beside them. Circle every mismatch and correct the ones you can edit before you close the tabs.

## Quiz

### Q1. An AI assistant describes your consultancy as a software company. What is the most productive first move?
- [ ] Add more keywords about consulting to your home page title
- [ ] Ask the assistant to correct itself and assume the fix will persist
- [x] Compare how your profiles and listings describe you and trace the software wording to its source
- [ ] Add Organization markup describing software so the facts at least agree

**Why:** Wrong descriptions usually reflect a conflicting source. Finding and correcting it addresses the cause; correcting one chat session changes nothing for the next person.

### Q2. Which use of sameAs in Organization markup is correct?
- [ ] Linking to your three main competitors so that systems can work out which category you belong to
- [ ] Linking to every page on your own site
- [ ] Linking to articles you would like to be associated with
- [x] Linking to your official profiles and listings that represent the same organization

**Why:** sameAs asserts that the address at the other end identifies the same entity. Anything else gives systems a false equivalence.

### Q3. Your registered name is "Brightwater Trading Ltd", your site says "Brightwater Studio", and directories use "Brightwater Design". What should you do?
- [x] Choose one public brand name, use it everywhere and state the legal name once
- [ ] Leave them as they are, since varied names widen the range of searches the brand can match
- [ ] Use the legal name on every profile, including social media
- [ ] Create a separate About page for each name

**Why:** One consistent name lets systems resolve every mention to a single entity, and declaring the legal name in one place ties it to the brand without creating a rival.
