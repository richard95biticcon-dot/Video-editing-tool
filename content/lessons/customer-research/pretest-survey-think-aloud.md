---
id: "customer-research/pretest-survey-think-aloud"
title: "Pretest Before You Send: A Five-Person Think-Aloud That Catches Broken Questions"
track: "customer-research"
module: 4
order: 3
level: "intermediate"
summary: "Run five think-aloud sessions and a soft launch in one afternoon and a few days, and use a go or revise rule to fix broken questions before the full send."
objectives:
  - "Run a think-aloud session that reveals how a respondent interprets each question"
  - "Log problems with four codes and decide which questions must change"
  - "Read a soft launch for drop-off and completion time and apply a go or revise rule"
builds_on:
  - "Gordon Willis — Cognitive Interviewing: think-aloud and probing to find out how respondents interpret survey questions"
tags: ["surveys", "pretesting", "think-aloud", "soft-launch", "data-quality"]
updated: "2026-12"
---

## The Core Idea

You can only send a survey to your list once. If question four means something different to readers than it meant to you, you find out after the answers are in, or you never find out. Watching five people answer the survey out loud takes one afternoon and exposes many of these misreadings while they are still free to fix.

## The Baseline

Gordon Willis's *Cognitive Interviewing* sets out a method used by professional survey designers to test questionnaires. Answering a question involves several mental steps: understanding it, recalling the relevant facts, forming a judgment, and fitting that judgment into the answer options. Any step can fail without the respondent noticing.

To see the failures, you sit with a respondent and use two techniques. In a **think-aloud**, the person says whatever goes through their mind as they answer. With **probes**, you ask follow-ups such as what a term meant to them or how they arrived at their answer. A recurring lesson from this kind of testing is that people often answer a slightly different question from the one the author wrote, and they do it confidently.

## The Upgrade

The formal method assumes trained interviewers and written reports. A small team needs a version that fits between writing the survey and sending it. Here is one with four parts.

### Part 1: Five sessions, fifteen minutes each

Recruit five people who resemble your respondents. Customers are best; colleagues who wrote the survey do not count. Share the live survey on a call and say:

```text
I am testing the survey, not you. Please read each question aloud and
keep talking as you decide on your answer. If something is confusing,
that is exactly what I need to hear. I will stay quiet most of the time.
```

Use only three probes: "What does [term] mean to you here?", "How did you get to that answer?" and "Was there an answer you wanted that was missing?" Do not explain or defend a question. If a participant asks what one means, ask what they would assume if you were not there, and log it.

### Part 2: A problem log with four codes

| Code | Meaning | Typical sign |
| --- | --- | --- |
| MR | Misread: understood differently from your intent | Their paraphrase does not match yours |
| CA | Cannot answer: lacks the knowledge or memory | Long pause, "I guess", a visible estimate |
| MO | Missing option: their true answer is not offered | "None of these really", picks the nearest |
| OE | Order effect: an earlier question shaped this one | Refers back, or repeats an earlier answer |

Log one row for each problem: question number, code, participant, what they said.

### Part 3: Soft launch

After fixing, send the survey to a small random slice of the list, around a tenth, or enough to collect roughly 30 completed responses. Check two things in your survey tool: where people abandoned, question by question, and the median completion time.

### Part 4: The go or revise rule

Revise before the main send if any of these is true:

- A question was coded by two or more of the five participants (any codes).
- Any question received a CA code, even once. If one person in five cannot answer, a fifth of your data may be guesses.
- In the soft launch, one question loses at least twice as many people as the average question does.
- Median completion time is more than one and a half times what your invitation promised.
- More than a third of answers to an open question are blank or a single word.

Otherwise, go. These are working thresholds chosen to be easy to apply, not scientific constants. Soft-launch responses can be kept in the final data only if no question changed afterward.

## How to Apply It

1. **Book five 15-minute calls** on one afternoon, back to back, with a gap after the third to patch obvious problems.
2. **Write your intended meaning** for each question in one line beforehand. You need it to judge a misread.
3. **Run the sessions** with the script and the three probes. Record with permission.
4. **Fill the problem log** immediately after each call.
5. **Fix every question that trips the rule**, then show the fixed questions to one or two fresh people.
6. **Soft launch**, wait 48 hours, and check drop-off by question, completion time and open-answer quality.
7. **Apply the rule** and either send to everyone or revise once more.

## Worked Example

*Hypothetical business; numbers are illustrative.* Longline Pilates runs two studios and wants to survey 1,100 lapsed members about why they stopped coming. The owner drafts nine questions and tests them with five former members.

The log after five sessions:

| Q | Code | Who | Note |
| --- | --- | --- | --- |
| 2 | MR | P1, P3, P4 | "When did you last attend regularly?" Each defined regularly differently |
| 4 | MO | P2, P5 | Reasons list had no option for moving house or injury |
| 6 | CA | P3 | "How much do you spend monthly on fitness?" Guessed |
| 7 | OE | P1 | After choosing "price" in Q4, rated every Q7 item on price |

Questions 2 and 4 trip the two-person rule and question 6 trips the cannot-answer rule. Question 2 becomes "In which month did you last take a class with us?" Question 4 gains "I moved", "injury or health" and "other, please say". Question 6 is cut, since the answer could not be trusted. Question 7 was flagged once and is moved ahead of question 4 as a precaution.

The soft launch goes to 120 people and 31 complete it. Median time is four minutes against a promised three, which is inside the limit. No question shows unusual drop-off. Longline sends to the remaining list.

## Common Mistakes

- **Testing with teammates.** They share your vocabulary and assumptions. Use people from the audience.
- **Helping the participant.** Each explanation you give hides a defect. Stay silent and write it down.
- **Treating five sessions as a vote on the survey's findings.** The pretest evaluates the questions. Ignore what the five answered.
- **Skipping the soft launch because the sessions went well.** Sessions catch meaning problems; only real sending shows fatigue and abandonment.
- **Changing questions mid-send.** After the main send starts, the wording is frozen, or answers before and after cannot be combined.

## Action Step

Take a survey you plan to send and write, next to each question, one line stating what you intend it to ask. Then message five customers with a request for a 15-minute call this week and paste the think-aloud script into your notes, ready to read.

## Quiz

### Q1. In a think-aloud, a participant pauses at a question and asks you, "Do you mean this year or ever?" What should you do?
- [ ] Clarify quickly so the session keeps moving
- [ ] Skip the question and return to it later
- [x] Ask what they would assume if you were not there, and log a misread
- [ ] End the session, since the survey is not ready

**Why:** Real respondents have nobody to ask. Their assumption is the data you need, and the ambiguity belongs in the log.

### Q2. Only one of five participants could not answer a question about last year's spending. Under the rule, what happens?
- [ ] Nothing, because one flag is below the two-person threshold that triggers a revision
- [ ] The participant is replaced with a better-informed one
- [ ] The question is made required so people try harder
- [x] The question is revised or cut, because a single cannot-answer code is enough

**Why:** One in five unable to answer suggests a large share of final responses would be guesses, and guesses are indistinguishable from knowledge in the data.

### Q3. Your soft launch shows question 5 losing three times as many respondents as any other. The think-aloud sessions flagged nothing there. What is the best reading?
- [x] Something about question 5 is costly in real conditions, so revise it before the main send
- [ ] The soft-launch sample was unlucky, and since the sessions found nothing the survey can be sent as it is
- [ ] The think-aloud sessions were run incorrectly
- [ ] Drop-off is normal and cannot be reduced

**Why:** Observed sessions hide fatigue and effort because participants feel obliged to continue. Abandonment data from a real send catches what the sessions cannot.
