---
id: "marketing-ai/chain-small-prompts-with-gates"
title: "Chain Small Prompts With Gates: Build a Workflow You Can Debug"
track: "marketing-ai"
module: 7
order: 3
level: "advanced"
summary: "Split a content job into four single-purpose steps with a pass or fail gate after each, so a bad result can be traced to the step that caused it."
objectives:
  - "Choose between a single prompt, a prompt chain and an agent for a given marketing job"
  - "Design a four-step content chain in which every step has one job, a defined input and output, and a gate that can fail"
  - "Place human checkpoints at the decisions that are expensive to reverse"
builds_on:
  - "Anthropic — Building Effective Agents (Erik Schluntz and Barry Zhang): prefer the simplest design that works, with prompt chaining and checks between steps before autonomous agents"
tags: ["prompt-chaining", "ai-workflows", "quality-gates", "content-production", "human-checkpoints"]
updated: "2026-12"
---

## The Core Idea

When one large prompt researches, plans, writes and polishes in a single pass, a bad result gives you nothing to fix except the whole prompt. Split the job into small steps with a check between each, and a failure has an address. You trade a little speed for the ability to see where things went wrong.

## The Baseline

In their guide *Building Effective Agents*, Erik Schluntz and Barry Zhang of Anthropic separate two kinds of system. A **workflow** follows a path a person designed in advance. An **agent** decides its own steps and tool use as it goes. Their central advice is to start with the simplest thing that works and add complexity only when it clearly improves results, because agents cost more, run slower and can compound their own errors.

The first workflow pattern they describe is **prompt chaining**: break a task into a fixed sequence in which each model call works on the output of the one before, and add checks between steps, which they call gates, to confirm the process is still on track. It suits tasks that divide cleanly into subtasks, and it accepts a slower run in exchange for higher accuracy, because each call has an easier job.

## The Upgrade

The guidance was written for people building software. Here it is as a design a marketer can run by hand in a chat window or hand to whoever builds the automation.

### Choose the design first

| Use | When | Example |
| --- | --- | --- |
| Single prompt | One job, you can judge the output at a glance, a failure is cheap | Ten subject lines for an email you wrote |
| Chain | The job has stages, later stages depend on earlier ones, and you need to know where a failure came from | A sourced article, a landing page, a case study |
| Agent | The steps cannot be known in advance and the model must decide what to do next | Open-ended research across sources you cannot list beforehand |

Move down a row only when the row above has failed for a reason you can name.

### The four-step content chain

| Step | One job | Input | Output | Gate (fails if) |
| --- | --- | --- | --- | --- |
| 1. Research | Extract usable facts | Source documents you supply | Numbered fact list, each with its source | Any fact has no source, or a required topic has no facts |
| 2. Outline | Propose angles and a structure | Fact list and brief | Three angles, each with a section outline | Any section rests on no listed fact |
| 3. Draft | Write to the chosen outline | Chosen outline, fact list, voice file | Draft with fact numbers in brackets | A claim has no fact number, or length is outside the brief |
| 4. Critique | Find problems, not fix them | Draft, brief and fact list | Issues marked must-fix or optional | Any must-fix issue remains |

Three rules make this work.

**A gate must be able to fail.** A check that only asks whether the output looks good is not a gate. Write each one as a condition with a yes or no answer, and decide in advance what a failure does: the step reruns with the failure stated, or the chain stops.

**Each step sees only what it needs.** The draft step receives the chosen outline and the fact list, not the whole earlier conversation. A step given everything will wander back into decisions already made.

**People decide what is expensive to reverse.** Two points qualify. The **angle** is chosen by a person after step 2, because every later step builds on it and a wrong angle wastes the whole run. The **publish** decision is made by a person after step 4, because it cannot be quietly undone. The gates in between can be checked by a person with a list or by a separate model call.

### Debugging rule

When a finished piece is wrong, do not edit the draft prompt first. Walk the chain from the start and find the earliest gate that should have failed and did not. The fix is to that step or that gate.

