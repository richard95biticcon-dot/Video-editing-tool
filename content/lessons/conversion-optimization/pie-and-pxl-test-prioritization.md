---
id: "conversion-optimization/pie-and-pxl-test-prioritization"
title: "PIE and PXL: Rank Your Test Backlog With Evidence Instead of Opinion"
track: "conversion-optimization"
module: 6
order: 5
level: "intermediate"
summary: "Choose between PIE and PXL for your situation, add a detectability check neither includes, and leave with a ranked queue holding only tests that can reach a conclusion."
objectives:
  - "Score pages with PIE and test ideas with PXL, and choose which framework fits your team"
  - "Add a detectability column that checks whether each idea's expected effect is measurable on its page"
  - "Reroute undetectable ideas to implement without testing, a bolder version or research"
builds_on:
  - "Chris Goward (WiderFunnel) — You Should Test That: the PIE framework of potential, importance and ease"
  - "Peep Laja (CXL) — the PXL framework: yes-or-no questions about evidence and visibility in place of subjective scores"
tags: ["ab-testing", "prioritization", "pie-framework", "pxl-framework", "test-backlog"]
updated: "2026-12"
---

## The Core Idea

Your site can run only so many tests a year, so the order of the queue matters more than any single idea in it. A ranking method earns its place when it lets evidence, not the loudest voice, set that order. It also has to answer a question most methods skip: could this test produce a readable result on this page at all?

## The Baseline

**PIE** comes from Chris Goward of WiderFunnel, described in *You Should Test That*. You rate each candidate on three factors, usually out of ten, and average them:

- **Potential:** how much room for improvement is there? Your worst-performing pages score highest.
- **Importance:** how valuable is the traffic? Volume and cost both count; a page receiving expensive paid visitors matters more.
- **Ease:** how hard is the test to build, technically and politically?

Goward framed PIE mainly as a way to decide *where* to test first: which pages or areas of the site deserve attention.

**PXL** was developed by Peep Laja at CXL in response to a weakness in scoring models like PIE. Asked to rate "potential" out of ten, two people give different numbers, and the same person gives different numbers on different days. PXL swaps the ratings for questions with factual answers. Is the change above the fold? Would a visitor notice it within a few seconds? Does it add or remove an element instead of adjusting one? Is it on a high-traffic page? Is it supported by user testing, by qualitative feedback, by analytics, by recordings or heatmaps? Each yes adds points, and ease of build is scored on a short scale. Ideas backed by research rise; hunches sink.

## The Upgrade

Two things are missing: a rule for which framework to use, and a check that the test can finish.

### Which one to use

| Your situation | Use | Why |
| --- | --- | --- |
| One person, deciding which pages to work on | PIE | Fast, and with a single scorer the ratings are at least consistent |
| Several people submitting ideas | PXL | Factual questions stop the ranking becoming a negotiation |
| Both | PIE to pick the page, then PXL to rank ideas on it | Each does the job it was designed for |

Switch to PXL the first time two people argue about whether an idea's potential is a six or an eight. That argument cannot be settled, and it is the sign that subjective scores have stopped working.

### The detectability column

Both frameworks give credit for traffic, but neither asks whether the page has enough of it for this particular idea's effect to show. An idea can score top marks for evidence and still sit on a page where a realistic lift would take half a year to measure. Add one column, answered yes or no:

> At this page's weekly volume, can a test detect the effect this change could plausibly produce within our maximum test length?

Answer it with the method from "Sample Size Before You Start: Power, Minimum Detectable Effect and How Long to Run". To keep it quick, calculate once per page: the smallest relative lift that page can detect inside your ceiling. That figure is the page's **detection floor**. Then judge each idea against it. A one-line reassurance near a button will rarely beat a 25 percent floor. A rebuilt first screen might.

### Rerouting ideas that fail

An idea marked "no" leaves the test queue and goes to one of three places:

1. **Implement without testing.** For fixes with strong evidence and little downside: a broken element, a confusing label, a missing answer visitors keep asking for. Record it as shipped untested.
2. **Bolder version.** Fold several small ideas that serve the same research finding into one larger variation that can clear the floor.
3. **Back to research.** For ideas with weak evidence and no way to measure them.

