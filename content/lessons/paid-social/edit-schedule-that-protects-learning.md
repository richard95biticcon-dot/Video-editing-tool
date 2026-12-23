---
id: "paid-social/edit-schedule-that-protects-learning"
title: "Stop Touching Your Campaigns: An Edit Schedule That Protects Learning"
track: "paid-social"
module: 4
order: 4
level: "intermediate"
summary: "Replace reactive tweaks with a weekly change window, a noise band, a minimum-data rule and a change log, so every edit is deliberate."
objectives:
  - "Separate normal variation in cost per acquisition from a real shift using a noise band built from your own history"
  - "Restrict edits to fixed weekly windows and require a minimum amount of spend and time before each decision"
  - "Identify the true emergencies that justify an immediate edit outside the window"
builds_on:
  - "W. Edwards Deming — Out of the Crisis: the funnel experiment and tampering"
tags: ["learning-phase", "account-management", "variation", "change-log", "paid-social"]
updated: "2026-12"
---

## The Core Idea

Yesterday's cost per acquisition (CPA) is mostly noise. If you adjust a campaign every time a day looks bad, you are reacting to randomness, and in an ad account each reaction carries a second penalty: many edits send the ad set back into learning. The discipline is to decide in advance when you are allowed to edit and how much evidence an edit requires.

## The Baseline

W. Edwards Deming, the statistician and quality thinker, used a demonstration known as the funnel experiment, which he credited to Lloyd S. Nelson. A marble is dropped through a funnel aimed at a target on a table. Left alone, the marbles land in a scatter around the target. That scatter is the natural variation of the process.

Then the operator tries to help. After each drop, the funnel is moved to compensate for the last miss. It seems reasonable: the marble landed left, so shift right. The result is a wider scatter than leaving the funnel alone, and under some adjustment rules the marbles wander steadily away from the target.

Deming called this **tampering**: treating random variation in a stable process as a signal and adjusting for it. His point was that a stable process can only be improved by changing the process itself, not by reacting to individual results.

## The Upgrade

An ad account is Deming's funnel with an extra cost. Tampering adds variation, and it also triggers relearning, so the process you are adjusting becomes less stable each time you adjust it. Four tools make restraint practical.

### 1. A noise band

Take the weekly CPA for the last six weeks in which you made no major changes. The lowest and highest values are your band. A week inside the band is normal variation and gets no response. Never draw the band from daily figures; days are far noisier than weeks.

### 2. Know which edits count as significant

Platforms publish a list of changes that restart learning. Read the current list for yours. Typically it includes changing targeting, changing the optimization event or bid strategy, adding or editing ads in an ad set, large budget changes, and pausing for an extended period. Small budget adjustments and renaming usually do not. Treat everything on the list as expensive.

### 3. An edit calendar with a minimum-data rule

Pick one or two fixed change windows a week, for example Tuesday morning. Outside them, you look but do not touch. Inside them, an edit is allowed only when **both** conditions are met for the thing you are judging:

```text
Spend since last significant edit  >=  3 x target CPA
Days since last significant edit   >=  7
```

The multiple is a starting point; set your own and write it down. The seven days cover a full weekly cycle, since weekdays and weekends behave differently. The lesson How Much Data Is Enough? Kill and Keep Rules That Survive Random Noise covers the verdict itself.

### 4. A change log

```text
Date | Campaign / ad set | What changed | Why (the evidence) | Expected effect | Review date
```

The log lets you connect a result to its cause three weeks later. It also slows you down: an edit you cannot justify in one line is probably tampering.

### True emergencies

Act immediately, any day, for these only:

- **Broken tracking:** conversions stop being recorded while orders continue.
- **Wrong destination or wrong content:** a dead link, a wrong price, an expired offer, a policy problem.
- **Runaway spend:** a budget typo or a setting that is spending far beyond plan.

A bad CPA day is not on the list.

## How to Apply It

1. **Build your noise band** from six stable weeks of weekly CPA. Write the low and high figures where you will see them.
2. **Look up your platform's list of significant edits** and save it with the date.
3. **Choose your change windows** and block them in your calendar.
4. **Set your minimum-data rule:** a spend multiple of target CPA and a minimum number of days.
5. **Start the change log** and enter every edit, including emergencies.
6. **Batch edits.** Make all the changes for an ad set in one sitting.
7. **On non-window days, check only the emergency list.** If nothing is broken, close the account.

## Worked Example

*Hypothetical business; numbers are illustrative.* Seamwright sells annual memberships to an online sewing-pattern library and optimizes for paid memberships at a target CPA of $70. Its solo marketer, Dana, checks the account every morning. In March she made 31 edits: budgets nudged, ads paused and restarted, audiences swapped. The ad sets were in learning for most of the month, and weekly CPA ran from $62 to $118.

She looks back at six quiet weeks from the previous autumn. Weekly CPA ranged from $64 to $86. That is her band.

Her new rules:

- **Window:** Tuesdays at 10 a.m.
- **Minimum data:** $210 of spend (3 x $70) and seven days since the last significant edit.
- **Emergencies:** tracking, link or content errors, runaway spend.

On the following Friday, daily CPA hits $140. Under the old habit she would have cut the budget. She checks the emergency list: memberships in the billing system match the platform's count, links work, spend is on plan. No emergency, so no edit.

On Tuesday the trailing week stands at $81, inside the band. No action. One ad set has spent $450 across twelve days with two memberships, a CPA of $225 that is well outside the band on enough data. She pauses its weakest ad, adds two new ones in the same sitting, and logs it with a review date two weeks out.

April ends with five logged edits instead of 31.

## Common Mistakes

- **Reading daily CPA as a verdict.** Judge weeks against the band.
- **Spreading edits across the week.** Batch them in the window so learning restarts once.
- **Widening the emergency list.** High CPA, a slow morning and a nervous client are not emergencies.
- **Keeping the log in your head.** Write the edit, the evidence and the review date.
- **Building the band from a period full of changes.** Use stable weeks, or it will be too wide to detect anything.

## Action Step

Pull weekly CPA for your last six stable weeks and write down the lowest and highest values. Then create a change log with the six columns above, enter every edit you remember making in the past 14 days, and block one recurring change window in your calendar.

## Quiz

### Q1. Your noise band is $40 to $58. On a Thursday, yesterday's CPA shows $95. Tracking, links and spend are all normal. What do you do?
- [ ] Cut the budget by half until CPA recovers
- [ ] Pause the worst ad immediately
- [x] Nothing until the next change window, where you judge the trailing week
- [ ] Switch the bid strategy to add a cost control

**Why:** One day is not evidence and nothing on the emergency list is true. Reacting now would be tampering and could restart learning.

### Q2. Which situation justifies editing outside the change window?
- [ ] CPA has been above target for two days
- [ ] A competitor launched a sale
- [ ] One ad has a much lower click-through rate than the others
- [x] The platform shows zero purchases today while your store shows normal orders

**Why:** A mismatch between recorded conversions and real orders means tracking is broken, so the system is optimizing on wrong data. That is a true emergency.

### Q3. A marketer cuts the budget after every above-target day and restores it after every good one. Nothing else in the account has changed, yet weekly CPA swings more than it did last quarter. What does the funnel experiment say about this habit?
- [x] It widens the swings, because each correction adds variation of its own
- [ ] It narrows the swings slowly, so the habit needs more weeks before it pays off
- [ ] It leaves the swings untouched and only costs the marketer some time
- [ ] It helps after bad days and does harm only when applied after good ones

**Why:** Compensating for random misses adds the adjustment's variation to the natural variation. The ad-account version is worse, because edits also restart learning.
