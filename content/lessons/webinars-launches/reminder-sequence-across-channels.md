---
id: "webinars-launches/reminder-sequence-across-channels"
title: "Design a Reminder Sequence Where Every Message Adds a New Reason to Attend"
track: "webinars-launches"
module: 4
order: 4
level: "intermediate"
summary: "Plan reminders across email, calendar and consented text so each one carries a fresh reason to attend and the final prompts arrive when joining takes one tap."
objectives:
  - "Assign each reminder a job: raise motivation, raise ability, or prompt at the moment of action"
  - "Build a reminder timeline across email, calendar and consented SMS with one new reason per message"
  - "Read show-up rate by reminder channel without being fooled by self-selection"
builds_on:
  - "BJ Fogg — the Fogg Behavior Model: a behavior happens when motivation, ability and a prompt arrive at the same moment"
tags: ["reminders", "show-up-rate", "fogg-behavior-model", "sms", "email-sequences", "webinars"]
updated: "2026-12"
---

## The Core Idea

Most reminder sequences say the same thing three times: the event is coming. Repetition is not what gets someone into the room. A reminder works when it gives the person a reason they did not already have, or when it arrives at the exact minute they can act on it with no effort. Give every message one of those two jobs.

## The Baseline

BJ Fogg, who founded the Behavior Design Lab at Stanford, describes behavior with a compact model: a behavior occurs when **motivation**, **ability** and a **prompt** come together at the same moment. Motivation is how much the person wants to do it. Ability is how easy it is for them right then. The prompt is whatever says "do it now".

Two consequences follow. A prompt sent when motivation or ability is low fails, and may annoy. And when a behavior is not happening, Fogg's advice is to check the prompt first, then ability, and only then try to raise motivation, because making something easier is usually more reliable than making people want it more.

## The Upgrade

Applied to an event, the model says a reminder sent at 9 am for an 8 pm session cannot be a prompt: nobody can join yet. It can only build motivation or remove a barrier. And a "we are live" message that requires finding an old email and logging in has the timing right and the ability wrong. So sort every message by job, then put it on the channel that suits the job.

### The timeline

| When | Channel | Job | The new reason or fix it carries |
| --- | --- | --- | --- |
| At registration | Email + calendar file | Ability | Calendar entry with the join link in the location field and its own alert |
| 3 days before | Email | Motivation | One specific thing they will see, for example the problem you will solve live |
| 1 day before | Email | Motivation + ability | A short preparation task (two minutes) and what to have open |
| Morning of | Email | Motivation | A question attendees asked that you will answer, or what live attendees get that replay viewers do not |
| 1 hour before | SMS (consented) or email | Ability | "Starts in 1 hour. Link below. Works on your phone." |
| At start | SMS (consented) and email | Prompt | "We are starting now" plus the direct join link, nothing else |
| 10 minutes in | Email to non-joiners only | Prompt | "We have just begun the first section; you have not missed the main part" |

Rules that make the table work:

- **One new reason per message.** If you cannot name what a reminder adds, cut it.
- **The last two messages contain a link and almost nothing else.** One tap, no login hunt.
- **Stop when they join.** Suppress later prompts for anyone already in the session where your tools allow it.
- **Every reason must be true.** "Live attendees get the worksheet" only if replay viewers do not.

### Consent and opt-out

Text messages are more intrusive than email and, in many countries, more tightly regulated. Collect a mobile number with a separate, unticked, optional checkbox that says what you will send ("up to three text reminders for this event"). Include an opt-out instruction, honor it immediately, and do not reuse the number for other promotions. This is educational rather than legal advice; rules on marketing texts and email differ by country, so check those that apply where your registrants live.

### The check

After each event, compute show-up rate by reminder channel:

```text
Show-up rate (channel) = attendees who had that channel / registrants who had that channel
```

Groups to compare: email only, email plus calendar add, email plus SMS. Read the result with care. People who opt into texts are the more interested ones, so their higher rate overstates what the texts did. For a cleaner answer, take the people who opted in to SMS and send the start-time text to a random half only. The difference between those halves is the effect of the text.

## How to Apply It

1. **List your current reminders** and write beside each one the job it does and the new reason it gives. Mark any that have neither.
2. **Fix ability first.** Put the join link in the calendar entry and test it on a phone.
3. **Write one reason per message** for the three motivation emails, each different.
4. **Add the optional SMS checkbox** with clear wording, if your audience and rules allow.
5. **Schedule the two prompts** for one hour before and the start minute, link only.
6. **After the event, fill in the channel table.**

## Worked Example

*Hypothetical business; numbers are illustrative.* Dockhand sells inventory software to craft breweries at $180 a month. It runs a live 30-minute session, "Count Your Cellar in Twenty Minutes", on a Wednesday at 2 pm, a quiet hour in most taprooms. 200 people register.

Previously Dockhand sent "Reminder: webinar tomorrow" and "Starting soon". Now:

- **Three days before:** "We will count a real 40-keg cellar on screen, start to finish."
- **Day before:** "Bring last month's keg count. You will compare it against the method live."
- **Morning of:** "A brewer asked how to handle kegs out on deposit. We will cover it in the last five minutes."
- **1 pm text to the 60 who opted in:** "Dockhand cellar count starts at 2. Link works on your phone: [link]"
- **2 pm text and email:** "Starting now: [link]"

Results: email only, 110 registrants, 28 attended (25%). Calendar add without SMS, 30 registrants, 14 attended (47%). SMS opt-in, 60 registrants, 33 attended (55%).

The team does not conclude that texts double attendance. At the next session they send the start-time text to a random half of opt-ins and find 58% against 50%: a real but smaller effect. Because the calendar group also attended well, the next change is to make the calendar button the most prominent thing on the thank-you page.

## Common Mistakes

- **Sending the same reminder three times.** Give each message one new reason, or delete it.
- **Crowding the start-time message.** Agenda, bio and offer do not belong there. Send the link.
- **Texting everyone who gave a phone number.** Text only people who ticked a specific opt-in, and stop when they ask.
- **Reading opt-in show-up rates as cause and effect.** Use a random holdout within the opted-in group.

## Action Step

Draw a three-column table: message, job (motivation, ability or prompt), new reason. Fill it in for the reminders you sent for your last event, then rewrite any row where the third column is empty or repeats another row.

## Quiz

### Q1. Your start-time email says "We are live!" and links to a login page that asks for the password set at registration. Many registrants never join. In Fogg's terms, what is wrong?
- [ ] Motivation is too low, so add more benefit bullets
- [x] Ability is low at the moment of the prompt; the link should open the session directly
- [ ] The prompt is missing
- [ ] Nothing; low attendance is normal

**Why:** The prompt arrived on time, but the action was hard. A prompt only works when the behavior is easy at that moment.

### Q2. Registrants who opted in to texts attended at 60%; everyone else attended at 25%. What is the soundest next step?
- [ ] Make a phone number compulsory on the form
- [ ] Text all registrants, including those who did not opt in
- [ ] Conclude that texts add 35 points and stop sending email
- [x] Send the start-time text to a random half of opt-ins at the next event and compare the halves

**Why:** Opting in signals interest, so the gap mixes the effect of the text with the kind of person who asks for it. A random holdout isolates the text.

### Q3. Which message is the best "morning of" reminder for an evening workshop?
- [x] Tonight we will rebuild one attendee's pricing page live; reply if you want yours considered
- [ ] Reminder: the workshop is today
- [ ] Do not forget about tonight
- [ ] Click here to join now

**Why:** Hours before the event nobody can join, so the message should raise motivation with a specific new reason. A bare date repeat adds nothing, and a join prompt is mistimed.