The test queue then contains only ideas with a "yes", ranked by score.

```text
Idea | Page | PXL score | Detection floor | Plausible effect clears it? | Route
```

## How to Apply It

1. **Collect every idea in one sheet**, one row each, with the page it applies to and the research finding behind it.
2. **Pick the framework** using the table above.
3. **Score every row** in one sitting. For PXL, answer each question from your research log, not from memory.
4. **Work out the detection floor** for each page that appears in the sheet.
5. **Fill in the detectability column** and route every "no".
6. **Sort the "yes" rows by score.** The top three are your queue.
7. **Re-score when new research arrives**, not when someone senior has a new favourite.

## Worked Example

*Hypothetical business; numbers are illustrative.* Lingua Loft runs live online Spanish courses. A marketer, a designer and the founder all contribute test ideas, so they use PXL. Their ceiling is four weeks. The course page gets 6,000 visitors a week with 5 percent enrolling in a free trial class; its detection floor works out at roughly a 16 percent relative lift. The pricing page gets 900 visitors a week at 8 percent; its floor is roughly 32 percent.

| Idea | Page | PXL score | Clears floor? | Route |
| --- | --- | --- | --- | --- |
| Replace hero with a level-check quiz (polls: "not sure which level") | Course | 14 | Yes | Test queue, first |
| Add teacher introduction videos (interviews mention wanting to see the teacher) | Course | 11 | Yes | Test queue, second |
| Reword trial button | Course | 5 | No | Fold into the quiz variation |
| Show per-class price beside monthly price (chat logs: repeated question) | Pricing | 12 | No | Implement without testing |
| Add a comparison table against apps | Pricing | 6 | No | Back to research |

The founder's favourite was the button wording. Under PXL it scores low because nothing in the research supports it and few visitors would notice it. Under the detectability check it could not be measured alone anyway. Nobody has to tell the founder it is a bad idea; the sheet shows it becomes part of a larger one.

The per-class price scores well but sits on a page that cannot detect anything short of a 32 percent lift. It answers a question buyers keep asking and carries little risk, so it ships, logged as "implemented, not tested".

## Common Mistakes

- **Scoring ease so generously that trivial tweaks top the list.** Easy and undetectable is not a test. Let the detectability column remove them.
- **Treating the score as precise.** A 12 and an 11 are a tie. Use the ranking to separate the top from the bottom.
- **Answering PXL evidence questions from memory.** Point to the log entry or answer no.
- **Logging untested changes as wins.** Record them as shipped without a test.
- **Scoring once and never again.** New poll answers or recordings change the evidence answers. Re-score each quarter.

## Action Step

Put your five most recent test ideas in a sheet with the six columns above. Score them with the framework that fits your team, estimate the detection floor for each page involved, and write a route beside every idea. Circle the one that goes first.

## Quiz

### Q1. A three-person team keeps disagreeing about whether ideas deserve a 6 or an 8 for potential. What should they change?
- [ ] Average everyone's scores to settle it
- [x] Move to PXL so that ranking depends on factual questions about evidence and visibility
- [ ] Let the most senior person set the potential score
- [ ] Drop the potential factor and rank on ease alone

**Why:** Disputes over subjective ratings cannot be resolved by argument. PXL replaces them with questions that have checkable answers.

### Q2. An idea scores highly for evidence, carries little risk, and sits on a page whose detection floor is a 35 percent lift. The change is a clearer delivery-time label. What is the best route?
- [ ] Put it first in the test queue because of its score
- [ ] Discard it, since it cannot be tested
- [ ] Test it for three months until the sample arrives
- [x] Implement it without testing and record it as shipped untested

**Why:** Strong evidence and low downside justify shipping, but a label change cannot plausibly clear a 35 percent floor, so a test would never conclude.

### Q3. You are a solo marketer with eight pages and no backlog of ideas yet. Which approach fits?
- [x] Score the pages with PIE to choose where to do research and test first
- [ ] Build a PXL sheet with all evidence columns before looking at any page
- [ ] Test the home page, since it has the most visitors
- [ ] Wait until you have enough ideas to justify a framework

**Why:** PIE was designed to choose where to work, and with one scorer its subjectivity matters less. PXL becomes useful once there are competing ideas to rank.
