---
id: "persuasion-psychology/active-choice-ask-instead-of-presuming"
title: "Active Choice: Ask the Question Instead of Deciding for Them"
track: "persuasion-psychology"
module: 6
order: 3
level: "intermediate"
summary: "Use a three-question rule to pick between a default, a required choice and plain opt-in, then write a fair two-option prompt that states what each answer leads to."
objectives:
  - "Distinguish opt-in, default and required active choice and say what each costs the customer"
  - "Choose between the three using preference spread, stakes and the need for later engagement"
  - "Write a two-option prompt that describes both consequences factually, without confirmshaming"
builds_on:
  - "Punam Anand Keller, Bari Harlam, George Loewenstein and Kevin Volpp — enhanced active choice"
  - "Richard Thaler and Cass Sunstein — Nudge: required choice as an alternative to defaults"
tags: ["active-choice", "choice-architecture", "confirmshaming", "opt-in", "consent"]
updated: "2026-12"
---

## The Core Idea

Between "we decided for you" and "find the option yourself if you care" sits a third design: stop the customer
for a moment and make them answer. A required choice tends to produce more participation than plain opt-in, and
unlike a default, the yes is one the person gave themselves. It works only if both answers are
described honestly.

## The Baseline

There are three ways to offer something optional:

- **Opt-in:** nothing happens unless the customer seeks it out. Many people who would have wanted it never act.
- **Default (opt-out):** it happens unless the customer objects. Uptake is high, but some people are enrolled in
  something they did not want or notice.
- **Required (active) choice:** the customer cannot continue without picking yes or no.

In *Nudge*, Richard Thaler and Cass Sunstein present required choice as the alternative when a default feels too
presumptuous or when people's needs vary too much for one setting to fit.

Punam Anand Keller, Bari Harlam, George Loewenstein and Kevin Volpp added a refinement they called **enhanced
active choice**. Working on decisions such as getting a flu shot and enrolling in automatic
prescription refills, they compared plain opt-in with a forced yes-or-no, and with a version whose wording
also reminded the person what they would give up by declining. The forced choice outperformed opt-in, and the
version that spelled out the stakes did better still. Part of that evidence is stated intentions, not behavior.

## The Upgrade

The research shows that asking works. Two gaps remain: when to ask, and how to word the question without sliding
into pressure.

### When to ask: the three-question rule

| Question | If the answer is low | If the answer is high |
| --- | --- | --- |
| **Spread:** how much do customers' preferences differ? | Most want the same thing | People split, and you cannot predict who wants what |
| **Stakes:** how costly is the wrong setting for the customer (money, data, commitment)? | Trivial, easy to undo | Real cost, or hard to reverse |
| **Engagement:** does the customer need to remember and act on this choice later? | No, it runs by itself | Yes, they have to show up, pay or use it |

- **All three low:** use a default, chosen with the test in "Defaults: Pre-Select the Option an Informed Customer
  Would Choose".
- **Any one high:** use a required choice.
- **Stakes high and the option benefits mainly you** (marketing consent, data sharing, paid add-ons): use plain
  opt-in, unticked. A forced question on every page about things customers rarely want is its own kind of nagging.

Required choice adds a stop to the flow, so as a working limit use one per flow.

### How to ask: the fair two-option template

```text
[Neutral question naming the decision]

( ) Yes — [what will happen], [what it costs or commits them to], [how to change it later]
( ) No  — [what will happen instead], [what they will need to do themselves, if anything]
```

Four rules for filling it in:

1. **Both options state facts, in the same tone and at similar length.**
2. **Neither option is pre-selected**, and both look the same: same size, same colour, same kind of button.
3. **The no option describes a consequence, never a character.** "No, I will arrange it myself" is fair. "No, I
   don't care about my health" is **confirmshaming**: wording that makes declining feel like a confession.
4. **Every consequence must be true and proportionate.** If the real downside of "no" is minor, say so or say nothing.

