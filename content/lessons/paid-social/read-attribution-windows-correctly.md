---
id: "paid-social/read-attribution-windows-correctly"
title: "Read Platform Numbers Correctly: Attribution Windows, View-Throughs and Modeled Conversions"
track: "paid-social"
module: 7
order: 1
level: "intermediate"
summary: "Read any platform conversion count through a fixed routine: check the setting, split clicks from views, discount view credit, and refuse three comparisons that are invalid by construction."
objectives:
  - "Explain what an attribution window, a view-through conversion and a modeled conversion each add to a reported total"
  - "Calculate how much of a campaign's reported result depends on view-through credit and restate its CPA with a stated discount"
  - "Recognize the three comparisons that attribution settings make invalid and replace each with a valid one"
builds_on:
  - "Platform documentation: attribution settings that credit conversions within a set period after a click or a view, and statistical modeling of conversions that cannot be observed directly"
tags: ["attribution", "view-through", "modeled-conversions", "reporting", "measurement"]
updated: "2026-12"
---

## The Core Idea

A conversion count in an ads dashboard is not a count of sales your ads caused. It is a count of sales that fit a crediting rule you selected, partly observed and partly estimated. Change the rule and the same week of advertising produces a different number. Before you judge any figure, you need to know which rule produced it and how much of it rests on the weakest kind of evidence.

## The Baseline

Platform documentation describes three mechanics that shape every reported result.

**Attribution window.** The platform credits a conversion to an ad when it happens within a set period after someone interacted with that ad. Longer windows catch more conversions; shorter windows catch fewer. The available lengths differ by platform and change over time, so look up the current options rather than memorizing them.

**Click-through and view-through.** A click-through conversion follows a click on the ad. A view-through conversion follows an impression with no click: the person was served the ad, did not tap it, and bought later within the view window. Some platforms add a middle category for people who watched a meaningful part of a video.

**Modeled conversions.** When privacy rules or browser limits stop the platform from matching a purchase to a person, it estimates the missing conversions statistically and adds them to the total. Reported numbers therefore mix observed and estimated events, and totals can be revised after the fact.

The documentation is accurate about how this works. It does not tell you how to make decisions with the result.

## The Upgrade

Use the same four-move reading routine every time you open a report.

**1. Write the setting next to the number.** A CPA without its attribution setting is unreadable. Record it as, for example, "CPA $35 (click + view)".

**2. Read the campaign twice.** Most platforms let you show columns for the same campaign under different settings. Pull the conversion count under click-only and under click-plus-view for identical dates.

**3. Calculate view dependence.**

```
View dependence = (click-plus-view conversions - click-only conversions) / click-plus-view conversions
```

A low figure means the result survives a stricter reading. A high one means most of the credit comes from people who never clicked. That is typical of retargeting and of ads shown to existing customers, where many of those people were about to buy regardless.

**4. Apply a stated discount to view credit.** Until you have run an incrementality test (see the lesson Prove Your Ads Cause Sales: Lift Studies, Geo Holdouts and Switch-Off Tests), choose a share of view-through conversions you will count and write it down. A cautious starting assumption is one quarter. This is a planning assumption, not a measured fact, and it should be replaced as soon as a test gives you something better.

```
Working conversions = click-only + (view credit share x view-through conversions)
Working CPA = spend / working conversions
```

### Three comparisons never to make

| Invalid comparison | Why it fails | Valid replacement |
| --- | --- | --- |
| Two campaigns read under different windows | The longer or looser setting wins by definition | Re-read both under one setting |
| One platform's self-reported total against another's | Each credits itself under its own rules, and both can claim the same sale | Compare each to your own order records, or use blended numbers |
| Before versus after a settings or tracking change | The measuring stick changed, not the performance | Re-pull the earlier period under the new setting, or mark a break in the trend |

On modeled conversions: treat recent days as provisional, and judge on periods long enough for the estimates to settle.

## How to Apply It

