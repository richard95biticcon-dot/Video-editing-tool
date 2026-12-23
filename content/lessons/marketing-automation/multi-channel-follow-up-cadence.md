---
id: "marketing-automation/multi-channel-follow-up-cadence"
title: "Orchestrate Email, SMS, Calls and Tasks in One Follow-Up Cadence"
track: "marketing-automation"
module: 6
order: 2
level: "intermediate"
summary: "Build an inbound follow-up cadence that picks the right channel for each step, stops on any reply or booking, and is as long as your own reply data says it should be."
objectives:
  - "Assign a channel to each follow-up step using intent, urgency and consent"
  - "Configure stop-on-reply and stop-on-booking logic across every channel in the cadence"
  - "Set cadence length from a reply-by-step report instead of a quoted touch count"
builds_on:
  - "Dan Kennedy — Magnetic Marketing: the multi-step follow-up sequence in which each contact refers to the one before"
tags: ["follow-up-cadence", "multi-channel", "stop-on-reply", "inbound-leads", "sales-tasks"]
updated: "2026-12"
---

## The Core Idea

One follow-up attempt is a coin toss against the lead's inbox, their day and their memory. A cadence, meaning a planned series of attempts spread over days and channels, removes the luck. The skill is not sending more. It is choosing the right channel for each step, stopping the instant the person responds, and letting your own numbers decide when to quit.

## The Baseline

Dan Kennedy taught direct-response marketers to stop relying on a single mailing. In *Magnetic Marketing* and his related teaching, he describes a sequence of several mailings sent to the same prospect, where each piece openly refers to the previous one: the second notes that the first went unanswered, and the last makes clear it is the last. The sequence works as one continuous conversation rather than a set of unrelated ads, and it is planned in advance so that follow-up never depends on someone remembering to do it.

The principle holds up. Persistence that acknowledges its own history reads as attention from a real business, and a planned series recovers people who were interested but busy.

## The Upgrade

Kennedy's sequence was built for one channel with slow, one-way delivery. An inbound inquiry today can be answered by email, text, phone, voicemail or a task for a person, and the lead can reply on any of them within seconds. That changes three things.

### 1. Choose the channel per step with a rule

Score each step on three questions and let the answers pick the channel.

| Question | If yes | If no |
| --- | --- | --- |
| **Consent:** did this person agree to be contacted on this channel? | Channel is available | Channel is off the table, whatever else is true |
| **Urgency:** does the value of this step drop within hours? | Phone call or text | Email |
| **Intent:** did they ask for a quote, call or demo? | A human call task belongs in the cadence | Keep it automated and lighter |

Consent comes first because it is a gate, not a preference. Rules on texting and calling differ by country, so check what applies to you.

### 2. One stop switch for the whole cadence

In a mail-era sequence, a reply simply meant you stopped mailing. In a mixed cadence, each channel often lives in a different tool, so a lead can book a call by text and still get tomorrow's "are you still interested?" email. Define the stop events once and make every channel obey them:

- any inbound reply on any channel
- a booked appointment
- an answered call logged with an outcome
- an opt-out on any channel (which also removes that channel permanently)
- a change of lead status to disqualified

### 3. Place human steps where a human changes the outcome

Automated messages are cheap, and they now look alike. A personal call or a voicemail that mentions what the lead actually asked about is one of the few steps a lead can tell apart from a template. Put manual call tasks at the start, when intent is freshest, and once more before the cadence ends. Automate the steps in between.

### 4. Set the length with a reply-by-step report

Figures claiming that most sales need a certain number of touches circulate widely and are rarely traceable to a source. Skip them. Build this report from your own data:

```text
Step | Channel | Leads reaching step | First replies at step | Share of all replies
```

Keep steps that produce replies. Cut the tail when two consecutive steps each bring in under about 2 percent of all replies, or when opt-outs at a step exceed replies. Treat that threshold as a starting point to adjust, not a law.

Keep Kennedy's best idea throughout: each step refers to the one before, and the final step says plainly that it is the last.

## How to Apply It

