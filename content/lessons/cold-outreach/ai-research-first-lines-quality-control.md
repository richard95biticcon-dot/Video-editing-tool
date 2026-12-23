---
id: "cold-outreach/ai-research-first-lines-quality-control"
title: "AI-Assisted Research and First Lines: Scale Without Sounding Like a Machine"
track: "cold-outreach"
module: 8
order: 2
level: "advanced"
summary: "Run every batch of AI-drafted opening lines through a sampled fact-check, a sent-to-anyone test and a phrase filter, and fall back to a segment line when research is thin."
objectives:
  - "Set up an AI research prompt that returns a source for every claim or admits it found nothing"
  - "Run a four-gate quality check on a batch of AI-drafted opening lines before sending"
  - "Track error rate per batch and decide when a batch is held, repaired or sent"
builds_on:
  - "Established practice: using AI language models to research prospects and draft personalized opening lines in bulk"
tags: ["cold-outreach", "ai-personalization", "quality-control", "first-lines", "prospect-research"]
updated: "2026-12"
---

## The Core Idea

An AI model will write you five hundred opening lines in the time it takes to make coffee, and some of them will be wrong. A wrong first line is worse than no personalization: it tells the prospect, in the first sentence, that nobody checked. The work that matters is no longer the drafting. It is the inspection between the draft and the send button.

## The Baseline

The common workflow looks like this. You export a prospect list, feed each row to a language model along with whatever it can gather about the company or person (website text, a profile summary, recent news), and ask it to write a one-sentence opener that refers to something specific. The lines are merged into an email template and the campaign goes out.

Done well, this gives a small team the reach that used to need a room of researchers. It is now standard practice, which is exactly the problem: prospects now receive the same style of machine compliment again and again, and models can state guesses with the same confidence as facts.

## The Upgrade

Treat the batch like a production run and put four gates in front of it. A line must pass all four or it is replaced.

### Gate 1: Source or nothing

Change the prompt so the model must show its evidence and is allowed to fail.

```text
Using ONLY the text provided below, write one sentence that refers to a
specific, business-relevant fact about this company.
Return three fields:
LINE: the sentence, under 25 words, no praise words
SOURCE: the exact passage the fact came from, and its date if shown
CONFIDENCE: HIGH or LOW
If the text contains no specific, recent fact, return LINE: NONE.
```

A model that is permitted to say NONE tends to invent less than one that must always produce something.

### Gate 2: Sampled fact-check

Before each batch, a human checks a random sample against the SOURCE field: **20 lines or 10 percent of the batch, whichever is larger.** Count a line as an error if the fact is false, out of date, about the wrong company or person, or an inference the source does not support.

```text
Error rate = lines with errors / lines checked
```

Decision rule: **at 5 percent or below, fix the errors found and send. Above 5 percent, hold the whole batch**, find the cause (stale source pages, similar company names, a loose prompt), rerun and sample again. These thresholds are a starting point; tighten them for high-value accounts.

### Gate 3: The sent-to-anyone test

Swap in the name of another company from the same segment. If the line is still true, it is not personalization. Lines about "your commitment to quality" or "your impressive growth" fail every time.

### Gate 4: The phrase filter

Strip or reject lines containing machine-sounding stock phrases. A starter list:

- "I hope this finds you well"
- "I came across your" / "I stumbled upon"
- "I was impressed by" / "Kudos on" / "Congrats on the amazing"
- "passionate about" / "commitment to excellence"
- "in the ever-changing world of" / "landscape"
- "leverage", "delve", "elevate", "truly"

Add to the list whenever you spot a phrase repeating across a batch.

### The fallback

Any row that returns NONE, LOW, or fails Gate 3 or 4 gets your **segment-level line** instead: one honest sentence about the problem that segment shares. A relevant segment line beats a forced personal one.

One honesty rule sits above the gates: never let a line claim a human experience that did not happen. Do not write that you enjoyed their podcast episode if no person listened to it.

