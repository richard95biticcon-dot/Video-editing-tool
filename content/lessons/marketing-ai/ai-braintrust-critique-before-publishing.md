---
id: "marketing-ai/ai-braintrust-critique-before-publishing"
title: "Make AI Your Toughest Reader: Run a Braintrust Critique Before You Publish"
track: "marketing-ai"
module: 4
order: 5
level: "intermediate"
summary: "Use a critique prompt with named skeptical readers, exact-line evidence and a no-rewriting rule to get candid notes from AI, then record your decisions in a log."
objectives:
  - "Write a critique prompt that produces specific problems instead of praise"
  - "Run the critique in a fresh session with readers chosen for the piece"
  - "Decide which notes to act on and record the reasons in a decision log"
builds_on:
  - "Ed Catmull — Creativity, Inc.: the Pixar Braintrust, where candid notes identify problems and the director keeps the decision about fixes"
tags: ["ai-critique", "feedback", "editing", "braintrust", "decision-log"]
updated: "2026-12"
---

## The Core Idea

Ask a model what it thinks of your draft and it will tell you the draft is strong, then offer a few gentle suggestions. That response is a default, and it can be overridden. Give the model specific readers to be, require it to point at the exact line that fails, forbid it from rewriting, and you get criticism worth having. What you do with it remains your call.

## The Baseline

In *Creativity, Inc.*, Ed Catmull describes the Braintrust, the group at Pixar that reviews films in progress. Two features make it work.

The first is candor. People in the room are expected to say what is not working, plainly, about the film and not about the person who made it. Catmull's view is that early versions of every film are bad, and that politeness keeps them bad.

The second is that the group has no authority. Its notes diagnose: this part is confusing, this character's motive is missing, this scene does not land. The notes do not prescribe, and the director is free to ignore any of them. Catmull's reasoning is that the person who owns the work is best placed to find a fix once the problem is clearly named, and that a mandated fix removes their ownership.

## The Upgrade

Most marketers have no room of trusted peers on call. A model can stand in, but out of the box it breaks both Braintrust features. It flatters, and when asked for feedback it rewrites your paragraph, which swaps your judgment for its taste. Four changes repair this.

**1. Named skeptical readers.** "Give me feedback" invites a general opinion. A reader with a stake finds real problems. Three that suit most marketing pieces:

| Reader | Looks for |
| --- | --- |
| **The distracted buyer** | Where they stop reading, what they did not understand in ten seconds, what is in it for them |
| **The informed competitor** | Claims they could attack, things every rival also says, the weak comparison |
| **The compliance reviewer** | Claims without substantiation, implied promises, missing terms or disclosures |

Swap in others when the piece demands it, such as the finance director for a pricing page. The compliance reader raises questions for a qualified person to answer. It is not legal review, and rules differ by country.

**2. Three weakest points, with the line.** Each reader names their three most serious problems and quotes the exact line that causes each one. A cap forces ranking. The quoted line makes the note checkable: you can look at it and agree or disagree.

**3. No rewriting.** The model says what is wrong and why. It does not supply replacement copy. This goes a step beyond the Braintrust, where a note may suggest a fix as long as nobody imposes it, and it keeps the fix in your voice.

**4. A fresh session.** Run the critique in a new conversation that did not help write the draft and does not know you wrote it. A session that produced the text carries all the reasoning that led to it, which makes it a poor outside reader.

### The critique prompt

```text
You are reviewing a draft before publication. Do not praise it and do not
rewrite any part of it.

Context: [what the piece is, who it is for, what it should make them do]

Read it three times, as three different people:
1. A distracted buyer who gives it ten seconds on a phone.
2. A well-informed competitor looking for claims to attack.
3. A compliance reviewer checking that every claim can be substantiated.

For each reader, give the three weakest points. For each point:
- quote the exact line that causes the problem
- say what the reader thinks or does at that line
- rate it: blocks publication / weakens the piece / minor

If a reader finds fewer than three real problems, say so instead of
inventing one. Finish with the single problem you would fix first.

Draft:
[paste]
```

