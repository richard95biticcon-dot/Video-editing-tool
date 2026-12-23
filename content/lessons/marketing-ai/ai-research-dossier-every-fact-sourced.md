---
id: "marketing-ai/ai-research-dossier-every-fact-sourced"
title: "Ogilvy's Homework at AI Speed: Build a Research Dossier Where Every Fact Has a Source"
track: "marketing-ai"
module: 3
order: 1
level: "intermediate"
summary: "Build a four-part research dossier with AI in which every line carries a source and a trust tier, then audit it in ten minutes before you write a word of copy."
objectives:
  - "Structure pre-writing research into a four-part dossier that an AI model can fill and a person can audit"
  - "Grade every line as primary, reputable secondary or unverified and restrict what each tier may be used for"
  - "Run a five-citation spot check and decide whether the whole dossier needs a full audit"
builds_on:
  - "David Ogilvy — Ogilvy on Advertising: study the product, the consumer and the competing advertising before you write"
tags: ["ai-research", "research-dossier", "source-grading", "fact-checking", "copy-research"]
updated: "2026-12"
---

## The Core Idea

Research used to be slow, so the risk was writing with too little of it. With AI the risk flips: you get twenty pages in ten minutes and cannot tell which lines are true. A dossier fixes that by making every line carry two things, where it came from and how far that source can be trusted. Speed is only useful when you can audit what it produced.

## The Baseline

In *Ogilvy on Advertising*, David Ogilvy insists that the work before the writing decides the quality of the writing. His instruction is to study three things thoroughly: the product itself, the people who buy it, and the advertising competitors are already running. He describes spending weeks reading about a product before drafting, on the view that the selling idea is usually found in the material and rarely invented at the desk.

The principle has held up. A writer who knows one true, specific fact about the product that competitors have not used will beat a writer with better sentences and nothing to say.

## The Upgrade

Ogilvy's homework had a built-in quality control: he read the sources himself, so he knew what each fact rested on. An AI research assistant removes that control. It returns fluent paragraphs where a line from your own spec sheet, a line from a trade publication and a line the model made up all look identical.

The upgrade is a structure that restores the control without giving up the speed.

**1. Four parts, one line per fact.** Add **category** to Ogilvy's three, because buyers now compare you with substitutes as well as direct rivals.

| Part | What it holds |
| --- | --- |
| Product | What it is, how it is made, what it measurably does, limits |
| Customer | Who buys, the trigger, the words they use, objections |
| Competitors | Their claims, prices, proof and offers, as published |
| Category | Substitutes, norms, regulations, what buyers already believe |

**2. Every line gets a source and a tier.**

| Tier | Meaning | May be used for |
| --- | --- | --- |
| **P** — primary | Your own documents and data, the product, a customer's own words, a competitor's own page | Claims in copy |
| **S** — reputable secondary | An established publication or organization that names where its facts came from | Background and framing; trace it to the primary source before it becomes a claim |
| **U** — unverified | No source, a source you cannot open, forums, statistics repeated without an origin | Leads to investigate only |

The firm rule: **a U line never reaches copy.** It gets upgraded by finding the source, or it is cut.

**3. The spot-check rule.** Open five citations, chosen from the lines you most want to use. For each, confirm the source exists, says what the line says, and has the right tier. If one of the five fails, audit every line. One failure in five is not bad luck; it tells you the error rate is too high to trust the rest.

**4. One job stays human.** Read, in full, the primary material your main idea will rest on. A summary tells you what a document says. Only reading it tells you what it leaves out, and the angle is often in what the summary dropped.

## How to Apply It

1. **Gather your primary material first.** Spec sheets, test results, support tickets, sales-call notes, reviews, price lists. Remove anything confidential your tools are not approved for.
2. **Fill Product and Customer from supplied documents only.** Instruct the model to use nothing but the attached files and to cite file name and section for every line.
3. **Fill Competitors and Category with cited web research.** Use a tool that browses and returns links. Ask for the claim as published, the page it came from, and the date accessed.
4. **Force the format.** Use this instruction:

```text
Return a table with columns: Part | Fact (one sentence) | Source (file + section, or page title + link) | Tier (P/S/U) | Date.
One fact per row. If you cannot point to a source, mark the row U and say so. Do not combine facts from different sources into one row.
Do not estimate, round or infer numbers.
```

5. **Run the five-citation spot check** and record the result at the top of the dossier.
6. **Mark the three to five lines your idea may rest on,** then read their primary sources yourself before drafting.

## Worked Example

*Hypothetical business; details and numbers are illustrative.* Imran is a freelance copywriter hired to write the launch page for Northbeam Desks, a small maker of standing desks. He has six days.

He loads the engineering spec, the warranty terms, 140 support tickets and 60 reviews, and has the model fill Product and Customer. Web research fills the other two parts. The result is 86 lines: 41 P, 27 S, 18 U.

He spot-checks five lines he wants to use. Four hold. The fifth says a rival's desk wobbles above a certain height and cites a review site; the linked page never mentions it. One failure, so he audits all 86. The audit takes about ninety minutes and removes eleven lines, including a statistic about back pain that traces to nothing.

Then he reads the spec and warranty in full. On page four of the spec is a detail the model's summary left out: every frame is load-tested at full height before shipping, and the test sheet goes in the box. The support tickets show the top pre-purchase question is about wobble. That pairing, a buyer fear and a primary-source fact that answers it, becomes the lead of the page. The rival wobble claim never appears.

## Common Mistakes

- **Asking the model what it knows instead of giving it documents.** Memory-based answers have no source to check. Supply the material or use cited browsing.
- **Treating a link as proof.** A citation can point to a real page that does not support the line. Open it.
- **Softening a U line instead of cutting it.** Rewording an unsourced statistic into vague language keeps the falsehood and hides it. Delete it.
- **Letting S lines become claims.** A secondary source is a pointer. Follow it to the original before you rest copy on it.
- **Skipping the full read because the dossier feels complete.** The dossier is a map. Your main idea still needs you to walk the ground.

## Action Step

Pick one piece you will write this month. Create a table with the five columns from the template and fill only the Product part from two documents you already own, using AI with the format instruction above. Then open five of its citations and write pass or fail next to each. You will finish with a partial dossier and a measured read on how far to trust your setup.

## Quiz

### Q1. Your dossier includes a striking statistic the model found on a competitor-neutral blog, which gives no origin for the number. You cannot find the original. What do you do with it?
- [ ] Use it but phrase it as "studies suggest"
- [ ] Use it and cite the blog
- [x] Keep it out of the copy and leave it marked as an unverified lead, or cut it
- [ ] Ask the model whether the statistic is accurate

**Why:** A number with no traceable origin is tier U, and U lines never reach copy. Vague wording or a second opinion from the model does not create a source.

### Q2. You spot-check five citations and one links to a page that does not contain the fact. What is the right next move?
- [x] Audit every line in the dossier
- [ ] Delete that one line and carry on
- [ ] Check five more and stop if they pass
- [ ] Regenerate the dossier with a stricter prompt and use the new one as is

**Why:** One failure in a sample of five signals an error rate too high to trust the unchecked lines. A fresh generation would still need its own check.

### Q3. The dossier is audited and clean, and one line from the product spec looks like a strong lead idea. What should happen before you draft?
- [ ] Ask the model to expand that line into three angles
- [ ] Move the line to the top of the dossier and start writing
- [ ] Find a secondary source that repeats it
- [x] Read the full primary document that line comes from

**Why:** The main idea rests on that source, and only a full read shows the context, limits and neighbouring details a summary leaves out.
