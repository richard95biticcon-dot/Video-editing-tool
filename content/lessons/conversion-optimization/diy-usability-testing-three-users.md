---
id: "conversion-optimization/diy-usability-testing-three-users"
title: "Three Users and a Morning: Run Usability Tests That Catch What Analytics Cannot"
track: "conversion-optimization"
module: 7
order: 3
level: "intermediate"
summary: "Run a three-person usability test on your conversion path with a scenario template and a severity score that turns what you watched into a ranked fix list."
objectives:
  - "Write a task scenario that tests the conversion goal without leading the participant"
  - "Score each observed problem by severity and rank the fixes"
  - "Decide which findings a usability test can settle and which still need a controlled test"
builds_on:
  - "Steve Krug — Rocket Surgery Made Easy: a morning of testing with a few users, repeated regularly, fixing the worst problems first"
  - "Jakob Nielsen and Thomas Landauer — research modelling how many usability problems each additional test user reveals"
tags: ["usability-testing", "low-traffic", "conversion-research", "user-research", "qualitative-research"]
updated: "2026-12"
---

## The Core Idea

Analytics tells you that forty percent of people leave on step two. It cannot tell you that they leave because the date picker opens on the wrong month. Watching three people attempt the task out loud shows you the cause within an hour, at any traffic level. The skill is not in the watching. It is in asking for the right task and ranking what you saw without bias.

## The Baseline

Steve Krug's *Rocket Surgery Made Easy* strips usability testing down to something a non-specialist can run. Set aside one morning on a regular schedule. Bring in three people, one at a time. Give each a few tasks, ask them to think aloud, and stay quiet. Have colleagues observe, then meet straight afterwards and agree on the most serious problems to fix before the next round. He argues for recruiting loosely rather than hunting for perfect matches, and for making the smallest change that removes a problem instead of redesigning.

The reasoning behind small numbers comes from Jakob Nielsen and Thomas Landauer, whose research modelled how problems surface as users are added. The first few participants reveal a large share of the problems, and each additional one mostly repeats what you have already seen. Several small rounds with fixes in between therefore beat one large study.

## The Upgrade

Krug's method is general-purpose. Pointed at a conversion path, it needs three additions and one honest limit.

### 1. A scenario template tied to the conversion goal

Most home-made tests fail at the task wording. "Click Book Now and fill in the form" tests reading, not the page. A scenario gives a motive and an end state, and never uses the words on your buttons:

```text
SITUATION: You [realistic circumstance that creates the need].
GOAL:      Using this site, [the outcome they want, in everyday words].
CONSTRAINT: [One real-world detail they must respect: budget, date, person].
STOP WHEN: [An observable end state, one click before any real commitment].
```

The constraint matters. It forces the participant to use the parts of the page where decisions are made, such as options, prices and dates.

### 2. A severity score

After a session, the problem everyone remembers is the funniest one. Score instead:

```text
severity = participants who hit the problem x impact

impact 3 = blocked: could not finish, or gave up
impact 2 = struggled: finished after errors, backtracking or a workaround
impact 1 = noticed: commented or hesitated, but was not slowed
```

With three participants the scale runs from 1 to 9. Fix everything scoring 6 or more before the next round. Scores of 3 to 5 go on the list. Scores of 1 or 2 are noted and left.

### 3. Rules for remote unmoderated sessions

Recorded sessions where people test alone are cheap and quick, but nobody is there to rescue a confusing task. So:

- **Pilot with one person first.** If they misread the scenario, everyone will.
- **Write the prompt to think aloud into every task**, since no one can remind them.
- **Add one question after each task:** "What, if anything, nearly made you stop?"
- **Screen with a behaviour question**, not a demographic one, for example whether they have done this kind of task in the past year.
- **Tell them not to enter real payment or personal details**, and give test details where a form demands them.

### The limit

A usability test finds where people get stuck. It does not tell you which message persuades best. Three people preferring headline A is three opinions, and participants who are paid to complete a task are not deciding whether they want your product. So the rule is: **usability sessions can replace an A/B test for fixing obstacles, never for choosing between value propositions, offers or prices.** Those still need a controlled test, or the methods in "Too Little Traffic to Test? A Decision Tree for What to Do Instead".

