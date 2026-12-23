---
id: "marketing-ai/marketing-context-pack-five-files"
title: "Build a Marketing Context Pack: Five Reusable Files That Make Every Prompt Smarter"
track: "marketing-ai"
module: 2
order: 4
level: "beginner"
summary: "Distill what a model needs to know about your business into five dated, one-page files, and attach only the ones each task needs."
objectives:
  - "Create five one-page context files covering customer, offer, proof, voice and rules"
  - "Separate durable facts that belong in files from task details that belong in the prompt"
  - "Run a staleness check using named triggers and an owner for each file"
builds_on:
  - "Tiago Forte — Building a Second Brain: capture, organize, distill and express knowledge so it is reused"
tags: ["context-engineering", "prompting", "knowledge-management", "ai-workflow", "templates"]
updated: "2026-12"
---

## The Core Idea

Most of what makes a prompt good is the same every time: who you sell to, what you sell, what proves it, how you sound and what you may not say. Retyping that from memory produces a slightly different, slightly thinner version each day. Write it once as five short files, keep them current, and every prompt starts from your best understanding of the business.

## The Baseline

In *Building a Second Brain*, Tiago Forte describes a method for personal knowledge management in four steps: **capture** what resonates, **organize** it by where it will be used, **distill** it to its essence, and **express** it by putting it to work. The point of the system is reuse. Knowledge you have already gathered should not have to be found or rebuilt each time you need it.

The step that matters most here is distillation: a note is only useful later if it has been reduced to what matters, because raw material is too slow to use at the moment you need it.

## The Upgrade

Forte designed the method for a human rereading their own notes. Now the reader of the notes is often a model, and practitioners have a name for the work of choosing what a model sees: **context engineering**. Two things change.

First, more is not better. A model given a 40-page brand deck weighs the mission statement and the footer disclaimer alongside the one fact that mattered. Distilled pages beat raw folders. Second, a stale note misleads a model silently. You would notice an old price; the model will state it with confidence.

### The five files

| File | Contains | Does not contain |
| --- | --- | --- |
| **Customer** | Who buys, the situation that triggers buying, their words for the problem, top objections | Demographic tables nobody uses |
| **Offer** | What is sold, price, what is included, terms, how delivery works | Sales copy |
| **Proof** | Verified results, case summaries, testimonials with permission, credentials, each with its source | Anything you cannot substantiate |
| **Voice** | Three short samples of real copy, words you use and avoid, sentence-level habits | Adjectives alone |
| **Rules** | Claims you may not make, required disclaimers, regulated topics, banned words | Preferences that are not actually rules |

Each file is **one page**, has a **date** and a **named owner** at the top, and states facts, not aspirations.

### The dividing rule

**Durable facts live in files. The task lives in the prompt.** If a statement would be true for the next ten pieces of work, it belongs in a file. If it is true only for this piece, such as the goal, the channel, the deadline or this week's promotion, it belongs in the prompt. Test: would you paste this sentence again next month?

### Attach by task, not by habit

| Task | Files to attach |
| --- | --- |
| Ad or landing page copy | Customer, Offer, Proof, Voice, Rules |
| Social post | Customer, Voice, Rules |
| Reply to a customer email | Offer, Voice, Rules |
| Interview questions for research | Customer |

Rules goes with anything that will be published.

### The staleness check

A file is reviewed when its trigger fires, not on a vague intention.

| Trigger | File to update |
| --- | --- |
| Price, package or terms change | Offer |
| New case study, review or result | Proof |
| New product or new customer segment | Customer, Offer |
| Legal, platform policy or compliance change | Rules |
| Ten new sales calls or reviews | Customer |

Add a fixed quarterly review as a backstop.

## How to Apply It

1. **Create five documents** with the file name, today's date and an owner on the first line.
2. **Draft each from existing material**: sales pages, proposals, reviews, call notes. A model can help condense, but you supply the sources.
3. **Cut each to one page.** Remove anything that has never changed a piece of copy.
4. **Verify every fact** in Offer and Proof against the source and note where each proof item came from.
5. **Have the Rules file checked** by whoever is accountable for compliance in your business. This lesson is educational, not legal advice, and rules differ by country and industry.
6. **Store them where your AI tool can reach them**: a project, a shared folder or a pinned document.
7. **Write the trigger table** at the bottom of each file and put the quarterly review in a calendar.

Keep red-tier information out, such as customer personal data and credentials; see "What Never Goes in a Prompt: A Red-Amber-Green Rule for Client and Customer Data".

## Worked Example

*Hypothetical business; numbers are illustrative.* Emberfield Heating installs heat pumps for homeowners. Two people write its marketing, and each retypes the background differently. One draft promised that a system "pays for itself in five years", which the company cannot guarantee.

They build the pack:

- **Customer:** homeowners who just received a high winter heating bill; their phrase is "I'm sick of not knowing what the bill will be"; top objections are whether the house is suitable and how long they will stay in the house.
- **Offer:** survey, design, installation and monitoring app; typical installed price $14,000 to $19,000; 10-year workmanship warranty; install six to eight weeks after survey.
- **Proof:** 312 installations completed; three customer case summaries with written permission; installer certification. Each line names its source document.
- **Voice:** three paragraphs from their best-performing emails; plain, no jargon, kilowatt-hours explained once.
- **Rules:** never state or imply a guaranteed payback period or savings figure; savings examples must be labelled as estimates for a specific household; no claims about future energy prices; incentive schemes are described only with a link to the official source.

Owner: the marketing lead. Six weeks later the warranty is extended to 12 years. The trigger table sends her to the Offer file, she changes one line and the date, and every prompt from that day uses the new term.

## Common Mistakes

- **Uploading everything you have.** A full drive is not context. Distill to five pages and keep raw material elsewhere.
- **Putting the task in the files.** A file that mentions this month's campaign is stale next month. Apply the dividing rule.
- **A voice file made of adjectives.** "Friendly and expert" gives nothing to follow. Use samples and specific habits.
- **No owner, no date.** Files without them decay unnoticed. One name and one date per file.
- **Unverified proof.** A wrong figure in the Proof file is repeated in everything built from it. Source every line.

## Action Step

Create the Rules file now, because it prevents the costliest errors. Write the date and your name at the top, then list every claim you may not make, every disclaimer you must include and every word you avoid. Keep it to one page and attach it to your next prompt.

## Quiz

### Q1. Which of these belongs in the prompt and not in a context file?
- [ ] The warranty length on your main product
- [ ] The phrases customers use to describe their problem
- [ ] The claims your business is not allowed to make
- [x] The goal and deadline for this week's promotional email

**Why:** The goal and deadline are true only for this piece. The other three are durable facts that would be pasted again next month, so they live in files.

### Q2. You raise your prices on the first of the month. What does the staleness check require?
- [ ] Rewrite all five files to be safe
- [x] Update the Offer file and its date immediately
- [ ] Wait for the quarterly review
- [ ] Mention the new price in each prompt from now on

**Why:** A price change is a named trigger for the Offer file. Fixing it at the source keeps every later prompt correct without relying on memory.

### Q3. A colleague suggests attaching the full 60-page brand guidelines to every prompt so nothing is missed. What is the best response?
- [x] Distill the parts that change copy into one-page files, because excess material dilutes the facts that matter
- [ ] Agree, since more context always improves output
- [ ] Attach nothing and describe the brand from memory each time
- [ ] Attach the guidelines only for long tasks

**Why:** Distillation is the step that makes knowledge usable. A model weighs irrelevant pages alongside relevant ones, so short, current files work better than bulk.
