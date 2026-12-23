---
id: "marketing-ai/answer-first-insight-memo-with-ai"
title: "From Pile of Notes to Decision: Write an Answer-First Insight Memo With AI"
track: "marketing-ai"
module: 3
order: 4
level: "intermediate"
summary: "Turn raw research into a one-page memo that states your answer, three counted findings, the strongest evidence against you and what is still unknown."
objectives:
  - "Write a one-page insight memo that leads with a conclusion someone can act on"
  - "Prompt an AI model for outliers and tensions before themes so the research is not flattened"
  - "Write the top-line answer yourself and use the model to attack it before it reaches a decision-maker"
builds_on:
  - "Barbara Minto — The Pyramid Principle: lead with the answer, then group and order the supporting arguments beneath it"
tags: ["research-synthesis", "insight-memo", "pyramid-principle", "ai-research", "decision-making"]
updated: "2026-12"
---

## The Core Idea

Research that ends in a list of themes changes nothing, because a theme is not a recommendation. A good synthesis commits to an answer, shows the evidence, and is honest about what cuts against it. AI is quick at sorting notes and poor at committing, so the workflow gives the model the sorting and the attack, and keeps the conclusion with you.

## The Baseline

Barbara Minto developed the pyramid principle while training consultants to write. Her structure reverses how most people report: instead of walking the reader through what you did and arriving at a conclusion on the last page, you state the answer first. Under it sit a small number of supporting arguments, and under each of those the facts that support it. Each level summarizes the level below, and the items in any group are the same kind of idea, set in a logical order, without overlap.

The benefit goes beyond the reader's time. A writer forced to put the answer at the top finds out quickly whether they have one.

## The Upgrade

Hand a pile of interview notes to a model and ask for a summary, and you get a recognisable product: five balanced themes, each with a pleasant label, none in conflict with another. Two things have gone wrong. The model has **averaged**, so the one customer who said something strange and important has vanished. And it has **avoided a position**, because a neutral list of themes is the safest thing to produce.

Minto's structure cures the second problem only if a person supplies the answer. Three changes adapt it for AI-assisted synthesis.

### The four-block memo

```text
ANSWER (one or two sentences; a decision someone can make)

FINDINGS (exactly three)
1. [Finding] — evidence: [n of N sources] — strongest example: [verbatim, source ID]
2. ...
3. ...

STRONGEST EVIDENCE AGAINST THE ANSWER
[The best case that we are wrong, with its count and source IDs]

STILL UNKNOWN
[What this research could not tell us, and the cheapest way to find out]
```

Evidence counts replace words like "many" and "most". The third block is mandatory: a memo with nothing in it has not been examined, and a reader who later finds the counter-evidence themselves will stop trusting the rest.

### Outliers and tensions before themes

Order matters. Ask the model for themes first and everything after is anchored to them. Start here instead:

```text
Do not summarize yet. From the notes below, list:
1. Outliers: statements made by only one or two sources that differ sharply from the rest.
2. Tensions: pairs of sources that directly disagree, with both IDs.
3. Surprises: anything that contradicts what a marketer in this category would normally assume.
Quote exactly and give the source ID for every item.
```

Only after reading that list do you ask for a grouping of the material, with a count beside each group.

### You write the answer, the model attacks it

Write the top line yourself, before asking the model for any conclusion. Then turn it into the opposition:

```text
Here is my conclusion: [answer]. Using only the notes, make the strongest case that it is wrong.
List the evidence that contradicts it with source IDs, and say what finding would change my mind.
```

If the attack lands, change the answer. If it does not, the best of it goes into the third block.

## How to Apply It

1. **Number your sources.** Every interview, survey answer or note gets an ID so counts and quotes can be traced.
2. **Run the outliers and tensions prompt.** Read the whole output.
3. **Ask for groups with counts,** then check two counts yourself against the notes.
4. **Close the chat and write the answer** in your own words. If you cannot, the research is not finished; note what is missing.
5. **Run the attack prompt** in a fresh session with the notes attached.
6. **Fill the four blocks** and keep the memo to one page.
7. **Read it as the decision-maker.** Could they say yes or no from the first two lines?

## Worked Example

*Hypothetical business; numbers are illustrative.* Fretwise runs online one-to-one guitar lessons. Head of marketing Bronagh has 22 interviews with lapsed students and must advise whether to launch cheaper group classes.

A plain summary request gives her five themes led by "price sensitivity" and "desire for flexibility". It reads as a case for group classes.

The outliers and tensions prompt gives a different picture. Tension: nine students said lessons were too expensive, yet seven of those nine also said they stopped because they had nothing to practise between lessons and felt they were not progressing. Outlier: two students had joined a rival's group class and left within a month because they barely got to play.

Bronagh writes her own answer: do not launch group classes now; add structured between-lesson practice to the existing plans and test it on retention. The attack prompt returns the best counter-case, that two students named price as their sole reason and mentioned nothing about progress. That goes into the memo as written.

Findings carry counts: 14 of 22 described stalled progress, 9 of 22 mentioned price, 7 gave both. Still unknown: whether practice material changes behavior, to be tested with 40 current students over six weeks. The founder reads the page in three minutes and approves the test.

## Common Mistakes

- **Letting the model write the answer.** You will get a defensible sentence nobody decided. Write it first, then let the model argue.
- **Reporting themes as findings.** "Price sensitivity" is a label. A finding states what is true and how many sources support it.
- **Leaving the counter-evidence block thin.** Put the strongest objection there, not the weakest.
- **Trusting counts unchecked.** Recount at least two against the source IDs.
- **Presenting interview counts as market shares.** Fourteen of 22 describes these interviews, not all customers. Say so in the memo.

## Action Step

Take the notes from your most recent round of research, even if it is only five conversations. Run the outliers and tensions prompt, then write a two-sentence answer without the model's help and paste it into the attack prompt. Save the answer and the best counter-argument together; those are the first and third blocks of your memo.

## Quiz

### Q1. You ask a model to summarize 30 customer interviews and it returns six tidy themes that all agree with each other. What is the most useful next step?
- [ ] Ask it to rank the themes by importance
- [ ] Turn the six themes into six slides
- [x] Ask for outliers, direct disagreements and surprises with source IDs before accepting any themes
- [ ] Ask it to shorten the summary to three themes

**Why:** A set of themes with no conflict is a sign the material has been averaged. The outliers and tensions often hold the insight that changes the decision.

### Q2. Why should you write the memo's top-line answer before asking the model what it concludes?
- [ ] Models are not able to draw conclusions from notes
- [x] Once you see the model's conclusion you tend to anchor on it
- [ ] It makes the memo shorter
- [ ] The model needs your answer in order to count the evidence for each finding correctly

**Why:** The conclusion is the part someone must be accountable for. Writing it first keeps the judgment yours and gives the model something concrete to attack.

### Q3. The attack prompt surfaces five interviews that plainly contradict your answer, and you still believe the answer is right on balance. What do you do with them?
- [ ] Leave them out so the recommendation stays clear and easy to approve
- [ ] Mention in a footnote that views varied
- [ ] Rewrite the answer so it no longer takes a position
- [x] State them with their count in the counter-evidence block

**Why:** A decision-maker needs to see the best case against the recommendation. Hiding it weakens trust, and retreating to neutrality removes the answer the memo exists to give.
