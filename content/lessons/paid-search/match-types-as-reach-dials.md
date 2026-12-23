---
id: "paid-search/match-types-as-reach-dials"
title: "Use Match Types as Reach Dials Now That Exact No Longer Means Exact"
track: "paid-search"
module: 2
order: 4
level: "intermediate"
summary: "Use a four-condition readiness rule to decide when broad match is safe, default to exact and phrase when it is not, and track a relevance share that shows whether matching still fits."
objectives:
  - "Explain how exact, phrase and broad match behave under meaning-based matching"
  - "Apply a four-condition readiness rule before turning on broad match"
  - "Calculate a spend-weighted relevance share and act on the result"
builds_on:
  - "Established practice, following Google Ads documentation: broad, phrase and exact match with close variants in every type"
tags: ["match-types", "broad-match", "search-terms", "smart-bidding", "google-ads"]
updated: "2026-12"
---

## The Core Idea

Match types used to be filters on wording. Today they are settings for how far the platform may travel from your keyword's meaning when it decides a search is relevant. That makes the choice less about syntax and more about a single question: is your account equipped to judge, and correct, the searches a wider setting will bring in?

## The Baseline

Google Ads offers three match types, and its documentation describes them by how closely a search must relate to the keyword:

- **Exact match** shows your ad on searches that have the same meaning or intent as the keyword.
- **Phrase match** shows it on searches that include the meaning of the keyword, with other words allowed around it.
- **Broad match** shows it on searches related to the keyword, including ones that contain none of its words. Google says broad match may also draw on extra signals, such as the other keywords in the ad group and the landing page.

Every type allows **close variants**: misspellings, plurals, reordered words, and phrasings the system judges to mean the same thing. The practical consequence is in this lesson's title. An exact match keyword can and does match searches you never typed.

The model most advertisers learned on top of this was control versus discovery: exact for control, broad for finding new searches, phrase in between.

## The Upgrade

That model assumed a human would read the new searches and sort them. With meaning-based matching and automated bidding, the sorting is mostly done by the bidding system, using your conversion data. So broad match is only as good as the data you give that system. The upgrade is a readiness rule, a default, and a measurement.

### The broad match readiness rule

Turn on broad match for a campaign only when **all four** are true:

| # | Condition | How to check |
| --- | --- | --- |
| 1 | **Tracking you trust.** The conversion being counted is a real business result, not a page view or a button tap. | Compare a month of recorded conversions with your own sales or lead records. |
| 2 | **Conversion-based bidding.** The campaign uses a strategy that bids toward conversions or conversion value. | Campaign settings. Broad match with manual or click-based bidding pays the same for good and bad matches. |
| 3 | **Negatives in place.** Shared lists already block the obvious waste. | See the lesson Build a Negative Keyword System That Stops Waste Before It Starts. |
| 4 | **Enough conversions to learn from.** A working floor is about 30 a month in the campaign; more is better. | Last 30 days. This is a rule of thumb, not a platform threshold. |

### The default when any condition fails

Use **exact match for your proven, highest-intent keywords** and **phrase match for discovery around them**. Fix the missing condition before widening.

### The relevance share

You cannot read meaning-based matching from the settings. You measure it in the search terms report:

```
Relevance share = spend on search terms you would have chosen yourself / total spend on visible search terms
```

Sort the report by cost, take the terms that make up most of the spend, and mark each one yes or no: knowing your business, would you have picked this search on purpose? Then act:

- **85 percent or more:** matching is working. Keep or widen.
- **70 to 84 percent:** add negatives for the "no" terms and re-check in two weeks.
- **Below 70 percent:** narrow one step (broad to phrase, phrase to exact) for the keywords causing it.

These bands are a starting convention; tighten them if your clicks are expensive. Two caveats. The report leaves out low-volume terms, which Google attributes to its privacy standards, so the share describes only the visible part. And a "no" term that converts at your target cost deserves a second look before you block it; the system may have found something you would not have.