### The decision log

Notes are input. For each one, record a decision:

| Note | Reader | Decision | Reason |
| --- | --- | --- | --- |
| Quoted line and problem | Who raised it | Accept / reject / check | One sentence |

The log does two jobs. It stops you accepting every note out of deference, which would hand the piece to the model. And over a few months it shows your pattern: notes you always accept belong in your drafting prompt, and notes you always reject tell you a reader is badly specified.

## How to Apply It

1. **Finish your own edit first.** Critique a draft you believe is ready, or the notes will list things you already knew.
2. **Choose three readers** for this piece and state the context in two sentences.
3. **Open a new session** and paste the prompt and draft. Do not say who wrote it.
4. **Check each quoted line** exists in the draft and says what the note claims.
5. **Fill in the decision log.** Give every note a decision and a reason before changing a word.
6. **Make the accepted fixes yourself.** Send anything marked *check* to the person who can answer it.
7. **Reread the log monthly** and move repeat findings upstream into your brief.

## Worked Example

*Hypothetical business; details are illustrative.* Fernhollow sells a small skincare range online. Its founder, Priyanka, has a launch email for a new night cream and thinks it is finished.

She runs the prompt in a fresh session. Nine notes come back. Four of them:

| Note | Reader | Decision | Reason |
| --- | --- | --- | --- |
| "Repairs your skin barrier in 7 days": no basis shown for repair or for the timeframe | Compliance | Check | Wording goes to her regulatory consultant; she holds only user-perception survey results |
| Subject line "Something new for your evenings" gives no reason to open | Buyer | Accept | She agrees on rereading; the product is not named |
| "Clean, effective ingredients" is what every rival says | Competitor | Accept | She replaces it with the two actives and their concentrations from the label |
| The founder story in paragraph two delays the offer | Buyer | Reject | Subscribers joined for the founder's letters; past emails with this structure were her best performers |

The rejection matters as much as the acceptances. The model's reader was a generic buyer; Priyanka knows her actual list. The compliance note alone justified the exercise: the consultant advises against the claim as written, and she describes what survey participants reported instead.

## Common Mistakes

- **Asking in the session that wrote the draft.** Start clean so the reader meets the text cold.
- **Accepting every note.** A model's critique is confident and sometimes wrong. Decide each one and write down why.
- **Letting it rewrite "just this once".** You lose the voice and the habit. Take the diagnosis and write the fix.
- **Vague readers.** "A customer" gives vague notes. Give each reader a situation and a motive.
- **Treating the compliance reader as clearance.** It surfaces questions. A qualified human answers them.

## Action Step

Take a piece you plan to publish this week. Run the critique prompt in a new session, then complete a decision log for every note it returns. Make only the fixes you marked *accept*.

## Quiz

### Q1. The critique returns a note you disagree with, based on what you know about your audience. What should you do?
- [ ] Accept it, because an outside reader is more objective than you are
- [ ] Ask the model whether it is sure, and follow its second answer
- [x] Reject it and write the reason in the decision log
- [ ] Delete the note so the log stays tidy

**Why:** The critic diagnoses and the owner decides. Recording the reason keeps the judgment deliberate and lets you spot patterns later.

### Q2. Why does the prompt forbid the model from rewriting lines?
- [x] Naming the problem leaves the fix, and the voice, with the person who owns the piece
- [ ] Models cannot rewrite marketing copy competently
- [ ] Rewrites make the response too long to read
- [ ] It prevents the model from seeing the whole draft

**Why:** This follows the Braintrust principle: notes identify what is not working, and the owner finds the solution, so the work stays theirs.

### Q3. Your critiques keep coming back with mild notes such as "consider tightening the introduction". Which change is most likely to help?
- [ ] Tell the model to be harsher
- [ ] Run the critique twice and merge the results
- [ ] Shorten the draft before submitting it
- [x] Give each reader a specific situation and motive, and require the exact line behind every point

**Why:** Mild notes come from an unspecified reader with nothing at stake. A defined reader plus quoted evidence produces problems you can verify.
