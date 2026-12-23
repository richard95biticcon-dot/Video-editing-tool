---
id: "marketing-ai/supply-evidence-check-every-claim"
title: "Stop AI From Inventing Facts: Supply the Evidence, Then Check Every Claim"
track: "marketing-ai"
module: 1
order: 3
level: "beginner"
summary: "Feed the model your facts instead of asking it for them, log every checkable statement in a claim ledger, and delete anything you cannot verify."
objectives:
  - "Write a prompt that restricts a model to a fact sheet you supply and makes it flag gaps"
  - "Build a claim ledger that tags every number, name, quote and date as supplied, verified or cut"
  - "Apply the deletion rule to unverifiable statistics and quotations instead of softening them"
builds_on:
  - "Ethan Mollick — Co-Intelligence: be the human in the loop, because fluent AI text can be wrong and a person stays responsible for it"
tags: ["fact-checking", "hallucinations", "claim-ledger", "ai-drafting", "accuracy"]
updated: "2026-12"
---

## The Core Idea

A language model will hand you a statistic that does not exist in the same calm tone it uses for one that does. You cannot fix that by asking it to be careful. You fix it by changing where the facts come from and by refusing to publish any claim you have not traced.

## The Baseline

One of Ethan Mollick's working rules in *Co-Intelligence* is to be the human in the loop. His reasoning: these systems generate plausible text, and plausible is not the same as true. They can produce invented sources, wrong figures and confident errors without any signal that something is off, a behaviour usually called hallucination. The output reads well, which makes the errors harder to notice, not easier. So a person has to stay involved, check the work and remain accountable for what goes out under their name.

That is the right stance. The gap is practical. "Stay in the loop" does not tell a marketer on deadline what to check, in what order, or what to do with a claim that cannot be confirmed.

## The Upgrade

Three rules turn the stance into a routine.

### Rule 1 — The sourcing rule: supply facts, do not request them

Use the model as a writer, not as a witness. Anything checkable in the draft should come from material you gave it: your numbers, your customer quotes with permission, your product details, a source document you have read.

```text
Write [asset] using ONLY the facts in the fact sheet below.
Do not add any statistic, date, name, quotation or study that is not in the sheet.
Where a fact would strengthen the piece but is missing, write [NEEDS FACT: what is missing]
instead of filling the gap.

FACT SHEET
1. ...
2. ...
```

The placeholder instruction matters. It gives the model something acceptable to do when it has no fact, and it gives you a list of gaps.

### Rule 2 — The claim ledger

After drafting, extract every checkable statement into a table. A checkable statement is anything a sceptical reader could ask you to prove: numbers, names, quotations, dates, rankings, comparisons and "studies show" phrases.

| # | Claim as written | Type | Status | Source or reason |
| --- | --- | --- | --- | --- |
| 1 | ... | number | Supplied | Fact sheet line 3 |
| 2 | ... | quote | Verified | Checked against the original email |
| 3 | ... | statistic | Cut | No primary source found |

Only three statuses exist:

- **Supplied** — it came from your fact sheet and matches it exactly.
- **Verified** — you opened the original source yourself and it says this.
- **Cut** — everything else.

A model's assurance that a fact is correct is not verification. Neither is a second model agreeing. You may ask a model to list the claims for you, but you assign the status.

### Rule 3 — The hard line: delete, do not soften

When a statistic or quotation cannot be verified, the tempting move is to blur it: "studies suggest", "many experts say", "up to 40 percent". That keeps the persuasive effect of the claim while removing the part that could be checked. It is the same unsupported claim with the evidence filed off, and in advertising an unsubstantiated claim can also be a regulatory problem. Rules differ by country; this is education, not legal advice.

So the rule has no middle option. An unverifiable number or quote is removed. If the paragraph collapses without it, the paragraph was standing on nothing, and you rewrite it around something you can prove.

**The measure:** every row of the ledger reads Supplied or Verified before publishing. Zero untraced claims, not few.

## How to Apply It

