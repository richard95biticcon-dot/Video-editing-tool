---
id: "content-marketing/cope-modular-source-file"
title: "Create Once, Publish Everywhere: Build a Modular Source File for Each Big Idea"
track: "content-marketing"
module: 6
order: 2
level: "intermediate"
summary: "Store each big idea as seven kinds of labelled, verified blocks so new formats are assembled in minutes and a corrected fact is fixed everywhere."
objectives:
  - "Break a substantial piece into labelled blocks with a source and a verification date"
  - "Assemble new formats from block recipes instead of rewriting from memory"
  - "Use the source file to correct facts everywhere and to keep AI-assisted reformatting accurate"
builds_on:
  - "Daniel Jacobson and NPR — COPE (Create Once, Publish Everywhere): separating content from its presentation"
tags: ["repurposing", "cope", "modular-content", "source-file", "ai-assisted-content"]
updated: "2026-12"
---

## The Core Idea

Most teams store finished pieces: the article, the deck, the email. What they need to store is the material those pieces are made of. When the claims, proofs, stories and numbers behind a big idea live in one labelled file, a new format becomes an assembly job, and every version says the same true thing.

## The Baseline

COPE stands for Create Once, Publish Everywhere. Daniel Jacobson described it while leading the engineering work behind NPR's content systems. The problem was practical: the same story had to appear on a website, in mobile apps, on member station sites and in partner products, and nobody could afford to produce it separately for each.

NPR's answer was to separate content from presentation. A story was not saved as a finished web page. It was saved as distinct, named parts — a title, a short summary, the body text, audio, images — with no layout attached. Each destination then requested the parts it needed and displayed them its own way. Two principles carried the approach: content is **modular** (stored in pieces), and content is **portable** (free of formatting that ties it to one screen).

## The Upgrade

COPE was an engineering solution built with developers and an API. A marketing team of two has neither, and it has a different problem as well. NPR needed one story displayed in many places. You need one idea *re-expressed* in many formats: an article, a sales one-pager, a talk, six posts. The parts worth storing are therefore the parts of an argument, not the parts of a page.

The adaptation is a **source file**: one document per big idea, built from seven block types.

| Block | What it holds |
| --- | --- |
| CLAIM | The point, in one or two sentences |
| PROOF | Evidence for a claim: a result, a comparison, a demonstration |
| STORY | A specific case, told in under 120 words |
| NUMBER | One figure with its unit, date and source |
| QUOTE | Exact words from a real, named person who has approved their use |
| OBJECTION | A doubt a buyer raises, with your honest answer |
| NEXT STEP | What the reader can do, and where |

Every block has an ID and four fields:

```
ID:        N-02
TEXT:      The block itself, written plainly, with no formatting.
SOURCE:    Where this came from and who can confirm it.
VERIFIED:  2026-11 (by whom)
USED IN:   Article, sales one-pager, webinar slide 6
```

Three rules make the file worth maintaining.

**One fact, one home.** A number is typed once, in its NUMBER block. Every format copies it from there. Nobody retypes a figure from memory.

**Recipes, not rewrites.** Each format is a known combination of blocks. Write your own recipes once:

- Short post: one NUMBER or one CLAIM, plus NEXT STEP
- Email: CLAIM, STORY, NEXT STEP
- Sales one-pager: CLAIM, two PROOF blocks, the top OBJECTION, NEXT STEP
- Talk: CLAIM, STORY, PROOF, OBJECTION, CLAIM again

**Blocks in, nothing else in.** When you ask an AI tool to reformat, paste the chosen blocks and tell it to use only those facts. A tool given a vague request fills gaps with plausible details. A tool given verified blocks has no gaps to fill. Afterwards, check every figure and name in the output against the file.

The USED IN field is the payoff. When a fact changes, it tells you exactly which assets to open.

## How to Apply It

