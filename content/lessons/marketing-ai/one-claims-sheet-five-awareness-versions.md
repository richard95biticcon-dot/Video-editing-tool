---
id: "marketing-ai/one-claims-sheet-five-awareness-versions"
title: "One Claims Sheet, Five Versions: Adapt a Message to Each Awareness Level Without Changing the Facts"
track: "marketing-ai"
module: 6
order: 2
level: "intermediate"
summary: "Lock your promise, proof, price and terms in one claims sheet, let AI vary only the way in, and audit all five awareness versions against the sheet."
objectives:
  - "Write a locked claims sheet that holds every factual statement a message may make"
  - "Prompt AI to produce five awareness-level versions that change only entry point, vocabulary and amount of education"
  - "Run a line-by-line consistency check that catches strengthened promises and invented proof"
builds_on:
  - "Eugene Schwartz — Breakthrough Advertising: the five levels of awareness"
tags: ["awareness-levels", "claims", "message-versioning", "consistency-check", "ai-copywriting"]
updated: "2026-12"
---

## The Core Idea

When you ask AI for five versions of a message, you also get five chances for the facts to drift. Separate the two jobs. Facts live in one locked document; the model is allowed to change only how each reader is led to them. Then you check every version against that document before anything ships.

## The Baseline

In *Breakthrough Advertising*, Eugene Schwartz taught that the right opening for an ad depends on how much the prospect already knows. He described five levels of awareness, working down from the most aware prospect to the least. They are listed here in the opposite order, under the short labels copywriters commonly use for them today:

- **Unaware** — does not yet recognise the problem.
- **Problem aware** — feels the problem, does not know solutions exist.
- **Solution aware** — knows the kind of result they want, not that your product delivers it.
- **Product aware** — knows your product, is not yet convinced.
- **Most aware** — knows it and wants it; needs the deal.

The more aware the reader, the more directly you can lead with the product and the offer. The less aware, the more you must begin with their own situation and build toward the product. The same product can therefore need very different messages.

## The Upgrade

A copywriter writing each version by hand works from one set of facts about the product. A model has no such anchor. Asked to make copy more compelling for a cold audience, it tends to make the promise bigger. Asked to reassure a sceptical one, it tends to produce proof — a review count, a study, a customer story — whether or not you have any. Each version reads well on its own. The problem only shows when you lay them side by side and find that five audiences have been told five slightly different things.

The fix has three parts.

### 1. A locked claims sheet

One page, numbered, approved by whoever is accountable for the claims. Nothing outside it may appear as a fact.

```text
CLAIMS SHEET — v__ — approved by ____ on ____
C1 Promise (exact scope, including limits): 
C2 Proof points (each with its source): 
C3 Price and what it includes: 
C4 Terms (guarantee, returns, delivery, exclusions): 
C5 Things we do NOT claim: 
```

Line C5 is the one people skip. Write down the tempting overstatements in advance.

### 2. A versioning prompt with a permission list

```text
Here is the claims sheet. Treat it as the only source of facts.
Write five versions of [format], one per awareness level.
You MAY change: the opening, the vocabulary, the order,
and how much explanation the reader gets before the product appears.
You MAY NOT: add, strengthen, soften or omit-then-imply any claim;
add numbers, testimonials or comparisons not on the sheet.
After each factual sentence, tag the claim it rests on, e.g. [C2].
If a version seems to need a fact that is not on the sheet,
write NEEDS: <fact> instead of inventing it.
```

The tags make the audit quick. The NEEDS line turns a hallucination into a question for you.

### 3. A consistency check

Go through each version and mark every factual sentence:

| Mark | Meaning | Action |
| --- | --- | --- |
| Match | Says what the sheet says | Keep |
| Stronger | Bigger, faster, more certain or broader than the sheet | Rewrite to the sheet |
| Invented | Not on the sheet at all | Delete, or add to the sheet only if true and sourced |
| Missing term | A promise appears without the condition attached to it | Add the condition |

A version ships only when every sentence is a Match. You can have a second model run do a first pass, but a person signs off, because the person is accountable.

## How to Apply It

