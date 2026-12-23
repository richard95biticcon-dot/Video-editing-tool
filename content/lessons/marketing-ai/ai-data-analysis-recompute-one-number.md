---
id: "marketing-ai/ai-data-analysis-recompute-one-number"
title: "Analyze Campaign Data With AI — and Recompute One Number by Hand Before You Believe It"
track: "marketing-ai"
module: 3
order: 5
level: "intermediate"
summary: "Run an AI-assisted analysis of a campaign export and verify it with a five-step routine, including one figure you recompute yourself, before any finding reaches a report."
objectives:
  - "State the decision an analysis must serve before uploading any data"
  - "Verify an AI analysis by reading its steps, running an integrity list and recomputing one figure by hand"
  - "Label each finding exploratory or confirmed and present it accordingly"
builds_on:
  - "John Tukey — Exploratory Data Analysis: explore data openly to find patterns, and keep exploration separate from confirmation"
tags: ["data-analysis", "ai-analytics", "campaign-reporting", "verification", "exploratory-analysis"]
updated: "2026-12"
---

## The Core Idea

An AI model with a code tool can turn a spreadsheet export into charts and conclusions in a couple of minutes. The arithmetic is usually right. The trouble sits upstream, in what was counted, what was dropped and what a column was assumed to mean, and a confident chart hides all of it. A short verification routine is what separates a finding you can present from a guess with a graph attached.

## The Baseline

The statistician John Tukey argued, most fully in *Exploratory Data Analysis*, that analysts were too quick to test hypotheses and too slow to look at their data. He championed exploration: plot it, summarize it in several ways, and let the data suggest questions you did not think to ask. He compared this work to detective work, gathering clues.

He paired that with a discipline. **Exploratory** analysis finds patterns and generates ideas. **Confirmatory** analysis tests whether a pattern is real. They are different jobs, and he argued that analysts need both. The practical consequence, now standard in statistics: a pattern you discovered by searching a dataset has not been confirmed by that same dataset. Search enough cuts of any data and something will look striking by chance.

## The Upgrade

AI makes exploration nearly free, which serves the open looking Tukey championed. It also makes it easy to skip the discipline, for three reasons. You did not write the steps, so you do not know what the model assumed. The model can produce dozens of cuts in a minute, which multiplies chance patterns. And the output arrives polished, so it looks confirmed when it is not.

The workflow has five parts. The mnemonic is **D-S-R-L-I**: decision, steps, recompute, label, integrity.

**1. Decision first.** Before uploading, write one sentence: *We are deciding whether to ___, and the number that would change our mind is ___.* This stops a tour of interesting charts and tells you which figure deserves checking.

**2. Show the steps.** Use a tool that runs code on your file, since a model working from pasted rows may be estimating, not calculating. Ask for the code or the plain-language steps, and for the definition behind every metric.

**3. Recompute one figure.** Pick the number the decision rests on. Rebuild it yourself in a spreadsheet, from the raw export, using a filter and a sum. If your figure and the model's differ, nothing goes forward until you know why.

**4. Label every finding.**

| Label | Meaning | How to present it |
| --- | --- | --- |
| Exploratory | A pattern found while looking around | "Worth testing", never "proves" |
| Confirmed | You stated it beforehand and checked it on data not used to find it, or by a controlled test | As a result, with its limits |

**5. The integrity list.** Get four answers before any chart reaches a report:

```text
Before analyzing, report:
1. Row count in the file, and row count used after any filtering. Explain every dropped row.
2. Earliest and latest date in the data.
3. Number of exact duplicate rows, and what you did with them.
4. For each column you used: how many blanks, and whether blanks were treated as zero, excluded or filled.
Then list every assumption you made about what a column means.
```

Compare the row count and date range with what the source platform shows. A mismatch there outranks every finding downstream.

## How to Apply It

