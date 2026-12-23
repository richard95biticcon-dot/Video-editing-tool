---
id: "marketing-automation/ask-enrich-or-infer"
title: "Fill In Lead Data Without Longer Forms: Ask, Enrich or Infer"
track: "marketing-automation"
module: 7
order: 5
level: "advanced"
summary: "Use a decision table to choose how each lead data point is collected, cut fields that drive nothing, and flag how much each value can be trusted."
objectives:
  - "Decide for each data point whether to ask for it, enrich it or infer it"
  - "Apply a data-minimization rule that removes fields which drive no route, score or message"
  - "Add a confidence flag so enriched and inferred values are never treated like declared ones"
builds_on:
  - "Established practice: progressive profiling and third-party data enrichment"
tags: ["data-enrichment", "progressive-profiling", "lead-data", "data-minimization", "privacy"]
updated: "2026-12"
---

## The Core Idea

Every piece of lead data has a cheapest honest way to get it. Some things only the person can tell you, some are public facts about their company, and some show up in what they do. Match each field to its best method, collect nothing you will not use, and record how sure you are of each value.

## The Baseline

Two established practices address the tension between wanting more data and wanting shorter forms. Neither has a single originator.

**Progressive profiling** spreads questions over time. The first form asks for very little. On later visits or interactions, already-known fields are hidden and one or two new questions appear, so a profile builds gradually without any one form feeling long.

**Third-party enrichment** fills fields from outside sources. You supply an email address or company domain, and a data provider returns attributes such as company size, industry or location. The lead types less and the record arrives fuller.

Both work. Used without rules, both also create problems: profiles stuffed with fields nobody uses, guesses sitting in the CRM looking like facts, and personal data collected with no clear purpose.

## The Upgrade

Three additions turn the two practices into a system: a decision table, a minimization test and a confidence flag.

### The decision table

For each data point, ask the questions in order and stop at the first yes.

| Question | Method | Typical fields |
| --- | --- | --- |
| Does only the person know it? | **Ask** | Goal, timeline, current solution, budget, role in the decision |
| Is it a public fact about a business? | **Enrich** | Company size, industry, location, website technology |
| Does their behavior show it? | **Infer** | Topic of interest, product line, urgency, preferred channel |
| None of the above? | **Do not collect** | Anything you would be guessing or prying for |

Asking is the most expensive method for the lead, so spend it on what cannot be obtained any other way. A person's intent and situation live only in their head; no provider can sell you their timeline. The lesson Let Leads Qualify Themselves by Asking Instead of Guessing From Clicks covers how to word those questions.

Enrichment suits business facts. Be much more careful with enrichment about individuals: personal attributes bought without the person's knowledge raise legal and trust issues. Privacy rules vary by country, and this is education, not legal advice.

### The minimization test

Before a field earns a place, complete this sentence:

```text
We collect [field] so that we can [route / score / message] by doing [specific rule].
```

If you cannot name the rule, cut the field. "It might be useful" fails. This keeps forms short, keeps enrichment bills down, and means that if a lead asks why you hold something about them, you have an answer.

### The confidence flag

Give each important field a companion field recording how the value was obtained:

| Flag | Meaning | What it may drive |
| --- | --- | --- |
| Declared | The person told you | Routing, scoring, personalized wording |
| Enriched | A provider supplied it | Routing and scoring; not stated back to the person as fact |
| Inferred | Deduced from behavior | Content selection and soft scoring only |

Two rules follow. First, **declared always overrides**: an enriched or inferred value never overwrites something the person said, and a declared answer replaces either. Second, **stage the asks** to confirm what matters. If an enriched company size is about to decide whether a lead gets a sales call, confirm it with one question at the booking step.

Store a "last verified" date alongside enriched values. Company facts go out of date, and a date lets you see how old a value is.

## How to Apply It

