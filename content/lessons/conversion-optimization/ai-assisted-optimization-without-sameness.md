---
id: "conversion-optimization/ai-assisted-optimization-without-sameness"
title: "Use AI to Widen Your Test Ideas Without Averaging Your Page"
track: "conversion-optimization"
module: 8
order: 5
level: "advanced"
summary: "Split optimization work between AI and human judgment: let AI code research and draft divergent variations, then verify the coding, choose the hypothesis and run a sameness check."
objectives:
  - "Assign each step of the research-to-variation workflow to AI or to a person"
  - "Verify AI coding of research answers against a hand-coded sample before relying on the counts"
  - "Review AI-drafted variations for true claims, specific detail and sameness before testing"
builds_on:
  - "Ron Kohavi, Diane Tang and Ya Xu — Trustworthy Online Controlled Experiments: most ideas fail to improve the metric they target"
  - "Peep Laja (CXL) — conversion research before ideas"
tags: ["ai-tools", "conversion-research", "test-ideas", "copy-variations", "ab-testing"]
updated: "2026-12"
---

## The Core Idea

AI tools make two slow parts of optimization fast: sorting hundreds of customer comments into themes, and producing many versions of a page. They do not know which finding matters, whether a claim is true, or what your competitors' pages already say. Without a division of labor they give you more versions of the same average page; with one, a wider range of ideas grounded in your own research.

## The Baseline

Kohavi, Tang and Xu report a humbling lesson from large experimentation programs: most ideas do not improve the metric they were meant to improve. If most ideas fail, then the supply of good, varied ideas is the real constraint on a testing program.

Peep Laja's contribution, through CXL, is where good ideas come from: research. Find out what stops visitors through analytics, recordings, polls and user tests, and only then decide what to change.

The two fit together: research raises the quality of ideas, and a more varied set raises the odds that one works.

## The Upgrade

AI changes the cost of two steps and leaves the others alone. The upgrade is a fixed split of who does what, with a check at each handover.

### The division of labor

| Step | AI does | A person does |
| --- | --- | --- |
| Coding research | Sorts poll answers and session notes into themes and counts them | Hand-codes a sample and compares before trusting the counts |
| Choosing the hypothesis | Nothing | Picks the finding to act on, using traffic, evidence strength and business context |
| Drafting variations | Writes several deliberately different versions, each tied to one finding | Reviews every draft for truth, specificity and voice |
| Final call | Nothing | Decides what runs |

### Check 1: The coding sample

Before using AI-produced theme counts, pull a random sample of the answers, about 40 is practical, and code them yourself without looking at the AI's labels. Compare. If you agree on fewer than about four in five, do not use the counts. Read the disagreements, rewrite the theme definitions, and run the coding again. That threshold is a working rule, not a statistical standard.

Remove names, emails, order numbers and other personal details before pasting customer answers into any tool, and follow your own privacy policy on what may be shared.

### Check 2: The divergence brief

Asking for "five headline options" returns five rewordings of one idea. Ask for different angles, each anchored to evidence:

```
Here are four findings from our visitor research: [findings with counts].
Here are facts you may use: [verified facts only].
Write one first-screen variation for EACH finding. Each variation must:
- address only its finding
- take a different approach from the others (e.g. demonstration, comparison, guarantee, process)
- use no number, testimonial or claim that is not in the facts list
State which finding each variation answers.
```

### Check 3: The three-part draft review

Every draft gets three passes before it becomes a test candidate.

1. **Truth pass.** Underline every number, claim, customer quote and guarantee. Each must trace to the facts list. AI tools will supply plausible figures and testimonials that do not exist; delete them all.
2. **Trace pass.** Each sentence should trace to a research finding or a verified fact. Sentences that trace to neither are filler; cut them.
3. **Sameness pass.** Put the draft's first screen next to two competitors' pages. Count the sentences that could move to a competitor's page unchanged. If that is more than half, the draft is average, and the remedy is a detail only you can state: a named person, a real figure, a specific process, a local fact.

## How to Apply It

