---
id: "marketing-ai/synthetic-personas-rehearsal-not-evidence"
title: "Synthetic Customers Are Not Customers: Use AI Personas for Rehearsal, Not Evidence"
track: "marketing-ai"
module: 3
order: 3
level: "intermediate"
summary: "Use AI-simulated customers to surface objections and rehearse conversations, with a clear line and a five-conversation check that stop you treating their answers as market proof."
objectives:
  - "Explain why an AI persona fails the Mom Test on every answer it gives"
  - "Apply an allowed and not-allowed rule to decide what a synthetic persona may be used for"
  - "Ground a persona in real transcripts, label its output as hypothesis, and check it against five real conversations"
builds_on:
  - "Rob Fitzpatrick — The Mom Test: opinions, compliments and hypotheticals are bad data; past behavior is good data"
tags: ["synthetic-personas", "customer-research", "ai-research", "mom-test", "validation"]
updated: "2026-12"
---

## The Core Idea

An AI persona will tell you it loves your idea, would pay your price and finds your headline compelling. None of that is information about your market, because the persona has never bought anything. Treat simulated customers as a sparring partner that helps you prepare for real conversations, and never as a substitute for having them.

## The Baseline

Rob Fitzpatrick's *The Mom Test* starts from an uncomfortable observation: when you ask people whether your idea is good, they are kind to you, and kindness is worthless as data. His rules for customer conversations follow from that. Talk about the other person's life and problems instead of your idea. Ask about specific things they did in the past instead of what they think they would do in the future. Listen more than you pitch.

He sorts what you hear into good and bad data. Compliments, general opinions and hypothetical promises are bad data. Concrete facts are good: what they tried last time the problem came up, what it cost them, what they are paying for today, and whether they will commit time, reputation or money to a next step.

## The Upgrade

Apply the Mom Test to an AI persona and it fails more completely than any polite friend.

- **It is agreeable by design.** Assistants are built to be helpful and tend to go along with the framing of the question. Ask a leading question and you get the answer you led to.
- **It has no past behavior.** Fitzpatrick's good data is what someone actually did. A persona did nothing. When it says it switched suppliers last spring, that is fiction written to fit the prompt.
- **It answers with the average.** Its replies reflect what has been widely written about people like your customer, so it cannot surprise you with the odd fact that changes your plan.

None of this makes personas useless. It defines the job.

### The line

| A synthetic persona may | A synthetic persona may not |
| --- | --- |
| List objections you had not thought to prepare for | Tell you whether people want the product |
| Draft and pressure-test interview questions | Tell you what price they will pay |
| Play a difficult prospect so you can rehearse | Pick the winning message or headline |
| Point out where your pitch is confusing | Stand in for a segment in a report or deck |

The left column produces preparation. The right column would produce evidence, and only real people can supply that.

### Three controls

**1. Ground it in real material.** A persona built from a job title is a stereotype. Build it from at least three real transcripts, reviews or support threads, with personal details removed.

```text
You will role-play a prospect so I can rehearse. Base the role ONLY on the source material below.
Situation: [role, business size, current way of handling the problem]
Source material: [pasted excerpts, names removed]
Rules: Be skeptical and short on time. Do not agree to be polite. Raise objections drawn from the material.
If I ask about something the material does not cover, say "not in my source material" instead of inventing an answer.
Never state what you would pay or whether you would buy.
```

**2. Label every output.** Anything a persona produces is saved under the heading **HYPOTHESIS — synthetic, unverified**. The label travels with it into every document.

**3. The five-real-conversations check.** Before you act on a synthetic finding, put it in front of five real customers or prospects using Mom Test questions about past behavior. Mark each hypothesis confirmed, contradicted or not raised. Only confirmed items may shape a decision.

## How to Apply It

1. **Write down what you want from the session** and check it against the table. If it sits in the right-hand column, book real conversations instead.
2. **Collect grounding material:** three or more real transcripts or threads from the segment, redacted.
3. **Generate objections.** Ask the persona for its ten strongest reasons not to act, most serious first.
4. **Rehearse.** Run your discovery questions against it and ask it afterwards which questions were leading or pitched the idea.
5. **Save the output with the hypothesis label.**
6. **Hold five real conversations** and score each hypothesis.
7. **Update the grounding file** with what real people said, so the next rehearsal is closer to reality.

## Worked Example

*Hypothetical business; details are illustrative.* ChairFill is a two-person software company building a tool that fills cancelled appointments for dental practices. Founder Mateus has four recorded calls with practice managers and wants to test a planned price of $249 a month.

He checks the table first. Price is on the right, so the persona will not be asked. He grounds a practice-manager persona in the four transcripts and requests objections. It returns ten. Top of the list: front-desk staff will not adopt another screen, and the practice already has a paper waitlist that "works fine." He rehearses his questions; the persona flags two as leading, including one that asks whether an automated waitlist would be helpful.

Everything is filed as hypothesis. Mateus then speaks to five practice managers, asking what happened the last time a patient cancelled the same day. Four describe the receptionist phoning down a list, so the adoption worry is confirmed. Nobody defends the paper waitlist; that objection is contradicted. Three raise something the persona never did: they cannot message patients without checking consent records first. That gap becomes the next feature discussion. Price is tested separately, by asking two practices to commit to a paid pilot.

## Common Mistakes

- **Asking a persona to rate your idea or copy.** You will get encouragement. Ask for reasons to say no instead.
- **Quoting persona output in a deck as customer insight.** Keep the hypothesis label on it, or leave it out.
- **Building the persona from demographics alone.** Ground it in real words from real customers, or you are interviewing a cliché.
- **Running a panel of fifty personas and reporting percentages.** Fifty runs of one model are not fifty opinions. A share of simulated answers measures nothing in your market.
- **Stopping after rehearsal.** The session only pays off when the real conversations happen.

## Action Step

Take your current offer and one real customer transcript or review thread. Use the grounding template to get ten objections, save them under the hypothesis label, and beside each write the past-behavior question you would ask a real customer to test it. Then send two interview invitations before you close the document.

## Quiz

### Q1. A colleague ran your new landing page past twenty AI personas and reports that sixteen "would sign up." How should that result be treated?
- [ ] As early validation, to be confirmed later
- [ ] As reliable, provided the personas were given detailed and realistic backgrounds
- [ ] As a reason to raise the price
- [x] As no evidence of demand, because simulated answers are not behavior

**Why:** A persona has never signed up for anything, and repeated runs of one model are not independent buyers. Demand is shown by what real people do.

### Q2. Which request is a sound use of a grounded synthetic persona?
- [x] Play a time-pressed prospect and raise your strongest objections so I can practice responding
- [ ] Tell me which of these three headlines you prefer
- [ ] Tell me the most you would pay each month
- [ ] Confirm whether this problem is urgent for people like you

**Why:** Rehearsal and objection generation are preparation. Preference, price and urgency are market evidence the persona cannot hold.

### Q3. A persona raised an objection that felt sharp, but none of your five real conversations brought it up or reacted to it. What do you do?
- [ ] Rewrite the sales page to address it anyway
- [x] Mark it not raised and keep it out of decisions until real evidence appears
- [ ] Ask the persona to explain why the real customers you spoke to might have missed it
- [ ] Run more personas to see if it comes up again

**Why:** Only confirmed hypotheses may shape a decision. An objection that exists only in simulation is still a guess, however convincing it sounds.
