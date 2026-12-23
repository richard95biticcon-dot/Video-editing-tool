---
id: "customer-research/decision-personas-evidence-backed"
title: "Personas People Actually Use: The One-Page Decision Persona With a Delete Test"
track: "customer-research"
module: 6
order: 4
level: "intermediate"
summary: "Build a one-page persona where every line cites its source, changes a marketing decision or gets deleted, and carries a review date so it never outlives its evidence."
objectives:
  - "Draft a one-page decision persona in which each field states its evidence source"
  - "Apply the delete test to remove any line that does not change targeting, message, offer or channel"
  - "Mark assumptions explicitly and set a review date and retirement conditions for the persona"
builds_on:
  - "Alan Cooper — The Inmates Are Running the Asylum: personas as specific archetypes built from research into users' goals"
tags: ["personas", "synthesis", "evidence", "targeting", "research-artifacts"]
updated: "2026-12"
---

## The Core Idea

A persona earns its place only if someone consults it before making a decision. Most do not get consulted, because they are full of details that feel human and decide nothing. Strip the page down to lines that are backed by evidence and that would change what you target, say, offer or where you show up, and it becomes a working document.

## The Baseline

Alan Cooper introduced personas in *The Inmates Are Running the Asylum* as a tool for software design. His observation was that teams designing for "the user" end up designing for an elastic figure who conveniently wants whatever the team wants to build. The remedy was to define a specific, named, fictional archetype, drawn from research into real users and centered on that person's **goals**, and then design for that one person.

Two parts of the original idea are often forgotten. The persona was meant to come from research, not from a brainstorm. And its core was goals and behavior, with personal detail added only to make the archetype easy to remember and hard to stretch.

## The Upgrade

When personas moved from design teams to marketing teams, the memorable detail took over. A typical marketing persona has a stock photo, an age, a salary, a favorite coffee order and a list of brands she loves, most of it invented in a workshop. Nobody can tell which lines are evidence, so nobody trusts any of them, and the page sits untouched in a shared folder.

The decision persona applies four rules.

### Rule 1: every line cites a source

Each line ends with a tag showing where it came from.

| Tag | Meaning |
| --- | --- |
| `[I: 7/12]` | Interviews, with distinct customers out of total |
| `[S: n=140]` | Survey, with respondent count |
| `[B]` | Behavioral data: purchases, analytics, support logs |
| `[A]` | Assumption, not yet checked |

### Rule 2: the delete test

For each line ask: **if this were different, would we change our targeting, message, offer or channel?** If the answer is no, delete the line. If yes, write which of the four it changes.

### Rule 3: assumptions stay visible

You will rarely have evidence for everything. Keep a useful guess if it passes the delete test, but tag it `[A]` and limit assumptions to roughly a quarter of the lines. Above that, you have a hypothesis sheet, and the honest next step is more research.

### Rule 4: a review date and retirement conditions

Put a date at the top, usually three to six months out or the next major launch, plus the specific evidence that would force a rewrite.

### The template

```text
PERSONA NAME (a job, not a person):
Based on: [n interviews, dates] [other sources]      Review by: [date]

SITUATION AND TRIGGER      -> changes: target / channel
- ...  [source]
OUTCOME WANTED             -> changes: message
- ...  [source]
ALTERNATIVES CONSIDERED    -> changes: message / offer
- ...  [source]
ANXIETIES AND BARRIERS     -> changes: offer / proof
- ...  [source]
WHERE THEY LOOK AND ASK    -> changes: channel
- ...  [source]
WORDS THEY USE             -> changes: copy
- "..."  [source]

RETIRE OR REWRITE IF: [specific contradicting evidence]
```

There is no photo field and no age field. If an attribute helps you find these people, put it under situation with a source, as covered in Segment by Job, Find by Demographics.

## How to Apply It

1. **Pick one segment** you have real evidence for. One persona per segment; do not build more personas than you have distinct messages.
2. **Fill the template from your counted themes and quote bank**, adding a source tag to every line as you write it.
3. **Run the delete test line by line.** Next to each survivor, note which decision it changes.
4. **Tag the gaps** you filled by guessing as `[A]` and count them. If they pass a quarter of the page, list the research that would replace them.
5. **Write the retirement conditions**: two or three observations that would mean the persona is wrong.
6. **Set the review date** and put it in a calendar with an owner's name.
7. **Use it visibly.** Open the page at the start of the next brief and cite the line that drives each choice.

