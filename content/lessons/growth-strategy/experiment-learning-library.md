---
id: "growth-strategy/experiment-learning-library"
title: "Build a Learning Library So You Never Pay for the Same Lesson Twice"
track: "growth-strategy"
module: 7
order: 5
level: "advanced"
summary: "Set up a searchable record of every experiment, run a quarterly review that turns results into principles, and measure how often past learning shapes new ideas."
objectives:
  - "Record each experiment in a standard entry that separates the result from how much you trust it"
  - "Run a quarterly meta-review that turns clusters of results into principles about your customers"
  - "Track reuse rate and prepare the library as context for AI tools"
builds_on:
  - "Sean Ellis and Morgan Brown — Hacking Growth: the knowledge base of experiments"
tags: ["learning-library", "knowledge-base", "meta-review", "experimentation", "ai-context"]
updated: "2026-12"
---

## The Core Idea

An experiment is paid for once and can pay back many times, but only if its lesson is still findable a year later. Most teams keep the win and lose the reasoning. A learning library stores what was tried, what happened and how far the result can be trusted, and a regular review converts those entries into principles that make the next idea better before it is tested.

## The Baseline

Sean Ellis and Morgan Brown recommend in *Hacking Growth* that a growth team keep a **knowledge base**: a record of every experiment run and its outcome, open to everyone involved. They also describe a written summary for each finished test: what was run, what happened, anything that may have skewed the result, and the conclusion drawn. The practical case is easy to see. A knowledge base stops a team from repeating tests it has forgotten, lets a new joiner catch up quickly, and preserves losing tests, which can teach as much as winners because they rule out things the team believed.

The advice covers what to record. It says much less about how to get from a pile of entries to something you can act on, or how to tell whether anyone is using it. Without those, a knowledge base easily becomes a folder of slides nobody opens.

## The Upgrade

### 1. An entry template that stores trust, not just outcome

```text
ID / date:        [2026-031, ran 3-24 March]
Funnel stage:     [acquisition | activation | revenue | retention | referral]
Audience:         [segment tested]
Tags:             [3-5, from a fixed list: e.g. pricing, proof, urgency]

Hypothesis:       Because we saw [evidence], we believed [change]
                  would [effect] for [audience].
What we did:      [one or two sentences + link to assets]
Result:           [metric, before vs after or A vs B, sample size]
Result confidence: HIGH / MEDIUM / LOW
                  [why: sample, duration, anything that muddied it]
Implication:      [what we now believe, stated as a claim about customers]
Next:             [scaled | killed | rerun planned | follow-up idea ID]
```

Two fields do the heavy lifting. **Result confidence** is separate from the result. A big lift from forty conversions during a holiday week is a LOW; record it that way so nobody later builds a strategy on it. **Implication** must be a statement about customers ("first-time buyers respond to seeing installation photos from their own town"), not about the asset ("version B won").

Use a fixed tag list. Free-text tagging produces twelve spellings of the same idea and makes search useless.

### 2. The quarterly meta-review

Once a quarter, spend ninety minutes on the entries as a set.

1. Group the quarter's entries by tag and by funnel stage.
2. For each group of three or more, ask: what do these agree on?
3. Write each agreement as a principle and grade it.

| Grade | Evidence required | How to use it |
| --- | --- | --- |
| **Rule** | Three or more entries agree, at least two with HIGH confidence, none contradicting | Apply by default; stop re-testing |
| **Lean** | Two entries agree, or three with mixed confidence | Use to prioritise; keep testing |
| **Open** | Entries conflict | Design a test to settle it |

Also list principles that a new result has contradicted. A rule from two years ago can expire as the audience or channel changes, so every principle carries the date it was last confirmed.

### 3. Measure reuse

```text
Reuse rate = new ideas citing a library entry or principle
             / new ideas added to the backlog (per quarter)
```

Add a "based on" field to your backlog so citing takes five seconds. A low reuse rate means the library is an archive. The usual causes are entries that are hard to search, implications written about assets, or a backlog fed by brainstorming alone.

