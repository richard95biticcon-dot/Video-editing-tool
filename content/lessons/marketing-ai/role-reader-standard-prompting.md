---
id: "marketing-ai/role-reader-standard-prompting"
title: "Beyond 'Act As an Expert': Give AI a Role, a Reader and a Standard"
track: "marketing-ai"
module: 2
order: 2
level: "beginner"
summary: "Swap the one-line persona prompt for three lines that say who is writing and what they know, who is reading, and what bar the work must clear."
objectives:
  - "Explain why a job title alone adds little to a prompt"
  - "Write a three-line instruction covering role, reader and standard for a real task"
  - "Assign the model the reader or reviewer role to test a draft instead of only writing one"
builds_on:
  - "Ethan Mollick — Co-Intelligence: treat AI like a person, but tell it what kind of person it is"
tags: ["prompting", "personas", "role-prompting", "ai-writing", "review"]
updated: "2026-12"
---

## The Core Idea

"Act as a world-class copywriter" is a costume, not an instruction. A role improves output only to the extent that it carries information: what this writer knows, who they are writing for, and what they would be embarrassed to hand in. State those three things and the job title becomes almost optional.

## The Baseline

In *Co-Intelligence*, Ethan Mollick offers a practical principle for working with language models: treat the AI like a person, but tell it what kind of person it is. His reasoning is that these systems behave less like traditional software and more like a capable, inconsistent colleague, so the habits that work with people, such as giving context and a perspective, work better than terse commands. Without a persona, a model answers from nowhere in particular and gives the blandest general-purpose reply. Telling it who it is narrows the range of answers toward something with a viewpoint.

Mollick is careful to frame this as a working technique and not a claim that the model is a person. It is a way to get more useful behaviour.

## The Upgrade

The principle got compressed, in thousands of prompt lists, into a job title and a superlative. That version underdelivers for a simple reason: the title tells the model which shelf to stand near but nothing about your situation. An expert email marketer who knows nothing about your list writes the same email as everyone else's expert email marketer. The model already writes competently; what it lacks is specifics and a bar.

### The three-line formula

```text
ROLE: You are [role] who knows [the two or three things this person
knows that a generalist would not].
READER: You are writing for [specific person] who is [situation],
already believes [x] and is worried about [y].
STANDARD: This is good only if [observable bar]. It will be judged
by [who], who will reject it if [specific failure].
```

Each line has a test.

| Line | Weak version | Test for a strong version |
| --- | --- | --- |
| Role | A title plus "expert" | Delete the title. Does the line still tell the writer something? |
| Reader | An audience label | Could you pick this person out of a waiting room? |
| Standard | "High quality", "engaging" | Could two people check the draft against it and agree? |

The standard line does the most work and is the one most often missing. Naming a judge and a rejection reason gives the model something to avoid, which is more precise than something to aspire to.

### Roles beyond the author

The model does not have to be the writer. Two other roles are often more valuable:

- **The reader.** Give it the reader description and your draft, and ask where this person stops reading, what they do not believe and what question is left unanswered.
- **The reviewer.** Give it the standard and ask it to check the draft against each condition, quoting the line that fails.

A caution on the reader role: this is a reading of your draft, useful for catching confusion and gaps. It is not evidence of how real customers will respond; the lesson "Synthetic Customers Are Not Customers: Use AI Personas for Rehearsal, Not Evidence" draws that line in detail.

## How to Apply It

1. **Take a prompt that starts with "act as".** Strike the superlatives.
2. **Write what the role knows.** List two or three pieces of knowledge specific to your field or business that change how the piece should be written.
3. **Describe one reader in one sentence**: their situation at the moment they read, what they already believe, what worries them.
4. **Write the standard as conditions** someone could check, then name the judge and the reason they would reject it.
5. **Generate the draft.**
6. **Open a new conversation and switch the role.** Paste the reader line and the draft, and ask for a reaction as that reader. Then paste the standard and ask for a pass or fail on each condition.
7. **Revise yourself**, using only the notes you agree with.

## Worked Example

*Hypothetical business; details are illustrative.* Pinecrest Veterinary Clinic wants a text-message reminder sequence for annual dental cleanings, which owners often postpone. The practice manager starts with: "Act as an expert healthcare marketer and write three reminder texts." The results are cheerful, mention "your furry friend" and urge booking today.

She rewrites the instruction:

```text
ROLE: You are a veterinary nurse who writes client reminders and
knows that owners delay dental cleanings mainly because of the
anaesthetic, not the price, and that our clinic runs a blood test
beforehand and has a nurse monitoring throughout.
READER: You are writing for the owner of a dog aged eight or older
who received a cleaning recommendation at the last check-up three
months ago and has not booked. They love the dog, feel slightly
guilty, and are nervous about putting an older animal under.
STANDARD: This is good only if each text is under 300 characters,
names the specific worry, states one fact about how we handle it,
and has one way to reply. Dr. Okafor will reject anything that
guarantees safety, uses guilt or sounds like a promotion.
```

The new texts address the anaesthetic directly and offer a five-minute call with a nurse. Then she switches roles. In a fresh conversation the model reads the texts as the nervous owner and reports that the second message mentions "pre-anaesthetic bloodwork" without saying what it is for, which reads as an extra cost. As reviewer, it flags one phrase, "completely safe", as breaking the standard. She fixes both lines herself and sends the sequence to Dr. Okafor for approval.

## Common Mistakes

- **Stacking adjectives on the title.** "World-class, award-winning" adds nothing. Put the effort into what the role knows.
- **Describing an audience instead of a reader.** A segment has no worries. Write one person in one situation.
- **A standard nobody could check.** Replace "compelling" with conditions: a length, a required element, a banned move.
- **Letting the author grade its own draft in the same conversation.** It tends to defend what it wrote. Start a new one for the reader and reviewer roles.
- **Treating the simulated reader's reaction as proof.** It finds gaps in the draft. Whether real people respond is something only sending it will show.

## Action Step

Open a prompt you reuse that begins with a persona. Rewrite it as three lines using the formula, applying the test in the table to each line. Run both versions on the same task and note, in one sentence, the most visible difference between the outputs.

## Quiz

### Q1. Which role line gives the model the most to work with?
- [ ] You are a world-class B2B copywriter with 20 years of experience
- [x] You are a copywriter who knows our buyers are finance managers replacing spreadsheets, and that they fear migration more than cost
- [ ] You are the best SaaS marketing expert in the industry
- [ ] You are a senior copywriter at a top agency

**Why:** Only this option contains knowledge about the specific situation. The others are titles and superlatives the model cannot act on.

### Q2. You have a draft landing page and want to know where a sceptical buyer would lose interest. What is the best use of role assignment?
- [ ] Ask the model, as the copywriter, to rate its own page out of ten
- [ ] Ask the model to act as a conversion expert with a sceptical mindset and rewrite the page to remove its weak points
- [ ] Tell the model to make the page more persuasive
- [x] In a new conversation, give the model the reader description and ask where that reader stops and what they doubt

**Why:** Assigning the reader role surfaces gaps from the buyer's side, and a fresh conversation avoids the author defending its own work.

### Q3. Your standard line reads "This is good only if it is engaging and professional." What is wrong with it?
- [ ] It is too short to be useful
- [ ] It should name a famous writer to imitate
- [x] Two reviewers could not check a draft against it and reliably agree
- [ ] Standards belong inside the role line and should not be given a line of their own

**Why:** A standard works when it is observable. Vague quality words leave the model, and any human reviewer, guessing at what passes.