## How to Apply It

1. **Pick one path and one conversion goal.** Write two or three scenarios with the template.
2. **Recruit three people** who could plausibly have the need. Schedule 30 to 40 minutes each.
3. **Open with one line:** you are testing the site, not them, and nothing they say will offend you.
4. **Stay silent while they work.** If they go quiet, ask only "What are you thinking?" Never explain the page.
5. **Log each problem as it happens:** step, what they did, what they said, impact 1, 2 or 3.
6. **Score immediately after the last session**, merging duplicates and multiplying by participants affected.
7. **Assign the fixes scoring 6 or more** to a named person with a date, and book the next round.

## Worked Example

*Hypothetical business; details are illustrative.* Willowbrook Veterinary Clinic takes appointments through an online booking flow. Many visitors start a booking and few finish. Practice manager Catalina runs a morning of testing with three pet owners recruited from a local community group.

Her scenario:

```text
SITUATION: Your cat has been scratching one ear for three days.
GOAL:      Using this site, arrange for a vet to look at her.
CONSTRAINT: You work until 5pm on weekdays and this would be your first visit.
STOP WHEN: You reach the screen that asks you to confirm.
```

What she logs:

| Problem | Hit by | Impact | Severity |
| --- | --- | --- | --- |
| Appointment types use clinic terms ("Consult A", "Recheck"); nobody knew which to choose | 3 | 2 | 6 |
| Calendar shows only weekday mornings unless a small "more times" link is tapped; two gave up looking for an evening slot | 2 | 3 | 6 |
| New-client form asks for a microchip number as a required field | 1 | 3 | 3 |
| One participant disliked the stock photo on the home page | 1 | 1 | 1 |

Two fixes score 6: rename the appointment types in owners' words ("My pet is unwell", "Vaccination", "Follow-up visit") and show all available times by default. Both ship that week. The microchip field goes on the list. The photo comment is noted and left.

One participant also said the clinic should lead with its low prices. Catalina records it as an opinion, not a finding. Which promise to lead with is a persuasion question this method cannot answer.

## Common Mistakes

- **Writing tasks in the interface's own words.** That turns the test into a word hunt. Describe the situation and the outcome.
- **Helping when they struggle.** The struggle is the data. Wait, then ask what they are thinking.
- **Ranking by memorability.** Use the severity score, calculated the same day.
- **Treating stated preferences as results.** "I like this one better" is not evidence of what converts.
- **Testing once.** One round finds the first layer of problems. Fix, then run another round on the repaired path.

## Action Step

Write one scenario for your main conversion path using the four-line template. Read it to a colleague or friend who does not work on the site and ask them to repeat back what they have been asked to do. If they use any word from your buttons or menus, rewrite it until they do not.

## Quiz

### Q1. In a three-person test, one participant could not complete checkout because the postcode field rejected a valid format. The other two had no trouble. What is the severity score and what follows?
- [ ] 9; fix before the next round
- [ ] 1; note and ignore
- [ ] 6; fix before the next round
- [x] 3; add it to the fix list and check analytics for how many visitors use that format

**Why:** One participant times impact 3 is 3, which places it on the list. A blocking defect seen once deserves a quick check of how common the condition is.

### Q2. All three participants say they prefer a version of the page that leads with "Save time" over one that leads with "Save money". What should you conclude?
- [ ] The "Save time" message will convert better
- [x] You have three opinions; choosing between messages needs a controlled test or another method
- [ ] The "Save money" message should be removed
- [ ] Recruit three more people to confirm the preference

**Why:** Usability sessions reveal where people get stuck, not which promise persuades buyers. Stated preferences from participants who are not really deciding are not conversion evidence.

### Q3. Which task wording will produce the most useful session for a hotel booking path?
- [x] You are visiting your sister for her birthday on a weekend next month and need somewhere to stay for two nights under a set budget; arrange it and stop at the confirmation screen
- [ ] Click Check Availability, choose a Deluxe Room and press Reserve
- [ ] Have a look around the site and tell us what you think
- [ ] Find the booking form and tell us whether it is easy to use

**Why:** It supplies a motive, a constraint and an end state without naming interface labels, so the participant has to find and use the page the way a real visitor would.