Run the same check on exact match keywords. Close variants mean exact needs auditing too.

## How to Apply It

1. **Score each campaign against the four conditions.** Write yes or no for each.
2. **Set match types accordingly:** all four yes, broad is allowed; otherwise exact and phrase.
3. **If you qualify, test broad rather than switching.** Use the platform's experiment feature or add broad to one campaign first, so you can compare against what you had.
4. **After 14 days, pull the search terms report** and calculate relevance share for each match type separately.
5. **Apply the band rule,** then repeat monthly. Record the share each time so you can see drift.

## Worked Example

*Hypothetical business; numbers are illustrative.* Harbor Roofline repairs and replaces flat roofs on commercial buildings. A job averages $38,000, and the account spends $6,000 a month. A platform recommendation suggests switching every keyword to broad match.

The marketing manager runs the readiness rule:

1. Tracking: the counted conversion is any form submission, including supplier enquiries and job applications. **No.**
2. Bidding: maximise conversions. **Yes.**
3. Negatives: a short list, no shared lists. **No.**
4. Volume: 14 form fills last month. **No.**

One yes out of four. The account stays on exact and phrase. The manager also audits what exact match is already doing. Of $5,200 in visible search term spend, $1,350 went to terms such as "roof repair near me" and "leaking roof fix" from homeowners, matched to the exact keyword "commercial roof repair". Relevance share: 3,850 / 5,200 = 74 percent.

That lands in the middle band. The manager adds negatives for residential wording, changes the counted conversion to a qualified quote request, and builds shared lists. Two weeks later the share is 91 percent. Broad match goes on the calendar for review when qualified conversions reach 30 a month, which at this job size may mean it never qualifies, and that is an acceptable answer.

## Common Mistakes

- **Accepting a broad match recommendation as written.** Run the four conditions first. The recommendation does not know whether your tracking is clean.
- **Pairing broad match with manual bidding.** You lose the one mechanism that prices weak matches lower.
- **Assuming exact match needs no review.** Close variants can drift. Audit its search terms on the same schedule.
- **Blocking every unfamiliar term.** Check its conversions first. Unfamiliar and irrelevant are different things.

## Action Step

Pick your highest-spend campaign. Write yes or no against each of the four readiness conditions, then open its search terms report for the last 30 days, mark the top 20 terms by cost as chosen or not chosen, and calculate the relevance share. Write the number and the band action at the top of your notes.

## Quiz

### Q1. A campaign has trusted tracking, conversion-based bidding, solid negative lists and 9 conversions a month. Should it move to broad match?
- [ ] Yes, three out of four conditions is enough
- [ ] Yes, because broad match will raise the conversion count
- [x] No, keep exact and phrase until there is enough conversion volume for the bidding system to learn from
- [ ] No, broad match should never be used by any advertiser

**Why:** The rule requires all four. With too few conversions the bidding system cannot tell good broad matches from poor ones, so you pay to explore without a guide.

### Q2. Your relevance share on a phrase match campaign is 78 percent. What is the right response?
- [ ] Switch everything to exact match immediately
- [x] Add negatives for the unwanted terms and measure again in two weeks
- [ ] Do nothing, because anything above 50 percent is acceptable
- [ ] Switch to broad match to find better terms

**Why:** The middle band calls for correction with negatives first. Narrowing the match type is reserved for a share below 70 percent or one that does not recover.

### Q3. A search term you would not have chosen has produced several conversions at your target cost. How should you treat it?
- [ ] Add it as a negative, because it fails the relevance check
- [ ] Ignore it, since converting terms need no attention
- [ ] Lower the campaign budget until it stops appearing
- [x] Keep it, verify the conversions are genuine, and consider adding it as a keyword

**Why:** The relevance check is a prompt for judgment, not an automatic block. A term that brings real customers at your target is a discovery.
