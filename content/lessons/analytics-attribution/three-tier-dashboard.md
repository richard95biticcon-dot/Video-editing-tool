---
id: "analytics-attribution/three-tier-dashboard"
title: "The Three-Tier Dashboard: Give Every Audience the Numbers They Can Act On"
track: "analytics-attribution"
module: 6
order: 1
level: "intermediate"
summary: "Split one overloaded dashboard into outcome, channel and diagnostic views, and delete every tile that lacks a target, an owner and a written trigger action."
objectives:
  - "Sort existing dashboard tiles into outcome, channel and diagnostic tiers with a review rhythm for each"
  - "Write a tile card that gives a metric its target, owner and trigger action"
  - "Apply the deletion rule to remove tiles nobody can act on"
builds_on:
  - "Stephen Few — Information Dashboard Design: the most important information for an objective, on a single screen, readable at a glance"
tags: ["dashboards", "reporting", "kpis", "review-rhythm", "metric-ownership"]
updated: "2026-12"
---

## The Core Idea

A dashboard fails when it tries to serve the owner, the channel manager and the analyst on the same screen. Each of them makes different decisions at a different pace, so each needs a different, small set of numbers. Build three views instead of one, and let a tile stay only if someone is committed to doing something when it moves.

## The Baseline

In *Information Dashboard Design*, Stephen Few defines a dashboard narrowly. It is a visual display of the most important information needed to reach an objective, arranged on a single screen so it can be monitored at a glance. Three consequences follow from that definition:

- **One screen.** If you have to scroll or click through tabs to see the picture, comparison breaks down.
- **At a glance.** The job is monitoring. Detailed analysis happens somewhere else, after the dashboard tells you where to look.
- **Most important.** Selection is the hard part. Few is equally firm about what to leave off, including decoration that carries no information.

What that leaves to you is deciding whose objective the screen serves and what happens after the glance.

## The Upgrade

Few tells you what a good screen looks like. Two additions tell you how many screens you need and which tiles have earned their place.

### Three tiers, each with its own audience and rhythm

| Tier | Question it answers | Audience | Rhythm | Cap |
| --- | --- | --- | --- | --- |
| 1. Outcomes | Is the business getting what it pays marketing for? | Owner, leadership | Monthly | 5 tiles |
| 2. Channels | Which channels need more, less or a fix? | Whoever runs the channels | Weekly | 7 tiles |
| 3. Diagnostics | Why did a tier 1 or 2 tile move? | Whoever is investigating | On demand | 5 per question |

The rhythm matters as much as the content. Outcome numbers such as new customers and contribution after marketing are too noisy to judge weekly, and looking at them more often invites overreaction. Channel numbers go stale if you only look monthly. Diagnostics (bounce rates, click-through rates, form drop-off) are never reviewed on a schedule at all. They are opened when a tile above them fires, and each diagnostic view names the tile it explains.

### The tile card and the deletion rule

Every tile in tiers 1 and 2 gets a card with three fields:

```text
Tile:     Cost per booked appointment, paid search
Target:   $38 or less (4-week average)
Owner:    Dana (one named person, not a team)
Trigger:  Above $45 for two weeks running -> pause the three
          worst ad groups, review search terms, report Friday
```

**The deletion rule:** a tile missing any one of the three fields is removed from tiers 1 and 2. If someone objects, they have until the next review to supply the missing field. A number that is occasionally useful for explaining another number moves to tier 3, where it costs no attention until it is needed.

The trigger must name an action, not a feeling. "Investigate" is acceptable only when it says which tier 3 view gets opened and by when. This extends the test in *The So-What Test: Keep Only the Metrics That Change a Decision* from a list of metrics to the layout itself.

## How to Apply It

1. **List every tile** on your current dashboards in a spreadsheet, one per row.
2. **Tag each with a tier.** Ask who acts on it and how often. If the honest answer is "nobody, but it's interesting", tag it tier 3 or delete.
3. **Write the tile card** for every tier 1 and tier 2 row. Leave a field blank rather than inventing a target you do not believe.
4. **Apply the deletion rule.** Remove rows with a blank field. Then cut to the caps, keeping the tiles whose triggers involve the most money.
5. **Build three separate views**, each fitting one screen. Put the target on the tile, next to the number, so nobody has to remember it.
6. **Put the rhythm on a calendar**: a monthly outcome review and a weekly channel review, each starting from the tiles that crossed a trigger.
7. **Re-run the rule quarterly.** A trigger that fired and produced no action means the tile is decoration.

