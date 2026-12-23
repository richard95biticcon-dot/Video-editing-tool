---
id: "marketing-ai/variation-matrix-variants-worth-testing"
title: "Build a Variation Matrix: Produce Ad and Page Variants Worth Testing"
track: "marketing-ai"
module: 5
order: 2
level: "intermediate"
summary: "Plan creative variants on a matrix where each row changes one thing a buyer would notice, and cap the count at what your traffic can actually test."
objectives:
  - "Build a variation matrix that changes one meaningful element per row against a fixed control"
  - "Filter out variants whose difference a buyer would not notice or describe"
  - "Calculate a variant cap from your weekly conversions before generating anything"
builds_on:
  - "John Caples — Tested Advertising Methods: test appeals and headlines against each other instead of debating them"
tags: ["creative-testing", "ad-variants", "variation-matrix", "ai-copywriting", "landing-pages"]
updated: "2026-12"
---

## The Core Idea

A test only teaches you something when the versions differ in a way the buyer feels. AI can hand you forty variants before lunch, and most of them will be the same ad with the adjectives rearranged. Decide what will differ, and how many versions you can afford to learn from, before you generate a single line.

## The Baseline

John Caples built his career on mail-order and direct-response advertising, where an ad carried a coupon or a key and response could be counted. In *Tested Advertising Methods* he argued that the biggest swings in response come from the **appeal**, meaning the reason you give the reader to care, and from the **headline** that carries it. Two ads for the same product in the same space could pull very different numbers of replies because one led with a stronger appeal.

His working method followed from that. Stop arguing about which ad is better. Run them against each other, count the responses, keep the winner, and test again. He also warned against judging by taste: the ad a team admires is often not the one that sells.

## The Upgrade

Caples had a natural brake. Every variant had to be written by a person and paid for in print, so nobody tested a version unless it was meaningfully different. That brake is gone. A model produces variants for free, and free variants drift toward small differences: a synonym, a reordered sentence, a new emoji. Split your traffic across those and you get noise that looks like results.

The fix is two controls applied before generation.

### Control 1: the variation matrix

Start from a control, your current best version. Each row of the matrix changes **one** element and holds the rest still.

| Row | Element changed | What changes | What stays fixed |
| --- | --- | --- | --- |
| 1 | Angle | The main reason to care: save money, avoid risk, gain status, save time | Offer, proof, format |
| 2 | Proof type | Customer story, number, demonstration, guarantee, expert endorsement | Angle, offer, format |
| 3 | Offer framing | Same true terms shown differently: per month or per year, free trial or money back | Angle, proof, format |
| 4 | Format | Static image, short video, long page, quiz, plain text | Angle, proof, offer |

Offer framing has a line: you may present real terms differently, but never imply a discount, deadline or saving that does not exist.

Every candidate then faces the **notice filter**. Ask: if a buyer saw the control on Monday and this on Tuesday, could they tell you what was different in one sentence? If not, it is the same ad. Delete it.

### Control 2: the variant cap

```text
Variant cap = weekly conversions on this ad set or page
              x weeks you will run the test
              / minimum conversions you require per variant
(round down; the control counts as one of them)
```

Set the minimum per variant yourself and set it before the test. As a rough working floor, 50 conversions per variant lets you see large differences; small differences need far more, and a proper sample-size calculation if money rides on them. If the cap comes out below two, you cannot split-test this placement at all. Run versions one after another and treat what you see as a hint.

Production follows the cap, never the reverse.

## How to Apply It

1. **Write down the control** and its current conversion numbers.
2. **Calculate the cap** with the formula above. That is how many versions you get, control included.
3. **Pick the rows to spend it on.** With few slots, test angle first; it is where Caples found the largest differences.
4. **Brief the model per row.** Give it the control, name the single element to change, list what must stay identical, and ask for six candidates.
5. **Run the notice filter** on all candidates. Expect to delete most of them.
6. **Choose the most different survivors** up to the cap, and write a one-line hypothesis for each: this will win if buyers care more about X than Y.
7. **Record the result against the hypothesis**, so the lesson is about buyers and can be reused in the next brief.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northfield Solar installs rooftop panels and gets leads from a quote-request page. The page brings in about 60 quote requests a week. The marketer plans a four-week test and sets a floor of 80 requests per variant.

Cap: 60 x 4 / 80 = 3. The control plus two challengers.

She had already asked a model for page headlines and received 25. Through the notice filter, 21 fall away: they are all versions of lowering your power bill. The control already says that.

She spends both slots on the angle row. The control angle is savings. Challenger A is control over rising prices, leading with a fixed cost for your power instead of a bill someone else sets. Challenger B is risk removal, leading with the real installation warranty and the fact that the survey is free. Proof, form and offer stay identical on all three pages.

Hypotheses: A wins if buyers are more worried about unpredictability than about the size of the bill. B wins if the barrier is fear of a bad installer.

After four weeks B has clearly more requests than the control and A is level with it. She keeps B, and writes the learning into her context file: for this audience, trust in the installer outranks savings. The next test spends its slots on the proof row.

## Common Mistakes

- **Generating first and planning after.** You end up choosing among what the model happened to write. Fill in the matrix, then prompt per row.
- **Changing several elements in one challenger.** If the angle, the proof and the format all change, a win teaches you nothing reusable. One row at a time, unless you are deliberately testing two complete concepts.
- **Ignoring the cap because variants were free.** Free to make is not free to test. Every extra version thins the data for the others.
- **Calling a winner early.** Decide the run length and the floor beforehand and wait for both.
- **Logging the winning ad instead of the reason.** The asset will wear out. The insight about the buyer carries into the next brief.

## Action Step

Take one ad set or page you are running now. Look up its conversions for the last four weeks, calculate the variant cap with a floor you choose, and fill in one matrix row with the control and the challengers you are allowed. Write a one-line hypothesis beside each.

## Quiz

### Q1. Your page gets 30 sign-ups a week, you will test for 4 weeks, and you require 60 sign-ups per variant. How many versions can you run?
- [ ] Six, because AI can produce them at no cost
- [x] Two: the control and one challenger
- [ ] Four, one per row of the matrix
- [ ] None, because the page has too little traffic for any test

**Why:** 30 x 4 / 60 = 2. The cap is set by the conversions available to learn from, not by how many versions you can produce.

### Q2. A model gives you a challenger identical to the control except that the headline says "cut" where the control says "reduce". What should you do?
- [ ] Test it, since small changes sometimes produce large wins
- [ ] Keep it as a backup in case the other challengers lose
- [ ] Combine it with a new image so the difference is bigger
- [x] Delete it, because a buyer could not say what changed

**Why:** It fails the notice filter. A difference the buyer cannot perceive spends traffic without teaching you anything about them.

### Q3. A challenger with a new angle, a new testimonial and a video instead of an image beats the control. What have you learned?
- [ ] That the new angle is stronger than the old one
- [ ] That video outperforms static images for this audience
- [x] That this package beat the control, but not which element caused it
- [ ] That testimonials are the most important proof type

**Why:** Three elements changed at once, so the result cannot be assigned to any one of them. Follow up with a single-row test to isolate the cause.
