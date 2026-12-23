---
id: "growth-strategy/weekly-growth-meeting-decisions-only"
title: "Run the Weekly Growth Meeting: Thirty Minutes That Only Makes Decisions"
track: "growth-strategy"
module: 7
order: 2
level: "intermediate"
summary: "Run a thirty-minute weekly growth meeting with a written pre-read, a four-part agenda and a decision log, and track one number that shows whether it works."
objectives:
  - "Run a thirty-minute growth meeting from a fixed agenda in which every item ends in a logged decision"
  - "Write a pre-read that removes status updates and idea debate from the meeting itself"
  - "Calculate your launch rate and act on it when commitments are not turning into live tests"
builds_on:
  - "Sean Ellis and Morgan Brown — Hacking Growth: the weekly growth meeting"
tags: ["growth-meeting", "operating-rhythm", "decision-log", "experimentation", "small-teams"]
updated: "2026-12"
---

## The Core Idea

A growth meeting has one job: turn last week's results into this week's commitments. Everything else that usually fills the hour (reading out numbers, arguing about ideas, describing work in progress) can be done in writing beforehand. Cut it and the meeting fits in thirty minutes, and you can measure whether it is doing its job.

## The Baseline

Sean Ellis and Morgan Brown describe the weekly growth meeting in *Hacking Growth* as the heartbeat of the growth process. The team meets for about an hour on the same day each week and works through a set sequence: review the key metrics and the current focus area, review the previous week's testing activity, discuss the lessons from tests that have been analysed, select the tests to launch in the coming cycle, and check that the pipeline of new ideas is healthy.

Two features carry most of the value. The cadence is fixed, so learning never waits for someone to find the time. And the meeting is for managing the process, not for brainstorming: ideas are submitted and scored before the meeting, not invented in it.

The format was designed for a full cross-functional team. With one to three people, an hour of it tends to slide into a status chat, and the brainstorming rule is the first thing to break.

## The Upgrade

The small-team version keeps the cadence and the sequence, and changes three things.

### 1. Updates move to a pre-read

Whoever holds the analysis role sends this the day before. Anyone who has not read it reads it in silence for the first three minutes.

```text
GROWTH PRE-READ — week of [date]

Focus metric:  [value] vs [last week] vs [target]
Exceptions:    [only numbers that moved more than expected, with a guess why]

Tests closed:  [name] — result vs success line / kill line
               Proposed decision: scale / kill / rerun (reason)
Tests live:    [name] — on track? Y/N. If N, what is blocking it.
Committed last week, not launched: [name] — reason

Top 3 of backlog by score: [name, score, owner, effort in days]
```

### 2. Idea debate is banned from the room

A new idea gets one response: "Put it in the backlog with its evidence." It is scored there and can be picked next week. This protects the selection step from whoever argues best on the day.

### 3. Every agenda item ends in a decision

| Minutes | Item | The only allowed outputs |
| --- | --- | --- |
| 0-5 | Exceptions on the focus metric | "No action" or "investigate, owner, by date" |
| 5-15 | Tests closed | Scale, kill or rerun, for each test |
| 15-25 | Next tests | Commit, with owner and launch date, or defer |
| 25-30 | Read-back | The decision log read aloud and corrected |

Decisions go into a log with five columns: date, decision, owner, due date, status. If an item cannot end in one of the allowed outputs, it is not ready and returns to the pre-read.

### The health metric: launch rate

```text
Launch rate = tests launched on time / tests committed
              (rolling four weeks)
```

A meeting can feel productive while nothing ships. Launch rate exposes that. As a working threshold, treat anything under roughly three in four as a signal. The cause is almost always one of three things, and each has a fix:

- **Over-commitment.** Commit to fewer tests next week, sized in days of effort.
- **A blocked dependency.** Someone outside the room controls a surface. Raise it under your growth charter.
- **Tests too big.** Shrink the test to something that can go live inside the week.

Solo operators can still run this. Do the pre-read on one day and the decisions the next morning, so the person deciding is not the person still attached to yesterday's work.

