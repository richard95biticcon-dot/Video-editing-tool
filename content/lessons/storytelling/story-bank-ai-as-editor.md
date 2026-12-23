---
id: "storytelling/story-bank-ai-as-editor"
title: "Build a Story Bank: Capture, Tag and Retrieve True Stories, With AI as Editor and Never Author"
track: "storytelling"
module: 8
order: 4
level: "advanced"
summary: "Set up a tagged team story bank fed by a weekly capture, count its coverage gaps, and use AI to shape entries without letting it add a single fact."
objectives:
  - "Run a weekly capture that collects true moments from sales, support and delivery"
  - "Tag each entry by audience, objection and belief overturned so the right story can be found in under a minute"
  - "Apply an editor-only rule and a trace check to any AI-assisted draft"
builds_on:
  - "Matthew Dicks — Storyworthy: Homework for Life, a daily habit of recording the most story-worthy moment of the day"
tags: ["storytelling", "story-bank", "ai-editing", "content-operations", "customer-stories"]
updated: "2026-12"
---

## The Core Idea

Most companies do not have a shortage of stories. They have a shortage of stories anyone wrote down. The moments happen on sales calls and support tickets, are told once in a hallway, and are gone by the time marketing needs them. A story bank fixes the supply; a strict rule about AI keeps what comes out of it true.

## The Baseline

In *Storyworthy*, Matthew Dicks describes a habit he calls Homework for Life. At the end of each day you ask what the most story-worthy moment of that day was and record it in a sentence or two, in a spreadsheet. Not the whole story, just enough to bring it back later.

He makes two claims for it. Over time you collect far more usable material than you expected, because small moments turn out to be the ones audiences connect with. And the habit changes what you notice: once you are looking for moments, you start seeing them.

## The Upgrade

Homework for Life is a personal habit for one storyteller's own life. A business needs something different: stories that belong to customers, witnessed by people who do not write marketing, retrieved by someone who was not there. And it now needs a position on AI, because the easiest way to fill a gap in a story is to let a model invent what is missing.

### 1. Weekly capture, from three sources

Once a week, for 20 minutes, one person each from sales, support and delivery brings one moment. The prompt is always the same: *"What did a customer say or do this week that surprised you?"* Each moment becomes one row.

### 2. The entry record

```text
ID / date captured:
Witness (who was there):
What happened (3-5 sentences, plain facts):
Exact words (only if recorded or written down at the time):
Numbers (with source: ticket, invoice, report):
TAG audience:            which segment is this person from?
TAG objection:           which buying objection does it answer?
TAG belief overturned:   what did they believe before, and after?
Consent status:          none / internal only / approved for public use
```

The three tags are how you retrieve. A salesperson facing "we are too small for this" filters by that objection and segment and has a story in under a minute.

### 3. The coverage count

If you have built the grid from *Build a Story Matrix* earlier in this track, count the bank against it once a month: for each segment and objection pair, how many approved stories exist? Empty cells become next month's capture targets. Without the grid, count entries per objection tag and chase the lowest.

### 4. AI as editor, never author

| AI may | AI may not |
| --- | --- |
| Restructure a captured entry into a given story frame | Supply an event that is not in the record |
| Shorten or adapt it to a format | Write a quote the customer did not say |
| Interrogate: list what is missing or unclear | Add or round a number, or name a feeling nobody reported |

The third "may" is the most useful. Ask the model for questions, not answers:

```text
Here is a story record. Do not add any facts.
1. List every gap a sceptical reader would notice.
2. For each gap, write the question I should ask the witness.
3. Then restructure ONLY the facts given into: before, moment, after.
   Mark any place where you needed a fact that is missing as [MISSING].
```

**The trace check:** before anything is published, a human highlights every factual statement in the draft and matches it to a line in the record. Anything that cannot be traced is deleted or taken back to the witness. No exceptions for details that "sound right"; plausible invented detail is exactly what a language model is good at producing.

