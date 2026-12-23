---
id: "marketing-ai/point-of-view-note-before-first-draft"
title: "Think Before You Generate: Write a Five-Line Point of View So the Draft Is Yours"
track: "marketing-ai"
module: 4
order: 1
level: "intermediate"
summary: "Write a five-line point-of-view note by hand before any AI draft exists, then use it to direct the draft and to judge it, so the argument stays yours."
objectives:
  - "Write a five-line point-of-view note without AI help in ten minutes or less"
  - "Turn the note into drafting instructions that tell the model what to argue"
  - "Judge an AI draft against the note and handle the points the draft added on its own"
builds_on:
  - "Anne Lamott — Bird by Bird: the messy first draft as the way a writer discovers what they think"
  - "Amos Tversky and Daniel Kahneman — Judgment under Uncertainty: the anchoring effect"
tags: ["ai-drafting", "point-of-view", "anchoring", "writing-process", "editing"]
updated: "2026-12"
---

## The Core Idea

If the model writes first, you never find out what you think. You find out what the model wrote, and then you edit toward it. Ten minutes spent on five handwritten lines before you generate anything gives you a position to direct the draft with and a standard to hold it to.

## The Baseline

In *Bird by Bird*, Anne Lamott argues that nearly every good piece of writing starts as a bad one. Her point is about permission: let the first version be clumsy, overlong and embarrassing, because nobody will see it and something useful is usually buried in it. You write the mess, then you find the few good lines and the real subject, and the second draft begins there.

The part marketers tend to miss is what the bad draft is for. Its job is discovery. You start out believing you know your argument, and the act of writing shows you that you do not, or that the interesting claim is a different one. The mess is the thinking.

## The Upgrade

A model produces a clean first draft in seconds, so the messy stage disappears. The thinking that happened inside it disappears too.

Two things go wrong. First, the draft has an argument, but it is the most common argument on the topic, because that is what a model reaches for when you give it only a subject. Second, once you have read it, you are stuck near it. Tversky and Kahneman described anchoring: a first value pulls later estimates toward itself, even when that first value is arbitrary. A fluent draft works the same way on a writer. Its framing, its order of points and its conclusion become the starting position, and your edits are adjustments around it.

The fix is to keep Lamott's discovery stage and shrink it. Before any generation, write a **point-of-view note** of five lines:

| Line | What you write | Test |
| --- | --- | --- |
| **Claim** | The one thing you are arguing, in a sentence | Could a sensible person disagree with it? |
| **Reader** | Who this is for and what they currently believe or do | Is it one person in one situation? |
| **Evidence** | The two or three facts, cases or observations you hold | Do you have them, or just expect them to exist? |
| **Disagreement** | The common view you think is wrong, and why | Is it a view real people hold? |
| **Ask** | What the reader should do after reading | Is it one action? |

Three rules make the note work.

1. **Unaided.** No AI window open, ten-minute limit. If you cannot fill a line, that is a finding: you are missing research or a decision, and generating now would paper over the gap.
2. **The note directs.** Paste it into the prompt as the argument to make. The model's job is to express your position, with freedom over wording and order.
3. **The note judges.** Compare the draft with the note, line by line. The draft is never used to rewrite the note. If the draft makes a point you like that the note lacks, treat it as a claim to check, and change the note only when you can add real evidence for it.

Rule three is what protects you from anchoring. You formed your position before the draft existed, so the draft has to come to you.

## How to Apply It

1. **Close the AI tool.** Open a blank page or take paper. Set a ten-minute timer.
2. **Write the five lines.** One or two sentences each. Rough wording is fine; Lamott's permission applies here.
3. **Run the tests in the table.** A claim nobody could dispute is a topic. Rewrite it until it takes a side.
4. **Resolve any empty line before drafting.** Missing evidence means go and get it. A missing ask means decide what the piece is for.
5. **Generate with the note attached.** Add an instruction such as the one below.
6. **Score the draft against the note.** For each line, mark *carried*, *weakened* or *missing*. Then list anything the draft added and mark each addition *verify* or *cut*.
7. **Revise from the marks.** Fix weakened and missing lines first. Polish sentences last.

```text
Below is my point-of-view note. Write the draft to argue this claim for this
reader using only this evidence. Do not add facts, statistics or examples I
have not supplied. If the argument needs something I have not given you,
list it at the end under "Gaps" instead of filling it in.
```

## Worked Example

*Hypothetical business; details are illustrative.* Fieldnote is a small consultancy that coaches owners of landscaping companies. Its marketer, Rosalind, needs a blog article on whether landscapers should charge for estimates.

Her first instinct is to ask the model for the article. She writes the note instead:

- **Claim:** Charge a small estimate fee and credit it to the job, because it filters out people who were never going to hire you.
- **Reader:** An owner with two or three crews who spends evenings driving to free estimates and wins about one in four.
- **Evidence:** Three client interviews in which owners introduced a credited fee; their own before-and-after counts of estimates per booked job; one owner who tried it and reversed it in a small town.
- **Disagreement:** The usual advice says free estimates are the cost of doing business. That treats the owner's evenings as free.
- **Ask:** Trial the fee for 30 days on one service line and compare estimates per booked job.

The evidence line makes her notice the reversal case, which she had planned to leave out. She keeps it.

The draft arrives. Scoring it: claim *weakened* (the model opened with a balanced list of pros and cons), disagreement *missing*, ask *carried*. It also added a sentence saying most customers respect businesses that charge for estimates. She has no evidence for that, so it is cut. Her revision request is specific: lead with the claim, restore the disagreement, keep the reversal story as the honest limit.

## Common Mistakes

- **Writing the note after reading a draft.** You will transcribe the draft's argument and call it yours. Note first, always.
- **A claim that is really a subject.** "Estimate fees matter" directs nothing. State which side you take.
- **Listing evidence you hope exists.** If the proof is not in your hands, the model will invent a stand-in. Fetch it or drop the point.
- **Letting a persuasive draft move the note.** Fluency is not evidence. Change the note only when a fact does.
- **Skipping the note for short pieces.** A social post still needs a claim and an ask; write those two lines at minimum.

## Action Step

Pick the next piece you plan to draft with AI. Before opening the tool, set a ten-minute timer and write its five-line note. Mark any line you could not fill, and write one sentence on what you need to find out to fill it.

## Quiz

### Q1. You write your note, generate a draft, and the draft makes a strong point that is not in your note. What do you do?
- [ ] Add the point to the note so the two documents agree
- [x] Treat it as a claim to verify, and keep it only if you can supply real evidence
- [ ] Delete it, because nothing outside the note is allowed
- [ ] Keep it, because the model has read far more on the topic than you have and the point is strong

**Why:** The draft is judged by the note, so an addition has to earn its place with evidence; automatically accepting or rejecting it skips the judgment.

### Q2. A colleague's claim line reads: "Email marketing is important for small retailers." What is the problem?
- [ ] It is too short to guide a draft
- [ ] It names a channel instead of an audience
- [ ] It should include a statistic
- [x] Nobody sensible would disagree, so it is a topic and gives the draft no position

**Why:** A claim has to take a side. Without one, the model supplies the most common argument on the subject.

### Q3. You cannot fill the evidence line within the ten minutes. What does that tell you?
- [x] You are not ready to draft; get the evidence or change the claim first
- [ ] The model should be asked to find supporting statistics
- [ ] The note format does not suit this piece
- [ ] You should generate a draft first and see which evidence it suggests you look for

**Why:** An empty line exposes a gap in research or decision-making, and generating over it invites invented support and an anchored writer.
