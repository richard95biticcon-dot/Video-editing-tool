---
id: "marketing-strategy/goodhart-proof-targets-guardrails"
title: "Goodhart-Proof Your Targets: Add Guardrails So Goals Cannot Be Gamed"
track: "marketing-strategy"
module: 4
order: 5
level: "intermediate"
summary: "Pair every marketing target with a guardrail metric and a review trigger, so a number that improves while the business gets worse is caught within one reporting cycle."
objectives:
  - "Predict how a marketing target could be hit in a way that harms the business"
  - "Choose a guardrail metric and a floor for each target using a pairing table"
  - "Set a review trigger that fires when a target rises while its guardrail falls"
builds_on:
  - "Charles Goodhart — Goodhart's law: a measure used as a target stops being a reliable measure"
tags: ["objectives", "goodharts-law", "guardrail-metrics", "incentives", "measurement"]
updated: "2026-12"
---

## The Core Idea

Any single number can be pushed up in ways that hurt what it was meant to represent. People are not usually cheating when this happens; they are doing what the target asked. The defence is structural: give every target a second number that the cheap route would damage, and agree in advance what happens when the two move apart.

## The Baseline

Charles Goodhart, an economist, observed in the 1970s that a statistical relationship which held reliably tended to break down once authorities tried to use it for control. His point was about monetary policy. The idea was later generalised by others into the form marketers know: once a measure becomes a target, people optimise the number itself, and it stops telling you what it used to.

The mechanism is easy to see in marketing. A lead count is a decent signal of demand while nobody is paid on it. Make it the target and the definition of a lead quietly loosens, cheaper sources get switched on, and forms get shorter. The count rises. Demand has not changed.

## The Upgrade

Goodhart's law is usually delivered as a warning, and a warning does not tell you what to do at the moment a target is being signed off. Turn it into three design steps that happen before anyone starts work.

### Step 1: ask the pre-sign-off question

For each target, write an answer to:

```text
How could we hit this number while making the business worse off?
```

List at least three routes. Be specific and uncharitable. This is not an accusation against the team; it is a description of the pressure the target will create.

### Step 2: pair the target with a guardrail

A **guardrail metric** is a second measure that would fall if the target were hit by the damaging route. It gets a **floor** (a level it must not drop below), not a growth target. Choose the guardrail that catches the most likely route from step 1.

| Target | Cheap way to hit it | Guardrail |
| --- | --- | --- |
| Lead volume | Loosen the definition, buy low-intent leads | Lead-to-sale rate |
| Promotional revenue | Discount deeper and more often | Gross margin; full-price share of sales |
| Reach or views | Broad, off-target placements | Qualified response from the target segment |
| Email list size | Giveaways unrelated to the product | Engagement of new subscribers after 30 days |
| Cost per acquisition | Only harvest people already about to buy | New-customer share; total customers acquired |
| Review count | Ask everyone, pressure the unhappy | Average rating; share with written detail |

A good guardrail is measured at the same frequency as the target, comes from a source the target's owner does not control alone, and sits downstream, closer to money or to the customer's real experience.

### Step 3: set the review trigger

```text
TARGET:     [metric] from [X] to [Y] by [date]
GUARDRAIL:  [metric] must stay at or above [floor]
TRIGGER:    If the target improves and the guardrail falls below the floor
            for two consecutive reporting periods, the owner calls a review
            within one week. Until the review, the target is not reported as on track.
REVIEW ASKS: What changed in how we are hitting the number?
             Keep the approach, fix it, or redefine the target?
```

The last line of the trigger matters. A target that is green while its guardrail is red is reported as amber. That removes the reward for hitting the number the wrong way.

## How to Apply It