1. **Find and record the attribution setting** for every active campaign. Note any that differ from the rest.
2. **Add comparison columns** so that click-only and click-plus-view conversions sit side by side for the last 30 days.
3. **Calculate view dependence** per campaign and sort from highest to lowest.
4. **Choose your view credit share**, write it in your reporting notes with the date, and compute working CPA.
5. **Compare working CPA with your target.** Flag any campaign that passes on the reported number and fails on the working one.
6. **Keep a settings log.** Each time a window, an event or a tracking setup changes, record the date so nobody later reads the break as a result.

## Worked Example

*Hypothetical business; numbers are illustrative.* Plume & Paper sells framed art prints online with a target CPA of $48. Last month's report, read under a click-plus-view setting, makes retargeting look like the star.

| Campaign | Spend | Reported conversions | Reported CPA | Click-only conversions |
| --- | --- | --- | --- | --- |
| Prospecting video | $4,200 | 120 | $35 | 84 |
| Retargeting | $1,800 | 90 | $20 | 36 |

View dependence for prospecting is (120 - 84) / 120 = 30 percent. For retargeting it is (90 - 36) / 90 = 60 percent.

With one quarter of view-throughs counted, prospecting has 84 + 9 = 93 working conversions and a working CPA of about $45. Retargeting has 36 + 13.5 = 49.5 working conversions and a working CPA of about $36. Under click-only, both come to exactly $50.

The owner had planned to move $1,000 from prospecting into retargeting on the strength of a $20 CPA. The routine shows the gap is mostly view credit on people who had already visited the site. She leaves budgets where they are, writes "view credit 25 percent, set this month, untested" in the report header, and schedules a retargeting pause test to check the assumption.

## Common Mistakes

- **Quoting a CPA with no setting attached.** Add the setting to every number you share, including in chat messages.
- **Treating view-throughs as worthless.** Some are real, especially for video. Discount them and test; do not delete them.
- **Adding up platform totals.** Two platforms can each claim the same order. Reconcile against your own sales, not against each other.
- **Judging yesterday.** Late-arriving and modeled conversions make the newest days look worse than they will end up. Wait for the window to close.
- **Switching settings to make a report look better.** If you change a setting, log it and restate the history under the new one.

## Action Step

Open your ad account, pick your two highest-spend campaigns, and add click-only and click-plus-view conversion columns for the last 30 days. Calculate view dependence for each, apply a one-quarter view credit, and write both working CPAs next to the reported ones in a short note that states the setting and the discount you used.

## Quiz

### Q1. A retargeting campaign reports 200 conversions under a click-plus-view setting and 70 under click-only. What should you conclude first?
- [ ] The campaign is performing 65 percent better than it looks
- [ ] The click-only number is the wrong one, because it leaves out modeled conversions and late purchases the wider setting catches
- [x] About 65 percent of its credit depends on views, so discount its reported CPA before any budget decision
- [ ] View-through conversions should be removed from all reporting

**Why:** View dependence is (200 - 70) / 200 = 65 percent. That does not make the result false, but it rests on the weakest evidence and should be discounted until tested.

### Q2. A colleague says ROAS fell by a third this month. You find the attribution setting was shortened on the first of the month. What is the right response?
- [x] Re-pull last month under the new setting before deciding whether anything actually changed
- [ ] Pause the campaign until ROAS recovers
- [ ] Restore the old setting so the numbers look consistent again
- [ ] Average the two months to smooth out the difference

**Why:** A before-and-after comparison across a settings change measures the change in the ruler. Restating the earlier period under the same setting makes the comparison valid.

### Q3. Your dashboard for one platform shows 150 purchases and a second platform shows 130, but your store recorded 210 orders from all sources. Which reading is sound?
- [ ] The store is under-counting by 70 orders
- [ ] The platform with the higher count is driving more of the 210 orders and deserves the larger budget
- [ ] Each platform should be credited with exactly half of the 210 orders
- [x] Each platform credits itself under its own rules, so the totals cannot be added or ranked directly

**Why:** Self-reported totals overlap because both platforms can claim the same order. They have to be reconciled against your own records or judged with blended measures.
