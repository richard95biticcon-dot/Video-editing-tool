---
id: "paid-search/fix-default-campaign-settings"
title: "Fix the Default Settings That Quietly Spend Your Budget"
track: "paid-search"
module: 3
order: 4
level: "beginner"
summary: "Audit a search campaign with a checklist that gives the safer choice, the fair exception and the report that settles it for each default setting."
objectives:
  - "Audit a campaign's network, location, schedule and automation settings against a checklist"
  - "Use segment reports to tell whether a default is helping or hurting in your own account"
  - "Judge platform recommendations against your conversion data instead of chasing the optimization score"
builds_on:
  - "Established practice: the pre-launch campaign settings review"
  - "Charles Goodhart — Goodhart's law, in its popular later paraphrase: a measure that becomes a target stops being a good measure"
tags: ["campaign-settings", "google-ads", "optimization-score", "location-targeting", "account-audit"]
updated: "2026-12"
---

## The Core Idea

Every new campaign arrives with choices already made for you, and those choices lean toward more reach. More reach is not wrong, but it is not automatically right for your business either. Ten minutes with the settings page, and the report that tests each setting, prevents a slow leak that no amount of clever ad writing will fix.

## The Baseline

A settings review before launch is standard advice among search practitioners, with no single originator. The usual list covers:

- **Networks:** whether a search campaign also shows on partner sites and on display placements.
- **Location:** where people must be, and whether the campaign also reaches people merely interested in that place.
- **Language:** which languages your searchers use.
- **Ad schedule:** which days and hours ads run.
- **Automatically applied recommendations:** changes the platform may make to your account without asking each time.

The advice is typically given as a list of switches to turn off.

## The Upgrade

A list of things to turn off has two weaknesses. It treats every account alike, when each default has businesses it suits. And it ages badly, because setting names and defaults change. A sturdier approach gives each setting three things: the safer starting choice, the legitimate exception, and the report in your account that answers the question with data.

### The settings checklist

| Setting | Safer starting choice | Legitimate exception | Report that settles it |
| --- | --- | --- | --- |
| Display placements in a search campaign | Off. Keep search and display in separate campaigns | Almost none; run display deliberately, in a separate campaign | Segment the campaign by network |
| Search partner sites | On or off is fine; decide from data | Keep if partner cost per conversion is at or under target | Segment by network after 30 days |
| Location option | People physically in, or regularly in, your area | Travel, relocation, gifting and event businesses whose buyers are elsewhere | User location report versus targeted location |
| Language | The languages your ads and page are written in | Multilingual areas where people search in one language and read another | Conversions by language, where available |
| Ad schedule | All hours to begin with | Phone-only businesses: run only when someone answers | Segment by hour of day and day of week |
| Auto-applied recommendations | Off for anything that adds keywords, changes match types, bids or budgets | Low-risk tidying, such as removing duplicate keywords | Change history, filtered to automatic changes |
| Automatically created ad text | Off until you have read what it produces | Large sites with accurate, well-written pages | Asset report, checking for claims you do not make |

To segment a report is to split it by one attribute, such as network or hour of day, so each part shows its own cost and conversions.

Defaults and labels shift over time, so read the table as questions to ask, not buttons at fixed coordinates.

### Goodhart's law and the optimization score

The platform shows a percentage score and a list of recommendations that raise it. Goodhart's law, named after the economist Charles Goodhart and usually quoted in a later, broader paraphrase of his point about monetary statistics, says that once a measure is made a target, people start hitting the measure rather than the outcome it stood for. The score reflects how closely your account follows the platform's current recommendations, and it moves when you apply or dismiss them. It does not measure how much money you made. Some recommendations are useful. Some simply increase spend.

So use this rule: **the score is a prompt to investigate, never a goal.** For each recommendation, ask three questions.

1. What would it change, in plain words?
2. Which of my reports shows whether that change would help?
3. Does that report support it?

