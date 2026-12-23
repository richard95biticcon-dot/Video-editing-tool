---
id: "email-marketing/two-field-personalization-role-and-goal"
title: "Personalize With Two Fields: Who They Are and What They Want Right Now"
track: "email-marketing"
module: 5
order: 3
level: "intermediate"
summary: "Collect a role and a current goal for each subscriber, vary only three parts of an email with them, and prove the lift against a generic control before adding more."
objectives:
  - "Choose a role field and a goal field and collect both from clicks and one question"
  - "Write an email that varies only the opening line, the example and the call to action"
  - "Run a control-group test and apply a stop rule before adding a third field"
builds_on:
  - "Brennan Dunn — This Is Personal: segment by who subscribers are and what they need, then tailor the message"
  - "Established direct-marketing practice: the control group that receives the unchanged version"
tags: ["personalization", "segmentation", "dynamic-content", "control-group", "email-copy"]
updated: "2026-12"
---

## The Core Idea

Putting a first name in the subject line is not personalization. Personalization means the email is about the reader's situation, and you need only two facts to do that well: what kind of person they are and what they are trying to achieve this quarter. Two fields, used in three places, will do more than twenty fields nobody maintains.

## The Baseline

In *This Is Personal*, Brennan Dunn argues that the one-size-fits-all broadcast leaves most of email's value unused. His approach is to learn two things about each subscriber, who they are and what they need, and to store those as data. You gather it by asking directly, with short surveys and clickable choices, and by observing behavior, such as which links someone clicks. Then the same underlying email is adapted so each group reads language, examples and offers that fit them.

The logic is that this is closer to how a good salesperson works. Nobody gives the identical pitch to a solo freelancer and a department head; they adjust on the fly. Segmented, tailored email does the adjusting at scale.

## The Upgrade

The method works, and it has a failure mode: it never tells you when to stop. Fields multiply, every email grows conditional branches, and a three-role by four-goal grid means twelve versions to write and check. The effort balloons while nobody verifies that the tailored version beats the plain one. Three constraints fix that.

### 1. Two fields only, each with two to four values

- **Role:** who they are, in terms that change what you would say. Example values: owner, manager, practitioner.
- **Goal:** what they want right now. Example values: get more customers, save time, cut costs.

A value earns its place only if you would write a different sentence for it.

### 2. Three slots, and nothing else

Vary only the parts where relevance is decided:

| Slot | What changes | Driven by |
| --- | --- | --- |
| Opening line | The situation you name | Role |
| Example | The case, number or scenario in the middle | Goal |
| Call to action | The next step and its link | Goal |

The subject line, the main argument and the sign-off stay the same for everyone. Each slot also needs a **default** for subscribers with no data, and the default must read as a complete, sensible email.

### 3. A control group and a stop rule

Before each personalized send, set aside a random share of subscribers who have both fields filled, 20 percent is a workable start, and send them the default version. Compare the two groups on clicks per delivered email, and on revenue per recipient if the email sells.

**Stop rule:** run the comparison across at least four sends. If the personalized version does not beat the control on clicks or revenue in most of them, do not add a third field. Improve the two fields you have, or the default copy, first. If it does win clearly, you have earned the right to test one more.

One caution: use data people knowingly gave you or actions they took in your emails. Referring to things they did not expect you to know feels like surveillance, not service.

## How to Apply It

1. **Define the fields.** Write your role values and goal values, then test each by drafting one sentence you would only say to that value.
2. **Collect the goal by click.** In your next email, ask one question with each answer as a link that tags the subscriber. The lesson "Ask One Question on Day One: Sort New Subscribers With a Single Click" covers the mechanics.
3. **Infer the role where you can** from signup source, the lead magnet chosen or the product bought, and ask where you cannot.
4. **Check coverage.** If fewer than about a third of subscribers have both fields, keep collecting before you build.
5. **Write the default email first,** then the variant lines for each slot. Keep them in a simple grid.
6. **Hold out the control group,** send, and log clicks per delivered for each group.
7. **Apply the stop rule** after four sends.

## Worked Example

*Hypothetical business; numbers are illustrative.* Slotwise sells appointment-scheduling software to physiotherapy and dental clinics. Its list holds 6,400 trial users and leads.

**Fields.** Role: clinic owner or practice manager. Goal: reduce no-shows or fill empty slots. A click question in the welcome sequence, plus the job title captured at trial signup, fills both fields for 2,800 people.

**The email** announces a new reminder feature. The grid:

```text
OPENING (role)
  owner:    "An empty chair costs you the same rent as a full one."
  manager:  "You are the one who makes the calls when the 2pm does not turn up."
  default:  "A missed appointment is hard to get back."

EXAMPLE (goal)
  no-shows:    a clinic with 40 bookings a day sending two reminders, 24h and 2h before
  empty slots: a clinic offering cancelled slots to its waiting list automatically
  default:     a one-line summary of both

CALL TO ACTION (goal)
  no-shows:    "Turn on two-step reminders (3 minutes)"
  empty slots: "Set up your waiting list (5 minutes)"
  default:     "See both features"
```

**Test.** Of the 2,800 with both fields, 560 are randomly held as the control and get the default. The 2,240 personalized emails draw 202 clicks, 9.0 percent. The control draws 34 clicks, 6.1 percent. Over the next three feature emails the personalized version wins twice more and ties once.

**Decision.** The stop rule is passed, so the team tests a third field, clinic size, on the same terms. Had the results been level, they would have rewritten the default instead.

## Common Mistakes

- **Starting with the fields your platform makes easy.** First name and city rarely change what you would say. Pick fields that change the argument.
- **Personalizing the whole email.** Twelve full versions cannot be proofread. Confine changes to the three slots.
- **Forgetting the default.** A blank slot or a visible placeholder is worse than no personalization. Preview the no-data version every time.
- **Comparing against last month's email.** Different topic, different day, different result. Only a random control on the same send isolates the effect.
- **Letting the goal field go stale.** What someone wanted a year ago may be solved. Re-ask every few months with the same click question.

## Action Step

Write your two fields and their values on one page. Then take your most recent broadcast and rewrite only its opening line for each role value, plus a default. If you cannot write clearly different lines, your role values are wrong; revise them until you can.

## Quiz

### Q1. After four sends, your personalized version and the generic control have almost identical click and revenue numbers. What should you do next?
- [ ] Add a third field to make the personalization stronger
- [ ] Personalize the subject line and sign-off as well
- [ ] Remove the control group so the whole list gets the tailored version
- [x] Hold at two fields and improve the field values or the default copy

**Why:** The stop rule says more data is not justified until two fields prove a lift. Level results point to weak field choices or variant copy, not too little personalization.

### Q2. Which pair of fields best fits the two-field approach for a bookkeeping firm?
- [x] Business type (sole trader or company) and current goal (clear a backlog or get ready for tax season)
- [ ] First name and city, since both are already on the signup form and every platform can merge them into a subject line
- [ ] Email provider and device used
- [ ] Signup date and number of emails opened, which the platform records without asking anyone

**Why:** A good role field and goal field each change what you would write. The other pairs are easy to collect but would not alter the opening, the example or the call to action.

### Q3. Only 15 percent of your list has both fields filled. What is the right move?
- [ ] Send the personalized email anyway and leave empty slots blank
- [ ] Fill the gaps by inferring role and goal from each address's domain, then send the personalized version to all
- [x] Keep collecting with a click question and send everyone the default meanwhile
- [ ] Delete subscribers who have not answered

**Why:** With thin coverage the variants reach too few people to matter or to test. A well-written default serves everyone while the click question fills the fields.