## How to Apply It

1. **Pick a job with stages** that you currently do in one long prompt and often have to redo.
2. **Write the four rows** for it: one job, input, output and gate per step. If a step needs the word "and" to describe its job, split it.
3. **Write each gate as a yes or no condition** and note what happens on a fail.
4. **Mark the human checkpoints** at the angle and the publish decision, and name who makes each.
5. **Run the chain by hand once**, starting a fresh conversation for each step and pasting in only that step's input.
6. **Record which gates failed** and how often. A gate that never fails over many runs may be too loose. One that always fails points to a weak step before it.

## Worked Example

*Hypothetical business; details are illustrative.* Fellside Walks sells self-guided walking holidays. The marketer, Oisin, writes a destination guide for each new route. His single long prompt produced a readable guide to a new six-day coastal route that gave the wrong ferry season and described a pub that is not on the route.

He rebuilds the job as a chain.

- **Research.** Inputs are the route notes, the accommodation supplier sheet and the ferry operator's timetable. The step returns 41 numbered facts. The gate fails on the first run: the required topic of luggage transfers has no facts. Oisin adds the transfer supplier's sheet and reruns.
- **Outline.** The step proposes three angles: the route for first-time long-distance walkers, the route by its food stops, and the route as a spring trip. **Checkpoint:** Oisin picks first-time walkers, because that matches who has been enquiring.
- **Draft.** Each claim carries a fact number. The gate catches one sentence about typical weather with no number. It is cut, since no supplied source supports it.
- **Critique.** The step returns two must-fix issues: day four's distance appears twice with different figures, and the booking deadline is missing. Both are fixed and the critique is rerun clean. **Checkpoint:** the operations manager reads the final guide and approves it for publishing.

The ferry season is now fact 17 from the operator's timetable, and no pub appears that is not in the route notes. When a later guide comes back too long, Oisin looks at the draft gate, finds the length condition was never written into it, and adds it.

## Common Mistakes

- **Chaining everything.** A chain for a job a single prompt does well only adds time. Use the decision table.
- **Gates written as opinions.** "Is the outline strong?" passes every time. State a condition that can be false.
- **Letting the critique step rewrite.** Then you no longer know what the draft step produced. Critique lists issues, and the draft step or a person fixes them.
- **One long conversation for all steps.** Earlier text leaks into later steps. Pass only the defined input.
- **Automating the angle choice to save a minute.** It is the cheapest moment for a person to prevent a wasted run.

## Action Step

Take the last AI-assisted piece that needed heavy rework. Draw the four-row table for it and write one yes or no gate per step. Then mark which gate, had it existed, would have caught the problem you ended up fixing by hand.

## Quiz

### Q1. A chained workflow produces a case study containing a customer result that appears in none of the source documents. Where do you look first?
- [x] At the earliest gate that should have stopped it, starting with whether the research list contained that fact
- [ ] At the wording of the draft prompt
- [ ] At the critique step, since it runs last
- [ ] At the model, to see whether a different one would do better

**Why:** The debugging rule is to walk the chain from the start and find the first gate that should have failed. If the fact is not in the research list, the draft gate that requires a fact number is the defect.

### Q2. You need 15 alternative headlines for a page you have already written. Which design fits?
- [ ] A four-step chain with gates
- [ ] An agent that decides its own steps
- [ ] A chain with a human checkpoint after each headline
- [x] A single prompt, because the job has one stage and you can judge the output at a glance

**Why:** The guidance is to use the simplest design that works. A one-stage job that is cheap to judge and cheap to redo does not need a chain.

### Q3. Which of these is a gate that can actually fail?
- [ ] The outline should be compelling and well organized
- [ ] The draft reads naturally
- [x] Every section of the outline cites at least one numbered fact from the research list
- [ ] The research feels thorough

**Why:** A gate needs a condition with a yes or no answer. The other three are impressions that will pass almost anything.
