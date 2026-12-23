---
id: "marketing-ai/prompt-as-creative-brief-six-parts"
title: "Write a Prompt Like a Creative Brief: Six Parts That Remove the Guesswork"
track: "marketing-ai"
module: 2
order: 1
level: "beginner"
summary: "Write prompts as six-part briefs, test them the way you would test a brief for a freelancer, and trace any weak output back to the part you left out."
objectives:
  - "Write a six-part prompt covering goal, reader, context, constraints, examples and output format"
  - "Apply the freelancer test to find what a prompt is missing before you send it"
  - "Diagnose a weak AI output by matching its symptom to the missing part of the brief"
builds_on:
  - "Established agency practice: the creative brief that sets audience, single message, support and constraints before work begins"
tags: ["prompting", "creative-brief", "ai-writing", "templates", "diagnostics"]
updated: "2026-12"
---

## The Core Idea

A model fills every gap in your request with the most likely guess, and the most likely guess is the generic one. So the quality of an output is mostly decided before the model writes a word, by how much guessing you left it to do. Write the prompt as a brief with six fixed parts and a bad result stops being a mystery: it points to the part you skipped.

## The Baseline

Agencies learned long ago that creative work goes wrong at the start. The **creative brief** is their fix: a short document, usually a page, agreed before anyone writes or designs. Formats differ between agencies, but the essentials are stable. It names who the work is for, the single thing the work must communicate, the reasons that message is believable, and the constraints: mandatory elements, tone, deadline, format.

The discipline is in the narrowing. A brief that lists five messages has not made a decision, and the creative team will make it for you, usually not the way you wanted. A good brief is a set of decisions the client has already taken, so the team can spend its effort on execution.

## The Upgrade

A human creative team pushes back on a thin brief. A model does not. It accepts one line, answers instantly and sounds confident, which hides the fact that it invented your audience, your tone and your offer. The brief therefore has to be stricter for a machine than for a person. Three tools make it so.

### 1. The six-part prompt

| Part | Question it answers |
| --- | --- |
| **Goal** | What is this piece for, and what should the reader do next? |
| **Reader** | Who exactly reads it, and what do they already know, want and doubt? |
| **Context** | What facts about the business, offer and situation does the writer need? |
| **Constraints** | Length, tone, must-include, must-avoid, claims that are off limits |
| **Examples** | What does good look like? One or two samples, or a sample to avoid |
| **Output format** | What exactly should come back: how many versions, what structure, what labels? |

### 2. The freelancer test

Before sending, ask: **could a capable freelancer who has never heard of my business do this job from this text alone, without emailing me a question?** Every question they would ask is a gap the model will fill with an assumption. Write the answers into the prompt.

### 3. The diagnostic table

When an output disappoints, do not rewrite the request from scratch or type "make it better". Match the symptom to the part.

| Symptom | Part that was missing or thin |
| --- | --- |
| Could be about any company | Context |
| Explains what the reader already knows, or assumes too much | Reader |
| Pleasant but leads nowhere, no clear next step | Goal |
| Too long, wrong tone, banned phrases, unsupported claims | Constraints |
| Right content, wrong shape or rhythm | Examples |
| One blob when you wanted options, or commentary wrapped around the copy | Output format |

Fix that one part and rerun. You learn which part of your briefing is habitually weak, and that knowledge carries to every later prompt.

## How to Apply It

1. **Pick one real task** you would otherwise prompt in a single sentence.
2. **Write the goal as an action**: the reader does what, after reading?
3. **Describe the reader's situation**, not their demographics: what just happened to them, what they are weighing, what they doubt.
4. **Paste the context as facts**: prices, dates, what is included, what makes it different. Supply facts; never ask the model to come up with them.
5. **List constraints as checkable rules**: a word limit, words to avoid, claims you cannot make.
6. **Add one example** of the form you want, and say what to take from it.
7. **Specify the output**: number of versions, labels, and "copy only, no preamble".
8. **Run the freelancer test**, fill the gaps, send, then use the diagnostic table on whatever comes back.

