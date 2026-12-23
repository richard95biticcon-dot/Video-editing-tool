---
id: "product-marketing/rogers-five-factors-adoption-diagnostic"
title: "Rogers' Five Factors: Diagnose Why a Good Feature Is Not Being Adopted"
track: "product-marketing"
module: 7
order: 1
level: "intermediate"
summary: "Score an ignored feature on five adoption attributes from the user's side, find the weakest one, and pick the fix that matches it before you spend on promotion."
objectives:
  - "Score a feature from 1 to 5 on each of Rogers' five attributes using tickets and interviews as evidence"
  - "Choose an intervention from a menu matched to the lowest-scoring attribute"
  - "Tell a marketing problem from a product problem before committing promotion budget"
builds_on:
  - "Everett Rogers — Diffusion of Innovations: the five perceived attributes of an innovation"
tags: ["feature-adoption", "diffusion-of-innovations", "diagnostics", "product-marketing"]
updated: "2026-12"
---

## The Core Idea

A feature that nobody uses is rarely suffering from one vague problem called "low awareness". It is failing on a specific, nameable attribute as the user perceives it. Score the attributes, find the lowest, and you know whether the next move is a message, an onboarding change or a product change. Promotion fixes only some of them.

## The Baseline

In *Diffusion of Innovations*, Everett Rogers describes five attributes of a new thing that shape how quickly people take it up. The important word is *perceived*: what counts is the adopter's view, not the maker's.

- **Relative advantage** — how much better it seems than what it replaces.
- **Compatibility** — how well it fits existing values, habits and needs.
- **Complexity** — how hard it seems to understand and use. This one works in reverse: more complexity, slower adoption.
- **Trialability** — whether it can be tried on a small scale before committing.
- **Observability** — whether the results are visible to the adopter and to others.

Rogers was describing how innovations spread through a population. The same five lenses apply neatly to a single feature inside a product.

## The Upgrade

Rogers gives you a vocabulary. To make a decision you need a score, a rule and a list of moves.

### The scoring sheet

Score each attribute 1 to 5 **as the user sees it**. Complexity is flipped to *simplicity* so a higher score is always better. A score counts only if you can write the evidence beside it: a ticket theme, an interview remark, a usage pattern. No evidence, no score — go and get some.

| Attribute | Question to answer | 1 looks like | 5 looks like |
| --- | --- | --- | --- |
| Relative advantage | Is it clearly better than what they do now? | "My way is fine" | They describe the old way as painful |
| Compatibility | Does it fit their current tools, roles and routine? | Needs a new process or permission | Slots into a step they already do |
| Simplicity | Can they get it working alone on the first attempt? | Setup abandoned midway | Working in one sitting, no help |
| Trialability | Can they try it without risk to real work? | All-or-nothing switch | Safe test on a small slice |
| Observability | Does anyone see the result? | Benefit is invisible | Output is shared or reported |

### The rule

**Fix the lowest score first.** A feature scoring 5, 5, 5, 1, 4 is not "mostly good"; the 1 is where users stop. If two attributes tie, fix the one users meet earlier in their path to first use.

### The intervention menu

| Lowest attribute | Interventions |
| --- | --- |
| Relative advantage | Side-by-side comparison with the current workaround; narrow the audience to those who feel the pain; if no segment sees an advantage, it is a product problem |
| Compatibility | Integration or import from the tool they already use; role-specific setup; place the entry point inside an existing workflow |
| Simplicity | Sensible defaults; a template; cut setup steps; a short guided first run |
| Trialability | Sample data; a sandbox; a preview mode; a reversible "try on one account" option |
| Observability | A shareable output; a weekly summary showing what the feature did; a visible before-and-after count |

### Marketing problem or product problem?

Ask one question about the lowest score: **could a user who fully understood the feature still score it low?** If yes, the gap is in the product or its packaging, and promotion will only bring more people to the same wall. If no, the gap is in perception, and messaging, placement and proof can close it. Relative advantage and observability often yield to marketing; compatibility and simplicity usually need product work; trialability tends to need both.

## How to Apply It

