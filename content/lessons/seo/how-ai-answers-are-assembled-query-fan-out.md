---
id: "seo/how-ai-answers-are-assembled-query-fan-out"
title: "How AI Answers Are Assembled: Cover the Questions Behind the Question"
track: "seo"
module: 8
order: 1
level: "advanced"
summary: "Map the sub-questions an AI assistant is likely to research for your topic, find the ones you do not answer, and write passages that still make sense when lifted out of the page."
objectives:
  - "Explain how retrieval and query fan-out turn one question into many searches for passages"
  - "Build a sub-question map for a priority topic and mark each row as covered, buried or missing"
  - "Rewrite a passage so it passes a four-point stand-alone test and check monthly whether it is cited"
builds_on:
  - "Patrick Lewis and co-authors — Retrieval-Augmented Generation for Knowledge-Intensive NLP Tasks (2020): a model retrieves passages and generates its answer from them"
  - "Google — its descriptions of AI search features: query fan-out, issuing many related searches for one question"
tags: ["ai-search", "query-fan-out", "passage-writing", "content-gaps", "retrieval"]
updated: "2026-12"
---

## The Core Idea

An AI answer is not written from one page that ranked first. The system breaks the question into several narrower searches, pulls short passages from many pages, and writes from those. So the unit that competes is the passage, and the contest is spread across the questions behind the question. You win a place by answering those narrower questions in passages that can stand alone.

## The Baseline

In 2020, Patrick Lewis and co-authors described retrieval-augmented generation: instead of answering only from what a language model absorbed in training, the system first retrieves relevant passages from an outside collection and then generates its answer conditioned on them. Assistants that browse or search the web work on this general pattern, although each product implements it differently.

Google has described its AI search features as using **query fan-out**: for a single question, the system issues many related searches across subtopics and sources, then assembles a response from what comes back.

Put the two together and two things follow. A page can contribute to an answer for a question it was never optimized for, because one of the fanned-out searches matched one of its passages. And a page that ranks well for the head query can be absent from the answer, because the passages the system needed were elsewhere.

## The Upgrade

Knowing the mechanism does not tell you what to write. This method does, in three parts. It is my own working method built on the mechanism, not something any search company publishes.

**1. A sub-question map.** For one priority topic, list 10-15 narrower questions an assistant would plausibly research. Generate them from five angles so you do not stop at the obvious ones:

| Angle | Prompt to yourself |
| --- | --- |
| Definition | What term must be explained first? |
| Fit | For whom or in what situation does the answer change? |
| Cost and numbers | What figure, range or unit will be asked for? |
| Comparison | Against what alternative is this being weighed? |
| Risk and process | What can go wrong, and what happens step by step? |

**2. A three-way status for every row.** *Covered*: a passage answers it and passes the stand-alone test below. *Buried*: the answer exists but only makes sense with the surrounding page. *Missing*: nothing answers it. Buried rows are the cheapest wins.

**3. The stand-alone test.** A passage is retrievable only if it survives being lifted out. Check four things:

1. **Named subject.** The passage names the thing it is about; it does not open with "it", "this" or "as mentioned above".
2. **Answer in the first sentence.** The detail follows the answer.
3. **Conditions attached.** Any number carries its unit, its range and the situation it applies to.
4. **A heading that is the question.** Phrased the way a person would ask it.

**The honest limit.** Nobody outside these companies sees the actual sub-queries. Your map is an inference, and the queries vary by user and by run. That is why the method ends in a check rather than a claim: once a month, run a fixed set of prompts and record whether your pages appear among the cited sources. If the map was wrong, the check shows it.

## How to Apply It