Check consent and your AI tool's data terms before pasting customer information into it. Privacy rules differ by country, and this is educational guidance, not legal advice.

## How to Apply It

1. **Create the bank** as a shared spreadsheet or database with the fields above.
2. **Book the weekly 20-minute capture** and name one owner who types the rows during the meeting.
3. **Define your tag lists** in advance: three to five segments, your top five objections. Free-text tags become unsearchable.
4. **Run the interrogation prompt** on each new entry and send the questions to the witness within the week, while memory is fresh.
5. **Request consent** for entries worth publishing and update the status field.
6. **Count coverage monthly** and set two capture targets from the emptiest cells.
7. **Trace-check every draft** before it leaves the team.

## Worked Example

*Hypothetical business; details are illustrative.* Northgate IT provides managed IT support to dental practices. Its marketing lead has two case studies, both from large multi-site groups, while most prospects are single-practice owners who say, "We are too small to need this."

She starts the weekly capture. In week three a support technician brings this: a practice manager at a four-chair clinic phoned at 7:40 on a Monday because the imaging computer would not start and the first patient was due at 8:15. The technician restored it remotely by 8:05. The manager's words, noted in the ticket: "I had already started writing the cancellation texts."

The record is tagged *audience: single practice*, *objection: too small to need it*, *belief overturned: IT is for when something big breaks, to IT is what keeps Monday morning running*.

The interrogation prompt returns four gaps, including what caused the failure and how many patients were booked that morning. The technician confirms the cause from the ticket; nobody recorded the patient count, so it stays out. The AI draft includes the line "she breathed a sigh of relief". The trace check finds no source for it, so it is deleted.

After eight weeks the bank holds 19 entries. The coverage count shows six for single practices and none answering the objection "switching providers will disrupt us", which becomes the next capture target.

## Common Mistakes

- **Capturing only wins.** Setbacks and near-misses make the most believable stories. Ask for surprises, not successes.
- **Writing the polished story at capture.** That slows the habit until it stops. Capture facts in five sentences; shape later.
- **Reconstructing quotes from memory.** If the words were not recorded at the time, describe what was said without quotation marks.
- **Letting AI fill a [MISSING] marker.** A gap is a question for the witness. If nobody knows, the detail stays out.
- **Treating the bank as approved.** An entry is internal until the consent field says otherwise.

## Action Step

Create the bank with the nine fields and enter one moment from the past week from your own memory or inbox. Fill in all three tags, then run the interrogation prompt and write down the questions you would need a witness to answer.

## Quiz

### Q1. An AI-shaped draft of a customer story includes "saving the team roughly ten hours a week". The record says only that the customer "stopped doing the report by hand". What do you do?
- [ ] Keep it, since "roughly" makes it an estimate
- [x] Remove the figure and ask the witness or customer whether a real number exists
- [ ] Change it to a smaller number to be safe
- [ ] Keep it but add that results vary

**Why:** The number fails the trace check because nothing in the record supports it. Softening or shrinking an invented figure does not make it true.

### Q2. Which use of AI stays inside the editor-only rule?
- [ ] Asking it to write a realistic customer quote that captures the spirit of the call
- [ ] Asking it to add a vivid opening scene to make the entry more engaging
- [ ] Asking it to estimate the likely result where the record has none
- [x] Asking it to list what a sceptical reader would find missing and to reorder the recorded facts

**Why:** Interrogating and restructuring work only with captured material. The other three ask the model to supply quotes, events or numbers.

### Q3. Your coverage count shows twelve approved stories for one segment and objection, and none for the objection that sales hears most from a second segment. What is the best next move?
- [x] Make that empty cell the capture target and ask the three teams for moments from that segment
- [ ] Adapt one of the twelve stories by changing the customer type
- [ ] Have AI draft a representative story for the gap until a real one arrives
- [ ] Keep capturing whatever comes up and wait for the gap to fill itself

**Why:** The count exists to direct capture toward what is missing. Changing the customer type or generating a placeholder would be fabrication.