1. **List your current targets**, including any used in bonuses, agency contracts or supplier fees. Paid targets get gamed fastest.
2. **Write three damaging routes for each.** Involve the people who do the work; they know the shortcuts.
3. **Pick one guardrail per target** using the table, and check you can measure it as often as the target.
4. **Set the floor from the last six to twelve months of data.** Allow normal variation; a floor just below the recent typical range is a reasonable start.
5. **Write the trigger** and say who calls the review.
6. **Report target and guardrail side by side**, in the same row, every time.
7. **Share the guardrails with agencies and partners.** If their fee depends on the target alone, change the brief so both numbers count.

## Worked Example

*Hypothetical business; numbers are illustrative.* Brightwater Solar installs rooftop solar for homeowners. Its agency is briefed to raise leads from 300 to 450 a month within two quarters.

Before signing, the marketing manager asks the question and writes three routes: run a prize draw for a free battery, buy leads from comparison sites that sell each one to several installers, and stop asking whether the enquirer owns the home.

Each route would show up in the same place. Over the past year, 9 percent of leads became signed installations, rarely dipping below 8. So:

- **Target:** leads from 300 to 450 a month by 30 June.
- **Guardrail:** lead-to-sale rate at or above 8 percent, measured on each month's leads after 60 days.
- **Trigger:** two consecutive months below 8 percent while leads rise.

By month two, leads have reached 430. Once the 60 days have passed, the guardrail reads 6.5 percent for month one's leads and 6 percent for month two's. The trigger fires. The review finds that 120 of the monthly leads come from a shared-lead marketplace and close at under 2 percent, while tying up the sales team's time. At 300 leads and 9 percent the business signed 27 installations a month; at 430 leads and 6 percent it signs about 26.

The decision: drop the marketplace, and redefine the target as leads from homeowners in the service area who have confirmed ownership. The agency's fee is now tied to that number with the guardrail attached.

## Common Mistakes

- **Adding five guardrails to every target.** Nobody watches fifteen numbers. One guardrail aimed at the likeliest route beats several aimed at everything.
- **Giving the guardrail a growth target.** Then you have two targets to game. It needs a floor only.
- **Choosing a guardrail the same person controls.** If the owner of the lead count also decides what counts as a sale, the pair protects nothing.
- **Blaming people when a trigger fires.** If the review is a punishment, bad news will be hidden. Treat it as a design fault in the target.
- **Ignoring the delay.** Many guardrails lag the target. State the lag, and do not declare success until the guardrail has had time to report.

## Action Step

Pick the one marketing target with the most pressure on it. Write three ways it could be hit while hurting the business, choose the guardrail that would catch the likeliest one, set a floor from recent data, and add the guardrail to the same line of your next report.

## Quiz

### Q1. An e-commerce team is targeted on revenue from promotional campaigns. Which guardrail best protects the business?
- [x] Gross margin, with a floor based on recent months
- [ ] Number of promotional emails sent
- [ ] Total site traffic during promotions
- [ ] Revenue from promotions in the same period last year

**Why:** The cheap route to promotional revenue is deeper and more frequent discounting, which shows up as falling margin. The other options would not drop if the target were hit the damaging way.

### Q2. A target is on track, but its guardrail has been below the floor for two reporting periods. How should the target be reported?
- [ ] As on track, with the guardrail noted in an appendix
- [ ] As failed, and the target owner replaced
- [ ] As on track, since guardrails naturally lag
- [x] As not on track until a review decides whether to keep, fix or redefine it

**Why:** The trigger removes credit for a target hit while its guardrail falls. The review looks at how the number is being achieved, and treats the issue as a design question, not a personal failure.

### Q3. Which of these is the weakest choice of guardrail for a lead-volume target owned by the marketing manager?
- [ ] Lead-to-sale rate taken from the sales system
- [ ] Share of leads that sales accepts as qualified
- [x] Number of form submissions counted by the marketing manager's own dashboard
- [ ] Revenue from deals that began as marketing leads

**Why:** A guardrail should sit downstream and come from a source the target's owner does not control alone. Form submissions are the same number as the target under another name, so they would rise with it.