## How to Apply It

1. **Write the segment fallback line first**, so every row has a safe default.
2. **Restrict the inputs.** Give the model text you gathered recently from the company's own pages, not its memory.
3. **Run the batch with the source-or-nothing prompt.**
4. **Filter automatically:** route NONE and LOW rows to the fallback, then run the phrase filter.
5. **Sample and fact-check** against the SOURCE field. Apply the 5 percent rule.
6. **Run the sent-to-anyone test** on the same sample, and on every line for your highest-value accounts.
7. **Log the batch:** date, size, sample size, error rate, share sent on fallback, and the cause of any hold.

## Worked Example

*Hypothetical business; numbers are illustrative.* Foldwell Packaging makes custom mailer boxes for online brands. Dev, who runs outbound alone, drafts openers for 200 skincare and supplement brands.

His first run uses a loose prompt and lets the model draw on general knowledge. He samples 20 lines and finds three errors: a reference to a product the brand stopped selling, a fact that belongs to a different brand with a near-identical name, and "your recent UK launch" taken from a three-year-old post. Error rate: 15 percent. The batch is held.

He switches to the source-or-nothing prompt, feeds in only product and shipping pages fetched that week, and reruns. This time 48 rows return NONE or LOW. The phrase filter flags 9 more. A new sample of 20 shows one error (5 percent), which he corrects. The sent-to-anyone test removes another 5 from the sample, which tells him to scan the rest of the batch for the same pattern; 9 more go to fallback, 14 in all.

Final batch: 129 personal lines such as "Your subscription refill ships in a padded poly bag, which is where most crushed-jar complaints start", and 71 emails opening with the segment line about breakage on glass jars. His log reads: 200 rows, 20 sampled, 5 percent error, 36 percent fallback.

## Common Mistakes

- **Checking the first 20 rows instead of a random 20.** Errors cluster. Pick the sample randomly.
- **Forcing a line for every row.** Demanding output guarantees invention. Let the model return NONE.
- **Reading lines without reading sources.** A fluent line looks true. Only the source passage can confirm it.
- **Using personal details because the model found them.** Stick to business-relevant, public information. Family, health or home details read as surveillance and may raise privacy issues; rules differ by country.
- **Never updating the phrase list.** Models and fashions shift. Review the list each month.

## Action Step

Take your last AI-drafted batch, or generate 20 lines now. Pick 10 at random and check each against its source, then run the sent-to-anyone test on the same 10. Write down the error rate, the number that failed the swap test, and one change to your prompt.

## Quiz

### Q1. You sample 30 lines from a batch of 300 and find 4 factual errors. What do you do?
- [ ] Fix the 4 lines and send the batch
- [ ] Delete the 4 prospects and send the rest
- [x] Hold the batch, find the cause, rerun and sample again
- [ ] Sample another 30 lines and average the two error rates

**Why:** Four in 30 is about 13 percent, well above the 5 percent rule. The sample shows what the unchecked 270 probably contain, so fixing only the errors you saw leaves the rest in place.

### Q2. Which opening line passes the sent-to-anyone test?
- [ ] "Your team clearly cares about customer experience."
- [ ] "I was impressed by your growth this year."
- [ ] "As a leader in your space, you know margins matter."
- [x] "Your returns page asks customers to print their own label, which is where we usually see drop-off."

**Why:** Only the returns-page line stops being true when you swap in another company's name. The others fit any business in the segment.

### Q3. The model returns LOW confidence for a prospect at one of your largest target accounts. What is the best response?
- [ ] Send the line anyway because the account is valuable
- [x] Use the segment line or research that account by hand
- [ ] Ask the model to rewrite the line so it sounds more confident
- [ ] Remove the account from the campaign

**Why:** Low confidence means the evidence is thin, and rewording does not add evidence. The fallback is safe, and a high-value account may justify manual research.