```text
GOAL: [what this is for] so that the reader [next action].
READER: [who], who [situation]. They already know [x]. They doubt [y].
CONTEXT: [facts about the offer, business and timing]
CONSTRAINTS: [length]. Tone: [tone]. Must include: [..]. Never: [..].
EXAMPLE: [paste]. Take from it: [structure / length / tone].
OUTPUT: [n] versions, each labelled, [format]. Copy only.
```

## Worked Example

*Hypothetical business; details are illustrative.* Tidewater Paddle Co. runs guided sea-kayak tours from a small harbour town. The owner's first prompt is: "Write an email promoting our sunset tour." The result opens with a line about unforgettable adventures and could belong to any tour operator on any coast.

She applies the freelancer test. A freelancer would ask: promoting it to whom? What does it cost? Why now? How long should the email be? That is four missing parts. The rewrite:

- **Goal:** fill the remaining 14 seats on the four Friday sunset tours in September; the reader clicks through to the booking page.
- **Reader:** past customers who did the daytime harbour tour this summer. They know the guides and the kit. They doubt it is worth repeating.
- **Context:** two hours, $65, departs 90 minutes before sunset, route passes the seal colony that the day tour skips, maximum eight paddlers, September water is the warmest of the year.
- **Constraints:** under 130 words, plain and warm, no exclamation marks, do not promise seal sightings because they are likely, not certain.
- **Example:** her own booking reminder email, pasted in, with the note "match this length and directness".
- **Output:** three versions, each with a subject line, labelled A to C, copy only.

The second output is specific and usable, but all three versions spend a paragraph explaining what sea kayaking feels like. The diagnostic table says Reader. She adds one line: "They have paddled with us already; do not describe kayaking, describe what is different about this route." The third run needs only light editing.

## Common Mistakes

- **Treating length as quality.** A long prompt full of adjectives is not a brief. Each part should hold decisions and facts. Cut anything a freelancer would not use.
- **Giving the reader as a demographic.** "Women 30 to 45" tells a writer almost nothing. State the situation and the doubt instead.
- **Asking the model for the context.** If you write "include some impressive statistics", it will produce plausible ones. Supply the facts or leave them out.
- **Patching with "make it punchier".** That treats the symptom. Find the missing part in the table and fix the brief so the next run starts right.
- **Skipping the output format.** Without it you get one version, wrapped in commentary, in a shape you then reformat by hand.

## Action Step

Find the last prompt you sent that produced something you rewrote heavily. Copy the six-part template into a document, fill every part for that same task, and mark which parts your original prompt had left empty. Save the template where you will see it the next time you open your AI tool.

## Quiz

### Q1. Your prompt returns a product description that is accurate and the right length but reads as if it could describe any competitor's product. Which part of the brief do you strengthen first?
- [ ] Output format
- [ ] Goal
- [x] Context
- [ ] Constraints

**Why:** Copy that fits any company signals the model had no specific facts about yours, so it wrote the category average. More context, supplied as facts, is the fix.

### Q2. What does the freelancer test check?
- [x] Whether someone with no knowledge of your business could do the job from the prompt alone
- [ ] Whether the model's output is as good as a paid freelancer's
- [ ] Whether the task is cheap enough to hand to AI instead of a person
- [ ] Whether the prompt is short enough to read in a minute

**Why:** Each question a newcomer would need to ask marks a gap, and a model fills gaps with assumptions instead of asking.

### Q3. An AI draft of a renewal email is clear and on brand, but it spends half its length explaining features the customer has used for a year. What is the most useful next move?
- [ ] Reply "make it shorter" and rerun
- [ ] Add a stricter word limit to the constraints
- [ ] Switch to a different AI tool
- [x] Rewrite the reader part to state what they already know and what they are deciding

**Why:** Over-explaining is a reader problem. A word limit would shorten the email without removing the wrong content; describing the reader's knowledge removes the cause.
