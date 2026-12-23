---
id: "customer-research/ai-assisted-research-synthesis-limits"
title: "AI in Customer Research: Faster Synthesis, With Checks That Catch Invented Insight"
track: "customer-research"
module: 8
order: 4
level: "advanced"
summary: "Use AI to transcribe, code and summarize research, with three checks that stop altered quotes, unreliable coding and simulated customers from passing as evidence."
objectives:
  - "Trace every AI-produced theme back to verbatim quotes and classify each quote as exact, altered, misattributed or not found"
  - "Compare a sample of AI coding with your own before trusting the rest"
  - "Keep simulated customer responses separate from real evidence and use them only for rehearsal"
builds_on:
  - "Ethan Mollick — Co-Intelligence: invite AI into the work and stay the human in the loop"
tags: ["ai", "research-synthesis", "verification", "coding", "research-ethics"]
updated: "2026-12"
---

## The Core Idea

AI can turn fourteen hours of interviews into a tidy list of themes in a few minutes. The danger is that the list looks equally convincing whether or not customers said any of it. Research is only worth having if each claim leads back to a real person's words, so the time AI saves on synthesis has to be partly spent on verification.

## The Baseline

In *Co-Intelligence*, Ethan Mollick argues that the way to understand AI is to use it on your real work, because its abilities are uneven: strong on some tasks, unexpectedly weak on others that look similar, and the boundary is hard to predict in advance. His companion rule is to remain the human in the loop: the person who checks the output and stays accountable for it.

Applied to research, that gives sensible general guidance. Try AI on transcription, coding and summarizing, and review what comes back.

## The Upgrade

Review is too loose a word for research. A summary can read well and still be wrong in ways a quick read will not catch. Language models tend to fail in research synthesis in four specific ways:

- They **tidy quotes**, turning a halting sentence into a clean one the customer never said.
- They **misattribute**, lifting wording from the interviewer's question and assigning it to the participant.
- They **even things out**, presenting six neat themes of similar weight when the data holds two strong patterns and some scraps.
- They **produce support on request**: ask for a quote backing a theme and you may receive a plausible one that is in no transcript.

Three controls deal with these.

### Control 1: the quote trace

Every theme must arrive with at least two verbatim quotes from different participants, each with a transcript ID. Search the transcript for each quote and mark it:

| Mark | Meaning | Action |
| --- | --- | --- |
| Exact | Found word for word, said by the participant | Keep |
| Altered | Meaning is there, wording changed | Replace with the real wording |
| Misattributed | Said by the interviewer, or by someone else | Remove |
| Not found | No match in the transcript | Remove |

A theme left with fewer than two exact quotes from different people is not a theme. Drop it or mark it as a single mention.

### Control 2: the agreement sample

Before letting AI code the full set, code 30 quotes yourself, without looking at its answers. Then give it the same 30 and your written codebook.

```
agreement = quotes with the same code / quotes in sample
```

As a working rule, proceed at about 80 percent or higher. Below that, read the disagreements: they usually show that two code definitions overlap. Tighten the definitions and repeat. After the full run, spot-check a further handful from each code.

### Control 3: the simulation quarantine

Asking a model to play your customer is useful for one thing: rehearsing. It lets you hear how a question lands and practice follow-ups before a real call. Its answers are a blend of general text, not a report from anyone who buys from you.

So: simulated output is labelled SIM, lives in a separate file, and never enters the quote bank, a persona, a slide or a count. If a simulated answer suggests an idea, it becomes a question for real customers.

## How to Apply It

1. **Check consent and data handling first.** Confirm participants agreed to recording, read how the tool treats uploaded data, and remove names and identifying details where you can.
2. **Transcribe, then proofread the risky parts:** names, numbers, product terms and negations, where one dropped word reverses the meaning.
3. **Write the codebook yourself.** A one-line definition and an example for each code.
4. **Run the agreement sample** and fix the codebook until you reach the threshold.
5. **Ask for themes with quotes and transcript IDs,** and instruct the model to say when it finds fewer than two supporting quotes.
6. **Run the quote trace** on every quote, and recount the support for each theme by distinct customers.
7. **Record what you checked** beside the findings, so readers know which parts a person verified.

## Worked Example

*Hypothetical business; numbers are illustrative.* Emberline Coffee sells freshly roasted coffee beans by subscription. Its marketer has 14 interview transcripts and one afternoon.

**Agreement sample.** She codes 30 quotes with the five tags from her quote bank. The model matches her on 22, or 73 percent. Seven of the eight disagreements are between trigger and struggle. She rewrites the definitions — a trigger is a dated event that started the search; a struggle is an ongoing difficulty — and reruns: 26 of 30, or 87 percent. She proceeds.

**Themes.** The model returns six themes with 18 supporting quotes.

**Quote trace.** Eleven quotes are exact. Four are altered; she swaps in the real wording, and one of them turns out much more hesitant than the model's version. Two are not found. One is the interviewer's own question about packaging.

The theme about subscribers wanting sustainable packaging rested on exactly those last three quotes. It disappears. A second theme, about receiving a grinder or brewer as a gift just before the first order, holds up with exact quotes from six subscribers and becomes the strongest finding.

**Simulation.** Before her next round, she has the model play a sceptical subscriber so she can practice her opening questions. The transcript is saved in a file marked SIM and nothing from it reaches the repository.

The afternoon produced five verified themes instead of six unverified ones, and the one that was removed would have shaped a campaign.

## Common Mistakes

- **Checking whether a summary sounds right.** Plausibility is what these tools are good at. Check quotes against transcripts instead.
- **Letting the model invent the codes and apply them.** You then have no independent standard. Write the codebook first.
- **Accepting six tidy themes of equal size.** Recount by distinct customers; real data is lopsided.
- **Citing synthetic respondents as findings.** A simulated persona saying it would buy is not demand.
- **Uploading raw recordings without checking terms.** Participants trusted you with their words. Honor what they agreed to; rules on personal data differ by country.

## Action Step

Take the most recent AI summary of customer material you have used or shared. Pick three quotes or claims from it and search the original source for each. Mark them exact, altered, misattributed or not found, and write the tally at the top of the document.

## Quiz

### Q1. An AI summary lists a theme supported by two quotes. You find one word for word; the other does not appear in any transcript. What is the right call?
- [ ] Keep the theme, since one real quote proves it
- [ ] Ask the model for a replacement quote and accept it
- [ ] Discard the entire summary, since one invented quote means none of it can be trusted
- [x] Mark it a single mention and search for a second exact quote yourself

**Why:** One customer is a mention, not a pattern, and a replacement quote from the model needs the same check. Search the transcripts yourself before calling it a theme.

### Q2. Your agreement with the model on a 30-quote sample is 60 percent. What should you do next?
- [ ] Let it code everything and fix errors later
- [x] Read the disagreements, sharpen the code definitions and rerun the sample
- [ ] Switch to having the model create its own codes
- [ ] Accept the model's codes, since it is more consistent than a person

**Why:** Low agreement usually means the codebook is ambiguous. Fixing definitions and retesting gives you a standard you can trust before scaling up.

### Q3. A colleague wants to add responses from an AI-simulated buyer to the persona document to fill a gap. What is the best response?
- [x] Keep them out of the persona, and turn the gap into questions for real customers
- [ ] Add them with a small footnote
- [ ] Add them if three different models give similar answers
- [ ] Add them only for segments that are hard to recruit

**Why:** Simulated answers reflect general text, not your buyers, and agreement between models does not change that. Their only safe use is rehearsal and generating questions.