### 4. Make it readable by AI tools

Structured, consistent entries are exactly what an AI assistant needs to give advice specific to your business instead of generic best practice. Keep the library as plain text or a simple table, export the principles and the last two quarters of entries, and supply them as context when asking for new test ideas or a critique of a draft. Two cautions: remove customer names and personal data before sharing anything with an outside tool, and ask the assistant to cite the entry ID behind each suggestion so you can check it has not invented a finding.

## How to Apply It

1. **Choose one home**: a spreadsheet or database table everyone can search. One row per experiment.
2. **Fix the tag list** at fifteen tags or fewer and write it at the top.
3. **Backfill your last ten experiments** from memory and old reports, marking confidence honestly.
4. **Make the entry part of closing a test.** A test is not finished until its row is complete.
5. **Add a "based on" field** to the idea backlog.
6. **Book the first meta-review** and produce a one-page list of rules, leans and open questions.
7. **Report reuse rate** each quarter alongside your other growth numbers.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Solar installs residential solar panels and generates leads through paid social, local search and a referral scheme. Marketing is run by Chidi with an outside ad agency. When the agency's account manager changes, the new one proposes a "limited-time rebate" campaign. Chidi has a feeling they tried it before, but cannot find the report.

He builds the library and backfills fourteen experiments. Three carry the urgency tag: a rebate-deadline ad, a countdown landing page and an end-of-quarter email. All three raised enquiries and lowered the share that became site surveys. Two are HIGH confidence.

The first meta-review yields:

- **Rule:** deadline-led messages raise enquiry volume and lower survey booking rate for homeowners. Lead with savings evidence instead.
- **Lean:** photos of installations in the prospect's own suburb improve form completion (two entries, one MEDIUM).
- **Open:** whether a finance calculator helps or adds friction (two entries disagree).

The rebate idea is declined in one email, with three entry IDs attached. The open question becomes next quarter's first measured test.

In the following quarter, 9 of 20 new backlog ideas cite an entry: a reuse rate of 45 percent, up from none.

## Common Mistakes

- **Logging only winners.** Losing tests stop you paying twice. Record every test, including abandoned ones and why.
- **Writing the result without the confidence.** A weak result stored as fact is worse than no record. Always grade it.
- **Promoting one test to a rule.** A single result is an entry. Rules need agreement across several.
- **Pasting raw customer data into AI tools.** Export the structured entries with personal details removed.

## Action Step

Create a sheet with the template fields as column headers. Fill in one row for the most recent experiment you ran, paying particular attention to result confidence and writing the implication as a claim about customers, not about the asset.

## Quiz

### Q1. A test of a new guarantee badge showed a large lift, but it ran for five days with a small sample during a seasonal sale. How should it be recorded?
- [ ] As a rule, since the lift was large
- [x] As a win with LOW result confidence and a planned rerun
- [ ] Not recorded until it has been rerun
- [ ] As a loss, because the conditions were unusual

**Why:** The outcome and the trust you place in it are separate fields. Recording both keeps the finding without letting anyone treat it as settled.

### Q2. Which implication is written the way the library needs?
- [ ] The blue banner outperformed the green one
- [ ] Email B had a higher click rate than email A
- [ ] The test was a success and has been scaled
- [x] Trial users who see a named onboarding contact are more likely to finish setup

**Why:** A useful implication is a claim about how customers behave that can inform future ideas. The others describe assets or status and cannot be reused.

### Q3. Your library has sixty well-written entries, but the reuse rate has been under ten percent for two quarters. What is the most useful next move?
- [ ] Add more detail to each entry
- [ ] Run more experiments so there is more to cite
- [x] Add a "based on" field to the backlog and bring the principles list into idea selection
- [ ] Archive the library and start again with a new tool

**Why:** The content exists but is not connected to where ideas are created and chosen. Building the citation into the backlog and the selection step closes that gap.