1. **Write the decision sentence** and the number that would change your mind.
2. **Export clean and note the facts:** date range requested, rows expected, what each column means. Remove customer personal data.
3. **Run the integrity prompt first** and reconcile it with the platform.
4. **Ask your decision question,** requesting the steps and metric definitions alongside the answer.
5. **Recompute the key figure by hand** from the raw file.
6. **Explore freely,** then label every additional pattern exploratory.
7. **Report in this order:** the decision, the checked figure, exploratory patterns as proposed tests, and the caveats from the integrity list.

## Worked Example

*Hypothetical business; numbers are illustrative.* Spokeline is an online bike-parts shop. Marketing manager Keiko must decide whether to move $3,000 a month from paid search to paid social. Her sentence: we move the budget if social's cost per first order is at least 20 percent lower over the last 90 days.

She uploads an orders export and an ad-spend export. The model reports social at $18 per first order against $31 for search, with a tidy bar chart. That is a 42 percent gap.

The integrity answers tell another story. The orders file holds 4,212 rows; the store dashboard shows 3,890 orders for the period. The model found 322 duplicate rows, created because orders with two discount codes were exported twice, and it had left them in. Blank source fields, 610 of them, were being counted as social because of how the model had read a column.

Keiko recomputes by hand: she removes duplicates, filters to first orders tagged social, and divides spend by that count. Her figure is $27. Search, with its own duplicates removed, comes to $33. An 18 percent gap does not meet the threshold, so the budget stays, and she fixes the export before the next review.

While exploring, the model had also noticed that customers whose first order included a maintenance guide reordered more often. Keiko labels that exploratory and proposes a test: include the guide for half of new customers for eight weeks.

## Common Mistakes

- **Starting with "what do you see in this data?"** You get a list of curiosities. Start with the decision.
- **Checking the model's arithmetic instead of its inputs.** The sum is usually fine. Check which rows went into it.
- **Presenting a searched-for pattern as a result.** If you found it by slicing, it is a hypothesis. Test it on new data.
- **Accepting a metric name without its definition.** Conversion rate and cost per acquisition can each be computed several ways. Make the model state numerator and denominator.
- **Reading cause into a correlation.** Customers who do X and buy more may differ in other ways. Only a controlled test separates the two.

## Action Step

Open the last AI-assisted or dashboard number you put in a report. Export the raw rows behind it and rebuild that single figure in a spreadsheet with a filter and a formula. Write down both numbers and, if they differ, the reason. Keep the note; it becomes the first entry in your list of export quirks.

## Quiz

### Q1. An AI analysis shows your webinar leads convert at twice the rate of other leads. Your row count is 300 lower than the CRM shows for the same period. What comes first?
- [ ] Present the finding with a note that totals are approximate
- [ ] Ask the model to rerun the analysis and see if the answer repeats
- [ ] Recompute the conversion rate by hand from the file you uploaded
- [x] Find out why 300 rows are missing before relying on any figure

**Why:** A row-count mismatch means the analysis ran on different data than you think. Rerunning or recomputing on the same incomplete file would repeat the error.

### Q2. After asking a model for twenty different breakdowns, one shows that customers who signed up on Tuesdays spend noticeably more. How should it appear in your report?
- [x] As an exploratory pattern to test on new data, not as a result
- [ ] As a confirmed finding, since it came from real data
- [ ] As a recommendation to move sends to Tuesday
- [ ] It should be deleted, because exploratory patterns have no value

**Why:** Searching many cuts makes chance patterns likely, and a pattern cannot be confirmed by the data that suggested it. It is still a useful lead for a test.

### Q3. You have time to recompute only one figure by hand. Which one?
- [ ] The largest number in the analysis
- [x] The number named in your decision sentence
- [ ] The one that looks most surprising
- [ ] Any figure, chosen at random

**Why:** The decision rests on that figure, so an error there costs the most. Stating it before the analysis is what tells you where to spend your checking effort.