1. **List your stop events** and confirm each tool in the cadence can receive them. If one cannot, do not put that tool in the cadence.
2. **Draft six to eight steps over about two weeks** for one inquiry type. Space them tightly at first and wider later.
3. **Run each step through the channel rule.** Write the consent check as a field condition, not an assumption.
4. **Insert manual call tasks** at step one and near the end. Give the task the lead's request, source and prior attempts so the caller needs no research.
5. **Write each message so it mentions the last attempt** and offers one easy response, such as replying with a single word or picking a time.
6. **Write the last message as a polite close** that says you will stop and how to restart. Then send the lead to your recycle path.
7. **After 100 or more leads have finished, run the reply-by-step report** and trim or extend.

## Worked Example

*Hypothetical business; numbers are illustrative.* Sunridge Solar installs residential solar panels. Homeowners request an estimate through a form that includes a checkbox agreeing to texts about their estimate. Until now, a coordinator called once and sent one email.

The new cadence for estimate requests:

| Step | Day | Channel | Content |
| --- | --- | --- | --- |
| 1 | 0, within minutes | Call task | Coordinator calls; voicemail mentions the address they entered |
| 2 | 0 | SMS (if consented), else email | "Tried calling about your estimate. Want to pick a time?" plus booking link |
| 3 | 1 | Email | What a site visit involves and how long it takes |
| 4 | 3 | SMS or email | "Still want that estimate? Reply YES and we will call today" |
| 5 | 6 | Call task | Second personal call, different time of day |
| 6 | 9 | Email | Answers to the three questions homeowners ask before booking |
| 7 | 14 | Email | "This is my last note. Reply any time and we will pick it back up" |

After 300 leads, the report shows 132 first replies: steps 1 and 2 together produce 71, step 4 produces 29, step 5 produces 19, step 7 produces 9, and steps 3 and 6 produce 2 each. The team keeps step 7, since the closing note earns replies. They merge the content of step 3 into step 2's follow-up email and test replacing step 6 with a short text for leads who consented.

## Common Mistakes

- **Stopping only the channel that got the reply.** Wire every channel to the same stop events and test it with a real reply.
- **Texting because you have the number.** A phone number on a form is not consent to marketing texts. Use the consent field.
- **Treating every step as a fresh first contact.** Refer to the previous attempt; it shows a person is paying attention.
- **Stacking calls at the same hour.** If 10 a.m. did not reach them, try late afternoon.
- **Letting the cadence end in silence.** The closing message and the move to a recycle path are both steps. Build them.

## Action Step

Export your last 50 inbound leads with every outbound attempt and the first reply date. Tally at which attempt number each first reply arrived. Write down the attempt where replies stop and compare it with the number of attempts you currently make.

## Quiz

### Q1. A lead replies to your step 2 text with a question. An hour later the step 3 email goes out asking if they are still interested. What should you fix?
- [ ] Shorten the delay before step 3
- [ ] Move step 3 to SMS
- [ ] Rewrite the step 3 email to be friendlier
- [x] Make a reply on any channel a stop event for the whole cadence

**Why:** The cadence had no shared stop switch. A reply anywhere must halt every remaining automated step and hand the conversation to a person.

### Q2. A lead downloaded a guide, gave a phone number and did not tick the text-consent box. Which first follow-up fits the channel rule?
- [x] An email, because consent for texting is missing and nothing urgent was requested
- [ ] A text, because texts are read faster
- [ ] A call task within five minutes
- [ ] A text and an email together to increase the odds

**Why:** Consent is a gate that rules out SMS. A guide download is low intent and low urgency, so a lighter automated email is the right fit.

### Q3. Your reply-by-step report shows steps 6 and 7 of a nine-step cadence each produce under 1 percent of replies, while opt-outs rise at steps 8 and 9. What do you do?
- [ ] Add steps 10 and 11 to catch the remaining leads
- [x] End the cadence earlier with a closing message and move leads to the recycle path
- [ ] Keep the length, since more touches always help
- [ ] Remove the closing message to reduce opt-outs

**Why:** Your own data shows the tail earns almost nothing and costs goodwill. Shorten it, keep a clear final message, and recycle the lead.