1. **Pick one feature and one user segment.** Scores differ by segment, so do not blend them.
2. **Gather evidence for an hour.** Read the last 30 support tickets that mention the feature, and talk to five users: three who tried and stopped, two who never tried.
3. **Fill the sheet.** One score and one line of evidence per attribute. Have a colleague from support or success score it separately, then compare.
4. **Circle the lowest score** and apply the understood-user question to label it marketing, product or both.
5. **Choose one intervention** from the matching row and set a date to rescore after it ships.
6. **Hold promotion** until the lowest score is at least a 3. Then announce.

## Worked Example

*Hypothetical business; numbers are illustrative.* Kennelbook sells practice software to independent veterinary clinics. Six months ago it shipped automated refill reminders: the system texts owners when a pet's long-term medication is about to run out. Of 400 clinics, 36 have switched it on. The team's plan is a second email campaign.

The product marketer scores it first, for the practice-manager segment.

| Attribute | Score | Evidence |
| --- | --- | --- |
| Relative advantage | 4 | Managers describe phoning owners for refills as a chore they fall behind on |
| Compatibility | 3 | Works with existing prescription records; some clinics want reception, not vets, to control it |
| Simplicity | 3 | Setup takes about 20 minutes; two tickets about message wording |
| Trialability | 1 | It turns on for every eligible patient at once; four managers said they feared texting the wrong owners |
| Observability | 2 | No report shows how many refills came from a reminder |

Trialability is the wall. Could a manager who fully understood the feature still score it 1? Yes — the only way to try it is to go live with every client. That is a product problem, so another email would change little.

The fix: a pilot mode that runs reminders for ten chosen patients and shows a preview of each text before it is sent. Observability comes second: a monthly line in the clinic's summary showing refills that followed a reminder. Only after the pilot mode ships does the campaign go out, leading with "try it on ten patients first".

## Common Mistakes

- **Scoring from the builder's chair.** The team knows the feature is simple. Score what users reported, and write the evidence down.
- **Averaging the five scores.** An average of 3.4 hides the 1 that stops everyone. Act on the minimum.
- **Promoting a low-compatibility feature harder.** More reach sends more users into the same friction. Fix the fit, then announce.
- **Blending segments.** Admins and end users can score the same feature very differently. One sheet per segment.
- **Treating the score as permanent.** Rescore after each intervention; the lowest attribute moves.

## Action Step

Choose your least-adopted feature from the last year. Draw the five-row sheet, score each attribute from the point of view of one segment, and write one piece of real evidence beside every score. Leave blank any row where you have none. Circle the lowest evidenced score and write the single intervention you would propose, labelled marketing, product or both.

## Quiz

### Q1. A reporting feature scores 4 on relative advantage, 4 on compatibility, 2 on simplicity, 4 on trialability and 3 on observability. What should happen first?
- [ ] Run a launch campaign, since most scores are strong
- [x] Reduce setup effort with defaults or a template, then rescore
- [ ] Add a shareable export to raise observability
- [ ] Average the scores and compare with other features

**Why:** The lowest score is the bottleneck. Simplicity at 2 means users stall during setup, so making first use easier comes before promotion or any other attribute.

### Q2. Users who clearly understand a new bulk-edit tool still say it cannot be used because their compliance team must approve each change individually. What kind of problem is this?
- [ ] An awareness problem that a better announcement will solve
- [ ] An observability problem that needs a usage report
- [x] A compatibility problem that needs product or workflow change, not more promotion
- [ ] A relative advantage problem that needs a comparison page

**Why:** Fully informed users still cannot fit the feature into how they work, so the gap is real rather than perceived. That is a compatibility issue requiring a product or packaging fix.

### Q3. You have strong interview evidence for four attributes but nothing at all on observability. How should you handle that row?
- [ ] Give it a 3 as a neutral placeholder
- [ ] Give it the same score as the nearest attribute
- [ ] Drop observability from the sheet for this feature
- [x] Leave it unscored and collect evidence before deciding

**Why:** A score without evidence is a guess from the builder's point of view, which is exactly what the sheet exists to prevent. Gather the evidence, then score.