1. **Fill in the claims sheet** from existing approved material. Give every proof point a source you could show someone.
2. **Write C5.** List three to five things a keen copywriter might say that are not true or not provable.
3. **Run the versioning prompt** with the sheet pasted in, asking for tagged output.
4. **Resolve every NEEDS line.** Either supply a real, sourced fact and add it to the sheet, or tell the model to write without it.
5. **Run the consistency check** on all five versions. Count Stronger, Invented and Missing-term marks per version.
6. **Fix and recheck** until all five are clean, then strip the tags and edit for voice.
7. **Version the sheet.** When price or terms change, update the sheet first and regenerate, never the other way round.

## Worked Example

*Hypothetical business; details are illustrative.* Perch and Plank sells one electric standing desk. Its claims sheet reads:

- **C1:** Switch between sitting and standing at the press of a button; four saved heights.
- **C2:** Frame tested by the manufacturer to lift 120 kg; 312 verified reviews on the store, average 4.6.
- **C3:** $640 including delivery; desktop in three finishes.
- **C4:** 30-day returns, buyer pays return shipping; 10-year warranty on the frame, 2 years on electronics.
- **C5:** We do not claim it relieves back pain, improves health or raises productivity.

The owner runs the prompt for a set of five ads. The check finds three problems.

| Version | Sentence | Mark |
| --- | --- | --- |
| Unaware | "That 3 p.m. slump is your chair's fault — and this ends it." | Stronger (a health claim excluded by C5) |
| Product aware | "Backed by a 10-year warranty." | Missing term (frame only; electronics 2 years) |
| Most aware | "Free returns for 30 days." | Stronger (buyer pays shipping) |

The solution-aware version also returned `NEEDS: comparison with competitor lifting capacity`. The owner has no sourced comparison, so that line is dropped.

After fixes, the unaware ad opens with a scene — the afternoon when you have shifted in your seat for the tenth time — and offers the option to stand, without promising how the reader will feel. The most-aware ad is three lines: price, finishes, returns terms. Very different ads, with the same facts in each.

## Common Mistakes

- **Using a brand guide or old sales page as the sheet.** Those mix facts with flourish. Extract the claims into numbered lines.
- **Checking each version alone.** Drift shows up in comparison. Put the same claim from all five in one row.
- **Letting "softer" pass.** A vaguer claim can imply more than the precise one. Hold versions to the sheet's exact scope.
- **Editing a version and forgetting the sheet.** If you improve a claim in one ad, the other four are now inconsistent. Change the sheet and regenerate.
- **Skipping the terms in short formats.** If the space cannot fit the condition, do not make the promise in that space.

## Action Step

Take one offer you are promoting now and fill in the five lines of the claims sheet, including at least three entries under C5. Then paste in your most recent ad or email for that offer and mark each factual sentence Match, Stronger, Invented or Missing term. Keep the marked copy as your first audit.

## Quiz

### Q1. Your claims sheet says "most customers are set up within a week". The AI's problem-aware version says "be up and running in days". What is the right mark?
- [ ] Match, because a week is made of days
- [ ] Invented, because the sheet says nothing about setup
- [x] Stronger, because it promises faster and to everyone
- [ ] Missing term, because no guarantee is mentioned

**Why:** The version drops "most" and shortens the time, which enlarges the promise. Rewrite it to the sheet's scope.

### Q2. The model returns "NEEDS: number of customers served" in the most-aware version. What should you do?
- [x] Add the figure to the sheet only if you can source it; otherwise have the version written without it
- [ ] Ask the model to estimate a reasonable number
- [ ] Remove the NEEDS instruction from the prompt so drafts come back complete
- [ ] Use a round number and add "over" in front of it

**Why:** NEEDS flags a gap in your evidence. The only honest options are a real sourced fact or no claim.

### Q3. Which element may legitimately differ between the unaware and most-aware versions?
- [ ] The length of the guarantee
- [ ] The number of reviews cited
- [ ] Whether the return shipping cost is mentioned when returns are promised
- [x] How much of the message is spent on the reader's situation before the product appears

**Why:** Awareness level changes the way in and the amount of education. Promise, proof, price and terms stay fixed by the sheet.
