---
id: "customer-research/research-method-picker"
title: "Interview, Survey, Mining or Observation? Pick the Method That Fits the Question"
track: "customer-research"
module: 1
order: 3
level: "beginner"
summary: "Use a four-row decision table to match your research question to the method that can answer it, and run methods in the order that works."
objectives:
  - "Classify a research question as one of four types before choosing a method"
  - "Select a method using a decision table that shows its cost in hours and its typical failure mode"
  - "Sequence qualitative and quantitative work so that counting follows discovery"
builds_on:
  - "Christian Rohrer — When to Use Which User-Experience Research Methods (Nielsen Norman Group): attitudinal versus behavioral and qualitative versus quantitative methods"
tags: ["customer-research", "research-methods", "interviews", "surveys", "voice-of-customer"]
updated: "2026-12"
---

## The Core Idea

Every research method is good at one kind of question and misleading on the others. A survey can tell you how many people hold a view and almost nothing about why. An interview does the opposite. Most wasted research comes from a sound method aimed at a question it cannot answer, so decide what type of question you have before you decide how to ask it.

## The Baseline

Christian Rohrer's article for Nielsen Norman Group, *When to Use Which User-Experience Research Methods*, lays out research methods on a map. Two of its axes carry most of the weight.

The first runs from **attitudinal** to **behavioral**: what people say versus what people do. Interviews and surveys sit at the attitudinal end. Analytics and observation sit at the behavioral end.

The second runs from **qualitative** to **quantitative**. Qualitative methods gather rich detail from a few people directly and are suited to questions about why something happens or how to fix it. Quantitative methods gather measurable data from many people, usually indirectly, and are suited to questions of how many and how much.

No position on the map is best. Each suits different questions.

## The Upgrade

The map was drawn for product and design teams, and it asks you to place a method on axes before you know what you are choosing for. Marketers tend to arrive with one of four questions. Start from the question and the method follows.

| Your question | Method | Typical cost | How it fails |
| --- | --- | --- | --- |
| **Why did they buy?** | Interviews with recent buyers about the actual purchase | 10-15 hours for 6-8 calls, including recruiting and notes | You ask for opinions and predictions and get polite theories instead of the story |
| **How many feel this way?** | Survey with closed options | 6-10 hours to write, pretest, send and analyze | The options were your guesses, so you measure your own assumptions precisely |
| **What words do they use?** | Mining reviews, community threads, support messages and call recordings | 3-6 hours for a first pass | You harvest the loudest posters and treat them as everyone |
| **What do they actually do?** | Observation: analytics, session recordings, watching someone complete the task | 2-8 hours depending on what is already tracked | You see the what with no why, and invent the reason yourself |

The hours are rough planning figures for a small team, not benchmarks.

A quick way to type the question: look at the answer you expect. A **story** means why. A **percentage** means how many. A **phrase** means words. A **sequence of actions** means do.

### The sequencing rule

> Qualitative work discovers the answer options. Quantitative work counts them. Never the reverse.

A closed survey question can only return the options you typed in. If the real reason people buy is not on your list, no sample size will reveal it. Respondents pick the nearest thing, and you get a clean chart of the wrong answers. So when you do not yet know the options, find them with interviews or mining first, then count.

Two refinements:

- **Observation can go first as a pointer.** Analytics will show where people drop off. It cannot explain it. Use it to choose where to aim the interviews.
- **Counting is optional.** If six of eight buyers tell the same story and the decision is cheap to reverse, act. Count only when the size of the group changes what you would do.

## How to Apply It

1. **Write the question in one sentence,** taken from the decision you are trying to make.
2. **Sketch the answer you expect:** story, percentage, phrase or sequence. That gives you the row.
3. **Split compound questions.** "Why do people leave and how common is each reason?" is a why question followed by a how-many question.
4. **Check what exists already.** Reviews, support inboxes and analytics often answer the words and do rows without any new contact.
5. **Order the work:** pointer from observation if you have it, then discovery, then counting if needed.
6. **Write the failure mode from the table at the top of your plan,** with one line on how you will guard against it.

## Worked Example

*Hypothetical business; numbers are illustrative.* Molar Desk sells appointment-scheduling software to independent dental clinics at $149 a month. Signups from the free trial have slowed. The marketing lead, Ines, drafts a twelve-question survey for trial users with a multiple-choice item: "What stopped you from subscribing?" Options: price, missing features, too busy, chose a competitor.

Before sending it she types the question. "What stopped them" expects a story, so it is a why question, and she does not yet know the options. Her survey would count four guesses.

She reorders the work.

**Pointer (2 hours).** Product analytics show that of 90 trials started last quarter, 58 never connected a calendar, which is the first setup step.

**Discovery (12 hours).** She interviews seven people who started a trial and stopped. Five turn out to be dentists who signed up in the evening, then learned the front-desk manager controls the calendar and was not willing to change systems mid-season. Nobody mentions price until asked.

**Words (3 hours).** Reviews of scheduling tools on software directories keep using phrases like "retraining the front desk" and "double-booking during the switch."

**Count (6 hours).** Now a four-question survey goes to trial users from the past year, with options built from the interviews. "The person who manages our schedule was not involved" is selected by 41% of the 63 who answer. In her original draft that option did not exist.

The trial signup page gets a second field inviting the front-desk manager, and the first onboarding email is rewritten for that person.

## Common Mistakes

- **Starting with the method you find comfortable.** Surveys feel safe because nobody has to talk to anyone. Type the question first.
- **Using a survey to find out why.** If you must ask why in a survey, use one open text box and read every answer, rather than offering guessed options.
- **Treating interview tallies as percentages.** Five of seven is a strong signal that a pattern exists. It is not 71% of your market.
- **Reading reasons into analytics.** A drop-off tells you where to look. Go and ask.

## Action Step

Write down the three customer questions you most want answered this quarter. Beside each, write its type (why, how many, words, do), the method from the table, and whether a discovery step must come first. Put a rough hour estimate next to the first one and block that time in your calendar.

## Quiz

### Q1. You want to know which of your three plans to feature most prominently, and you have no idea why customers choose one over another. What should come first?
- [ ] A survey asking customers to rank the plans
- [ ] A larger survey with many more answer options, so that no possible reason is left out
- [ ] An A/B test of three different page layouts
- [x] Interviews with recent buyers of each plan about how they made the choice

**Why:** The reasons are unknown, so they must be discovered before they can be counted. A ranking survey would only measure options you invented.

### Q2. A freelancer needs fresh headline language for a client's landing page by Friday and has four hours. Which method fits?
- [x] Mine reviews and community threads for the phrases buyers use about the problem
- [ ] Send a survey asking customers to rate five headline ideas
- [ ] Study session recordings of the current page
- [ ] Schedule eight customer interviews

**Why:** The answer she needs is a phrase, which is a words question, and mining is the fastest route to it. Recordings show actions, and ratings measure only the headlines she already wrote.

### Q3. After eight interviews, six buyers describe the same trigger for purchasing. The planned change is a new email subject line that can be reverted in a minute. Should you survey to quantify the trigger first?
- [ ] Yes, qualitative findings must always be confirmed with numbers before anyone acts on them
- [ ] Yes, but only if the survey can reach at least a thousand people
- [x] No, the pattern is clear and the decision is cheap to reverse, so act on it
- [ ] No, because surveys are never reliable

**Why:** Counting is worth the hours only when the size of the group would change the decision. A strong pattern plus a reversible action is enough.
