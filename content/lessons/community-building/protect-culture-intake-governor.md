---
id: "community-building/protect-culture-intake-governor"
title: "Protect the Culture During Fast Growth: The Intake Governor"
track: "community-building"
module: 8
order: 4
level: "advanced"
summary: "Set an intake cap tied to your active veterans, admit newcomers in oriented batches, and use two early signals to decide whether to slow the next intake."
objectives:
  - "Calculate an intake cap from the number of active veterans instead of from marketing demand"
  - "Run batch admission with a norms orientation that teaches how the community behaves"
  - "Read two early signals and apply a rule for slowing, holding or raising the next intake"
builds_on:
  - "Clay Shirky — A Group Is Its Own Worst Enemy: groups need structure, a core that cares about the whole, and protection from scale"
  - "Internet history: Eternal September, the continuous influx of new users into Usenet that began around 1993"
tags: ["community-culture", "scaling-community", "onboarding", "intake", "norms"]
updated: "2026-12"
---

## The Core Idea

Culture passes from person to person. A newcomer learns how things are done by watching and being answered by people who already know. When new members arrive faster than existing ones can show them, the newcomers set the norms instead. So the safe growth rate of a community is set by the number of active veterans, not by how many people want in.

## The Baseline

In his 2003 talk *A Group Is Its Own Worst Enemy*, Clay Shirky argued that online groups reliably undermine themselves unless they are given structure. Three of his points matter here. First, every lasting group has a core of members who care about the health of the whole, not only about their own experience, and the design should acknowledge them. Second, some barrier to participation is useful, because a group where everything is effortless for everyone leaves its core with no means of defending it. Third, a group needs a way to be spared from scale, since conversation that works among a few dozen people fails among thousands.

Shirky's argument is a warning and a set of design goals. It does not tell a host how many people to admit next month.

## The Upgrade

### The lesson of Eternal September

Usenet, the early internet discussion system, used to receive a wave of new university students every September. They broke the conventions for a few weeks, regulars corrected them, and things settled. From around 1993, consumer online services and commercial internet providers began giving their subscribers access, and the newcomers did not stop arriving. The regulars could never catch up, and long-time users named the period Eternal September. The useful reading: the old system worked because intake came in a batch small enough for veterans to absorb. It failed when intake became continuous and outran them.

That gives you a governor, a device that limits speed, with three parts.

### Part 1: Cap intake relative to active veterans

Define an **active veteran** as a member of at least three months who contributed in the last 30 days and has needed no guideline reminders.

```text
Intake cap per batch = active veterans x intake ratio
```

Start with a ratio of 0.5, one newcomer for every two active veterans. That figure is a conservative starting point to adjust from your own signals, not a researched constant. The principle behind it is that newcomers should be a clear minority of the people posting in any given week.

### Part 2: Admit in batches with a norms orientation

Open the door on set dates instead of continuously. Each batch gets:

- A short live or recorded orientation that shows norms through examples: one good question, one good answer, one post that would be redirected, and why.
- A named veteran host for the batch's first two weeks.
- A first task that practices a norm, such as replying to someone else before posting a request of their own.

If demand exceeds the cap, keep a waitlist. It must be a real one: say honestly that you admit in batches to protect the quality of the room, and give the next date.

### Part 3: Two early signals

| Signal | How to measure | Warning sign |
| --- | --- | --- |
| Guideline reminders per week | Count of public nudges and private notes from your moderation log | Rises and stays up beyond the second week after an intake |
| Veteran activity | Number of active veterans who posted or replied this week | Falls after an intake |

**Decision rule for the next batch:**

- Both signals steady: keep the ratio, or raise it by 0.1.
- One signal worsens: hold the next batch at the same size and strengthen the orientation.
- Both worsen: halve the next batch or skip it, and ask three veterans what has changed.

Veteran activity is the more serious signal. Reminders show friction. Veterans leaving shows the carriers of the culture are giving up.

## How to Apply It

1. **Count your active veterans** using the definition above.
2. **Set the cap** with a 0.5 ratio and choose a batch rhythm, monthly for most communities.
3. **Write the orientation** from four real examples in your own space, with authors' permission.
4. **Recruit batch hosts** from your veterans, with a two-week commitment.
5. **Record both signals weekly**, starting two weeks before the first batch so you have a baseline.
6. **Apply the decision rule** before announcing the size of the next batch.

## Worked Example

*Hypothetical business; numbers are illustrative.* Spoke and Rim is a paid membership for independent bicycle mechanics. Its culture is practical and exact: members state the bike, the parts and what they have already tested before asking for advice. It has 210 members, 64 of them active veterans.

A popular cycling podcast features the founder, and 300 people join the waitlist in a week. Admitting them all would make newcomers the majority overnight.

The cap is 64 x 0.5 = 32. The founder admits 32 per month, tells the waitlist exactly why and gives each person an expected date. Orientation is a 20-minute recording built around one model question, and the first task is to answer another mechanic's post.

Baseline: 2 guideline reminders a week, 41 veterans active in a typical week. After batch one, reminders rise to 5 in week one and return to 2 by week three, and veteran activity holds at 40. Both steady, so batch two goes to a 0.6 ratio: 38 people.

After batch two, reminders stay at 7 for four weeks, mostly for questions with no diagnostic details given, and veteran activity slips to 33. Both signals have worsened. The founder halves batch three to 19, adds a required first-post template, and calls three veterans. They say they are tired of asking the same clarifying questions, which the template now handles.

## Common Mistakes

- **Opening the doors after a publicity spike.** Demand is not capacity. Put the surge on an honest waitlist.
- **Inventing scarcity.** A cap must be real and explained. Never claim limited places you do not actually limit.
- **Orientation as a rules document.** People learn norms from examples and practice, not from a page they skim.
- **Counting all long-standing members as veterans.** Only those active now can pass anything on.
- **Watching total activity.** A flood of newcomer posts can hide veterans leaving. Track veterans separately.

## Action Step

Count your active veterans using the three-part definition, multiply by 0.5, and write down your cap for the next batch. Then count guideline reminders and active veterans for last week as your baseline, and put both numbers where you will see them weekly.

## Quiz

### Q1. Your community has 400 members, of whom 50 are active veterans. A launch partner offers to send you 200 new members next month. Using a 0.5 ratio, what is the right response?
- [x] Admit about 25 in the first batch and place the rest on an honest waitlist with dates
- [ ] Admit all 200 in one go, because a total membership of 400 is large enough to absorb them
- [ ] Admit 200 but send them a longer rules document
- [ ] Decline the partnership entirely

**Why:** The cap depends on active veterans, not total members: 50 x 0.5 = 25. The rest can join in later batches as the veteran base grows.

### Q2. After an intake, guideline reminders are back to normal by week three, but the number of veterans active each week has dropped noticeably. What does the rule say?
- [ ] Raise the ratio, since reminders recovered
- [ ] Skip all future intakes for good
- [x] Hold the next batch at the same size, strengthen orientation and find out why veterans are pulling back
- [ ] Ignore it, because veteran activity always fluctuates

**Why:** One signal has worsened, so the next batch is held, not raised. Falling veteran activity is the more serious signal and needs a direct conversation.

### Q3. Why did the yearly September wave on Usenet do little lasting harm while the influx that began around 1993 did?
- [ ] The earlier newcomers were more polite
- [ ] The rules were stricter before 1993
- [ ] Veterans stopped caring in 1993
- [x] The yearly wave was a batch veterans could absorb, while the later influx was continuous and outpaced them

**Why:** The difference was pace relative to the people able to teach the norms, which is exactly what the intake cap and batching control.