Apply it when the answer to the third is yes. Dismiss it when it is no. When you cannot tell, test it on one campaign.

## How to Apply It

1. **Open one campaign's settings** and walk the checklist top to bottom, noting the current value for each row.
2. **Run the matching report** for each row over the last 30 to 90 days.
3. **Mark each setting** keep, change or test, with the number that justified it.
4. **Review auto-applied recommendations** at account level and switch off those that change targeting, bids or budgets.
5. **Triage open recommendations** with the three questions.
6. **Record the changes and the date** so you can compare before and after.
7. **Repeat for each campaign,** then set a quarterly reminder, since new settings appear with new defaults.

## Worked Example

*Hypothetical business; numbers are illustrative.* Clutchpoint Driving School teaches learner drivers in one city and takes bookings by phone and web form. It spends $2,400 a month on a single search campaign built in an afternoon. The optimization score reads 71%.

The owner walks the checklist.

- **Network segment:** display placements took $380 and produced 1 booking; search took $1,850 and produced 41. Display goes off.
- **Search partners:** $170 and 4 bookings, about $43 each against $45 on search. Partners stay.
- **User location report:** 14% of clicks came from people outside the city who had searched for its name alongside "driving lessons". Some were parents booking for a student moving there, but they produced only 2 bookings. The setting changes to people in the area.
- **Hour of day:** 22% of calls arrived after 7 pm and went to voicemail, while form bookings continued overnight. The schedule stays open, and the call asset is limited to staffed hours.
- **Change history:** an automatic change had added 19 broad keywords, including ones about truck licences. Those are removed and that recommendation type is switched off.

Three recommendations remain: raise the budget, add broad match, and add more headlines. The campaign is not budget-limited in its reports, so the first is dismissed. The second is set aside for a later test. The third is accepted, because two ad groups have thin ads. The score ends at 68%, lower than before, with roughly $400 a month no longer wasted.

## Common Mistakes

- **Reviewing settings only at launch.** New options arrive switched on. Re-audit each quarter.
- **Turning everything off on principle.** Search partners or evening hours may be your cheapest conversions. Check the segment first.
- **Applying recommendations in bulk to lift the score.** Judge each one against a report.
- **Assuming one campaign's audit covers the rest.** Settings are per campaign. Check each.
- **Changing five settings at once and crediting one.** Log what changed and when, so results can be traced.

## Action Step

Open your highest-spend search campaign, segment it by network, and write down spend and conversions for each network. Then open change history, filter for automatic changes in the last 90 days, and list anything you did not choose.

## Quiz

### Q1. A florist delivering to one city sees that a fifth of its clicks come from people located in other countries. Many convert, sending flowers to relatives. What should it do with the location option?
- [ ] Restrict to people physically in the city, because that is always safer
- [ ] Turn off the campaign until the data is cleaner
- [ ] Exclude all other countries
- [x] Keep reaching people interested in the city, since they convert

**Why:** Gifting is a case where the buyer is elsewhere, and the user location report shows those clicks convert. The data supports the broader option here.

### Q2. Your optimization score would rise 9 points if you accept a recommendation to raise the daily budget. Your reports show the campaign rarely spends its current budget. What is the right call?
- [ ] Accept it, because a higher score means a healthier account
- [x] Dismiss it, because your own data does not support the change
- [ ] Accept half the suggested increase as a compromise
- [ ] Pause the campaign and rebuild it

**Why:** The score is a prompt to investigate. A campaign that does not use its budget has no evidence that more budget would help.

### Q3. Search partner sites account for 8% of a campaign's spend, at a cost per conversion slightly below the main search network. What should you do?
- [x] Leave partners on and re-check next quarter
- [ ] Turn partners off, since defaults favour the platform
- [ ] Move partners into a separate campaign
- [ ] Double the budget to get more partner traffic

**Why:** The segment report shows partners performing at or better than target, which is exactly the exception the checklist allows for.
