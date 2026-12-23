---
id: "marketing-ai/source-faithful-repurposing-with-ai"
title: "Repurpose With AI Without Diluting It: One Human Original, Many Faithful Cuts"
track: "marketing-ai"
module: 5
order: 5
level: "intermediate"
summary: "Turn one original piece into platform-native derivatives where every claim traces back to a timestamp or paragraph, checked with a simple derivative table."
objectives:
  - "Select the moments worth repurposing yourself and hand the model only the cutting and reformatting"
  - "Apply a fidelity rule that ties every derivative to a timestamp or paragraph in the source"
  - "Review a batch of derivatives quickly with a check table that flags any changed or added claim"
builds_on:
  - "Gary Vaynerchuk — the GaryVee Content Model: one piece of pillar content cut into many pieces of micro-content"
tags: ["content-repurposing", "pillar-content", "ai-editing", "content-fidelity", "social-content"]
updated: "2026-12"
---

## The Core Idea

Repurposing multiplies whatever is in the original, including its mistakes and anything the tool adds along the way. Keep the judgment about what matters with you, let the model do the cutting, and make every derivative point back to the exact place in the source it came from.

## The Baseline

Gary Vaynerchuk and his team published their content model as a reverse pyramid. At the top is **pillar content**: one long piece such as a keynote, a podcast episode, a daily vlog or a question-and-answer show. That pillar is cut into **micro-content**: short clips, quotes, images and text posts, each shaped for the platform where it will run. The pieces are distributed, the audience's reactions show which moments resonate, and those signals guide a further round of cuts.

The insight, as this lesson reads it, is about economics. Making something worth watching is expensive, and most of the audience will never see the full version. Cutting one strong original into many pieces puts the same thinking in front of people where they already are, in the form each platform rewards, for far less effort than creating each post from scratch.

## The Upgrade

When the model was published, the cutting was done by editors who had watched the source. Hand the job to a language model with a prompt like turn this transcript into ten posts and three things go wrong.

- **Paraphrase toward the average.** The speaker's odd, specific phrasing becomes smooth generic advice. The reason anyone would stop scrolling is lost.
- **Claim creep.** A careful statement such as two clients saw this becomes a general rule, or a number appears that was never said.
- **Flat selection.** The model picks evenly from the whole transcript, including the forgettable parts, because it cannot tell which moment made the room go quiet.

Three controls fix this.

**1. You choose the moments.** Mark five to eight passages yourself: the story, the counter-intuitive claim, the precise number, the line people reacted to. The model may suggest candidates, but selection is your call.

**2. The fidelity rule.** Every derivative carries a source reference, a timestamp or paragraph number. Claims may be shortened but not strengthened, widened or added. No reference, no post.

**3. Native reformatting only.** The model's job is to fit the moment to each platform's conventions: the opening line, the length, the structure, the caption. It keeps the speaker's distinctive wording wherever the format allows.

```text
REPURPOSING PROMPT
Source: [transcript with timestamps or numbered paragraphs]
Selected moments: [list of references]
For each moment, produce: [formats]
Rules:
- Use the speaker's own phrases where possible.
- Do not add facts, numbers, examples or advice not in the passage.
- Keep every qualifier (some, in our case, about, so far).
- After each piece, output: source ref | claims made |
  anything changed from the source.
- If a format needs content the passage lacks, write GAP.
```

Review with the **derivative check table**:

| Piece | Source ref | Platform | Claim in source | Claim in derivative | Changed? |
| --- | --- | --- | --- | --- | --- |

Any row marked changed is corrected or cut. Track one number per batch: **derivatives passed without edits, out of the total**. If it falls, tighten the prompt.

## How to Apply It

1. **Get a referenced source**: a transcript with timestamps, or the article with numbered paragraphs.
2. **Mark your moments** on a full pass through the original. Aim for five to eight.
3. **Decide formats per moment.** Not every moment suits every platform; a story may suit a short video, a number may suit a text post.
4. **Run the repurposing prompt** with the selected references.
5. **Fill in the check table** from the model's own report, then verify each row against the source yourself. Read the source passage, not the model's summary of it.
6. **Fix or cut changed rows**, resolve any GAP by returning to the source or dropping the piece.
7. **After publishing, note which moments performed**, and use that to pick moments next time.

## Worked Example

*Hypothetical business; numbers are illustrative.* Marlow Freight Advisory is a one-person consultancy helping mid-sized importers cut shipping costs. Its founder records a 40-minute webinar on container consolidation.

Her first attempt is a single prompt asking for ten social posts. One post states that consolidation cuts freight costs by a quarter. In the webinar, at 14:20, she had said one client cut costs by roughly a quarter on a single lane after six months. A narrow example had become a promise.

She starts again. She marks six moments, including the 14:20 client example, a story at 22:05 about a shipment held at port over a paperwork error, and a rule at 31:40 for when consolidation is not worth it. She asks for a text post and a short video script for each.

The check table has twelve rows. Nine pass. Two have dropped the qualifier on a single lane and are corrected. One video script is marked GAP because the format wanted a closing tip the passage did not contain; she writes the closing line herself from 33:10.

Nine of twelve passed unedited. She adds an instruction to quote any sentence containing a number word for word, and the next batch passes eleven of twelve.

## Common Mistakes

- **Repurposing a weak original.** Twelve cuts of a thin webinar are twelve thin posts. Fix the pillar first.
- **Letting the model pick the moments.** It selects what is typical. Mark what was surprising.
- **Accepting a tidier claim.** If the derivative sounds more certain than the source, it has changed. Restore the qualifier.
- **Posting the same text everywhere.** Native means the opening, length and structure fit the platform, while the claim stays identical.
- **Checking against memory.** You remember what you meant, not what you said. Open the source at the reference.

## Action Step

Take your most recent long piece. Number its paragraphs or pull its timestamped transcript, mark three moments, and run the repurposing prompt for one format. Fill in a three-row check table and record how many pieces passed without edits.

## Quiz

### Q1. A derivative post says "this method doubles reply rates". The source says "in our last campaign, reply rates roughly doubled". What should you do?
- [ ] Publish it, because the number is the same
- [x] Restore the original scope and qualifier, or cut the post
- [ ] Add a second statistic to make the post more credible
- [ ] Soften it to "this method can dramatically raise reply rates"

**Why:** The derivative turned one campaign's result into a general claim. The fidelity rule allows shortening but not widening, and vaguer wording still asserts more than the source did.

### Q2. Which part of the repurposing job should stay with you rather than the model?
- [ ] Adjusting the length of each piece to the platform
- [ ] Writing captions for the clips
- [ ] Converting a passage into a carousel structure
- [x] Choosing which moments from the original are worth cutting

**Why:** Selection depends on knowing what was surprising or what the audience reacted to. Reformatting to platform conventions is the mechanical work the model does well.

### Q3. The model marks a piece GAP because the format needs a step the passage does not contain. What is the correct response?
- [x] Go back to the source for that content, or drop the piece
- [ ] Ask the model to fill the gap with a sensible general tip
- [ ] Remove the GAP rule so it stops interrupting the batch
- [ ] Publish the piece with the gap left in

**Why:** GAP is the rule working: it stops the model from inventing content. The missing step must come from the original or from you, never from the model's guess.