1. **Gather the raw research** for one page: poll answers, survey responses, session notes. Strip personal details.
2. **Have the AI tool propose themes and code every answer.** Ask for counts and three example answers per theme.
3. **Run the coding sample check.** Fix definitions and re-code until agreement is acceptable.
4. **Choose one hypothesis yourself** and write down why that finding beats the others.
5. **Build the facts list**: every claim you can prove, with its source.
6. **Use the divergence brief** to get variations, then run the three review passes on each.
7. **Send the survivors to your normal test process**, recording in the test notes which parts were AI-drafted.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Heating installs heat pumps in a cold-winter region. Its quote-request page gets steady traffic and few requests. An exit poll asking what held visitors back has collected 240 answers.

**Coding.** The AI tool sorts them: unsure of total cost 78, doubt it works in deep cold 61, disruption during installation 44, confusion about grants 37, other 20. The marketer hand-codes 40 answers and agrees on 33, about 83 percent. Five of the seven disagreements are comments about outdoor unit noise that the tool filed under "other". She adds a noise theme and re-codes; it holds 14 answers.

**Hypothesis.** Cost is the largest theme, but the page already has a cost calculator and recordings show people using it. The cold-weather doubt is unanswered anywhere on the page. She chooses it, and writes that reasoning down.

**Facts list.** Installations completed in the region: 412. Lowest outdoor temperature at which Northgate's standard unit is rated by its manufacturer, from the specification sheet. Three customers who agreed to be named, with their towns.

**Drafts.** The divergence brief returns four variations. In the truth pass she strikes an efficiency percentage and a "trusted by thousands" line that appear in no source. In the sameness pass, one draft reads "Stay warm all winter with efficient, reliable heating", which every competitor could use. It is rewritten around the checkable detail: the rated temperature, and a named customer in the coldest town Northgate serves, with last January's indoor reading from their own thermostat log.

Two variations go forward: one built on the specification and customer evidence, one built on a "what happens on the coldest night" explanation of the backup heating.

## Common Mistakes

- **Trusting theme counts unchecked.** A tidy table hides miscoding. Hand-code a sample every time.
- **Letting the tool pick the hypothesis.** It sees the answers, not your traffic, margins or what the page already covers. Decide yourself.
- **Keeping an invented number because it sounds right.** If it is not on the facts list, it comes out.

## Action Step

Take the last batch of poll or survey answers you collected, at least 30. Remove personal details, have an AI tool code them into themes, then hand-code 20 yourself and count how many labels match. Write the agreement figure and one definition you would change at the top of the file.

## Quiz

### Q1. An AI tool has coded 300 poll answers into five themes with neat counts. You are short on time. What is the minimum you should do before using the counts to choose a hypothesis?
- [ ] Ask the tool whether it is confident in its coding
- [x] Hand-code a random sample and compare it with the tool's labels
- [ ] Use only the largest theme, since errors will not change the ranking
- [ ] Run the coding a second time and average the two sets of counts

**Why:** Only an independent human check on a sample shows whether the themes and labels reflect what visitors actually said. The tool's own confidence and repeated runs do not verify accuracy.

### Q2. An AI-drafted variation includes the line "Rated 4.9 by over 3,000 happy customers". Your facts list contains no rating or customer count. What do you do?
- [ ] Keep it, because social proof usually helps conversion
- [ ] Soften it to "highly rated by thousands"
- [ ] Test it and remove it only if it loses
- [x] Delete it, and add proof only from the verified facts list

**Why:** A figure that does not trace to a verified source is a fabricated claim, and softening it is still fabrication. Proof on the page must describe something real.

### Q3. You compare a draft's first screen with two competitors and find that nearly every sentence could appear on their pages unchanged. What is the best fix?
- [ ] Ask the AI tool to make the wording more energetic
- [ ] Add more benefits to the list
- [x] Replace general statements with details only your business can truthfully state
- [ ] Shorten the copy so there is less to compare

**Why:** Sameness is a lack of specific, checkable detail, not a lack of energy or length. A named person, a real figure or a particular process is what a competitor cannot paste onto their own page.
