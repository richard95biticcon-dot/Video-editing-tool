---
id: "seo/citation-worthy-content-geo-evidence"
title: "Become the Source AI Cites: What the GEO Research Does and Does Not Prove"
track: "seo"
module: 8
order: 2
level: "advanced"
summary: "Score a page on a four-part citability rubric drawn from the GEO research, and improve it with real evidence while staying clear about what the study cannot promise."
objectives:
  - "State what the GEO study tested, what it found and where its findings stop applying"
  - "Score an existing page from 0 to 8 on a citability rubric and identify its weakest element"
  - "Add sourced claims, named expertise and original numbers without fabricating any of them"
builds_on:
  - "Pranjal Aggarwal and co-authors — GEO: Generative Engine Optimization (2024): adding citations, quotations and statistics raised content visibility in their generative engine experiments"
tags: ["ai-search", "geo", "citations", "evidence", "content-quality"]
updated: "2026-12"
---

## The Core Idea

AI answers lean on content that carries its own evidence: claims that can be checked, numbers with a method, statements from a named person who knows the subject. The best-known research on this points that way, but it is a set of experiments, not a recipe. Use it as a reason to make your pages more verifiable, and never as a reason to decorate them with invented proof.

## The Baseline

In a paper first circulated in late 2023 and published in 2024, Pranjal Aggarwal and co-authors introduced the term **generative engine optimization**, or GEO. They built a benchmark of queries, applied different rewriting methods to source content, and measured how much of the generated answer drew on that content.

Their headline pattern: methods that added evidence performed best. Citing sources, including quotations from relevant people and adding statistics all increased visibility in their tests. Keyword stuffing, the reflex inherited from old search tactics, did not help. They also reported that the effect of each method varied by the subject area of the query.

## The Upgrade

The paper is often retold as "add stats and quotes to get cited". Two blind spots make that version dangerous.

**Blind spot 1: the results are directional.** The experiments used particular engines, a particular query set and the authors' own visibility measures, at one point in time. Products change, and the paper itself found differences between subject areas. So you cannot carry its numbers over to your page, and nobody can promise a citation. What transfers is the direction: evidence-rich content was preferred over padded content.

**Blind spot 2: the finding can be gamed, briefly.** If statistics help, a lazy reader invents statistics. That is dishonest, and it is fragile: an invented figure can be checked by a reader, a competitor or the next version of the system, and one exposed fabrication discredits the page.

The fix is to turn the findings into a rubric that only real evidence can satisfy. This rubric is my extension of the research, not part of the paper.

### The citability rubric

Score each element 0, 1 or 2. Maximum 8.

| Element | 0 | 1 | 2 |
| --- | --- | --- | --- |
| **Verifiable claims** | Factual claims with no source | Some sources named | Every important claim names a source a reader could find |
| **Named expertise** | No person behind the page | An author name only | A statement from a named person with a stated, relevant role |
| **Original numbers** | None, or borrowed figures | Your own numbers, no method | Your own numbers with sample, period and method |
| **Definitional sentences** | Terms used but never defined | Definitions buried mid-paragraph | Each key term defined in one plain sentence near its heading |

**Decision rule:** fix the lowest-scoring element first, and apply the rubric first to pages that already rank on the first page for their main queries. Assistants that search the web retrieve from what search surfaces, so a page nobody retrieves gains little from being more quotable. For those pages, ranking is the earlier problem.

**Honesty rule:** if you cannot score a 2 truthfully, score lower and do the work to earn it. A number you did not measure does not go on the page.

## How to Apply It

1. **List your candidates.** In Search Console, find pages with an average position of 10 or better for a query that matters to buyers. Choose three.
2. **Score each page** on the four elements. Write the score and one sentence of justification per element.
3. **Source the claims.** For every factual statement, name where it comes from in the sentence itself, or remove it if you cannot trace it.
4. **Add the person.** Ask the person in your business who knows this subject for two or three sentences in their own words. Publish them with name and role, with their approval.
5. **Measure something.** Find a number only you hold: customer records, test results, a count from your own work. State sample, period and method beside it.
6. **Define the terms.** Write one plain sentence for each key term and place it directly under the relevant heading.
7. **Record the date and re-check.** Note the old and new score, then run a fixed set of prompts monthly to see whether the page appears among cited sources.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernbank Compost sells home composting bins. Its article "How long does compost take?" sits at position 6 but is not cited in AI answers on the topic.

**Before, 2 of 8.** Verifiable claims 0: it states temperature thresholds with no source. Named expertise 0: no author. Original numbers 1: it says "our customers usually see results in a few months". Definitional sentences 1: "hot composting" is explained in the fifth paragraph.

**Changes.**

- The temperature guidance is now attributed to the agricultural extension publication it came from, named in the sentence.
- The founder, a trained horticulturist, adds three sentences on why turning matters, under her name and role.
- Fernbank asks customers to log their bins. From 18 bins tracked between March and October, the 10 turned weekly produced finished compost in a median of 11 weeks; the 8 left unturned took a median of 30 weeks. The page states that this is a small customer-reported sample.
- "Hot composting" gets a one-sentence definition under its heading.

**After, 7 of 8.** Verifiable claims 2, named expertise 2, original numbers 2, definitional sentences 1, because two secondary terms are still undefined. The gain is 5 points, and every one of them is something a reader could check.

Fernbank logs the date and adds the page to its monthly prompt check. Citations are not guaranteed; the page is more useful and more defensible either way.

## Common Mistakes

- **Inventing or rounding up a statistic.** Publish only what you measured or can source. A small honest sample, labelled as small, beats an impressive fiction.
- **Quoting a job title instead of a person.** "Experts say" scores 0. A named person with a relevant role, who approved the words, scores 2.
- **Citing the study as a guarantee.** Tell clients and colleagues the research shows a direction under test conditions. Promise the work, not the citation.
- **Polishing pages that do not rank.** Start where retrieval is already likely, then work down the list.

## Action Step

Choose one page that ranks in the top ten. Score it on the four elements and write the total out of 8. Then draft the single addition that would raise its lowest element by one point, and list who you need to ask or what you need to count to make it true.

## Quiz

### Q1. A colleague suggests adding "87% of customers see results in six weeks" to a product guide because statistics improve AI visibility. No such measurement exists. What is the right response?
- [ ] Add it, since the research shows statistics work
- [x] Leave it out, and measure a real figure from customer records with its sample and method stated
- [ ] Add it but soften the wording to "around 87%"
- [ ] Attribute it to an unnamed industry survey

**Why:** The research rewards evidence, and a fabricated number is not evidence. It is dishonest and can be exposed by anyone who checks.

### Q2. You have time to improve one page this week. Which should you choose?
- [ ] A new article with no rankings yet, because it has the most room to grow
- [ ] Your home page, because it has the most traffic
- [ ] The page with the highest word count
- [x] A page at position 5 for a buyer-relevant query that scores 2 of 8 on the rubric

**Why:** A page that already ranks is likely to be retrieved, so raising a low citability score there has the best chance of mattering.

### Q3. A client asks whether applying the GEO findings will get their pages cited by AI assistants. Which answer is accurate?
- [ ] Yes, the study proves that adding citations, quotes and statistics produces citations
- [ ] No, the study has been shown to have no practical value
- [x] The study found evidence-rich content did better in its tests, which is a sound direction, but results vary by subject and product and no outcome is guaranteed
- [ ] Only if keyword density is increased at the same time

**Why:** The findings come from specific engines and query sets, so they indicate direction rather than a formula, and the same study found keyword stuffing did not help.