## Worked Example

*Hypothetical business; numbers are illustrative.* Northgate Data Academy sells a $2,400 part-time data analytics course, taught in the evenings over 16 weeks. Its existing persona is "Career-Change Chloe, 29, loves yoga and oat lattes, earns $48,000, wants a better future."

The marketing lead runs the delete test. Yoga, lattes and the name change nothing. "Wants a better future" would be true of anyone. Age and salary have no source. Almost the whole page goes.

She rebuilds from 11 interviews with recent enrollees and a survey of 90 applicants:

```text
PERSONA: Stuck in a reporting-heavy role, wants an analyst title
Based on: 11 interviews (Sept-Oct), applicant survey n=90   Review by: 30 April

SITUATION AND TRIGGER
- Already builds spreadsheets for their team; applied after being passed
  over for an internal analyst opening  [I: 7/11]  -> target, message
OUTCOME WANTED
- An internal move within a year, not a new employer  [I: 8/11]  -> message
ALTERNATIVES CONSIDERED
- Free video courses, started and abandoned  [I: 9/11]  -> message, offer
ANXIETIES AND BARRIERS
- Doubt they can keep up alongside a full-time job  [I: 6/11; S: n=90,
  most-selected concern]  -> offer
- Employer may pay part of the fee  [A]  -> offer
WHERE THEY LOOK AND ASK
- Asked a colleague already working as an analyst  [I: 5/11]  -> channel
WORDS THEY USE
- "I'm the spreadsheet person but I don't have the title"  [I]

RETIRE OR REWRITE IF: under half of the next cohort's applicants are
already in reporting roles, or most say they want to change employer.
```

The page now drives choices. The lead message shifts from "start a new career" to earning the analyst title where you already work. The offer adds a sample weekly schedule and a catch-up policy for missed sessions. A referral prompt goes to graduates. The single assumption becomes a question on the next application form.

## Common Mistakes

- **Building the persona in a workshop.** A room's consensus is not research. Fill the page from evidence, alone, then invite challenge.
- **Keeping lines because they add colour.** Colour that decides nothing crowds out the lines that do. Delete it.
- **Hiding assumptions among facts.** One discovered invention discredits the page. Tag every guess.
- **Never revisiting it.** Markets and products shift. An undated persona slowly becomes fiction.

## Action Step

Open your current persona, or write down the customer description your team uses informally. Put a source tag at the end of every line, using `[A]` wherever you cannot name one. Then strike through each line that fails the delete test and count what remains.

## Quiz

### Q1. A persona line reads "Listens to business podcasts on her commute [A]." Under what condition should it stay on the page?
- [ ] If it makes the persona feel more like a real person
- [ ] If the team agrees it sounds plausible
- [x] If it would change a channel decision, and it stays tagged as an assumption until checked
- [ ] Under no condition, because assumptions are never allowed

**Why:** A line survives only if it changes a decision; assumptions are allowed in limited number when visibly tagged and scheduled for checking.

### Q2. After tagging, eight of a persona's twelve lines are marked `[A]`. What is the right conclusion?
- [x] It is a hypothesis sheet, and the next step is research to replace the assumptions
- [ ] It is ready to use because most personas are like this
- [ ] The tags should be removed so the team trusts the page
- [ ] The four evidenced lines should be deleted for consistency

**Why:** When assumptions outnumber evidence, the honest label is hypothesis, and decisions should wait on or be limited to cheap tests.

### Q3. Six months after writing a persona whose trigger is "passed over for promotion", most new buyers say they enrolled after a layoff. What should happen?
- [ ] Nothing, since personas are fictional anyway
- [ ] Add the layoff as an extra hobby-style detail
- [ ] Average the two triggers into one line
- [x] Apply the retirement conditions: rewrite the persona or build a second one if the message and offer differ

**Why:** Contradicting evidence on a decision-changing line is exactly what the review date and retirement conditions exist to catch.
