---
id: "marketing-ai/let-ai-interview-you-first"
title: "Let AI Interview You First: Close the Gaps in Your Brief Before It Writes"
track: "marketing-ai"
module: 2
order: 5
level: "beginner"
summary: "Use a reusable interview prompt that asks up to eight ranked questions one at a time and ends in a restated brief you approve before any drafting."
objectives:
  - "Run an AI-led intake interview with rules for order, pacing and length"
  - "Correct and approve a restated brief before allowing a model to draft"
  - "Save interview answers into context files so later interviews get shorter"
builds_on:
  - "Established consulting and agency practice: the discovery or intake interview held before work begins"
tags: ["prompting", "intake-interview", "briefing", "ai-workflow", "context"]
updated: "2026-12"
---

## The Core Idea

You do not know what your brief is missing, which is exactly why it is missing. A model can tell you, if you ask it to question you before it writes. Ten minutes of answering beats an hour of correcting a draft built on assumptions you never saw it make.

## The Baseline

Consultants, agencies and good freelancers do not start work from the first message a client sends. They hold a **discovery** or **intake interview**: a structured conversation in which the person doing the work asks about the goal, the audience, the history, the constraints and how success will be judged. The practice exists because clients are too close to their own business to notice what they have left out, and because a wrong assumption is cheapest to fix before any work is done.

A skilled interviewer also plays the conversation back at the end and asks the client to confirm it. That confirmation is the real output of the meeting.

## The Upgrade

A model rarely holds this meeting unless told to. Its usual default is to answer immediately, quietly choosing an audience, a tone and an offer on your behalf. Simply adding "ask me questions first" helps, but untuned it produces a wall of fifteen questions at once, half of them trivial, and you skim them. The interview needs rules.

### The interview prompt

```text
Before you write anything, interview me to complete the brief.

Task: [one sentence on what I need]
Attached: [context files, if any]

Rules:
1. Read what I have given you first. Do not ask about anything it
   already answers.
2. Ask ONE question at a time and wait for my answer.
3. Ask at most 8 questions. Stop sooner if you have enough.
4. Order them by impact: ask first whatever would most change what
   you write.
5. If my answer is vague, ask one follow-up, then move on.
6. If I say "I don't know", record it as an open assumption. Do not
   fill it in.
7. When finished, restate the full brief under these headings: Goal,
   Reader, Context, Constraints, Examples, Output, Open assumptions.
8. Do not draft until I reply "approved".
```

Why each rule earns its place:

| Rule | What it prevents |
| --- | --- |
| One at a time | Skimmed answers; and each answer can change the next question |
| Cap of eight | An interview longer than the task; forces ranking |
| Ordered by impact | Spending your attention on format before the audience is settled |
| Open assumptions | The model inventing an answer you did not give |
| Restated brief and approval | A draft built on a misunderstanding |

### The restated brief is the deliverable

Read it as if a stranger wrote it. Correct anything wrong, and look hardest at **Open assumptions**: each one is a decision you are about to delegate by default. Either answer it, or accept it knowingly.

### Bank the answers

After approval, sort what you said. Anything durable, such as a fact about customers, the offer, proof or rules, gets copied into the matching file from "Build a Marketing Context Pack: Five Reusable Files That Make Every Prompt Smarter". Anything about this task only stays in the conversation. Because rule 1 tells the model to skip what the files already answer, the next interview is shorter.

Track one number: **questions asked per interview**. It should fall as the pack fills. If it stays at eight for familiar tasks, your files are not being updated or not being attached.

## How to Apply It

1. **Save the interview prompt** somewhere you can paste it from in two clicks.
2. **Pick a task with real stakes**, not a one-line caption. The interview is worth it when a wrong draft costs you 20 minutes or more.
3. **State the task in one sentence** and attach whatever context files you have.
4. **Answer in specifics.** Use numbers, names and customers' words. If you do not know, say so.
5. **Read the restated brief slowly** and correct it line by line.
6. **Resolve or accept each open assumption**, then reply "approved".
7. **Bank durable answers** into your context files and note how many questions were asked.

## Worked Example

*Hypothetical business; details are illustrative.* Marrow & Vine is a catering company known for weddings. The owner wants a one-page PDF to launch weekday office lunches and types the task with the interview prompt, attaching nothing.

The model's first question is not about layout. It asks who at the company orders lunch: an office manager, an executive assistant or a team lead. She realizes she had pictured "businesses". Her answer: office managers at firms of 20 to 80 people within 15 minutes' drive.

Question two asks what those people use today. She says sandwich platters from a chain. Question three asks what goes wrong with that. She says dietary requirements get muddled and the food arrives late to meetings. Question four asks the minimum order and the notice required: 10 people, ordered by 2 p.m. the day before. Question five asks for proof relevant to offices as opposed to weddings. She has none, and says so. Question six asks what the reader should do after reading: reply to book a free tasting lunch for up to six people. The model stops at six.

The restated brief lists under Open assumptions: "No corporate proof exists; draft will not include testimonials or client names." She had been about to let the piece imply office experience. Instead she adds one line of context, that the team has delivered 40-plus weddings with individually labelled dietary meals, and approves.

She copies the buyer, the alternative, the two frustrations and the order terms into her Customer and Offer files. Two weeks later, the interview for a follow-up email takes three questions.

## Common Mistakes

- **Letting it ask everything at once.** A list gets skimmed. Enforce one question at a time.
- **Answering with what sounds good.** Aspirational answers produce aspirational copy. Say what is true, including "I don't know".
- **Approving the restated brief without reading it.** This is the only moment a misunderstanding is free to fix. Read every line.
- **Using it on trivial tasks.** A social caption does not need an intake meeting. Match the effort to the cost of a wrong draft.
- **Throwing the answers away.** Unbanked answers mean the same questions next time. Move durable facts into your files.

## Action Step

Paste the interview prompt into your AI tool with the next substantial task on your list. Answer the questions, correct the restated brief, and before approving, copy at least two durable answers into a context file. Write down how many questions it asked.

## Quiz

### Q1. During an interview the model asks about your customers' main objection and you are not sure. What is the best answer?
- [ ] Give your best guess stated as fact, so the brief is complete and the interview can move on quickly
- [x] Say you do not know, so it is recorded as an open assumption you can resolve or accept
- [ ] Skip the question and ask the model to choose
- [ ] End the interview and start drafting

**Why:** A guess presented as fact gets built into the draft unseen. An open assumption stays visible in the restated brief, where you can decide what to do about it.

### Q2. Why does the prompt tell the model to order questions by how much the answer would change the output?
- [ ] Models cannot handle questions in any other order
- [ ] It makes the interview feel more professional
- [ ] Format questions are harder to answer than audience questions, so they come last
- [x] With a cap on questions, the most consequential gaps must be closed first

**Why:** Eight questions is a budget. Ranking by impact ensures it is spent on things like audience and goal before details that barely alter the draft.

### Q3. After three months, interviews for routine tasks still run to all eight questions. What is the most likely cause?
- [x] Durable answers are not being saved to context files, or the files are not being attached
- [ ] The cap should be raised to twelve
- [ ] The model has become worse at interviewing
- [ ] Routine tasks always need eight questions

**Why:** The interview is told to skip what the supplied context already answers. If the count does not fall, the answers are not being banked or not being provided.