1. **Assemble a fact sheet** before you open the AI tool: numbered lines, each a single fact, each with where it came from.
2. **Draft with the sourcing prompt.** Paste the fact sheet in with the restriction and the placeholder instruction.
3. **Resolve the placeholders.** For each gap, find a real fact and add it to the sheet, or decide the piece does without it.
4. **Extract the claims.** Go through the draft line by line, or ask the model to list every number, name, quote, date and comparison. Then skim the draft once more yourself for any it missed.
5. **Assign a status to each row.** Match supplied claims against the sheet character by character for figures and quotes.
6. **Apply the hard line** to every row marked Cut, and repair the surrounding sentences.
7. **File the ledger with the asset** so the next person can see what each claim rests on.

## Worked Example

*Hypothetical business; numbers are illustrative.* Pantrywise makes inventory software for independent restaurants. Marek, its content lead, needs a customer story about a bistro called Olive and Ember.

His fact sheet has six lines from the customer interview and the account data, including: food waste by weight fell from 11 percent to 7 percent of purchases over four months; the owner approved one quotation about stock counts taking twenty minutes instead of two hours; the bistro has 48 seats.

The draft comes back with two placeholders and nine checkable claims. Marek's ledger:

- **Six Supplied.** One needed a correction: the draft said waste fell "by 4 percent". The sheet shows a fall of four percentage points, from 11 to 7, which is a different statement. He restores the original figures.
- **One Verified.** The draft named the bistro's neighbourhood, which was not on the sheet. Marek confirms it on the restaurant's own website and adds it to the sheet.
- **Two Cut.** A sentence saying restaurants typically throw away a stated share of the food they buy, with no source, and a second quotation attributed to the owner that she never said. The model had written a line that sounded like her.

He deletes both. The opening paragraph relied on the industry statistic, so he rebuilds it around the bistro's own before-and-after figure. He does not rewrite it as "restaurants waste a great deal of food", because that would be the cut claim in softer clothes.

## Common Mistakes

- **Asking the model whether its facts are true.** It will often say yes. Open the source instead.
- **Accepting a citation because it looks like one.** Titles, authors and web addresses can be invented. A source counts only when you have opened it and found the claim in it.
- **Checking the big number and skipping the small ones.** Dates, job titles and product names go wrong just as easily.
- **Letting the model polish quotations.** A quote is the person's exact words or it is a paraphrase without quotation marks.
- **Verifying against a summary.** Check against the original document, not another AI-written account of it.

## Action Step

Take one AI-assisted draft you have not yet published. List every number, name, quote and date in a five-column ledger, mark each Supplied, Verified or Cut, and delete the Cut rows from the draft. Save the ledger beside the file.

## Quiz

### Q1. Your draft includes an impressive industry statistic you cannot trace to any source, and the paragraph depends on it. What does the hard line require?
- [ ] Rewrite it as "research suggests" so no exact figure is stated
- [ ] Keep it, but add "approximately" in front of the number
- [x] Delete it and rebuild the paragraph around a claim you can prove
- [ ] Ask the model to confirm the figure and keep it if it does

**Why:** An untraceable statistic is cut; blurring the wording keeps the persuasive effect without the evidence, and a model's confirmation is not a source.

### Q2. Which prompt instruction does the most to reduce invented facts in a first draft?
- [ ] Tell the model to be accurate and double-check its work
- [x] Restrict it to a supplied fact sheet and have it mark missing facts with a placeholder
- [ ] Ask it to include a citation after every claim
- [ ] Ask for a shorter draft so there are fewer claims

**Why:** Supplying the facts changes where they come from, and the placeholder gives the model a legitimate alternative to filling gaps; requested citations can themselves be invented.

### Q3. A draft turns your supplied figures, a fall from 20 percent to 15 percent, into "a 5 percent reduction". How should the ledger treat this claim?
- [ ] Supplied, because the numbers came from your fact sheet
- [ ] Verified, because the arithmetic is roughly right
- [ ] Cut, because any claim involving percentages is too risky
- [x] Not yet Supplied: it no longer matches the sheet, so correct it to the original figures first

**Why:** A supplied claim must match the fact sheet exactly; a five-point drop from 20 to 15 is not a 5 percent reduction, so the restated version is a new, wrong claim until fixed.