## Worked Example

*Hypothetical business; numbers are illustrative.* Fernhill Vets runs three veterinary clinics. Its marketing dashboard has 31 tiles on two scrolling pages, and the owner admits she only looks at website visits.

The marketing manager lists all 31 and tags them. Then he tries to write cards. Fourteen tiles get no owner or no trigger, including total sessions, social followers, average session duration and impressions. Six of those move to diagnostics. Eight are deleted.

After cutting the 17 survivors to the caps, what remains:

- **Tier 1 (monthly, owner and clinic leads), 4 tiles:** new clients per clinic, cost per new client, new-client first-visit revenue, share of new clients who book a second visit within 90 days.
- **Tier 2 (weekly, marketing manager), 7 tiles:** booked appointments and cost per booking for paid search, local listings and referral cards, plus the booking-form completion rate.
- **Tier 3 (on demand):** a "why did cost per booking rise" view with search terms, click-through rate and call-answer rate; a "why did form completion drop" view by device and step.

One card reads: new clients at the Eastfield clinic, target 60 a month, owner the Eastfield practice lead, trigger below 48 for one month, then shift $600 of search budget from the fullest clinic and check call-answer rate.

In the second month Eastfield comes in at 44. The review takes ten minutes because the action was already written. Call-answer rate turns out to be the cause, a front-desk fix that no amount of extra ad spend would have solved.

## Common Mistakes

- **One dashboard for everyone.** The owner drowns in click-through rates and the specialist gets nothing actionable. Split by audience first.
- **Targets kept in people's heads.** If the target is not on the tile, every review restarts the argument about what "good" is. Print it beside the number.
- **Owner listed as "marketing".** A team cannot be asked what it did. Name one person.
- **Promoting diagnostics back up.** After an investigation, the diagnostic that explained the problem feels important. Leave it in tier 3 unless it gets its own card.
- **Reviewing tier 1 weekly.** More frequent looks at slow, noisy numbers produce more reactions, not better ones.

## Action Step

Take your most-viewed dashboard and pick its top five tiles. Write a tile card for each: target, one named owner, trigger with a specific action. Any tile you cannot finish in three minutes goes on a deletion list to raise at your next review.

## Quiz

### Q1. A tile showing total website sessions has a target and an owner, but nobody can say what they would do if it fell 20 percent. What does the deletion rule require?
- [ ] Keep it in tier 1 because traffic affects everything
- [ ] Keep it, but change the chart type so it is easier to read
- [x] Remove it from tiers 1 and 2, moving it to diagnostics only if it helps explain another tile
- [ ] Assign a second owner so it gets more attention

**Why:** A tile needs all three fields. Without a written trigger action it is not monitored for a decision, so it leaves the main views; it may live in tier 3 if it explains something else.

### Q2. The founder of a small company asks to see ad click-through rate and bounce rate on the monthly outcomes view. What is the best response?
- [x] Keep them in a diagnostic view that is opened when an outcome or channel tile crosses its trigger
- [ ] Add them, since leadership should see everything
- [ ] Add them but in a smaller font
- [ ] Replace cost per new customer with them, because they update faster

**Why:** These metrics explain why an outcome moved; they are not outcomes the founder acts on. They belong in tier 3, linked to the tile they help diagnose.

### Q3. A channel tile crossed its trigger three times last quarter and no action was taken any of the three times. What does that tell you?
- [ ] The team needs more tiles to see the full picture
- [ ] The dashboard should refresh more often
- [ ] The target should be hidden so it stops causing alarm
- [x] The trigger, target or tile is wrong and should be rewritten or removed at the quarterly review

**Why:** A trigger that fires without consequence means either the threshold is unrealistic or nobody believes the metric matters. Either way the tile is not driving a decision in its current form.