This is the line the enhanced version runs close to. Reminding someone of a real cost is information.
Inflating that cost, or attaching guilt to it, is pressure.

**The swap test:** read the "no" option aloud as if you were the customer saying it to a friend. If it sounds
like something a reasonable person would say, it passes.

## How to Apply It

1. **List the optional decisions** in one flow: reminders, renewals, add-ons, plans, consents.
2. **Score each** low or high on spread, stakes and engagement, and assign default, required choice or opt-in.
3. **Pick the one that most deserves a required choice** and place it where the customer has the information to answer.
4. **Write both options with the template** and run the swap test on the "no".
5. **Measure three things:** the share choosing yes, flow completion compared with before, and follow-through
   (did the people who said yes actually show up, use it or keep it).

## Worked Example

*Hypothetical business; numbers are illustrative.* Larchmont Family Dental wants patients to return for a check-up
every six months. Today the front desk says "call us when you're due", which is opt-in. About 35% of patients
come back within eight months.

The practice manager scores the decision. Spread: high, since some patients want a fixed slot and others have
unpredictable rotas. Stakes: low to moderate. Engagement: high, because a booking only matters if the patient
turns up. One high answer is enough, so a silent default booking is ruled out; it would also fill the diary with
no-shows. Required choice it is.

The check-out script and the screen on the reception tablet become:

```text
Your next check-up is due in June. How would you like to handle it?

( ) Book it now — we hold a slot the week of 8 June, text you two weeks
    before, and you can move it free of charge up to 48 hours ahead.
( ) I'll book later — we won't hold a slot. We'll send one reminder in
    May, and June appointments are usually booked about three weeks out.
```

The first draft of the second option read "No thanks, I'll risk it." It failed the swap test and was replaced.
The three-week figure is the practice's own booking lead time, so it is a true consequence.

The manager tracks the share choosing each option, attendance among those who booked, and the eight-month return
rate, compared with the same months a year earlier.

## Common Mistakes

- **Forcing a choice on everything.** Five mandatory questions make a checkout feel like an interrogation. Keep
  required choice for decisions with a high score.
- **Unequal buttons.** A bright "Yes" beside a faint text link for "No" is a default in disguise. Match them.
- **Dramatizing the downside.** If saying no costs little, do not write it as a danger.
- **Counting only the yes rate.** A pressured yes shows up later as no-shows and cancellations. Track follow-through.

## Action Step

Find one place where you currently say some version of "let us know if you want this". Rewrite it as a
two-option prompt using the template, then read the "no" option aloud as the customer. Edit until it passes the
swap test, and send both versions to a colleague for a second opinion.

## Quiz

### Q1. A fitness studio wants members to choose a class reminder setting. Almost every member wants reminders, the setting is free and can be switched off in one tap. Which design fits?
- [x] A default with reminders on, clearly shown and easy to change
- [ ] A required choice screen before the first booking
- [ ] Plain opt-in hidden in account settings
- [ ] A required choice with a warning about missed classes

**Why:** Spread, stakes and engagement are all low, so a well-chosen default serves members without adding a stop to the flow.

### Q2. Which "no" option passes the swap test?
- [ ] No, I prefer paying full price
- [ ] No, I'm fine with falling behind
- [x] No, keep me on the monthly plan at the current rate
- [ ] No, I don't want to protect my purchase against accidental damage

**Why:** It states the factual outcome in words a reasonable customer would use. The others attach a judgment to declining, which is confirmshaming.

### Q3. After switching to a required choice, 70% of customers pick "yes" to a setup call, but only a third of them attend. What should you check first?
- [ ] Whether to make the yes button larger
- [ ] Whether to remove the no option
- [ ] Whether to add a penalty for missed calls
- [x] Whether the prompt pressured people into a yes they did not mean, and whether it states what yes commits them to

**Why:** High yes with low follow-through suggests the question produced compliance, not commitment. The fix starts with a fairer, clearer prompt.