1. **List every field** on your forms and every field your enrichment tool fills.
2. **Run the minimization test** on each. Cut what fails.
3. **Sort the survivors** with the decision table into ask, enrich or infer.
4. **Stage the asks.** First form: only what is needed to respond and route. Second interaction, such as booking: one or two questions that qualify. Later: questions that personalize.
5. **Create the confidence and last-verified fields** for values that drive routing or scoring.
6. **Set the override rule** in your CRM or integration so declared values are protected from overwrite.
7. **Measure** form completion rate and the share of routed leads later corrected by sales. A rising correction rate means an enriched or inferred field is being trusted too much.

## Worked Example

*Hypothetical business; numbers are illustrative.* Wrenwick sells maintenance-scheduling software to companies that run vehicle fleets. Its demo request form has eleven fields, and the marketing lead suspects the length is costing requests.

She runs the minimization test. "Job title," "country," "how did you hear about us" and "number of depots" fail: no rule uses them. Seven fields remain and are sorted:

| Field | Method | Rule it drives |
| --- | --- | --- |
| Work email, name | Ask, first form | Needed to respond |
| Fleet size | Ask, first form | Under 20 vehicles goes to self-serve; 20 or more goes to sales |
| Current system | Ask, at booking | Chooses which comparison the rep prepares |
| Timeline | Ask, at booking | Sets follow-up cadence |
| Industry | Enrich from domain | Selects the case study in the follow-up email |
| Vehicle type interest | Infer from pages viewed | Selects demo emphasis |

Fleet size stays an ask even though a provider offers employee counts, because headcount does not reveal how many vehicles a company runs. Only the buyer knows.

The form drops from eleven fields to three. Industry is stored with the flag "Enriched," so the follow-up email shows a haulage case study without saying "as a haulage company." When a lead tells the rep they are in municipal services, the rep updates the field, the flag becomes "Declared," and the next sync cannot overwrite it.

## Common Mistakes

- **Asking for what you could look up.** Do not spend a form field on company industry when the domain reveals it. Save asks for intent.
- **Enriching what only the person knows.** A purchased guess at budget or timeline is fiction. Ask.
- **Treating inferred interest as a declared need.** One page view is weak evidence. Let it choose content, not trigger a sales call.
- **Playing enriched data back as fact.** If it is wrong, you look careless or intrusive. Use it quietly.
- **Keeping fields "just in case."** Each unused field is cost and risk. Apply the test and cut.

## Action Step

Take your main lead form and write the minimization sentence for every field on it. Cross out each field where you cannot name a specific rule. For those that remain, write A, E or I beside each, and note which asks could move to a later step.

## Quiz

### Q1. You want to know whether a lead plans to buy this quarter or next year. Which method fits?
- [ ] Enrich it from a data provider
- [x] Ask, because only the person knows their timeline
- [ ] Infer it from the number of emails opened
- [ ] Leave it out, since it cannot be known

**Why:** Timeline is intent that lives in the buyer's head. Providers cannot supply it and behavior only hints at it, so it earns one of your scarce asks.

### Q2. An enrichment tool reports a lead's company has 500 employees, but the lead wrote "12 people" on your booking form. What should the CRM hold?
- [ ] 500, because a professional data provider is more reliable than a number typed into a form
- [ ] An average of the two values
- [ ] Both values in the same field
- [x] 12, flagged as declared and protected from being overwritten

**Why:** Declared values override enriched ones. The person is the best source for their own situation, and the flag stops the next sync from reverting it.

### Q3. A colleague wants to add "favorite social network" to the signup form because it might be interesting later. How does the minimization test apply?
- [ ] Add it, since more data is always better
- [ ] Add it but make it optional, so it costs nothing in completion and the data is there if needed
- [x] Leave it out unless you can name the route, score or message it will drive
- [ ] Buy it from an enrichment provider instead

**Why:** A field earns its place only when a specific rule uses it. "Might be interesting" names no rule, and getting it by another method does not fix that.