1. **Choose one big idea** that you expect to reuse for at least a quarter.
2. **Mine the existing piece.** Copy each claim, proof, story, number, quote and objection into its own block. Strip formatting and transitions.
3. **Fill SOURCE and VERIFIED for every block.** A block you cannot source is deleted or marked unverified and kept out of use.
4. **Write three recipes** for the formats you produce most often.
5. **Assemble one new format** from a recipe. Add only connecting sentences; add no new facts outside the file.
6. **Update USED IN** the moment anything ships.
7. **Set a review date.** Re-verify NUMBER and QUOTE blocks every six months, or whenever the underlying data is refreshed.

## Worked Example

*Hypothetical business; numbers are illustrative.* Rosterly makes appointment software for dental practices. Its big idea for the half-year: asking patients to confirm by replying to a text cuts missed appointments more than a one-way reminder does.

The marketer breaks the original report into 19 blocks: 3 CLAIM, 4 PROOF, 2 STORY, 5 NUMBER, 2 QUOTE, 2 OBJECTION and 1 NEXT STEP. Block N-01 reads: across 40 customer practices in Rosterly's anonymised data, the missed-appointment rate fell from 9 percent to 6 percent in the six months after switching on two-way confirmation. Source: the data analyst, who verified it in October.

From the file she assembles a sales one-pager in 25 minutes, a five-slide webinar section, and four short posts, using an AI tool for the posts with the instruction to use only the pasted blocks. One draft post comes back claiming missed appointments were "cut in half". N-01 says nine to six, a third, so she corrects it before it ships.

In January the analyst reruns the figures with a cleaner sample: 41 practices, and the rate falls to 6.4 percent, not 6. She edits N-01 once. USED IN lists the report, the one-pager, slide 3 and two posts. All five are corrected within the hour. Without the file, the old figure would have survived in the sales deck for months.

## Common Mistakes

- **Storing formatted paragraphs.** Blocks with "as mentioned above" inside them cannot be moved. Write each one so it stands alone.
- **Skipping the source field to save time.** An unsourced block is the one that causes the correction later. Fill it in or leave the block out.
- **Inventing or polishing quotes.** A QUOTE block holds exact, approved words from a real person. If you want it shorter, ask them.
- **Building a source file for every post.** The overhead only pays back for ideas you will reuse many times. Reserve it for flagship ideas.
- **Letting USED IN go stale.** A file that does not know where its blocks went cannot fix anything. Update it as part of publishing.

## Action Step

Take your strongest published piece and create a document with the seven block labels as headings. In 15 minutes, copy across one CLAIM, two NUMBER blocks and one OBJECTION, each with its four fields filled in. Note any figure whose source you could not name; that is your first thing to verify.

## Quiz

### Q1. A statistic in your flagship report turns out to be slightly wrong. Which feature of a source file matters most at this moment?
- [ ] The recipes, because they speed up rewriting the report
- [ ] The STORY blocks, because they distract from the error
- [ ] The CLAIM blocks, because the claim may still be true
- [x] The USED IN field, because it lists every asset that carries the figure

**Why:** Correcting the block is easy; the hard part is finding every place the old figure was published, which is exactly what USED IN records.

### Q2. You ask an AI tool to turn your report into three social posts and one comes back with a persuasive figure that is not in your source file. What should you do?
- [ ] Keep it if it sounds consistent with your other numbers
- [x] Remove it, and rerun the task with only the chosen blocks and an instruction to add no facts
- [ ] Add the figure to the source file so the file and the post agree
- [ ] Stop using AI tools for reformatting altogether

**Why:** A figure with no source block is unverified, however plausible. The rule is blocks in, nothing else in, followed by a check of every figure against the file.

### Q3. A two-person team adopts COPE by saving each article as a title, a summary, body text and images. Every sales one-pager and talk is still written from scratch. What should change?
- [x] Store the parts of the argument (claims, proofs, stories, numbers, objections) so new formats can be assembled from them
- [ ] Add more page parts, such as subheadings and captions, to the stored structure
- [ ] Hire a developer to build an API that serves the page parts to each channel
- [ ] Keep only the finished article and ask an AI tool to reformat it when needed

**Why:** Page parts help one story display on many screens. A marketing team needs one idea re-expressed in different formats, which takes reusable pieces of the argument, each with a source.
