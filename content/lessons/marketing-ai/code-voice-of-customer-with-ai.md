---
id: "marketing-ai/code-voice-of-customer-with-ai"
title: "Mine Reviews and Transcripts With AI: Themes, Counts and Verbatim Quotes You Can Trust"
track: "marketing-ai"
module: 3
order: 2
level: "intermediate"
summary: "Code thousands of customer comments into themes with real counts and word-for-word quotes, using two checks that tell you whether the AI coding can be trusted."
objectives:
  - "Write a fixed codebook and have an AI model code a comment set one row at a time"
  - "Verify that every quote the model returns exists word for word in the source"
  - "Audit a 30-row sample against a pass threshold set before you look at the results"
builds_on:
  - "Joanna Wiebe — Copyhackers: review mining, taking messaging from customers' own words"
tags: ["voice-of-customer", "review-mining", "ai-research", "qualitative-coding", "messaging"]
updated: "2026-12"
---

## The Core Idea

Your customers have already written your best copy; it is scattered across reviews, survey answers and call transcripts. AI can read all of it in an afternoon, but asked the lazy way it hands back tidy themes, made-up proportions and quotes nobody said. A coding workflow gets you what you need instead: how often each theme really appears, and the exact words people used.

## The Baseline

Joanna Wiebe of Copyhackers popularized **review mining**: instead of inventing messaging, you collect what customers and prospects say in reviews, surveys and interviews, then lift their language into your copy. As the method is commonly practised, you look for the problems they describe, the outcomes they wanted, the objections they had, and any memorable phrasing, and you paste the strongest lines into a document sorted by type.

The method works because customers describe the product the way the next buyer thinks about it, which is rarely the way the company does. Its limit is labour. Done by hand, most people read a few dozen comments, grab the vivid ones and stop, so the loudest quote wins whether or not it is typical.

## The Upgrade

AI removes the labour limit and introduces three new failures. Paste 2,000 reviews into a chat and ask for the main themes, and the model may skim rather than read each one, state percentages it never calculated, and smooth quotes into cleaner sentences that no customer wrote. A cleaned-up quote has lost exactly the roughness that made it worth mining.

Borrow the fix from qualitative research, where coding means assigning each comment to a defined category.

### A fixed codebook

Write 8 to 12 codes before the full run. Each has a name, a one-sentence definition, one comment that belongs and one that does not. Include **Other** and **No content**. The codebook does not change mid-run; if Other grows past roughly a tenth of rows, stop, revise and recode everything.

### One row per comment

The model returns a table, not a summary: comment ID, primary code, optional second code, and the single most telling phrase copied exactly. Work in batches small enough that the model returns a row for every ID, and confirm the row count matches each time.

### Counts from the spreadsheet

Never ask the model how many comments fell under a code. Language models can be unreliable at tallying long lists. Count the rows with a pivot table or a count formula.

### Control 1: the quote check

Every extracted quote must appear word for word in the comment with the same ID. Test it mechanically, with a spreadsheet formula that searches the original text for the quote or with a short script. Any miss is replaced by a real excerpt or removed.

### Control 2: the 30-row audit

Pull 30 rows at random. **Before you open them**, write your threshold, for example: at least 27 of 30 primary codes must match what I would have assigned. Then code those 30 comments yourself with the model's column hidden and compare. Setting the bar first matters, because once you see 24 of 30 you will be tempted to decide 24 is fine.

If the audit fails, look at where the disagreements cluster. It is usually two codes whose definitions overlap. Tighten them and recode.

## How to Apply It

1. **Assemble the set.** One comment per row with an ID, source and date. Strip names, emails and order numbers first.
2. **Draft the codebook from a sample.** Read 50 comments yourself, or have the model propose codes from 100 and edit them hard.
3. **Run the coding prompt in batches:**

```text
Code each comment using ONLY the codebook below. Return one row per comment:
ID | primary_code | secondary_code (or blank) | quote
The quote must be copied character for character from that comment, 5 to 25 words. Do not fix spelling or grammar.
If nothing fits, use Other. If the comment has no usable content, use No content.
Return exactly as many rows as comments received.
```

4. **Run the quote check** on every row.
5. **Write the threshold, then run the 30-row audit.**
6. **Build the output:** a table of codes with counts and share of comments, plus three verified quotes per code.
7. **Use it with care.** Counts tell you what people who wrote something mention most. They do not describe customers who stayed silent.

## Worked Example

*Hypothetical business; numbers are illustrative.* Saltmarsh Kitchen sells weekly meal kits. Marketing lead Odile has 2,400 reviews and 310 cancellation-survey answers. The team believes the selling point is recipe variety.

She reads 50 comments and writes ten codes, including Saves planning time, Portion size, Packaging waste, Recipe variety, Delivery problems and Price. She codes all 2,710 rows in batches of 50.

The quote check flags 64 quotes that do not match their source; most had been quietly tidied. She replaces them. She writes her threshold, 27 of 30, and audits. The result is 25. Five disagreements sit between Saves planning time and Easy to cook, so she rewrites both definitions with clearer boundaries and recodes. The second audit scores 28.

The counts overturn the team's belief. Recipe variety is the primary code on 9 percent of comments. Saves planning time is on 31 percent, with phrases such as "I don't have to think at 5pm anymore." Among cancellations, Packaging waste leads. The next campaign opens with the 5pm line, and the packaging finding goes to operations with its count attached.

## Common Mistakes

- **Asking for themes before codes.** You get a plausible story with no rows behind it. Code first, then summarize the counts.
- **Changing the codebook halfway.** Early and late rows are now coded to different rules. Revise, then recode the whole set.
- **Trusting quotation marks.** A quote in a model's output is a claim until the match check passes.
- **Reading the audit sample before setting the bar.** Decide the pass mark first, in writing.
- **Publishing a review as a testimonial because you found it.** Mining language is different from naming a customer. Get permission before attributing a quote in marketing.

## Action Step

Export 100 recent comments from one source. Read 20, write five codes with one-sentence definitions plus Other, and run the coding prompt. Then search the originals for ten of the returned quotes. Write down how many matched exactly; that number is your baseline for how much checking your setup needs.

## Quiz

### Q1. The model's summary says "about 40 percent of reviewers mention slow delivery." What should you do with that figure?
- [ ] Use it, since the model read every review
- [x] Ignore it and count the coded rows in the spreadsheet yourself
- [ ] Ask the model to double-check its arithmetic and use the figure if it holds
- [ ] Round it down to be safe

**Why:** Models can be unreliable at tallying long lists and often state proportions they did not compute. A count from the coded rows is the only figure you can defend.

### Q2. You set a threshold of 27 of 30 and the audit shows 24 matches, with most disagreements between two similar codes. What is the right response?
- [ ] Accept it, because 80 percent agreement is still a strong result for this kind of work
- [ ] Draw a new sample of 30 and hope it scores higher
- [ ] Delete the two confusing codes from the report
- [x] Sharpen the two definitions and recode the full set, then audit again

**Why:** The bar was set in advance so the result could not be argued down afterwards. Clustered disagreements point to overlapping definitions, which is a codebook problem to fix and rerun.

### Q3. A returned quote reads better than the original because the model corrected the customer's grammar. Why is that a problem?
- [x] It is no longer the customer's wording, so it fails as evidence and loses the natural phrasing you were mining for
- [ ] Corrected quotes are longer and take up space
- [ ] It only matters if the customer notices
- [ ] It is not a problem as long as the meaning is the same

**Why:** The value of the method is the exact language buyers use. An altered quote is the model's writing presented as a customer's.