## How to Apply It

1. **Fix the slot.** Same day, same time, thirty minutes, with the pre-read due the afternoon before.
2. **Create the decision log** as a five-column sheet everyone can edit.
3. **Send the first pre-read** using the template. Leave a section blank instead of padding it.
4. **Appoint a timekeeper** who moves the meeting on when an item has its decision.
5. **Redirect ideas to the backlog** the moment one appears, without discussing its merits.
6. **Record launch rate** at the start of each meeting, over the last four weeks.
7. **Act when it drops** by naming which of the three causes applies and applying its fix.

## Worked Example

*Hypothetical business; numbers are illustrative.* Tallyroom sells appointment-reminder software to dental practices. Three people touch growth: Priya (founder), Dev (marketing) and Sam (a part-time developer). Their Monday meeting runs seventy minutes and mostly consists of Dev walking through dashboards.

They switch formats. Dev sends the pre-read on Friday. In the first new meeting:

- **Exceptions:** trial signups fell from 41 to 29. Decision: Dev checks whether a paused ad campaign explains it, by Wednesday.
- **Tests closed:** a shorter signup form beat its success line. Decision: scale. A webinar invitation to old leads hit its kill line. Decision: kill.
- **Next tests:** two committed, each with an owner and a launch date. A third is deferred because Sam has two days available, not five.
- **Read-back:** four log entries, done in twenty-six minutes.

Priya starts to pitch a partnership with a dental supplier. Sam says "backlog", and she adds it with the two customer conversations that prompted it.

After four weeks the log shows nine tests committed and five launched: a launch rate of 56 percent. Every missed test needed Sam. The cause is over-commitment against developer time, so they cap commitments at two tests a week, one of which must need no code. Over the following four weeks seven of eight launch.

## Common Mistakes

- **Presenting the pre-read aloud.** If people have not read it, give three silent minutes. Do not narrate it.
- **Logging discussions instead of decisions.** An entry with no owner and no date is a note. Rewrite it or delete it.
- **Letting one exciting idea skip the queue.** Send it to the backlog; if it is strong, it will score well.
- **Cancelling when there is "nothing to report".** A week with no closed tests is exactly what launch rate is for. Meet for ten minutes and find out why.
- **Chasing a perfect launch rate by committing to trivial tests.** Review what was launched, not just how many.

## Action Step

Open a blank document, paste the pre-read template and fill it in for the week just ended, using whatever numbers you have. Then count the tests you said you would launch in the last four weeks and the ones that actually went live, and write your launch rate at the top.

## Quiz

### Q1. Halfway through the meeting a teammate proposes a new referral scheme and people start discussing how it might work. What should happen?
- [ ] Give it ten minutes, since enthusiasm is valuable
- [ ] Add it to this week's committed tests while the energy is there
- [x] Ask them to add it to the backlog with its evidence so it can be scored and considered next week
- [ ] Reject it, because new ideas are not allowed

**Why:** Ideas are welcome, but in the backlog, where they are scored on the same basis as everything else. Debating them in the room displaces the decisions the meeting exists to make.

### Q2. Your launch rate over four weeks is 50 percent, and every unlaunched test was waiting for the same person outside the team to approve a pricing-page change. What is the right response?
- [x] Treat it as a blocked dependency and resolve who may change that surface
- [ ] Commit to twice as many tests so more get through
- [ ] Extend the meeting to an hour to discuss the delays
- [ ] Stop tracking launch rate because the cause is outside your control

**Why:** The pattern points to authority over a surface, not to effort or sizing. That is settled by agreeing decision rights, not by more commitments or longer meetings.

### Q3. Which agenda item is correctly finished?
- [ ] "Signups dipped; we talked through several possible reasons"
- [ ] "The onboarding email test looks promising so far"
- [ ] "Everyone agreed the new landing page idea is strong"
- [x] "Annual-plan banner test: kill. Owner removes it by Thursday"

**Why:** Only the last one is a decision with an owner and a date. The others are observations that leave nothing to act on.