1. **Pick one topic** where an answer influences a purchase and you already have a decent page.
2. **Draft the map.** Write 10-15 sub-questions using the five angles. Add questions from sales calls and from the follow-up suggestions assistants show after answering.
3. **Mark each row** covered, buried or missing by reading your own site, not from memory.
4. **Fix buried rows first.** Rewrite each to pass the four-point test. Keep them on the existing page under question headings.
5. **Fill missing rows** only where you have real knowledge to add. A thin passage written to plug a row helps nobody.
6. **Set the monthly check.** Choose five prompts, run each in the assistants your buyers use, and log which sources are cited. Same prompts every month.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harrow Heat Pumps installs air-source heat pumps and has a long guide targeting "is a heat pump worth it in an older house".

The owner drafts 12 sub-questions. Reading the guide against them gives:

- **Covered: 5** (what an air-source heat pump is, typical installed cost range, noise, grant eligibility, lifespan)
- **Buried: 4** (whether radiators need replacing, running cost versus a gas boiler, performance in freezing weather, insulation needed first)
- **Missing: 3** (how long installation takes, what happens to the hot water cylinder, when a heat pump is the wrong choice)

Stand-alone coverage is 5 of 12, or 42 percent.

One buried passage read: "They usually cope fine, though it depends on the factors above." Rewritten:

```text
### Do you need new radiators for a heat pump in an older house?

Often some, rarely all. An air-source heat pump heats water to a lower
temperature than a gas boiler, so radiators in the coldest rooms may need
to be larger to give the same warmth. In the 1930s semi-detached homes we
survey, we typically replace three to five radiators out of ten to twelve.
A room-by-room heat loss survey settles the number before you commit.
```

After rewriting the four buried rows and adding three new passages drawn from their own installs, coverage is 12 of 12.

The baseline check was five prompts in three assistants: 15 answers, with Harrow cited in 2 (13 percent). Two months later the same check shows 6 of 15 (40 percent). With a sample this small that is a direction, not proof, so the owner keeps the log running before drawing conclusions.

## Common Mistakes

- **Treating the map as fact.** It is a hypothesis about hidden queries. Keep the monthly check so reality can correct it.
- **Splitting every sub-question into its own page.** That creates thin pages competing with each other. Most rows belong as passages on the page that already owns the topic.
- **Writing passages that lean on their neighbours.** "As above" and "this option" mean nothing once extracted. Name the subject every time.
- **Skipping the unflattering row.** "When is this the wrong choice?" is exactly the kind of question an assistant researches, and answering it honestly is where trust is built.

## Action Step

Take your most important page. Write eight sub-questions using the five angles, then mark each covered, buried or missing. Pick one buried row and rewrite it to pass the four-point test, with the question as its heading. You finish with a map and one improved passage.

## Quiz

### Q1. Your guide ranks third for its main query but never appears among the sources in AI answers on that topic. What is the most useful first move?
- [ ] Add the main keyword to more headings on the guide
- [ ] Publish a separate short page for every related phrase you can think of
- [x] Map the narrower questions the answer would need and check whether your passages answer them on their own
- [ ] Block AI crawlers until the answers start citing you

**Why:** Answers are assembled from passages matched to fanned-out searches, so the gap is usually an unanswered or buried sub-question, not the head keyword.

### Q2. Which passage best passes the stand-alone test?
- [x] "A 5 kW air-source heat pump typically runs at 40-55 decibels at one metre, about the level of a quiet conversation."
- [ ] "As covered earlier, this is rarely a problem in practice."
- [ ] "It depends on several of the factors we listed in the section above."
- [ ] "They are quieter than most people expect, which surprises our customers."

**Why:** It names its subject, answers immediately and attaches a unit and a condition, so it still makes sense when lifted out of the page.

### Q3. After two months your monthly check shows citations rising from 2 of 15 answers to 6 of 15. What is the sound conclusion?
- [ ] The sub-question map has been proven correct and can be reused unchanged on every topic
- [ ] The result is meaningless because the real sub-queries are not published
- [ ] You can now forecast AI traffic from citation counts
- [x] It is an encouraging direction from a small sample, so keep running the same prompts before treating it as settled

**Why:** The map is an inference and answers vary between runs; a fixed, repeated check is evidence that accumulates, not a proof from two readings.
